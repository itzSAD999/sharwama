-- Shawarma Girls: first Supabase migration (spec section 6).
--
-- Mirrors the local store in src/lib/store and the state machine in
-- src/lib/orders/machine.ts. Money is whole pesewas. Nothing is ever deleted:
-- orders change status, and every change writes an order_events row.
--
-- Access model
--   * Staff sign in with a PIN on our server, which mints a Supabase JWT with a
--     `business_id` claim (and `staff_id`, `role`). RLS lets them see only their
--     own stand's rows.
--   * Customers never read tables. get_receipt(order_id, token) returns one
--     order. New orders are inserted by our server (service role), which takes
--     the day code from next_day_code() in the same transaction.
--   * Every status change goes through transition_order(): the one place that
--     decides what is allowed.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type order_status   as enum ('awaiting_payment','queued','preparing','ready','collected','cancelled','expired');
create type payment_status as enum ('unpaid','pending','paid','refunded');
create type payment_method as enum ('cash','momo_manual','online','credit');
create type order_source   as enum ('qr','phone','walk_in');
create type staff_role     as enum ('owner','staff');
create type credit_type    as enum ('credit_sale','short_payment','repayment','write_off');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table businesses (
  id                      uuid primary key default gen_random_uuid(),
  slug                    text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name                    text not null,
  ref_prefix              text not null default 'SHW' check (ref_prefix ~ '^[A-Z]{2,5}$'),
  timezone                text not null default 'Africa/Accra',
  phone                   text not null default '',
  momo_merchant_id        text not null default '',
  momo_number             text not null default '',
  momo_account_name       text not null default '',
  online_payments_enabled boolean not null default false,
  is_open                 boolean not null default false,
  qr_orders_paused        boolean not null default false,
  moolre_account_number   text not null default '',
  online_fee_pesewas      integer not null default 50 check (online_fee_pesewas >= 0),
  staff_waive_limit_pesewas integer not null default 500,
  default_credit_limit_pesewas integer not null default 5000,
  billing_plan            text not null default 'trial' check (billing_plan in ('trial','flat','per_order')),
  per_order_fee_pesewas   integer not null default 20,
  sessions_valid_after    timestamptz,               -- "sign out all devices"
  created_at              timestamptz not null default now()
);

create table staff (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id),
  name        text not null,
  role        staff_role not null default 'staff',
  pin_hash    text not null,                          -- crypt(pin, gen_salt('bf'))
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table menu_items (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references businesses(id),
  name         text not null,
  category     text not null,
  image_url    text not null default '',
  is_available boolean not null default true,
  featured     boolean not null default false,
  archived     boolean not null default false,     -- hidden, never deleted
  sort_order   integer not null default 0
);

create table item_variants (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references businesses(id),
  menu_item_id   uuid not null references menu_items(id),
  label          text not null,                       -- Small / Big / Special
  price_pesewas  integer not null check (price_pesewas > 0),
  sort_order     integer not null default 0
);

create table modifiers (
  id                  uuid primary key default gen_random_uuid(),
  business_id         uuid not null references businesses(id),
  label               text not null,                  -- No pepper, Extra cheese
  grp                 text not null default 'extras' check (grp in ('pepper','sauce','extras')),
  price_delta_pesewas integer not null default 0 check (price_delta_pesewas >= 0),
  sort_order          integer not null default 0
);

create table customers (
  id                   uuid primary key default gen_random_uuid(),
  business_id          uuid not null references businesses(id),
  name                 text not null,
  phone                text not null check (phone ~ '^233[0-9]{9}$'),
  credit_limit_pesewas integer not null default 5000,
  note                 text not null default '',
  created_at           timestamptz not null default now(),
  unique (business_id, phone)
);

-- One counter row per stand per day: the daily code comes from here.
create table day_counters (
  business_id  uuid not null references businesses(id),
  service_date date not null,
  last_seq     integer not null,
  primary key (business_id, service_date)
);

