"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { FilterBar, matches } from "@/components/vendor/Filters";
import { useToast } from "@/components/Toast";
import { CancelSheet, HandoverSheet, OrderItems, PaySheet } from "@/components/vendor/Sheets";
import { PayList } from "@/components/vendor/PayList";
import { ago, api, ApiError, timeHM } from "@/lib/client";
import { cedis } from "@/lib/money";
import type { OrderStatus } from "@/lib/types";
import type { VendorOrder } from "@/lib/views";

const COLS: { k: OrderStatus; title: string; empty: string }[] = [
  { k: "awaiting_payment", title: "Awaiting payment", empty: "No unpaid orders." },
  { k: "queued", title: "Queued", empty: "Nothing waiting – new orders appear here." },
  { k: "preparing", title: "Preparing", empty: "Tap Start on a queued order." },
  { k: "ready", title: "Ready", empty: "Ready orders wait here for pickup." },
];
const FLAG_MS = 45 * 60_000;
const UNDO_MS = 5000;

function sortKey(o: VendorOrder) {
  if (o.status === "awaiting_payment") return o.createdAt;
  if (o.status === "ready") return o.readyAt ?? o.createdAt;
  return o.pickupAt ?? o.paidAt ?? o.createdAt;
}

export function QueueClient({ initial }: { initial: VendorOrder[] }) {
  const toast = useToast();
  const [orders, setOrders] = useState(initial);
  const [tab, setTab] = useState<OrderStatus>("queued");
  const [sel, setSel] = useState<string[]>([]);
  const [now, setNow] = useState<number | null>(null);
  const [pay, setPay] = useState<VendorOrder | null>(null);
  const [payList, setPayList] = useState(false);
  const [cancel, setCancel] = useState<VendorOrder | null>(null);
  const [hand, setHand] = useState<VendorOrder | null>(null);
  const [sound, setSound] = useState(true);
  const [q, setQ] = useState("");
  const [src, setSrc] = useState("all");
  const [payF, setPayF] = useState("all");
  const seen = useRef(new Set(initial.map((o) => o.id)));
  // Status changes wait 5 s before they are sent, so Undo is real.
  const pending = useRef(new Map<string, { to: OrderStatus; from: OrderStatus; timer: number }>());

  const refresh = useCallback(async () => {
    try {
      const r = await api<{ orders: VendorOrder[] }>("/api/vendor/queue");
      const fresh = r.orders.filter((o) => !seen.current.has(o.id));
      if (fresh.length) {
        fresh.forEach((o) => seen.current.add(o.id));
        if (sound) beep();
        toast({ text: `New order ${fresh.map((o) => o.dayCode).join(", ")}` });
      }
      // Keep optimistic moves that haven't been sent yet.
      setOrders(r.orders.map((o) => (pending.current.has(o.id) ? { ...o, status: pending.current.get(o.id)!.to } : o)));
    } catch (e) {
      if (e instanceof ApiError && e.code === "unauthorized") location.href = "/v/login";
    }
  }, [sound, toast]);

  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => {
      setNow(Date.now());
      void refresh();
    }, 4000);
    return () => clearInterval(t);
  }, [refresh]);

  // Send anything still waiting if the page is closed.
  useEffect(() => {
    const flush = () =>
      pending.current.forEach((p, id) => {
        clearTimeout(p.timer);
        navigator.sendBeacon?.(`/api/vendor/orders/${id}/status`, new Blob([JSON.stringify({ to: p.to })], { type: "application/json" }));
      });
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  const upsert = (o: VendorOrder) => setOrders((xs) => (xs.some((x) => x.id === o.id) ? xs.map((x) => (x.id === o.id ? o : x)) : [...xs, o]));

  function move(o: VendorOrder, to: OrderStatus) {
    const from = o.status;
    setOrders((xs) => xs.map((x) => (x.id === o.id ? { ...x, status: to, readyAt: to === "ready" ? new Date().toISOString() : x.readyAt } : x)));
    const timer = window.setTimeout(async () => {
      pending.current.delete(o.id);
      try {
        upsert(await api<VendorOrder>(`/api/vendor/orders/${o.id}/status`, { to }));
      } catch (e) {
        toast({ text: e instanceof ApiError ? e.message : "Couldn't save. Try again.", tone: "err" });
        setOrders((xs) => xs.map((x) => (x.id === o.id ? { ...x, status: from } : x)));
      }
    }, UNDO_MS);
    pending.current.set(o.id, { to, from, timer });
    toast({
      text: `${o.dayCode} → ${to === "preparing" ? "Preparing" : "Ready"}`,
      ms: UNDO_MS,
      action: {
        label: "Undo",
        run: () => {
          const p = pending.current.get(o.id);
          if (!p) return;
          clearTimeout(p.timer);
          pending.current.delete(o.id);
          setOrders((xs) => xs.map((x) => (x.id === o.id ? { ...x, status: p.from } : x)));
        },
      },
    });
  }

  async function startAll() {
    const ids = sel;
    setSel([]);
    try {
      const r = await api<VendorOrder[]>("/api/vendor/orders/start", { ids });
      r.forEach(upsert);
      toast({ text: `Started ${r.length} orders`, tone: "ok" });
    } catch (e) {
      toast({ text: e instanceof ApiError ? e.message : "Couldn't start them.", tone: "err" });
    }
  }

  const visible = useMemo(
    () =>
      orders.filter(
        (o) =>
          (src === "all" || o.source === src) &&
          (payF === "all" || (payF === "unpaid" ? o.paymentStatus !== "paid" : o.paymentStatus === "paid" && (payF === "momo" ? o.paymentMethod === "momo_manual" : o.paymentMethod === payF))) &&
          matches(q, o.dayCode, o.reference, o.customerName, o.phoneLast4, o.customerPhone, o.pickupNote, ...o.items.map((i) => i.itemName)),
      ),
    [orders, src, payF, q],
  );

  const byCol = useMemo(() => {
    const m = new Map<OrderStatus, VendorOrder[]>();
    for (const c of COLS) m.set(c.k, visible.filter((o) => o.status === c.k).sort((a, z) => sortKey(a).localeCompare(sortKey(z))));
    return m;
  }, [visible]);

  // "4 Big, 2 Small" summary of what's on the grill.
  const makeNow = useMemo(() => {
    const c = new Map<string, number>();
    for (const o of byCol.get("preparing") ?? []) for (const i of o.items) {
      const k = `${["Regular", "Can", "Bottle", "Combo"].includes(i.variantLabel) ? "" : i.variantLabel + " "}${i.itemName.replace(" Shawarma", "")}`;
      c.set(k, (c.get(k) ?? 0) + i.qty);
    }
    return [...c.entries()].map(([k, n]) => `${n} ${k}`).join(", ");
  }, [byCol]);

  const collectedToday = orders.filter((o) => o.status === "collected").length;

  return (
    <>
      <header className="vs-top">
        <div className="t">
          <h1>Orders</h1>
          <p>
            {orders.filter((o) => ["queued", "preparing", "ready", "awaiting_payment"].includes(o.status)).length} open · {collectedToday} handed over today
          </p>
        </div>
        {(() => {
          const n = orders.filter((o) => o.status === "awaiting_payment" && o.paymentStatus !== "paid").length;
          return n > 0 ? (
            <button className="btn btn-light btn-sm paybtn" onClick={() => setPayList(true)}>
              <Icon name="cash" size={18} /> Take payments <span className="n">{n}</span>
            </button>
          ) : null;
        })()}
        <button className="iconbtn" onClick={() => setSound((s) => !s)} aria-label={sound ? "Mute new-order sound" : "Turn sound on"} style={sound ? undefined : { opacity: 0.5 }}>
          <Icon name="sound" />
        </button>
        <Link href="/v/new" className="btn btn-lime btn-sm">
          <Icon name="plus" size={18} /> Record
        </Link>
      </header>

      <FilterBar
        q={q}
        setQ={setQ}
        placeholder="Code, name, last 4 or item"
        shown={visible.filter((o) => o.status !== "collected").length}
        total={orders.filter((o) => o.status !== "collected").length}
        groups={[
          {
            label: "Channel",
            value: src,
            set: setSrc,
            options: [
              { k: "all", label: "All channels" },
              { k: "qr", label: "QR", n: orders.filter((o) => o.status !== "collected" && o.source === "qr").length },
              { k: "phone", label: "Phone", n: orders.filter((o) => o.status !== "collected" && o.source === "phone").length },
              { k: "walk_in", label: "Walk-in", n: orders.filter((o) => o.status !== "collected" && o.source === "walk_in").length },
            ],
          },
          {
            label: "Payment",
            value: payF,
            set: setPayF,
            options: [
              { k: "all", label: "Any payment" },
              { k: "unpaid", label: "Not paid" },
              { k: "cash", label: "Cash" },
              { k: "momo", label: "MoMo" },
              { k: "online", label: "Online" },
              { k: "credit", label: "Credit" },
            ],
          },
        ]}
      />

      <div className="qtabs" role="tablist">
        {COLS.map((c) => (
          <button key={c.k} className={`chip ${tab === c.k ? "on" : ""}`} onClick={() => setTab(c.k)} role="tab" aria-selected={tab === c.k}>
            {c.title} <span className="n">{byCol.get(c.k)!.length}</span>
          </button>
        ))}
      </div>

      <div className="cols">
        {COLS.map((c) => {
          const list = byCol.get(c.k)!;
          return (
            <section key={c.k} className={`col ${tab === c.k ? "active" : ""}`} aria-label={c.title}>
              <div className="col-head">
                <span className={`col-title c-${c.k}`}>
                  <i /> {c.title}
                </span>
                <b>{list.length}</b>
              </div>
              {c.k === "queued" && sel.length > 0 && (
                <button className="btn btn-lime btn-block" onClick={startAll}>
                  Start all {sel.length}
                </button>
              )}
              {c.k === "preparing" && makeNow && (
                <div className="makebar">
                  <small>Make now</small>
                  {makeNow}
                </div>
              )}
              {list.length === 0 && <div className="empty">{c.empty}</div>}
              {list.map((o) => {
                const flagged = now !== null && o.paidAt && o.status !== "collected" && now - Date.parse(o.paidAt) > FLAG_MS;
                const picked = sel.includes(o.id);
                return (
                  <article key={o.id} className={`ocard st-${o.status} ${picked ? "sel" : ""} ${flagged ? "flag" : ""}`}>
                    {o.status === "queued" && (
                      <button className="pick" onClick={() => setSel((s) => (picked ? s.filter((x) => x !== o.id) : [...s, o.id]))} aria-label={picked ? "Unselect" : "Select for Start all"}>
                        {picked && <Icon name="check" size={18} stroke={3} />}
                      </button>
                    )}
                    <div className="head">
                      <span className="code">{o.dayCode}</span>
                      <span className="grow" />
                      <span className="age">{now ? ago(o.createdAt, now) : ""}</span>
                    </div>
                    <div className="meta">
                      <span>
                        <Icon name={o.source === "phone" ? "phone" : o.source === "walk_in" ? "walk" : "momo"} size={14} />
                        {o.source === "phone" ? `Phone …${o.phoneLast4}` : o.source === "walk_in" ? "Walk-in" : "QR"}
                      </span>
                      {o.customerName && <span>{o.customerName}</span>}
                      {o.pickupAt && <span className="warn">Pickup {timeHM(o.pickupAt)}</span>}
                      {o.paymentStatus === "paid" ? <span>{o.paymentMethod === "credit" ? "On credit" : `Paid ${o.paymentMethod === "cash" ? "cash" : o.paymentMethod === "online" ? "online" : "MoMo"}`}</span> : <span className="bad">{o.paymentStatus === "pending" ? "Says sent – check your SMS" : "Not paid"} · {cedis(o.totalPesewas)}</span>}
                      {o.momoPayerNumber && o.paymentStatus !== "paid" && <span>MoMo from 0{o.momoPayerNumber.slice(3)}</span>}
                      {flagged && <span className="bad">Waiting 45+ min</span>}
                    </div>
                    <OrderItems order={o} />
                    <div className="acts">
                      {o.status === "awaiting_payment" && (
                        <button className="btn" onClick={() => setPay(o)}>
                          Confirm payment
                        </button>
                      )}
                      {o.status === "queued" && (
                        <button className="btn" onClick={() => move(o, "preparing")}>
                          Start
                        </button>
                      )}
                      {o.status === "preparing" && (
                        <button className="btn" onClick={() => move(o, "ready")}>
                          Ready
                        </button>
                      )}
                      {o.status === "ready" && (
                        <button className="btn" onClick={() => setHand(o)}>
                          {o.paymentStatus === "paid" ? "Hand over" : "Take payment"}
                        </button>
                      )}
                      {o.status === "ready" && o.source === "phone" && o.customerPhone && (
                        <a className="more" href={`tel:${o.customerPhone}`} aria-label="Call customer">
                          <Icon name="phone" size={20} />
                        </a>
                      )}
                      <button className="more" onClick={() => setCancel(o)} aria-label={`Can't make ${o.dayCode}`} title="Can't make / cancel">
                        <Icon name="close" size={20} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </section>
          );
        })}
      </div>

      {pay && (
        <PaySheet
          order={pay}
          onClose={() => setPay(null)}
          onDone={(o) => {
            upsert(o);
            setPay(null);
            toast({ text: `${o.dayCode} paid · moved to Queued`, tone: "ok" });
          }}
        />
      )}
      {payList && <PayList orders={orders} onClose={() => setPayList(false)} onPaid={upsert} />}
      {cancel && (
        <CancelSheet
          order={cancel}
          onClose={() => setCancel(null)}
          onDone={(o) => {
            upsert(o);
            setCancel(null);
            toast({ text: o.status === "cancelled" ? `${o.dayCode} cancelled` : `${o.dayCode} changed` });
          }}
        />
      )}
      {hand && (
        <HandoverSheet
          order={hand}
          needs={hand.source === "phone" || (hand.source === "qr" && hand.phoneLast4) ? "last4" : hand.customerName ? "name" : "slip"}
          onClose={() => setHand(null)}
          onDone={(o) => {
            upsert(o);
            toast({ text: `${o.dayCode} handed over`, tone: "ok" });
          }}
        />
      )}
    </>
  );
}

function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.18].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.25, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.15);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.16);
    });
  } catch {}
}
