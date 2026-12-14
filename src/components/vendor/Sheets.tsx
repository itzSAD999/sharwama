"use client";

import { useEffect, useState } from "react";
import { api, ApiError, timeHM, toPesewas } from "@/lib/client";
import { cedis } from "@/lib/money";
import type { CustomerSummary } from "@/lib/store";
import type { VendorOrder } from "@/lib/views";
import { Icon } from "../Icon";
import { NetLogos } from "../NetLogos";
import { StatusBadge } from "../Status";

export type Needs = "none" | "last4" | "name" | "slip";

const GROUP_ORDER = ["pepper", "sauce", "extra", "prep"];

/** Dark bottom sheet (dialog on desktop) with one primary action in the footer. */
export function VSheet({ title, onClose, foot, children, wide }: { title: React.ReactNode; onClose: () => void; foot?: React.ReactNode; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" style={wide ? { maxWidth: 640 } : undefined}>
        <div className="grab" />
        <div className="sheet-body">
          <div className="sheet-head">
            <h2 className="h2" style={{ fontSize: 22 }}>
              {title}
            </h2>
            <button className="iconbtn sm" onClick={onClose} aria-label="Close">
              <Icon name="close" size={18} />
            </button>
          </div>
          {children}
        </div>
        {foot && <div className="sheet-foot">{foot}</div>}
      </div>
    </>
  );
}

/** Items as the vendor reads them: qty, size, then chips in a fixed order and notes highlighted. */
export function OrderItems({ order }: { order: Pick<VendorOrder, "items" | "note" | "pickupNote"> }) {
  return (
    <ul>
      {order.items.map((i) => {
        const mods = [...i.modifiers].sort((a, z) => GROUP_ORDER.indexOf(a.group ?? "extra") - GROUP_ORDER.indexOf(z.group ?? "extra"));
        return (
          <li key={i.id}>
            <span className="q">{i.qty}×</span>
            {i.variantLabel && !["Regular", "Can", "Bottle", "Combo"].includes(i.variantLabel) ? `${i.variantLabel} ` : ""}
            {i.itemName}
            {mods.length > 0 && (
              <div className="tags">
                {mods.map((m) => (
                  <span key={m.id} className={`g-${m.group ?? "extra"}`}>
                    {m.label}
                  </span>
                ))}
              </div>
            )}
            {i.note && <div className="lnote">“{i.note}”</div>}
          </li>
        );
      })}
      {order.note && <div className="lnote">Note: {order.note}</div>}
      {order.pickupNote && <div className="lnote">For: {order.pickupNote}</div>}
    </ul>
  );
}

export function useBusy() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [errCode, setErrCode] = useState("");
  async function run<T>(fn: () => Promise<T>): Promise<T | undefined> {
    setErr("");
    setErrCode("");
    setBusy(true);
    try {
      return await fn();
    } catch (e) {
      if (e instanceof ApiError && e.code === "unauthorized") location.href = "/v/login";
      setErr(e instanceof ApiError ? e.message : "No connection. Try again.");
      setErrCode(e instanceof ApiError ? e.code : "network");
    } finally {
      setBusy(false);
    }
  }
  return { busy, err, errCode, run, setErr };
}

/* ---------------- Customer picker (credit / owed) ---------------- */

export type PickedCustomer = { id: string; name: string; balancePesewas?: number; creditLimitPesewas?: number } | { name: string; phone: string };

