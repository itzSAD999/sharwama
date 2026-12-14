"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import type { Me } from "@/components/vendor/VShell";
import { api, ApiError } from "@/lib/client";
import { cedis } from "@/lib/money";
import type { getToday } from "@/lib/store";

export type Today = ReturnType<typeof getToday>;

function greet(h: number) {
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export function DashboardClient({ me, initial, soldOut, items }: { me: Me; initial: Today; soldOut: number; items: number }) {
  const toast = useToast();
  const [t, setT] = useState(initial);
  const [hello, setHello] = useState("Hello");
  const owner = me.role === "owner";
  const [span, setSpan] = useState<"today" | "week">("today");
  const [outAll, setOutAll] = useState(false);
  const best = t.best[span];
  const top = best[0]?.qty || 1;

  useEffect(() => {
    setHello(greet(Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Africa/Accra" }).format(new Date()))));
    const id = setInterval(() => api<Today>("/api/vendor/today").then(setT).catch(() => {}), 6000);
    return () => clearInterval(id);
  }, []);

  async function flag(body: { isOpen?: boolean; qrOrdersPaused?: boolean }, msg: string) {
    try {
      const b = await api<{ isOpen: boolean; qrOrdersPaused: boolean }>("/api/vendor/business", body, "PATCH");
      setT((x) => ({ ...x, isOpen: b.isOpen, qrOrdersPaused: b.qrOrdersPaused }));
      toast({ text: msg, tone: "ok" });
    } catch (e) {
      toast({ text: e instanceof ApiError ? e.message : "Couldn't save.", tone: "err" });
    }
  }

  const open = t.inQueue;
  return (
    <>
      <section className="dash-hello">
        <div>
          <p className="muted">
            {hello}, {me.name}
          </p>
          <h1>{t.isOpen ? (t.qrOrdersPaused ? "Open · QR orders paused" : "The stand is open") : "The stand is closed"}</h1>
        </div>
        {owner && !t.closed && (
          <button className={`btn btn-sm ${t.isOpen ? "btn-light" : "btn-lime"}`} onClick={() => flag({ isOpen: !t.isOpen }, t.isOpen ? "Stand closed" : "Stand open – good luck today!")}>
            {t.isOpen ? "Close stand" : "Open stand"}
          </button>
        )}
      </section>

      <div className="big3">
        <Link href="/v/queue" className="bigcard t-lime">
          <div className="top">
            <span className="ic">
              <Icon name="queue" size={28} />
            </span>
            <span className="arrow">
              <Icon name="next" />
            </span>
          </div>
          <div>
            <span className="stat">{open}</span>
            <h2 style={{ marginTop: 8 }}>Live queue</h2>
            <p>
              {t.awaitingPayment} awaiting payment · {t.ready} ready for pickup
            </p>
          </div>
          <svg className="deco" width="220" height="220" viewBox="0 0 24 24" fill="none" stroke="#141414" strokeWidth="1.2">
            <rect x="3" y="4" width="7" height="16" rx="2" />
            <rect x="14" y="4" width="7" height="10" rx="2" />
          </svg>
        </Link>

        <Link href="/v/new" className="bigcard t-peach">
          <div className="top">
            <span className="ic">
              <Icon name="plus" size={28} stroke={2.6} />
            </span>
            <span className="arrow">
              <Icon name="next" />
            </span>
          </div>
          <div>
            <h2>Record an order</h2>
            <p>Someone paying cash in person, or calling in? Log it in 5 taps.</p>
          </div>
          <svg className="deco" width="200" height="200" viewBox="0 0 24 24" fill="none" stroke="#141414" strokeWidth="1.2">
            <rect x="2.5" y="6" width="19" height="12" rx="2" />
            <circle cx="12" cy="12" r="2.6" />
          </svg>
        </Link>

        <Link href="/v/scan" className="bigcard t-lavender">
          <div className="top">
            <span className="ic">
              <Icon name="scan" size={28} />
            </span>
            <span className="arrow">
              <Icon name="next" />
            </span>
          </div>
          <div>
            <h2>Scan &amp; hand over</h2>
            <p>Scan the receipt QR, or type the code, before food leaves the stand.</p>
          </div>
          <svg className="deco" width="200" height="200" viewBox="0 0 24 24" fill="none" stroke="#141414" strokeWidth="1.2">
            <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16" />
          </svg>
        </Link>
      </div>

      <div className="section-h">
        <h2>Today so far</h2>
        <Link href="/v/today">Details</Link>
      </div>
      <div className="tiles">
        <div className="tile hi">
          <small>Sales</small>
          <b>{cedis(t.sales)}</b>
        </div>
        <div className="tile">
          <small>Cash</small>
          <b>{cedis(t.cash)}</b>
        </div>
        <div className="tile">
          <small>MoMo</small>
          <b>{cedis(t.momo)}</b>
        </div>
        <div className="tile">
          <small>Orders</small>
          <b>{t.orders}</b>
        </div>
      </div>

      <div className="section-h">
        <h2>Best sellers</h2>
        <div className="seg mini-seg" role="tablist" aria-label="Period">
          <button className={span === "today" ? "on" : ""} onClick={() => setSpan("today")}>
            Today
          </button>
          <button className={span === "week" ? "on" : ""} onClick={() => setSpan("week")}>
            7 days
          </button>
        </div>
      </div>
      {best.length === 0 ? (
        <div className="empty">No paid orders {span === "today" ? "yet today" : "in the last 7 days"}. Best sellers show up here.</div>
      ) : (
        <div className="best">
          {best.map((r, n) => (
            <Link className="best-row" key={r.name} href={r.itemId ? `/v/new?add=${r.itemId}` : "/v/new"} aria-label={`Record an order for ${r.name}`}>
              <span className="rank">{n + 1}</span>
              {r.imageUrl ? <img src={r.imageUrl} alt="" /> : <span className="ph" />}
              <span className="grow">
                <b>
                  {r.name}
                  {!r.isAvailable && r.itemId && <em className="soldtag">Sold out</em>}
                </b>
                <span className="bar">
                  <i style={{ width: `${(r.qty / top) * 100}%` }} />
                </span>
                <small>
                  {r.orders} {r.orders === 1 ? "order" : "orders"} · {cedis(r.revenue)}
                </small>
              </span>
              <span className="qty">
                {r.qty}
                <small>sold</small>
              </span>
              <Icon name="plus" size={18} />
            </Link>
          ))}
        </div>
      )}

      <div className="section-h" id="manage">
        <h2>Manage</h2>
      </div>
      <div className="mlist two">
        <Link href="/v/menu" className="mrow">
          <span className="ic t-butter">
            <Icon name="menu" />
          </span>
          <span className="grow">
            <b>Menu &amp; stock</b>
            <small>{soldOut ? `${soldOut} sold out · ` : ""}{items} items{owner ? " · add and edit" : ""}</small>
          </span>
          <Icon name="next" />
        </Link>
        <Link href="/v/customers" className="mrow">
          <span className="ic t-lavender">
            <Icon name="people" />
          </span>
          <span className="grow">
            <b>Customers on credit</b>
            <small>{t.totalOwed > 0 ? `${cedis(t.totalOwed)} owed` : "Nobody owes anything"}</small>
          </span>
          <Icon name="next" />
        </Link>
        <Link href="/v/today" className="mrow">
          <span className="ic t-mint">
            <Icon name="chart" />
          </span>
          <span className="grow">
            <b>Today &amp; close day</b>
            <small>{t.closed ? "Day closed" : "Count the cash at the end of the day"}</small>
          </span>
          <Icon name="next" />
        </Link>
        {owner ? (
          <button className="mrow" onClick={() => flag({ qrOrdersPaused: !t.qrOrdersPaused }, t.qrOrdersPaused ? "QR orders back on" : "QR orders paused")}>
            <span className="ic t-sky">
              <Icon name="pause" />
            </span>
            <span className="grow">
              <b>Pause QR orders</b>
              <small>Too busy? Phone and walk-in orders still work.</small>
            </span>
            <span className={`switch ${t.qrOrdersPaused ? "on" : ""}`} />
          </button>
        ) : (
          <div className="mrow">
            <span className="ic t-sky">
              <Icon name="store" />
            </span>
            <span className="grow">
              <b>QR orders {t.qrOrdersPaused ? "paused" : "on"}</b>
              <small>Only the owner can pause them.</small>
            </span>
          </div>
        )}
        {owner && (
          <div className="mrow">
            <span className="ic t-peach">
              <Icon name="logout" />
            </span>
            <span className="grow">
              <b>Sign out all devices</b>
              <small>{outAll ? "Every phone will need the PIN again, this one too." : "Lost or stolen phone? End every staff session."}</small>
            </span>
            {outAll ? (
              <span className="row" style={{ gap: 6 }}>
                <button
                  className="btn btn-sm"
                  style={{ background: "#e5484d", color: "#fff" }}
                  onClick={async () => {
                    try {
                      await api("/api/vendor/sign-out-all", {});
                      location.href = "/v/login";
                    } catch (e) {
                      toast({ text: e instanceof ApiError ? e.message : "Couldn't sign out.", tone: "err" });
                    }
                  }}
                >
                  Sign out all
                </button>
                <button className="btn btn-sm btn-light" onClick={() => setOutAll(false)}>
                  Keep
                </button>
              </span>
            ) : (
              <button className="btn btn-sm btn-light" onClick={() => setOutAll(true)}>
                Sign out all
              </button>
            )}
          </div>
        )}
      </div>

      <form action="/api/vendor/logout" method="post" style={{ marginTop: 24 }} className="mobile-only">
        <button className="btn btn-light btn-block">
          <Icon name="logout" /> Sign out · {me.name}
        </button>
      </form>
    </>
  );
}
