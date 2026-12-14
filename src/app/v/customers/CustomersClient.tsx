"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { FilterBar, matches } from "@/components/vendor/Filters";
import { useBusy, VSheet } from "@/components/vendor/Sheets";
import { api, dateDMY, timeHM, toPesewas, waNumber } from "@/lib/client";
import { cedis } from "@/lib/money";
import type { CustomerSummary, getCustomerDetail } from "@/lib/store";

type Detail = ReturnType<typeof getCustomerDetail>;

const days = (iso: string | null) => (iso ? Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 86_400_000)) : 0);

export function CustomersClient({ initial }: { initial: { customers: CustomerSummary[]; totalOwed: number } }) {
  const toast = useToast();
  const [data, setData] = useState(initial);
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [who, setWho] = useState("all");
  const [sort, setSort] = useState("oldest");
  const owing = data.customers.filter((c) => c.balancePesewas > 0);
  const over = data.customers.filter((c) => c.balancePesewas > c.creditLimitPesewas);
  const late = data.customers.filter((c) => c.balancePesewas > 0 && days(c.owedSince) >= 7);
  const digits = q.replace(/\D/g, "");
  const shown = data.customers
    .filter((c) => matches(q, c.name) || (digits.length >= 3 && c.phone.includes(digits.replace(/^0/, ""))))
    .filter((c) => (who === "owing" ? c.balancePesewas > 0 : who === "over" ? c.balancePesewas > c.creditLimitPesewas : who === "late" ? c.balancePesewas > 0 && days(c.owedSince) >= 7 : who === "clear" ? c.balancePesewas <= 0 : true))
    .sort((a, z) => (sort === "biggest" ? z.balancePesewas - a.balancePesewas : sort === "az" ? a.name.localeCompare(z.name) : 0));

  return (
    <>
      <div className="tiles" style={{ gridTemplateColumns: "repeat(2, minmax(0,1fr))" }}>
        <div className="tile hi">
          <small>Owed to you</small>
          <b>{cedis(data.totalOwed)}</b>
        </div>
        <div className="tile">
          <small>People owing</small>
          <b>{owing.length}</b>
        </div>
      </div>

      <div className="row" style={{ marginTop: 16, marginBottom: 12, justifyContent: "flex-end" }}>
        <button className="btn btn-lime" onClick={() => setAdding(true)}>
          <Icon name="plus" size={18} /> Add customer
        </button>
      </div>

      <FilterBar
        q={q}
        setQ={setQ}
        placeholder="Name or phone number"
        shown={shown.length}
        total={data.customers.length}
        groups={[
          {
            label: "Who",
            value: who,
            set: setWho,
            options: [
              { k: "all", label: "Everyone", n: data.customers.length },
              { k: "owing", label: "Owing", n: owing.length },
              { k: "late", label: "Owing 7+ days", n: late.length },
              { k: "over", label: "Over limit", n: over.length },
              { k: "clear", label: "Paid up" },
            ],
          },
          {
            label: "Sort",
            value: sort,
            set: setSort,
            options: [
              { k: "oldest", label: "Oldest debt first" },
              { k: "biggest", label: "Biggest balance" },
              { k: "az", label: "A–Z" },
            ],
          },
        ]}
      />
      <div className="mlist two">
        {shown.length === 0 && <div className="empty">No customers yet. They're added when you sell on credit or record a short payment.</div>}
        {shown.map((c) => (
          <Link key={c.id} href={`/v/customers/${c.id}`} className="crow">
            <span className="avatar">{c.name.slice(0, 1).toUpperCase()}</span>
            <span className="grow">
              <b>{c.name}</b>
              <small>{c.owedSince ? `Owing for ${days(c.owedSince)} days` : "All paid up"} · 0{c.phone.slice(3)}</small>
            </span>
            <span className="bal" style={{ color: c.balancePesewas > 0 ? "#ffc861" : "#7be0a3" }}>
              {cedis(Math.max(0, c.balancePesewas))}
            </span>
          </Link>
        ))}
      </div>

      {adding && (
        <AddCustomer
          onClose={() => setAdding(false)}
          onDone={async () => {
            setAdding(false);
            setData(await api("/api/vendor/customers"));
            toast({ text: "Customer added", tone: "ok" });
          }}
        />
      )}
    </>
  );
}

function AddCustomer({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const { busy, err, run } = useBusy();
  return (
    <VSheet
      title="Add a customer"
      onClose={onClose}
      foot={
        <button className="btn btn-lime btn-block btn-lg" disabled={busy || !name.trim() || phone.replace(/\D/g, "").length < 9} onClick={async () => (await run(() => api("/api/vendor/customers", { name, phone }))) && onDone()}>
          Save customer
        </button>
      }
    >
      <div className="stack-sm">
        <input className="field" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        <input className="field" placeholder="Phone, e.g. 024 123 4567" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        {err && <p className="err">{err}</p>}
      </div>
    </VSheet>
  );
}

/* ---------------- One customer ---------------- */

const TYPE_WORD = { credit_sale: "Bought on credit", short_payment: "Short payment", repayment: "Paid back", write_off: "Written off" };

export function CustomerClient({ initial, owner, businessName }: { initial: Detail; owner: boolean; businessName: string }) {
  const toast = useToast();
  const [d, setD] = useState(initial);
  const [paying, setPaying] = useState(false);
  const [limitOpen, setLimitOpen] = useState(false);
  const c = d.customer;
  const first = c.name.split(" ")[0];
  const remind = `https://wa.me/${waNumber(c.phone)}?text=${encodeURIComponent(`Hi ${first}, your shawarma balance at ${businessName} is ${cedis(d.balancePesewas)}. Thank you!`)}`;

  return (
    <div className="two-col">
      <div className="stack">
        <section className="card" style={{ padding: 24 }}>
          <div className="row">
            <span className="avatar" style={{ width: 56, height: 56, fontSize: 22 }}>
              {c.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="grow">
              <b className="h2">{c.name}</b>
              <p className="muted">0{c.phone.slice(3)}</p>
            </div>
            <a className="iconbtn" href={`tel:+${c.phone}`} aria-label={`Call ${c.name}`}>
              <Icon name="phone" />
            </a>
          </div>
          <p className="muted" style={{ marginTop: 20 }}>
            Balance owed
          </p>
          <p className="hero-num" style={{ color: d.balancePesewas > 0 ? "#ffc861" : "#7be0a3" }}>
            {cedis(Math.max(0, d.balancePesewas))}
          </p>
          <p className="muted small" style={{ marginTop: 4 }}>
            {d.owedSince ? `Oldest unpaid since ${dateDMY(d.owedSince)} (${days(d.owedSince)} days)` : "Nothing owed"} · Limit {cedis(c.creditLimitPesewas)}
            {owner && (
              <button className="link" style={{ marginLeft: 8, minHeight: 0, color: "var(--accent)" }} onClick={() => setLimitOpen(true)}>
                Change
              </button>
            )}
          </p>
          <div className="row" style={{ marginTop: 16, flexWrap: "wrap" }}>
            <button className="btn btn-lime grow" disabled={d.balancePesewas <= 0} onClick={() => setPaying(true)}>
              Record payment
            </button>
            {d.balancePesewas > 0 && (
              <a className="btn btn-light" href={remind} target="_blank" rel="noreferrer">
                <Icon name="whatsapp" /> Remind
              </a>
            )}
          </div>
        </section>
        {d.usual.length > 0 && (
          <section className="card">
            <b>Usually orders</b>
            <p className="muted" style={{ marginTop: 4 }}>
              {d.usual.join(", ")} · {d.orderCount} orders
            </p>
          </section>
        )}
      </div>

      <section className="card ledger">
        <b className="h2">History</b>
        <p className="muted small">Every sale and repayment is a row. Nothing is edited.</p>
        <div style={{ marginTop: 8 }}>
          {d.entries.length === 0 && <p className="muted">No credit history yet.</p>}
          {d.entries.map((e) => (
            <div className="e" key={e.id}>
              <div>
                <b>{TYPE_WORD[e.type]}</b>
                <div className="muted small">
                  {dateDMY(e.createdAt)} {timeHM(e.createdAt)}
                  {e.dayCode ? ` · order ${e.dayCode}` : ""}
                  {e.method ? ` · ${e.method === "momo" ? `MoMo ••${e.momoTxnLast4}` : "Cash"}` : ""}
                </div>
              </div>
              <span className={e.amountPesewas > 0 ? "owe" : "paid"}>
                {e.amountPesewas > 0 ? "+" : "−"}
                {cedis(Math.abs(e.amountPesewas))}
              </span>
            </div>
          ))}
        </div>
      </section>

      {paying && (
        <Repay
          id={c.id}
          max={d.balancePesewas}
          onClose={() => setPaying(false)}
          onDone={(nd) => {
            setD(nd);
            setPaying(false);
            toast({ text: "Payment recorded", tone: "ok" });
          }}
        />
      )}
      {limitOpen && (
        <Limit
          id={c.id}
          current={c.creditLimitPesewas}
          onClose={() => setLimitOpen(false)}
          onDone={(nd) => {
            setD(nd);
            setLimitOpen(false);
            toast({ text: "Limit saved", tone: "ok" });
          }}
        />
      )}
    </div>
  );
}

function Repay({ id, max, onClose, onDone }: { id: string; max: number; onClose: () => void; onDone: (d: Detail) => void }) {
  const [amount, setAmount] = useState(String(max / 100));
  const [method, setMethod] = useState<"cash" | "momo">("cash");
  const [txn, setTxn] = useState("");
  const { busy, err, run } = useBusy();
  const a = toPesewas(amount);
  const ok = a > 0 && a <= max && (method === "cash" || /^\d{4}$/.test(txn)) && !busy;
  return (
    <VSheet
      title="Record payment"
      onClose={onClose}
      foot={
        <button
          className="btn btn-lime btn-block btn-lg"
          disabled={!ok}
          onClick={async () => {
            const r = await run(() => api<Detail>(`/api/vendor/customers/${id}`, { amountPesewas: a, method, momoTxnLast4: txn }));
            if (r) onDone(r);
          }}
        >
          {busy ? <span className="spin" /> : `Received ${Number.isNaN(a) ? "" : cedis(a)}`}
        </button>
      }
    >
      <p className="muted">Part payments are fine. They owe {cedis(max)}.</p>
      <p className="label">Amount (GH₵)</p>
      <input className="field money" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
      <p className="label">How</p>
      <div className="seg">
        <button className={method === "cash" ? "on" : ""} onClick={() => setMethod("cash")}>
          Cash
        </button>
        <button className={method === "momo" ? "on" : ""} onClick={() => setMethod("momo")}>
          MoMo
        </button>
      </div>
      {method === "momo" && (
        <>
          <p className="label">Txn ID last 4 (from your own SMS)</p>
          <input className="field big" inputMode="numeric" maxLength={4} value={txn} onChange={(e) => setTxn(e.target.value.replace(/\D/g, ""))} />
        </>
      )}
      {err && (
        <p className="err" style={{ marginTop: 12 }}>
          {err}
        </p>
      )}
    </VSheet>
  );
}

function Limit({ id, current, onClose, onDone }: { id: string; current: number; onClose: () => void; onDone: (d: Detail) => void }) {
  const [v, setV] = useState(String(current / 100));
  const { busy, err, run } = useBusy();
  return (
    <VSheet
      title="Credit limit"
      onClose={onClose}
      foot={
        <button
          className="btn btn-lime btn-block btn-lg"
          disabled={busy || !(toPesewas(v) >= 0)}
          onClick={async () => {
            const r = await run(() => api<Detail>(`/api/vendor/customers/${id}`, { creditLimitPesewas: toPesewas(v) }, "PATCH"));
            if (r) onDone(r);
          }}
        >
          Save limit
        </button>
      }
    >
      <div className="chips">
        {[20, 50, 100, 200].map((n) => (
          <button key={n} className={`chip ${toPesewas(v) === n * 100 ? "on" : ""}`} onClick={() => setV(String(n))}>
            GH₵ {n}
          </button>
        ))}
      </div>
      <input className="field money" style={{ marginTop: 12 }} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} />
      {err && (
        <p className="err" style={{ marginTop: 12 }}>
          {err}
        </p>
      )}
    </VSheet>
  );
}