export function CustomerPicker({ value, onChange, preset }: { value: PickedCustomer | null; onChange: (c: PickedCustomer | null) => void; preset?: { name: string; phone: string } }) {
  const [list, setList] = useState<CustomerSummary[] | null>(null);
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState(preset?.name ?? "");
  const [phone, setPhone] = useState(preset?.phone ?? "");

  useEffect(() => {
    api<{ customers: CustomerSummary[] }>("/api/vendor/customers")
      .then((r) => {
        setList(r.customers);
        const p = preset?.phone.replace(/\D/g, "").slice(-9);
        const hit = p ? r.customers.find((c) => c.phone.endsWith(p)) : undefined;
        if (hit) onChange({ id: hit.id, name: hit.name, balancePesewas: hit.balancePesewas, creditLimitPesewas: hit.creditLimitPesewas });
        else if (!r.customers.length) setAdding(true);
      })
      .catch(() => setList([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (adding) onChange(name.trim() && phone.replace(/\D/g, "").length >= 9 ? { name, phone } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adding, name, phone]);

  if (adding) {
    return (
      <div className="stack-sm">
        <input className="field" placeholder="Customer name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        <input className="field" placeholder="Phone, e.g. 024 123 4567" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        {list && list.length > 0 && (
          <button className="link" onClick={() => setAdding(false)}>
            Pick from the customer book
          </button>
        )}
      </div>
    );
  }
  const shown = (list ?? []).filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()) || c.phone.includes(q.replace(/\D/g, "")));
  return (
    <div className="stack-sm">
      <input className="field" placeholder="Search name or number" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="stack-sm" style={{ maxHeight: 220, overflow: "auto" }}>
        {list === null && <p className="muted small">Loading…</p>}
        {shown.slice(0, 20).map((c) => {
          const on = value && "id" in value && value.id === c.id;
          return (
            <button key={c.id} className="crow" style={on ? { boxShadow: "0 0 0 2px var(--accent)" } : undefined} onClick={() => onChange({ id: c.id, name: c.name, balancePesewas: c.balancePesewas, creditLimitPesewas: c.creditLimitPesewas })}>
              <span className="avatar">{c.name.slice(0, 1).toUpperCase()}</span>
              <span className="grow">
                <b>{c.name}</b>
                <small>…{c.phone.slice(-4)}</small>
              </span>
              <span className="bal">
                {cedis(c.balancePesewas)}
                <small className="muted" style={{ display: "block" }}>
                  of {cedis(c.creditLimitPesewas)}
                </small>
              </span>
            </button>
          );
        })}
      </div>
      <button className="link" onClick={() => setAdding(true)}>
        <Icon name="plus" size={18} /> New customer
      </button>
    </div>
  );
}

/* ---------------- Confirm payment ---------------- */

const REASONS = ["Short", "Regular", "Staff meal", "Other"];

