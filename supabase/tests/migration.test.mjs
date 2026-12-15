// Runs supabase/migrations/0001_init.sql in PGlite (real Postgres in WASM) and checks the rules.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import fs from "node:fs";
const sql = fs.readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8");
const db = new PGlite({ extensions: { pgcrypto } });
let fails = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const err = async (q, p = []) => { try { await db.query(q, p); return null; } catch (e) { return e.message; } };
const one = async (q, p = []) => (await db.query(q, p)).rows[0];

// Supabase stand-ins: roles, auth.jwt(), default table grants.
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  grant usage on schema auth, public to anon, authenticated;
  grant execute on function auth.jwt() to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
`);
{ let e = null; try { await db.exec(sql); } catch (x) { e = x.message; } ok(e === null, "migration applies cleanly" + (e ? ": " + e : "")); if (e) process.exit(1); }

const B1 = "11111111-1111-1111-1111-111111111111", B2 = "22222222-2222-2222-2222-222222222222";
await db.exec(`insert into businesses (id, slug, name) values ('${B1}','demo','Shawarma Girls'), ('${B2}','other','Other Stand');`);
ok((await one(`select day_letter('2026-12-14') l`)).l === "K", "day letter matches the app (K on 14 Dec 2026)");
const c1 = (await one(`select next_day_code('${B1}','2026-12-14') c`)).c, c2 = (await one(`select next_day_code('${B1}','2026-12-14') c`)).c;
const o2 = (await one(`select next_day_code('${B2}','2026-12-14') c`)).c;
ok(c1 === "K001" && c2 === "K002" && o2 === "K001", `codes count per stand per day (${c1}, ${c2}; other stand ${o2})`);
ok((await one(`select make_reference('SHW','2026-12-14','K001') r`)).r.match(/^SHW-261214-K001-[A-Z2-9]{3}$/), "reference format");

const ins = async (biz, code, extra = "") => (await one(`insert into orders (business_id, service_date, day_code, source, status, total_pesewas, reference, created_by ${extra ? "," + extra.split("=")[0] : ""})
  values ('${biz}', '2026-12-14', '${code}', 'qr', 'awaiting_payment', 5000, make_reference('SHW','2026-12-14','${code}'), 'customer' ${extra ? "," + extra.split("=")[1] : ""}) returning id, receipt_token`));
const a = await ins(B1, "K001");
ok(/unique|duplicate/i.test(await err(`insert into orders (business_id, service_date, day_code, source, status, total_pesewas, reference, created_by) values ('${B1}','2026-12-14','K001','qr','awaiting_payment',100,'X-1','customer')`) ?? ""), "same code twice in a day is refused");
ok(/check/i.test(await err(`insert into orders (business_id, service_date, day_code, source, status, total_pesewas, reference, created_by) values ('${B1}','2026-12-14','O001','qr','awaiting_payment',100,'X-2','customer')`) ?? ""), "letters I/O are never valid codes");

// Staff of stand 1 signed in
const as = async (biz, staff) => db.exec(`reset role; select set_config('request.jwt.claims', '${JSON.stringify({ business_id: biz, staff_id: staff, role: "owner" })}', false); set role authenticated;`);
await as(B1, "staff-ama");
ok(/not_paid/.test(await err(`select transition_order($1,'queued','x')`, [a.id]) ?? ""), "unpaid order can't join the queue");
ok(/permission denied/.test(await err(`update orders set status='queued' where id=$1`, [a.id]) ?? ""), "staff can't update tables directly");
ok(/txn_required/.test(await err(`select mark_paid($1,'momo_manual','x','')`, [a.id]) ?? ""), "MoMo needs the transaction last 4");
let r = await one(`select (mark_paid($1,'cash','x')).status s`, [a.id]);
ok(r.s === "queued", "paid cash -> queued");
await db.query(`select transition_order($1,'preparing','x')`, [a.id]);
await db.query(`select transition_order($1,'ready','x')`, [a.id]);
r = await one(`select (transition_order($1,'collected','x')).collected_at is not null c`, [a.id]);
ok(r.c, "ready -> collected");
ok(/already_collected/.test(await err(`select transition_order($1,'collected','x')`, [a.id]) ?? ""), "second hand over: Already collected");
const ev = (await db.query(`select actor, from_status, to_status from order_events where order_id=$1 order by at, to_status`, [a.id])).rows;
ok(ev.length === 5 && ev.every((e) => e.actor === "staff-ama"), `every change logged with who did it (${ev.length} events)`);
ok(ev.some((e) => e.from_status === "ready" && e.to_status === "collected"), "events record from -> to");

// Cancel rules + refund
await db.exec("reset role");
const b = await ins(B1, "K002");
await as(B1, "staff-ama");
await db.query(`select mark_paid($1,'cash','x')`, [b.id]);
ok(/reason_required/.test(await err(`select transition_order($1,'cancelled','x','  ')`, [b.id]) ?? ""), "cancel needs a reason");
r = await one(`select (transition_order($1,'cancelled','x','Ran out')).payment_status p`, [b.id]);
ok(r.p === "refunded" && Number((await one(`select count(*) n from refunds where order_id=$1`, [b.id])).n) === 1, "cancelling a paid order makes a refund record");

// Other stand
await as(B2, "staff-kofi");
ok(Number((await one(`select count(*) n from orders`)).n) === 0, "RLS: other stand sees none of these orders");
ok(/not_found/.test(await err(`select transition_order($1,'cancelled','x','hack')`, [a.id]) ?? ""), "other stand can't change them");
await as(B1, "staff-ama");
ok(Number((await one(`select count(*) n from orders`)).n) === 2, "own stand sees its orders");
ok(/permission denied/.test(await err(`select pin_hash from staff`) ?? ""), "PIN hashes can't be read");

// Expiry: staff can't fake 'system'
await db.exec("reset role");
const c = await ins(B1, "K003");
await db.query(`update orders set created_at = now() - interval '11 minutes' where id=$1`, [c.id]);
await as(B1, "staff-ama");
ok(/Only the system/.test(await err(`select transition_order($1,'expired','system')`, [c.id]) ?? ""), "staff can't pretend to be the system");
ok(/permission denied/.test(await err(`select expire_unpaid()`) ?? ""), "staff can't run the expiry job");
ok(/permission denied/.test(await err(`select next_day_code('${B1}','2026-12-14')`) ?? ""), "staff can't bump the code counter");
await db.exec("reset role; select set_config('request.jwt.claims', '', false)");
ok(Number((await one(`select expire_unpaid() n`)).n) === 1 && (await one(`select status from orders where id=$1`, [c.id])).status === "expired", "expiry job expires unpaid orders after 10 min");

// Customer receipt
await db.exec("set role anon");
ok((await one(`select get_receipt($1,'wrong') r`, [a.id])).r === null, "receipt: wrong token shows nothing");
const rec = (await one(`select get_receipt($1,$2) r`, [a.id, a.receipt_token])).r;
ok(rec?.order?.day_code === "K001" && !("customer_phone" in rec.order) && !("receipt_token" in rec.order), "receipt: right token, no phone numbers or token");
ok(/permission denied/.test(await err(`select * from orders`) ?? "") || Number((await one(`select count(*) n from orders`)).n) === 0, "customers can't list orders");
ok(/permission denied/.test(await err(`select transition_order($1,'cancelled','x','y')`, [a.id]) ?? ""), "customers can't change orders");
await db.exec("reset role");
const d = await ins(B1, "K004");
await db.query(`update orders set created_at = now() - interval '15 minutes' where id=$1`, [d.id]);
await db.exec("set role anon");
ok((await one(`select customer_says_sent($1,'wrong') r`, [d.id])).r === null, "I've sent: wrong token does nothing");
const sent = (await one(`select customer_says_sent($1,$2) r`, [d.id, d.receipt_token])).r;
ok(sent.order.payment_status === "pending" && sent.order.status === "awaiting_payment", "I've sent: pending, still not paid or queued");
await db.exec("reset role");
ok(Number((await one(`select expire_unpaid() n`)).n) === 0, "pending order held past 10 min");
await db.query(`update orders set created_at = now() - interval '21 minutes' where id=$1`, [d.id]);
ok(Number((await one(`select expire_unpaid() n`)).n) === 1, "pending order released after 20 min with no SMS");
await db.exec("set role anon");
ok(/^[A-Za-z0-9_-]{27}$/.test(a.receipt_token), "receipt token is 160-bit and URL-safe");
console.log(fails ? `${fails} FAILED` : "all passed");