create table orders (
  id                      uuid primary key default gen_random_uuid(),
  business_id             uuid not null references businesses(id),
  service_date            date not null,
  day_code                text not null check (day_code ~ '^[A-HJ-NP-Y][0-9]{3}$' or day_code ~ '^Z[0-9]{3}$'),
  source                  order_source not null,
  customer_name           text not null default '',
  customer_phone          text not null default '',
  phone_last4             text not null default '' check (phone_last4 ~ '^([0-9]{4})?$'),
  device_id               text not null default '',
  client_id               text,                       -- offline orders: phone's id, stops double sync
  status                  order_status not null,
  payment_method          payment_method,
  payment_status          payment_status not null default 'unpaid',
  total_pesewas           integer not null check (total_pesewas >= 0),
  online_fee_pesewas      integer not null default 0,
  receipt_token           text not null default translate(encode(gen_random_bytes(20), 'base64'), '+/=', '-_'),  -- 160 bits, URL-safe
  reference               text not null unique,       -- SHW-261214-A042-7KQ
  momo_payer_number       text not null default '',
  momo_txn_last4          text not null default '' check (momo_txn_last4 ~ '^([0-9]{4})?$'),
  pickup_at               timestamptz,
  pickup_note             text not null default '',
  amount_received_pesewas integer,
  waived_pesewas          integer not null default 0 check (waived_pesewas >= 0),
  waive_reason            text not null default '',
  owed_pesewas            integer not null default 0 check (owed_pesewas >= 0),
  customer_id             uuid references customers(id),
  note                    text not null default '',
  created_by              text not null,              -- 'customer' | 'system' | staff id
  created_at              timestamptz not null default now(),
  paid_at                 timestamptz,
  ready_at                timestamptz,
  collected_at            timestamptz,
  cancel_reason           text not null default '',
  unique (business_id, service_date, day_code),       -- backstop for the counter
  unique (business_id, client_id),
  check (status <> 'cancelled' or cancel_reason <> ''),
  check (status <> 'collected' or payment_status = 'paid')
);
create index orders_open_idx on orders (business_id, status) where status in ('awaiting_payment','queued','preparing','ready');
create index orders_day_idx  on orders (business_id, service_date);

create table order_items (
  id                 uuid primary key default gen_random_uuid(),
  business_id        uuid not null references businesses(id),
  order_id           uuid not null references orders(id),
  variant_id         uuid references item_variants(id),
  item_name          text not null,                  -- copied at order time
  variant_label      text not null,
  qty                integer not null check (qty between 1 and 20),
  unit_price_pesewas integer not null check (unit_price_pesewas >= 0),
  modifiers          jsonb not null default '[]',
  note               text not null default '' check (length(note) <= 80)
);

create table order_events (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references businesses(id),
  order_id     uuid not null references orders(id),
  actor        text not null,
  from_status  order_status,
  to_status    order_status not null,
  at           timestamptz not null default now(),
  meta         jsonb not null default '{}'
);
create index order_events_order_idx on order_events (order_id, at);

create table refunds (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references businesses(id),
  order_id       uuid not null references orders(id),
  amount_pesewas integer not null check (amount_pesewas > 0),
  method         payment_method not null,
  by_actor       text not null,
  at             timestamptz not null default now()
);

-- Credit ledger: rows only, never an edited balance.
create table credit_entries (
  id              uuid primary key default gen_random_uuid(),
  business_id     uuid not null references businesses(id),
  customer_id     uuid not null references customers(id),
  order_id        uuid references orders(id),        -- null for repayments
  type            credit_type not null,
  amount_pesewas  integer not null,                   -- + owed, - repaid
  method          payment_method,                     -- repayments only
  momo_txn_last4  text not null default '',
  staff_id        text not null,
  note            text not null default '',
  created_at      timestamptz not null default now(),
  check ((type in ('repayment','write_off')) = (amount_pesewas < 0))
);
create view customer_balances with (security_invoker = true) as
  select c.id as customer_id, c.business_id, coalesce(sum(e.amount_pesewas), 0)::integer as balance_pesewas,
         min(e.created_at) filter (where e.amount_pesewas > 0) as oldest_debt_at
  from customers c left join credit_entries e on e.customer_id = c.id
  group by c.id, c.business_id;