export function PaySheet({ order, onClose, onDone }: { order: VendorOrder; onClose: () => void; onDone: (o: VendorOrder) => void }) {
  const [method, setMethod] = useState<"cash" | "momo_manual" | "credit">(order.momoPayerNumber ? "momo_manual" : "cash");
  const [amount, setAmount] = useState(String(order.totalPesewas / 100));
  const [txn, setTxn] = useState("");
  const [short, setShort] = useState<"waive" | "owe" | null>(null);
  const [reason, setReason] = useState("");
  const [cust, setCust] = useState<PickedCustomer | null>(null);
  const [ownerPin, setOwnerPin] = useState("");
  const { busy, err, errCode, run } = useBusy();

  const received = method === "credit" ? 0 : toPesewas(amount);
  const diff = method === "credit" ? order.totalPesewas : Math.max(0, order.totalPesewas - (Number.isNaN(received) ? 0 : received));
  const isShort = method !== "credit" && diff > 0;
  const needCust = method === "credit" || (isShort && short === "owe");
  const needPin = errCode === "owner_pin_required" || ownerPin.length > 0;

  const ok =
    !busy &&
    (method === "credit" ? !!cust : !Number.isNaN(received) && received >= 0) &&
    (method !== "momo_manual" || received === 0 || /^\d{4}$/.test(txn)) &&
    (!isShort || (short === "waive" ? !!reason : short === "owe" ? !!cust : false)) &&
    (!needPin || /^\d{4}$/.test(ownerPin));

  async function submit() {
    const o = await run(() =>
      api<VendorOrder>(`/api/vendor/orders/${order.id}/paid`, {
        method,
        momoTxnLast4: txn,
        amountReceivedPesewas: method === "credit" ? undefined : received,
        shortfall: isShort ? short : undefined,
        waiveReason: reason,
        customer: needCust && cust ? ("id" in cust ? { id: cust.id } : { name: cust.name, phone: cust.phone }) : undefined,
        ownerPin: ownerPin || undefined,
      }),
    );
    if (o) onDone(o);
  }

  const label =
    method === "credit" ? `Hand over on credit · ${cedis(order.totalPesewas)}` : `Paid – ${method === "cash" ? "Cash" : "MoMo"} · ${cedis(Number.isNaN(received) ? 0 : received)}`;

  return (
    <VSheet
      title={
        <>
          Confirm payment · <span style={{ color: "var(--accent)" }}>{order.dayCode}</span>
        </>
      }
      onClose={onClose}
      foot={
        <button className="btn btn-lime btn-block btn-lg" disabled={!ok} onClick={submit}>
          {busy ? <span className="spin" /> : label}
        </button>
      }
    >
      <div className="seg">
        <button className={method === "cash" ? "on" : ""} onClick={() => setMethod("cash")}>
          Cash
        </button>
        <button className={method === "momo_manual" ? "on" : ""} onClick={() => setMethod("momo_manual")}>
          MoMo
        </button>
        <button className={method === "credit" ? "on" : ""} onClick={() => setMethod("credit")}>
          On credit
        </button>
      </div>

      {method === "momo_manual" && (
        <>
          <div className="tiles" style={{ marginTop: 16, gridTemplateColumns: "repeat(3, minmax(0,1fr))" }}>
            <div className="tile hi">
              <small>Amount</small>
              <b>{cedis(order.totalPesewas)}</b>
            </div>
            <div className="tile">
              <small>Payer number</small>
              <b style={{ fontSize: 16 }}>{order.momoPayerNumber ? `0${order.momoPayerNumber.slice(3)}` : "Not given"}</b>
            </div>
            <div className="tile">
              <small>Name</small>
              <b style={{ fontSize: 16 }}>{order.customerName || "—"}</b>
            </div>
          </div>
          <div className="card" style={{ marginTop: 12 }}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <b>Check your own MoMo SMS</b>
              <NetLogos size={20} />
            </div>
            <ul className="small" style={{ margin: "8px 0 0", paddingLeft: 18, display: "grid", gap: 4, color: "#d6d6d0" }}>
              <li>Amount matches exactly, and the number matches.</li>
              <li>It arrived after {timeHM(order.createdAt)}, when the order was placed.</li>
              <li>Sent by the network's MoMo service, not a phone number.</li>
              <li>The reference {order.dayCode} is a bonus, not required.</li>
              <li>
                <b>Never</b> accept the customer's own “sent” SMS or screenshot.
              </li>
            </ul>
          </div>
        </>
      )}

      {method !== "credit" && (
        <>
          <p className="label">Amount received</p>
          <input className="field money" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount received in cedis" />
          {isShort && (
            <div className="card" style={{ marginTop: 12 }}>
              <b>{cedis(diff)} short.</b> What should happen to the rest?
              <div className="seg" style={{ marginTop: 12 }}>
                <button className={short === "waive" ? "on" : ""} onClick={() => setShort("waive")}>
                  Waive it
                </button>
                <button className={short === "owe" ? "on" : ""} onClick={() => setShort("owe")}>
                  Customer owes it
                </button>
              </div>
              {short === "waive" && (
                <div className="chips" style={{ marginTop: 12 }}>
                  {REASONS.map((r) => (
                    <button key={r} className={`chip ${reason === r ? "on" : ""}`} onClick={() => setReason(r)}>
                      {r}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {method === "momo_manual" && received > 0 && (
        <>
          <p className="label">Last 4 digits of the transaction ID</p>
          <input className="field big" inputMode="numeric" maxLength={4} placeholder="6147" value={txn} onChange={(e) => setTxn(e.target.value.replace(/\D/g, ""))} />
        </>
      )}

      {needCust && (
        <>
          <p className="label">{method === "credit" ? "Whose credit?" : "Who owes it?"}</p>
          <CustomerPicker value={cust} onChange={setCust} preset={{ name: order.customerName, phone: order.momoPayerNumber || order.customerPhone }} />
          {cust && "id" in cust && cust.creditLimitPesewas !== undefined && (cust.balancePesewas ?? 0) + diff > cust.creditLimitPesewas && (
            <p className="note-box" style={{ marginTop: 12 }}>
              This takes {cust.name} to {cedis((cust.balancePesewas ?? 0) + diff)}, over their {cedis(cust.creditLimitPesewas)} limit. The owner's PIN is needed.
            </p>
          )}
        </>
      )}

      {(needPin || (cust && "id" in cust && cust.creditLimitPesewas !== undefined && (cust.balancePesewas ?? 0) + diff > cust.creditLimitPesewas)) && (
        <>
          <p className="label">Owner's PIN</p>
          <input className="field big" type="password" inputMode="numeric" maxLength={4} value={ownerPin} onChange={(e) => setOwnerPin(e.target.value.replace(/\D/g, ""))} />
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

/* ---------------- Cancel ---------------- */

const CANCEL_REASONS = ["Sold out", "Customer changed mind", "Duplicate order", "Customer didn't come", "Other"];

type MenuForSwap = { items: { id: string; name: string; isAvailable: boolean; category: string; variants: { id: string; label: string; pricePesewas: number }[] }[] };

/** "Can't make" (spec exception 3): swap an item, or cancel the order. */
export function CancelSheet({ order, onClose, onDone }: { order: VendorOrder; onClose: () => void; onDone: (o: VendorOrder) => void }) {
  const canSwap = ["awaiting_payment", "queued", "preparing", "ready"].includes(order.status);
  const [mode, setMode] = useState<"swap" | "cancel">(canSwap ? "swap" : "cancel");
  if (mode === "swap") return <SwapSheet order={order} onClose={onClose} onDone={onDone} onCancelInstead={() => setMode("cancel")} />;
  return <CancelOnly order={order} onClose={onClose} onDone={onDone} onBack={canSwap ? () => setMode("swap") : undefined} />;
}

function SwapSheet({ order, onClose, onDone, onCancelInstead }: { order: VendorOrder; onClose: () => void; onDone: (o: VendorOrder) => void; onCancelInstead: () => void }) {
  const [menu, setMenu] = useState<MenuForSwap | null>(null);
  const [lineId, setLineId] = useState(order.items.length === 1 ? order.items[0].id : "");
  const [variantId, setVariantId] = useState("");
  const { busy, err, run } = useBusy();
  useEffect(() => {
    api<MenuForSwap>("/api/vendor/menu").then(setMenu).catch(() => setMenu({ items: [] }));
  }, []);
  const line = order.items.find((i) => i.id === lineId);
  const extras = line ? line.modifiers.reduce((t, m) => t + m.priceDeltaPesewas, 0) : 0;
  const options = (menu?.items ?? []).filter((it) => it.isAvailable).flatMap((it) => it.variants.map((v) => ({ it, v, unit: v.pricePesewas + (it.category === "Drinks" ? 0 : extras) })));
  const pick = options.find((o) => o.v.id === variantId);
  const diff = line && pick ? (line.unitPricePesewas - pick.unit) * line.qty : 0;
  return (
    <VSheet
      title={`Can't make ${order.dayCode}?`}
      onClose={onClose}
      foot={
        <button
          className="btn btn-lime btn-block btn-lg"
          disabled={!line || !pick || busy}
          onClick={async () => {
            const o = await run(() => api<VendorOrder>(`/api/vendor/orders/${order.id}/swap`, { orderItemId: lineId, variantId }));
            if (o) onDone(o);
          }}
        >
          {busy ? <span className="spin" /> : pick ? `Swap to ${pick.v.label === "Regular" ? "" : pick.v.label + " "}${pick.it.name}` : "Swap"}
        </button>
      }
    >
      <p className="muted">Call or tell the customer, then swap it for something you have. Same price or cheaper.</p>
      {order.items.length > 1 && (
        <>
          <p className="label">Which item?</p>
          <div className="chips">
            {order.items.map((i) => (
              <button key={i.id} className={`chip ${lineId === i.id ? "on" : ""}`} onClick={() => { setLineId(i.id); setVariantId(""); }}>
                {i.qty}× {i.variantLabel === "Regular" ? "" : i.variantLabel + " "}{i.itemName}
              </button>
            ))}
          </div>
        </>
      )}
      {line && (
        <>
          <p className="label">Swap for</p>
          {!menu ? (
            <p className="muted"><span className="spin" /> Loading the menu…</p>
          ) : (
            <div className="swaplist">
              {options.filter((o) => o.v.id !== line.variantId).map((o) => {
                const dearer = o.unit > line.unitPricePesewas;
                return (
                  <button key={o.v.id} className={`swapopt ${variantId === o.v.id ? "on" : ""}`} disabled={dearer} onClick={() => setVariantId(o.v.id)}>
                    <span>{o.v.label === "Regular" ? "" : o.v.label + " "}{o.it.name}</span>
                    <small>{dearer ? "costs more" : o.unit === line.unitPricePesewas ? "same price" : `${cedis((line.unitPricePesewas - o.unit) * line.qty)} less`}</small>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
      {pick && diff > 0 && (
        <p className="note-box" style={{ marginTop: 12 }}>
          {order.paymentStatus === "paid" ? `Give back ${cedis(diff)}. A refund record is saved.` : `The new total is ${cedis(order.totalPesewas - diff)}.`}
        </p>
      )}
      {err && <p className="err" style={{ marginTop: 12 }}>{err}</p>}
      <button className="link" style={{ marginTop: 16, color: "#ff8a8d" }} onClick={onCancelInstead}>
        Cancel the whole order instead
      </button>
    </VSheet>
  );
}

function CancelOnly({ order, onClose, onDone, onBack }: { order: VendorOrder; onClose: () => void; onDone: (o: VendorOrder) => void; onBack?: () => void }) {
  const [reason, setReason] = useState("");
  const { busy, err, run } = useBusy();
  return (
    <VSheet
      title={`Cancel ${order.dayCode}?`}
      onClose={onClose}
      foot={
        <button
          className="btn btn-danger btn-block btn-lg"
          disabled={!reason || busy}
          onClick={async () => {
            const o = await run(() => api<VendorOrder>(`/api/vendor/orders/${order.id}/status`, { to: "cancelled", reason }));
            if (o) onDone(o);
          }}
        >
          {busy ? <span className="spin" /> : "Cancel order"}
        </button>
      }
    >
      {onBack && (
        <button className="link" style={{ marginBottom: 8 }} onClick={onBack}>
          ← Swap an item instead
        </button>
      )}
      <p className="muted">Nothing is deleted. The reason is saved in the order history.</p>
      {order.paymentStatus === "paid" && (
        <p className="note-box" style={{ marginTop: 12 }}>
          This order is paid ({cedis(order.amountReceivedPesewas ?? order.totalPesewas)}). A refund record is created. Give the money back the same way.
        </p>
      )}
      <p className="label">Reason</p>
      <div className="chips">
        {CANCEL_REASONS.map((r) => (
          <button key={r} className={`chip ${reason === r ? "on" : ""}`} onClick={() => setReason(r)}>
            {r}
          </button>
        ))}
      </div>
      {err && (
        <p className="err" style={{ marginTop: 12 }}>
          {err}
        </p>
      )}
    </VSheet>
  );
}

/* ---------------- Hand over (journey F) ---------------- */

export function HandoverSheet({ order: initial, needs, token, onClose, onDone }: { order: VendorOrder; needs: Needs; token?: string; onClose: () => void; onDone?: (o: VendorOrder) => void }) {
  const [order, setOrder] = useState(initial);
  const [check, setCheck] = useState("");
  const [paying, setPaying] = useState(false);
  const { busy, err, run } = useBusy();
  const unpaid = order.paymentStatus !== "paid";
  const done = order.status === "collected";
  const bad = order.status === "cancelled" || order.status === "expired";
  const proofOk = token ? true : needs === "slip" ? check === "slip" : needs === "last4" ? /^\d{4}$/.test(check) : check.trim().length > 0;

  async function handOver() {
    const o = await run(() => api<VendorOrder>(`/api/vendor/orders/${order.id}/collect`, token ? { token } : { check }));
    if (o) {
      setOrder(o);
      onDone?.(o);
      navigator.vibrate?.(60);
    }
  }
  async function markReady() {
    const o = await run(() => api<VendorOrder>(`/api/vendor/orders/${order.id}/status`, { to: "ready" }));
    if (o) setOrder(o);
  }

  let foot: React.ReactNode = null;
  if (!done && !bad) {
    if (unpaid)
      foot = (
        <button className="btn btn-lime btn-block btn-lg" onClick={() => setPaying(true)}>
          Take payment first · {cedis(order.totalPesewas)}
        </button>
      );
    else if (order.status !== "ready")
      foot = (
        <button className="btn btn-block btn-lg" disabled={busy} onClick={markReady}>
          {order.status === "queued" ? "Not started yet · Mark ready" : "Mark ready"}
        </button>
      );
    else
      foot = (
        <button className="btn btn-lime btn-block btn-lg" disabled={!proofOk || busy} onClick={handOver}>
          {busy ? <span className="spin" /> : "Hand over"}
        </button>
      );
  }

  return (
    <>
      <VSheet
        title={
          <span className="row">
            <span style={{ fontSize: 32, fontWeight: 800, letterSpacing: "-0.03em" }}>{order.dayCode}</span>
            <StatusBadge status={order.status} />
          </span>
        }
        onClose={onClose}
        foot={foot}
      >
        {done && (
          <div className="verdict ok">
            <Icon name="check" /> Already collected at {timeHM(order.collectedAt)}. Don't hand over again.
          </div>
        )}
        {bad && (
          <div className="verdict bad">
            <Icon name="close" /> This order is {order.status}. {order.cancelReason}
          </div>
        )}
        {!done && !bad && token && (
          <div className="verdict ok">
            <Icon name="check" /> Receipt QR verified.
          </div>
        )}
        {!done && !bad && unpaid && (
          <div className="verdict warn" style={{ marginTop: 8 }}>
            <Icon name="cash" /> Not paid yet. Hand over is locked until it's paid.
          </div>
        )}

        <div className="ocard" style={{ marginTop: 12, borderLeftWidth: 0, background: "var(--d2)" }}>
          <OrderItems order={order} />
          <div className="kv">
            <span>Total</span>
            <span>{cedis(order.totalPesewas)}</span>
          </div>
        </div>

        {!done && !bad && !token && !unpaid && order.status === "ready" && (
          <>
            {needs === "last4" && (
              <>
                <p className="label">Ask for the last 4 digits of their phone</p>
                <input className="field big" inputMode="numeric" maxLength={4} value={check} onChange={(e) => setCheck(e.target.value.replace(/\D/g, ""))} autoFocus />
              </>
            )}
            {needs === "name" && (
              <>
                <p className="label">Ask for the name on the order</p>
                <input className="field" value={check} onChange={(e) => setCheck(e.target.value)} placeholder="Name" autoFocus />
              </>
            )}
            {needs === "slip" && (
              <button className={`flagrow`} style={{ marginTop: 16 }} onClick={() => setCheck(check === "slip" ? "" : "slip")}>
                <span className={`switch ${check === "slip" ? "on" : ""}`} />
                <span>
                  <b>They showed the paper slip with {order.dayCode}</b>
                  <small>Walk-in with no name: check the slip.</small>
                </span>
              </button>
            )}
          </>
        )}
        {err && (
          <p className="err" style={{ marginTop: 12 }}>
            {err}
          </p>
        )}
      </VSheet>
      {paying && (
        <PaySheet
          order={order}
          onClose={() => setPaying(false)}
          onDone={(o) => {
            setOrder(o);
            setPaying(false);
          }}
        />
      )}
    </>
  );
}
