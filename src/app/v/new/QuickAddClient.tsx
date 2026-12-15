"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Dish } from "@/components/Dish";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { OrderItems, PaySheet, useBusy, VSheet } from "@/components/vendor/Sheets";
import { ItemSheet } from "@/app/s/[slug]/MenuClient";
import { lineKey, type CartLine } from "@/lib/cart";
import { api, waNumber } from "@/lib/client";
import { cedis } from "@/lib/money";
import type { getAdminMenu } from "@/lib/store";
import type { VendorOrder } from "@/lib/views";
import { isNetworkError, queueOrder } from "@/lib/offline";

type AdminMenu = ReturnType<typeof getAdminMenu>;
type Item = AdminMenu["items"][number];
type PayChoice = "cash" | "momo_manual" | "later" | "other";

/** Journeys D and E: log a phone or walk-in order about as fast as the notebook. */
export function QuickAddClient({ menu, businessName, preselect }: { menu: AdminMenu; businessName: string; preselect?: string }) {
  const toast = useToast();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [sheet, setSheet] = useState<Item | null>(null);
  const [cat, setCat] = useState("All");
  const [source, setSource] = useState<"walk_in" | "phone">("walk_in");
  const [name, setName] = useState("");
  const [last4, setLast4] = useState("");
  const [phone, setPhone] = useState("");
  const [payc, setPayc] = useState<PayChoice>("cash");
  const [txn, setTxn] = useState("");
  const [done, setDone] = useState<{ order: VendorOrder; receiptPath: string } | null>(null);
  const [payOther, setPayOther] = useState<VendorOrder | null>(null);
  // Walk-ins: the form clears at once for the next customer; the code stays big here.
  const [saved, setSaved] = useState<{ id: string; dayCode: string; paid: boolean; total: number; offline?: boolean; served?: boolean } | null>(null);
  const { busy, err, run, setErr } = useBusy();

  const cats = ["All", ...new Set(menu.items.map((i) => i.category))];
  const price = (l: CartLine) => {
    const it = menu.items.find((i) => i.id === l.itemId);
    const v = it?.variants.find((x) => x.id === l.variantId);
    return ((v?.pricePesewas ?? 0) + menu.modifiers.filter((m) => l.modifierIds.includes(m.id)).reduce((t, m) => t + m.priceDeltaPesewas, 0)) * l.qty;
  };
  const total = lines.reduce((t, l) => t + price(l), 0);
  const count = lines.reduce((t, l) => t + l.qty, 0);
  const qtyOf = (id: string) => lines.filter((l) => l.itemId === id).reduce((t, l) => t + l.qty, 0);
  const fullDigits = phone.replace(/\D/g, "");
  const l4 = source === "phone" ? (last4 || fullDigits.slice(-4)) : "";

  const ok = count > 0 && (source === "walk_in" || /^\d{4}$/.test(l4)) && (payc !== "momo_manual" || /^\d{4}$/.test(txn)) && !busy;

  function pickSource(s: "walk_in" | "phone") {
    setSource(s);
    setPayc(s === "phone" ? "later" : "cash");
  }

  function addLine(item: Item, l: Omit<CartLine, "key" | "itemId">) {
    const line = { ...l, itemId: item.id };
    const key = lineKey(line);
    setLines((xs) => (xs.some((x) => x.key === key) ? xs.map((x) => (x.key === key ? { ...x, qty: Math.min(20, x.qty + l.qty) } : x)) : [...xs, { ...line, key }]));
    setSheet(null);
  }

  function quickAdd(item: Item) {
    if (!item.isAvailable) return toast({ text: `${item.name} is sold out`, tone: "err" });
    // Single-size items with no chips go straight in: one tap.
    if (item.variants.length === 1 && (item.category === "Drinks" || !menu.modifiers.length)) {
      addLine(item, { variantId: item.variants[0].id, qty: 1, modifierIds: [], note: "" });
      return;
    }
    setSheet(item);
  }

  // Opened from a dashboard card: start with that item picked.
  const pre = useRef(false);
  useEffect(() => {
    if (pre.current || !preselect) return;
    pre.current = true;
    const it = menu.items.find((i) => i.id === preselect);
    if (it) quickAdd(it);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselect]);

  async function save(servedNow = false) {
    setErr("");
    const body = {
      servedNow,
      source,
      lines: lines.map((l) => ({ variantId: l.variantId, qty: l.qty, modifierIds: l.modifierIds, note: l.note })),
      customerName: name,
      customerPhone: source === "phone" ? phone : "",
      phoneLast4: l4,
      paid: payc === "cash" || payc === "momo_manual" ? { method: payc, momoTxnLast4: txn } : null,
    };
    let offline = false;
    const r = await run(async () => {
      try {
        return await api<{ order: VendorOrder; receiptPath: string }>("/api/vendor/orders/quick", body);
      } catch (e) {
        if (!isNetworkError(e) || payc === "other") throw e;
        offline = true;
        return null;
      }
    });
    if (offline) {
      // No data: keep it on this phone with a Z code; it syncs when data returns.
      const q = queueOrder(body, total, !!body.paid);
      setSaved({ id: q.clientId, dayCode: q.code, paid: q.paid, total, offline: true });
      reset();
      return;
    }
    if (!r) return;
    if (payc === "other") {
      setPayOther(r.order);
      setDone(r);
    } else if (r.order.source === "phone") {
      setDone(r);
    } else {
      setSaved({ id: r.order.id, dayCode: r.order.dayCode, paid: r.order.paymentStatus === "paid", total: r.order.totalPesewas, served: r.order.status === "collected" });
      reset();
    }
  }

  function reset() {
    setLines([]);
    setName("");
    setLast4("");
    setPhone("");
    setTxn("");
    setPayc(source === "phone" ? "later" : "cash");
    setDone(null);
  }

  const shown = menu.items.filter((i) => cat === "All" || i.category === cat);
  const origin = typeof window === "undefined" ? "" : location.origin;

  return (
    <>
      <div className="qa">
        <div>
          <div className="qtabs" style={{ display: "flex", margin: "0 0 12px", padding: 0, flexWrap: "wrap" }}>
            {cats.map((c) => (
              <button key={c} className={`chip ${cat === c ? "on" : ""}`} onClick={() => setCat(c)}>
                {c}
              </button>
            ))}
          </div>
          <div className="qa-grid">
            {shown.map((it) => {
              const q = qtyOf(it.id);
              return (
                <button key={it.id} className={`qa-tile ${!it.isAvailable ? "sold" : ""}`} onClick={() => quickAdd(it)}>
                  <Dish item={it} />
                  {q > 0 && <span className="incart">{q}</span>}
                  <b>{it.name}</b>
                  <small>{it.isAvailable ? it.variants.map((v) => cedis(v.pricePesewas).replace("GH₵ ", "")).join(" · ") : "Sold out"}</small>
                </button>
              );
            })}
          </div>
        </div>

        <aside className="qa-ticket">
          {saved && (
            <div className="saved" key={saved.id} role="status">
              <span>
                <small>{saved.offline ? "Saved on this phone · syncs when data returns" : saved.served ? "Saved and handed over" : "Saved · say it and write it down"}</small>
                <b>{saved.dayCode}</b>
              </span>
              <span className="r">
                {saved.paid ? "Paid" : "To pay"} · {cedis(saved.total)}
                <button className="link" onClick={() => setSaved(null)} aria-label="Hide">
                  <Icon name="close" size={16} />
                </button>
              </span>
            </div>
          )}
          <div className="row" style={{ justifyContent: "space-between" }}>
            <b className="h2">New order</b>
            {count > 0 && (
              <button className="link" style={{ color: "var(--d-muted)" }} onClick={() => setLines([])}>
                Clear
              </button>
            )}
          </div>

          {lines.length === 0 ? (
            <div className="empty" style={{ marginTop: 12 }}>
              Tap food on the left to add it.
            </div>
          ) : (
            <div style={{ marginTop: 4 }}>
              {lines.map((l) => {
                const it = menu.items.find((i) => i.id === l.itemId)!;
                const v = it.variants.find((x) => x.id === l.variantId);
                const mods = menu.modifiers.filter((m) => l.modifierIds.includes(m.id)).map((m) => m.label);
                return (
                  <div className="cline" key={l.key}>
                    <Dish item={it} />
                    <div className="grow">
                      <b>{it.name}</b>
                      <div className="sub">{[it.variants.length > 1 ? v?.label : null, ...mods].filter(Boolean).join(" · ")}</div>
                      {l.note && <div className="note">“{l.note}”</div>}
                      <div className="acts">
                        <div className="stepper">
                          <button onClick={() => setLines((xs) => (l.qty === 1 ? xs.filter((x) => x.key !== l.key) : xs.map((x) => (x.key === l.key ? { ...x, qty: x.qty - 1 } : x))))} aria-label="One less">
                            <Icon name={l.qty === 1 ? "trash" : "minus"} size={18} />
                          </button>
                          <b>{l.qty}</b>
                          <button onClick={() => setLines((xs) => xs.map((x) => (x.key === l.key ? { ...x, qty: Math.min(20, x.qty + 1) } : x)))} aria-label="One more">
                            <Icon name="plus" size={18} />
                          </button>
                        </div>
                        <span className="price">{cedis(price(l))}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <p className="label">Who is it for?</p>
          <div className="seg">
            <button className={source === "walk_in" ? "on" : ""} onClick={() => pickSource("walk_in")}>
              <Icon name="walk" size={20} />
              Walk-in
            </button>
            <button className={source === "phone" ? "on" : ""} onClick={() => pickSource("phone")}>
              <Icon name="phone" size={20} />
              Phone call
            </button>
          </div>
          {source === "phone" ? (
            <div className="stack-sm" style={{ marginTop: 8 }}>
              <input className="field big" inputMode="numeric" maxLength={4} placeholder="Last 4" value={last4} onChange={(e) => setLast4(e.target.value.replace(/\D/g, ""))} aria-label="Last 4 digits of the caller's number" />
              <input className="field" inputMode="tel" placeholder="Full number (optional, to WhatsApp the receipt)" value={phone} onChange={(e) => setPhone(e.target.value)} />
              <input className="field" placeholder="Name (optional)" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
            </div>
          ) : (
            <input className="field" style={{ marginTop: 8 }} placeholder="Name (optional)" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
          )}

          <p className="label">Payment</p>
          <div className="seg" style={{ gridAutoFlow: "row", gridTemplateColumns: "1fr 1fr" }}>
            <button className={payc === "cash" ? "on" : ""} onClick={() => setPayc("cash")}>
              Paid – Cash
            </button>
            <button className={payc === "momo_manual" ? "on" : ""} onClick={() => setPayc("momo_manual")}>
              Paid – MoMo
            </button>
            <button className={payc === "later" ? "on" : ""} onClick={() => setPayc("later")}>
              Pay on pickup
            </button>
            <button className={payc === "other" ? "on" : ""} onClick={() => setPayc("other")}>
              Short / credit…
            </button>
          </div>
          {payc === "momo_manual" && <input className="field big" style={{ marginTop: 8 }} inputMode="numeric" maxLength={4} placeholder="Txn last 4" value={txn} onChange={(e) => setTxn(e.target.value.replace(/\D/g, ""))} aria-label="Last 4 digits of the MoMo transaction ID" />}

          {err && (
            <p className="err" style={{ marginTop: 12 }}>
              {err}
            </p>
          )}
          <button className="btn btn-lime btn-block btn-lg" style={{ marginTop: 16 }} disabled={!ok} onClick={() => save()}>
            {busy ? <span className="spin" /> : `Save order · ${cedis(total)}`}
          </button>
          {source === "walk_in" && (payc === "cash" || payc === "momo_manual") && (
            <button className="link served" disabled={!ok} onClick={() => save(true)}>
              Paid and handed over now
            </button>
          )}
        </aside>
      </div>

      {sheet && <ItemSheet dark menu={menu} item={sheet} onClose={() => setSheet(null)} onSave={(l) => addLine(sheet, l)} />}

      {done && !payOther && (
        <VSheet
          title="Order saved"
          onClose={reset}
          foot={
            <button className="btn btn-lime btn-block btn-lg" onClick={reset}>
              Record another
            </button>
          }
        >
          <div className="done-code">
            <p className="muted">{done.order.source === "phone" ? "Read it out on the call:" : "Say it and write it on the slip:"}</p>
            <span className="code">{done.order.dayCode}</span>
            <span className="muted small">Ref {done.order.reference}</span>
          </div>
          <div className="ocard" style={{ borderLeftWidth: 0 }}>
            <OrderItems order={done.order} />
            <div className="kv">
              <span>{done.order.paymentStatus === "paid" ? "Paid" : "To pay at pickup"}</span>
              <span>{cedis(done.order.totalPesewas)}</span>
            </div>
          </div>
          {done.order.source === "phone" && done.order.customerPhone.length >= 9 && (
            <a
              className="btn btn-block"
              style={{ marginTop: 12 }}
              target="_blank"
              rel="noreferrer"
              href={`https://wa.me/${waNumber(done.order.customerPhone)}?text=${encodeURIComponent(`Hi${done.order.customerName ? " " + done.order.customerName : ""}! Your ${businessName} order code is ${done.order.dayCode}. Track it here: ${origin}${done.receiptPath}`)}`}
            >
              <Icon name="whatsapp" /> Send receipt on WhatsApp
            </a>
          )}
          <Link href="/v/queue" className="link" style={{ marginTop: 8 }}>
            See it in the queue
          </Link>
        </VSheet>
      )}

      {payOther && (
        <PaySheet
          order={payOther}
          onClose={() => setPayOther(null)}
          onDone={(o) => {
            setPayOther(null);
            setDone((d) => (d ? { ...d, order: o } : d));
            toast({ text: `${o.dayCode} payment saved`, tone: "ok" });
          }}
        />
      )}
    </>
  );
}
