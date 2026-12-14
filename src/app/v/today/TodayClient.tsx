"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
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
  );
}
