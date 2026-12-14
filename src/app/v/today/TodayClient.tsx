"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { METHOD_WORD, StatusBadge } from "@/components/Status";
import { FilterBar, matches } from "@/components/vendor/Filters";
import { useToast } from "@/components/Toast";
import { useBusy } from "@/components/vendor/Sheets";
import type { Today } from "@/app/v/DashboardClient";
import { api, timeHM, toPesewas } from "@/lib/client";
import { cedis } from "@/lib/money";

export function TodayClient({ initial, owner }: { initial: Today; owner: boolean }) {
  const toast = useToast();
  const [t, setT] = useState(initial);
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("");
  const [confirm, setConfirm] = useState(false);
  const { busy, err, run } = useBusy();

  useEffect(() => {
    if (t.closed) return;
    const id = setInterval(() => api<Today>("/api/vendor/today").then(setT).catch(() => {}), 8000);
    return () => clearInterval(id);
  }, [t.closed]);

  const c = toPesewas(counted);
  const diff = Number.isNaN(c) ? null : c - t.expectedCash;
  const total = t.cash + t.momo + t.online || 1;

  async function close() {
    const r = await run(() => api("/api/vendor/close-day", { countedCashPesewas: c, note }));
    if (r) {
      setT(await api<Today>("/api/vendor/today"));
      setConfirm(false);
      toast({ text: "Day closed. The menu now shows Closed.", tone: "ok" });
    }
  }

  return (
    <>
    <div className="two-col">
      <div className="stack">
        <section className="card" style={{ padding: 24 }}>
          <p className="muted">Sales today</p>
          <p className="hero-num">{cedis(t.sales)}</p>
          <div className="bar" style={{ marginTop: 16 }} aria-hidden>
            <i style={{ width: `${(t.cash / total) * 100}%`, background: "var(--accent)" }} />
            <i style={{ width: `${(t.momo / total) * 100}%`, background: "#ffcb05" }} />
            <i style={{ width: `${(t.online / total) * 100}%`, background: "#9cc2ff" }} />
          </div>
          <div className="legend">
            <span style={{ ["--c" as string]: "var(--accent)" }}>Cash {cedis(t.cash)}</span>
            <span style={{ ["--c" as string]: "#ffcb05" }}>MoMo {cedis(t.momo)}</span>
            <span style={{ ["--c" as string]: "#9cc2ff" }}>Online {cedis(t.online)}</span>
          </div>
        </section>

        <div className="tiles">
          <div className="tile">
            <small>Orders</small>
            <b>{t.orders}</b>
          </div>
          <div className="tile">
            <small>Handed over</small>
            <b>{t.collected}</b>
          </div>
          <div className="tile">
            <small>Still open</small>
            <b>{t.inQueue}</b>
          </div>
          <div className="tile">
            <small>Cancelled</small>
            <b>{t.cancelled}</b>
          </div>
        </div>

        <section className="card">
          <b className="h2">Where the money went</b>
          <div style={{ marginTop: 8 }}>
            <div className="kv">
              <span>Waived (discounts)</span>
              <span>{cedis(t.waived)}</span>
            </div>
            <div className="kv">
              <span>Given on credit / owed</span>
              <span>{cedis(t.creditGiven)}</span>
            </div>
            <div className="kv">
              <span>Credit repaid today</span>
              <span>{cedis(t.creditRepaid)}</span>
            </div>
            <div className="kv">
              <span>Refunds</span>
              <span>{cedis(t.refunds)}</span>
            </div>
            <div className="kv">
              <span>Everyone owes in total</span>
              <span>{cedis(t.totalOwed)}</span>
            </div>
          </div>
        </section>

        {t.topItems.length > 0 && (
          <section className="card">
            <b className="h2">Best sellers today</b>
            <div style={{ marginTop: 8 }}>
              {t.topItems.map((i) => (
                <div className="kv" key={i.name}>
                  <span>{i.name}</span>
                  <span>{i.qty}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <section className="card" style={{ padding: 24, alignSelf: "start" }}>
        {t.closed ? (
          <>
            <span className="status s-ready">
              <i /> Day closed at {timeHM(t.closed.closedAt)}
            </span>
            <div style={{ marginTop: 12 }}>
              <div className="kv">
                <span>Expected cash</span>
                <span>{cedis(t.closed.expectedCash)}</span>
              </div>
              <div className="kv">
                <span>Counted cash</span>
                <span>{cedis(t.closed.countedCash)}</span>
              </div>
              <div className="kv">
                <span>Difference</span>
                <span className={`diff ${t.closed.countedCash === t.closed.expectedCash ? "ok" : "bad"}`}>{cedis(t.closed.countedCash - t.closed.expectedCash)}</span>
              </div>
              <div className="kv">
                <span>MoMo</span>
                <span>{cedis(t.closed.expectedMomo)}</span>
              </div>
              <div className="kv">
                <span>Online</span>
                <span>{cedis(t.closed.expectedOnline)}</span>
              </div>
              {t.closed.note && (
                <div className="kv">
                  <span>Note</span>
                  <span>{t.closed.note}</span>
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            <b className="h2">Close the day</b>
            <p className="muted" style={{ marginTop: 4 }}>
              Count the cash in the box, type it in, and the app checks it against today's orders.
            </p>
            <div style={{ marginTop: 16 }}>
              <div className="kv">
                <span>Expected cash</span>
                <span>{cedis(t.expectedCash)}</span>
              </div>
              <div className="kv">
                <span>Expected MoMo</span>
                <span>{cedis(t.expectedMomo)}</span>
              </div>
              <div className="kv">
                <span>Online (Moolre wallet)</span>
                <span>{cedis(t.online)}</span>
              </div>
            </div>
            {owner ? (
              <>
                <p className="label">Cash you counted (GH₵)</p>
                <input className="field money" inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value)} placeholder="0" />
                {diff !== null && (
                  <p className={`diff ${diff === 0 ? "ok" : "bad"}`} style={{ marginTop: 8 }}>
                    {diff === 0 ? "Matches exactly" : diff > 0 ? `${cedis(diff)} over` : `${cedis(-diff)} short`}
                  </p>
                )}
                {diff !== null && diff !== 0 && <input className="field" style={{ marginTop: 8 }} placeholder="Note about the difference" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />}
                {t.inQueue > 0 && (
                  <p className="note-box" style={{ marginTop: 12 }}>
                    {t.inQueue} orders are still open. Hand them over or cancel them first if you can.
                  </p>
                )}
                {err && (
                  <p className="err" style={{ marginTop: 12 }}>
                    {err}
                  </p>
                )}
                {confirm ? (
                  <div className="row" style={{ marginTop: 16 }}>
                    <button className="btn btn-lime grow" disabled={busy} onClick={close}>
                      {busy ? <span className="spin" /> : "Yes, close and set Closed"}
                    </button>
                    <button className="btn btn-light" onClick={() => setConfirm(false)}>
                      Back
                    </button>
                  </div>
                ) : (
                  <button className="btn btn-lime btn-block btn-lg" style={{ marginTop: 16 }} disabled={diff === null || (diff !== 0 && !note.trim())} onClick={() => setConfirm(true)}>
                    <Icon name="check" /> Close day
                  </button>
                )}
              </>
            ) : (
              <p className="note-box" style={{ marginTop: 16 }}>
                Only the owner can close the day.
              </p>
            )}
          </>
        )}
      </section>
    </div>
    <OrdersToday list={t.list} />
    </>
  );
}

const STATUS_GROUP: Record<string, string> = { awaiting_payment: "open", queued: "open", preparing: "open", ready: "open", collected: "collected", cancelled: "stopped", expired: "stopped" };

function OrdersToday({ list }: { list: Today["list"] }) {
  const [q, setQ] = useState("");
  const [st, setSt] = useState("all");
  const [pm, setPm] = useState("all");
  const [src, setSrc] = useState("all");
  const shown = list.filter(
    (o) =>
      (st === "all" || STATUS_GROUP[o.status] === st) &&
      (src === "all" || o.source === src) &&
      (pm === "all" || (pm === "unpaid" ? o.paymentStatus !== "paid" : o.paymentStatus === "paid" && (pm === "momo" ? o.paymentMethod === "momo_manual" : o.paymentMethod === pm)) || (pm === "waived" && o.waivedPesewas > 0)) &&
      matches(q, o.dayCode, o.reference, o.customerName, o.phoneLast4, ...o.items.map((i) => i.itemName)),
  );
  const n = (f: (o: Today["list"][number]) => boolean) => list.filter(f).length;
  return (
    <section style={{ marginTop: 32 }}>
      <div className="section-h">
        <h2>Orders today</h2>
        <small className="muted">{list.length} in total</small>
      </div>
      <FilterBar
        q={q}
        setQ={setQ}
        placeholder="Code, reference, name or item"
        shown={shown.length}
        total={list.length}
        groups={[
          { label: "Status", value: st, set: setSt, options: [{ k: "all", label: "Any status" }, { k: "open", label: "Open", n: n((o) => STATUS_GROUP[o.status] === "open") }, { k: "collected", label: "Handed over", n: n((o) => o.status === "collected") }, { k: "stopped", label: "Cancelled or expired", n: n((o) => STATUS_GROUP[o.status] === "stopped") }] },
          { label: "Payment", value: pm, set: setPm, options: [{ k: "all", label: "Any payment" }, { k: "cash", label: "Cash" }, { k: "momo", label: "MoMo" }, { k: "online", label: "Online" }, { k: "credit", label: "Credit" }, { k: "waived", label: "Had a waiver" }, { k: "unpaid", label: "Not paid" }] },
          { label: "Channel", value: src, set: setSrc, options: [{ k: "all", label: "All channels" }, { k: "qr", label: "QR" }, { k: "phone", label: "Phone" }, { k: "walk_in", label: "Walk-in" }] },
        ]}
      />
      {shown.length === 0 ? (
        <div className="empty">{list.length ? "Nothing matches these filters." : "No orders yet today – they'll appear here."}</div>
      ) : (
        <div className="olist">
          {shown.map((o) => (
            <div className="orow" key={o.id}>
              <b className="code">{o.dayCode}</b>
              <span className="grow">
                <span className="what">{o.items.map((i) => `${i.qty}× ${i.itemName}`).join(", ")}</span>
                <small>
                  {timeHM(o.createdAt)} · {o.source === "qr" ? "QR" : o.source === "phone" ? "Phone" : "Walk-in"}
                  {o.customerName ? ` · ${o.customerName}` : ""} · {o.paymentStatus === "paid" ? METHOD_WORD[o.paymentMethod ?? "cash"] : "Not paid"}
                  {o.waivedPesewas > 0 ? ` · waived ${cedis(o.waivedPesewas)}` : ""}
                </small>
              </span>
              <span className="right">
                <b>{cedis(o.totalPesewas)}</b>
                <StatusBadge status={o.status} />
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