create table payment_attempts (
  id              uuid primary key default gen_random_uuid(),
  business_id     uuid not null references businesses(id),
  order_id        uuid not null references orders(id),
  provider        text not null default 'moolre',
  externalref     text not null unique,
  channel         text not null check (channel in ('MTN','TELECEL','AT')),
  payer_number    text not null,
  amount_pesewas  integer not null check (amount_pesewas > 0),
  status          text not null default 'initiated' check (status in ('initiated','otp_required','pending','succeeded','failed')),
  provider_txn_id text,
  last_code       text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table webhook_events (
  event_id    text primary key,                       -- repeats are ignored
  provider    text not null,
  received_at timestamptz not null default now(),
  payload     jsonb not null
);

create table day_closes (
  business_id      uuid not null references businesses(id),
  service_date     date not null,
  expected_cash    integer not null,
  counted_cash     integer not null,
  expected_momo    integer not null,
  expected_online  integer not null,
  total_waived     integer not null default 0,
  total_owed       integer not null default 0,
  credit_given     integer not null default 0,
  credit_repaid    integer not null default 0,
  note             text not null default '',
  closed_by        text not null,
  closed_at        timestamptz not null default now(),
  primary key (business_id, service_date)
);

-- ---------------------------------------------------------------------------
-- Row-level security: each stand sees only its own rows.
-- ---------------------------------------------------------------------------
create or replace function current_business_id() returns uuid
language sql stable as $$
  select nullif(auth.jwt() ->> 'business_id', '')::uuid
$$;

do $$
declare t text;
begin
  foreach t in array array['businesses','staff','menu_items','item_variants','modifiers','customers','day_counters',
                           'orders','order_items','order_events','refunds','credit_entries','payment_attempts','day_closes']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy %I on %I for select to authenticated using (%s = current_business_id())',
                   t || '_own_select', t, case when t = 'businesses' then 'id' else 'business_id' end);
  end loop;
end $$;

-- Writes go through the functions below (security definer), never straight
-- to the tables, so the rules can't be skipped. Only reads use the policies.
alter table webhook_events enable row level security;   -- server only (service role)
revoke insert, update, delete on all tables in schema public from anon, authenticated;
revoke select on staff from authenticated;              -- pin hashes stay on the server
grant select (id, business_id, name, role, active) on staff to authenticated;

-- ---------------------------------------------------------------------------
-- Daily code and reference
-- ---------------------------------------------------------------------------
create or replace function day_letter(d date) returns text
language sql immutable as $$
  -- Same as dayLetter() in machine.ts: 23 letters, no I, O or Z.
  select substr('ABCDEFGHJKLMNPQRSTUVWXY', (((d - date '1970-01-01') % 23 + 23) % 23) + 1, 1)
$$;

-- Atomic: the row lock on day_counters serialises concurrent orders for one
-- stand, so two orders at the same moment can never get the same code.
create or replace function next_day_code(p_business uuid, p_date date) returns text
language sql volatile as $$
  insert into day_counters as c (business_id, service_date, last_seq) values (p_business, p_date, 1)
  on conflict (business_id, service_date) do update set last_seq = c.last_seq + 1
  returning day_letter(p_date) || lpad(last_seq::text, 3, '0')
$$;

create or replace function make_reference(p_prefix text, p_date date, p_code text) returns text
language plpgsql volatile as $$
declare
  chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  b bytea := gen_random_bytes(3);
  tail text := '';
begin
  for i in 0..2 loop
    tail := tail || substr(chars, (get_byte(b, i) % 32) + 1, 1);
  end loop;
  return p_prefix || '-' || to_char(p_date, 'YYMMDD') || '-' || p_code || '-' || tail;
end $$;

-- ---------------------------------------------------------------------------
-- The state machine: the ONLY way an order changes status (spec section 4).
-- ---------------------------------------------------------------------------
create or replace function transition_allowed(p_from order_status, p_to order_status) returns boolean
language sql immutable as $$
  select case p_from
    when 'awaiting_payment' then p_to in ('queued','expired','cancelled')
    when 'queued'           then p_to in ('preparing','cancelled')
    when 'preparing'        then p_to in ('ready','cancelled')
    when 'ready'            then p_to in ('collected','cancelled')
    else false
  end
$$;

create or replace function transition_order(
  p_order    uuid,
  p_to       order_status,
  p_actor    text,
  p_reason   text default null,
  p_meta     jsonb default '{}'
) returns orders
language plpgsql security definer set search_path = public as $$
declare
  o orders;
  prev order_status;
  reason text := nullif(btrim(coalesce(p_reason, '')), '');
  now_ts timestamptz := now();
  biz uuid := current_business_id();
  actor text := p_actor;
  hold interval;
begin
  select * into o from orders where id = p_order for update;    -- one change at a time
  if not found then raise exception 'not_found: Order not found.' using errcode = 'P0002'; end if;
  -- Signed-in staff: only their own stand, and the actor is who they are.
  -- No business claim means our server or the expiry job (anon can't call this).
  if biz is not null then
    if o.business_id <> biz then raise exception 'not_found: Order not found.' using errcode = 'P0002'; end if;
    actor := coalesce(nullif(auth.jwt() ->> 'staff_id', ''), 'staff');
  end if;
  prev := o.status;

  if p_to = 'collected' and o.status = 'collected' then
    raise exception 'already_collected: Already collected at %', to_char(o.collected_at at time zone 'Africa/Accra', 'HH24:MI') using errcode = 'P0001';
  end if;
  if not transition_allowed(o.status, p_to) then
    raise exception 'not_allowed: An order can''t go from % to %.', o.status, p_to using errcode = 'P0001';
  end if;
  if o.status = 'awaiting_payment' and p_to = 'queued' and o.payment_status <> 'paid' then
    raise exception 'not_paid: Mark the order paid before it joins the queue.' using errcode = 'P0001';
  end if;
  if p_to = 'collected' and o.payment_status <> 'paid' then
    raise exception 'not_paid: Take payment before handing over.' using errcode = 'P0001';
  end if;
  if p_to = 'expired' then
    if actor <> 'system' then raise exception 'not_allowed: Only the system expires orders.' using errcode = 'P0001'; end if;
    if o.payment_status = 'paid' then raise exception 'not_allowed: Paid orders never expire.' using errcode = 'P0001'; end if;
    -- 10 minutes, or 20 when the customer said "I've sent it" (payment pending).
    hold := case when o.payment_status = 'pending' then interval '20 minutes' else interval '10 minutes' end;
    if now_ts - o.created_at < hold then raise exception 'not_allowed: Too early to expire.' using errcode = 'P0001'; end if;
  end if;
  if p_to = 'cancelled' and reason is null then
    raise exception 'reason_required: Give a reason to cancel.' using errcode = 'P0001';
  end if;

  -- Cancelling a paid order creates a refund record; credit for it is written off.
  if p_to = 'cancelled' and o.payment_status = 'paid' then
    insert into refunds (business_id, order_id, amount_pesewas, method, by_actor)
    values (o.business_id, o.id, coalesce(o.amount_received_pesewas, o.total_pesewas), coalesce(o.payment_method, 'cash'), actor);
    if o.owed_pesewas > 0 and o.customer_id is not null then
      insert into credit_entries (business_id, customer_id, order_id, type, amount_pesewas, staff_id, note)
      values (o.business_id, o.customer_id, o.id, 'write_off', -o.owed_pesewas, actor, 'Order ' || o.day_code || ' cancelled');
    end if;
  end if;

  update orders set
    status         = p_to,
    ready_at       = case when p_to = 'ready' then now_ts else ready_at end,
    collected_at   = case when p_to = 'collected' then now_ts else collected_at end,
    cancel_reason  = case when p_to = 'cancelled' then reason else cancel_reason end,
    payment_status = case when p_to = 'cancelled' and payment_status = 'paid' then 'refunded' else payment_status end
  where id = o.id
  returning * into o;

  insert into order_events (business_id, order_id, actor, from_status, to_status, at, meta)
  values (o.business_id, o.id, actor, prev, p_to, now_ts,
          case when reason is not null then p_meta || jsonb_build_object('reason', reason) else p_meta end);
  return o;
end $$;

-- Mark paid (cash or MoMo at the counter): moves awaiting_payment -> queued.
create or replace function mark_paid(
  p_order uuid, p_method payment_method, p_actor text, p_momo_last4 text default ''
) returns orders
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  select * into o from orders where id = p_order and business_id = current_business_id() for update;
  if not found then raise exception 'not_found: Order not found.' using errcode = 'P0002'; end if;
  if o.payment_status = 'paid' then raise exception 'already_paid: Already paid.' using errcode = 'P0001'; end if;
  if p_method = 'momo_manual' and coalesce(p_momo_last4, '') !~ '^[0-9]{4}$' then
    raise exception 'txn_required: Enter the last 4 digits of the MoMo transaction ID.' using errcode = 'P0001';
  end if;
  if p_method not in ('cash','momo_manual') then
    raise exception 'bad_method: Only cash or MoMo can be confirmed by hand.' using errcode = 'P0001';
  end if;
  update orders set payment_status = 'paid', payment_method = p_method, paid_at = now(),
                    momo_txn_last4 = case when p_method = 'momo_manual' then p_momo_last4 else '' end,
                    amount_received_pesewas = total_pesewas
  where id = o.id returning * into o;
  insert into order_events (business_id, order_id, actor, from_status, to_status, meta)
  values (o.business_id, o.id, coalesce(nullif(auth.jwt() ->> 'staff_id', ''), p_actor), o.status, o.status, jsonb_build_object('kind','paid','method',p_method));
  if o.status = 'awaiting_payment' then
    o := transition_order(o.id, 'queued', p_actor);
  end if;
  return o;
end $$;

-- Unpaid orders expire after 10 minutes (run every minute with pg_cron).
create or replace function expire_unpaid() returns integer
language plpgsql security definer set search_path = public as $$
declare r record; n integer := 0;
begin
  for r in select id from orders
           where status = 'awaiting_payment' and payment_status <> 'paid'
             and created_at < now() - case when payment_status = 'pending' then interval '20 minutes' else interval '10 minutes' end
           for update skip locked
  loop
    perform transition_order(r.id, 'expired', 'system');
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------------
-- Customer-facing reads: one order, only with its token.
-- ---------------------------------------------------------------------------
create or replace function get_receipt(p_order uuid, p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'order', to_jsonb(o) - 'customer_phone' - 'momo_payer_number' - 'device_id' - 'client_id' - 'customer_id' - 'created_by' - 'receipt_token',
    'items', coalesce((select jsonb_agg(to_jsonb(i) - 'business_id' order by i.id) from order_items i where i.order_id = o.id), '[]'),
    'business', jsonb_build_object('name', b.name, 'phone', b.phone, 'momo_merchant_id', b.momo_merchant_id, 'momo_account_name', b.momo_account_name)
  )
  from orders o join businesses b on b.id = o.business_id
  where o.id = p_order and o.receipt_token = p_token
$$;

-- Customer taps "I've sent the MoMo" (exception 2): flags the order and holds it
-- 10 more minutes. Never marks it paid: only the vendor does, from her own SMS.
create or replace function customer_says_sent(p_order uuid, p_token text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare o orders;
begin
  update orders set payment_status = 'pending'
  where id = p_order and receipt_token = p_token and status = 'awaiting_payment' and payment_status = 'unpaid'
  returning * into o;
  if found then
    insert into order_events (business_id, order_id, actor, from_status, to_status, meta)
    values (o.business_id, o.id, 'customer', o.status, o.status, jsonb_build_object('kind', 'customer_says_sent'));
  end if;
  return get_receipt(p_order, p_token);
end $$;

-- Postgres lets PUBLIC run new functions; take that away, then grant exactly.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function current_business_id(), day_letter(date) to anon, authenticated;
grant execute on function get_receipt(uuid, text) to anon, authenticated;
grant execute on function customer_says_sent(uuid, text) to anon, authenticated;
grant execute on function transition_order(uuid, order_status, text, text, jsonb), mark_paid(uuid, payment_method, text, text) to authenticated;
-- next_day_code, make_reference and expire_unpaid: server (service role) and pg_cron only.
