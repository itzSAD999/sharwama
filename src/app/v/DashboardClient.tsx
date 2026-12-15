"use client";

import type { Outcome } from "@/lib/store";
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

/**
 * Home for a one-person stand: the stand switch, the three things she does all day,
 * one line of money, what sells, and three links. Everything else lives one tap away.
 */
export function DashboardClient({ me, initial, soldOut, tip }: { me: Me; initial: Today; soldOut: number; items: number; tip?: Outcome | null }) {
  const toast = useToast();
  const [t, setT] = useState(initial);
  const [hello, setHello] = useState("Hello");
  const owner = me.role === "owner";

  useEffect(() => {
    setHello(greet(Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Africa/Accra" }).format(new Date()))));
    const id = setInterval(() => api<Today>("/api/vendor/today").then(setT).catch(() => {}), 6000);
    return () => clearInterval(id);
  }, []);

  async function toggleOpen() {
    try {
      const b = await api<{ isOpen: boolean; qrOrdersPaused: boolean }>("/api/vendor/business", { isOpen: !t.isOpen }, "PATCH");
      setT((x) => ({ ...x, isOpen: b.isOpen, qrOrdersPaused: b.qrOrdersPaused }));
      toast({ text: b.isOpen ? "Stand open – good luck today!" : "Stand closed", tone: "ok" });
    } catch (e) {
      toast({ text: e instanceof ApiError ? e.message : "Couldn't save.", tone: "err" });
    }
  }

  const best = t.best.today.length ? t.best.today : t.best.week;

  return (
    <>
      <section className="dash-hello">
        <div>
          <p className="muted">
            {hello}, {me.name}
          </p>
          <h1>{t.isOpen ? (t.qrOrdersPaused ? "Open · QR paused" : "You're open") : "You're closed"}</h1>
        </div>
        {owner && !t.closed && (
          <button className={`openswitch ${t.isOpen ? "on" : ""}`} onClick={toggleOpen} aria-pressed={t.isOpen} aria-label={t.isOpen ? "Close the stand" : "Open the stand"}>
            <span className={`switch ${t.isOpen ? "on" : ""}`} />
            {t.isOpen ? "Open" : "Closed"}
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
            <span className="stat">{t.inQueue}</span>
            <h2 style={{ marginTop: 8 }}>Orders</h2>
            <p>{t.awaitingPayment ? `${t.awaitingPayment} waiting to pay · ` : ""}{t.ready} ready</p>
          </div>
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
            <h2>Record order</h2>
            <p>Walk-in or phone call</p>
          </div>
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
            <h2>Hand over</h2>
            <p>Scan the receipt or type the code</p>
          </div>
        </Link>
      </div>

      {tip && (
        <Link href="/v/insights" className="dash-tip">
          <span className="ic">
            <Icon name="trend" size={20} />
          </span>
          <span className="grow">
            <b>{tip.title}</b>
            <small>{tip.weeklyPesewas ? `Up to ${cedis(Math.round(tip.weeklyPesewas / 100) * 100)} more a week · ` : ""}See what to do</small>
          </span>
          <Icon name="next" />
        </Link>
      )}

      <Link href="/v/today" className="moneyline">
        <span>
          <small>Today</small>
          <b>{cedis(t.sales)}</b>
        </span>
        <span>
          <small>Cash</small>
          {cedis(t.cash)}
        </span>
        <span>
          <small>MoMo</small>
          {cedis(t.momo)}
        </span>
        <span>
          <small>Orders</small>
          {t.orders}
        </span>
        <Icon name="next" />
      </Link>

      {best.length > 0 && (
        <>
          <div className="section-h">
            <h2>Selling most {t.best.today.length ? "today" : "this week"}</h2>
          </div>
          <div className="bestmini">
            {best.slice(0, 3).map((r) => (
              <Link key={r.name} href={r.itemId ? `/v/new?add=${r.itemId}` : "/v/new"} className="bm" aria-label={`Record an order for ${r.name}`}>
                {r.imageUrl ? <img src={r.imageUrl} alt="" /> : <span className="ph" />}
                <span className="grow">
                  <b>{r.name}</b>
                  <small>{r.qty} sold</small>
                </span>
                <Icon name="plus" size={18} />
              </Link>
            ))}
          </div>
        </>
      )}

      <div className="section-h">
        <h2>Manage</h2>
      </div>
      <div className="mlist three">
        <Link href="/v/menu" className="mrow">
          <span className="ic t-butter">
            <Icon name="menu" />
          </span>
          <span className="grow">
            <b>Menu & sold out</b>
            <small>{soldOut ? `${soldOut} sold out` : "Everything available"}</small>
          </span>
          <Icon name="next" />
        </Link>
        <Link href="/v/customers" className="mrow">
          <span className="ic t-lavender">
            <Icon name="people" />
          </span>
          <span className="grow">
            <b>Credit</b>
            <small>{t.totalOwed ? `${cedis(t.totalOwed)} owed to you` : "Nobody owes you"}</small>
          </span>
          <Icon name="next" />
        </Link>
        <Link href="/v/today" className="mrow">
          <span className="ic t-mint">
            <Icon name="chart" />
          </span>
          <span className="grow">
            <b>Close the day</b>
            <small>{t.closed ? "Day closed" : "Count the cash"}</small>
          </span>
          <Icon name="next" />
        </Link>
        {owner && (
          <Link href="/v/insights" className="mrow">
            <span className="ic t-peach">
              <Icon name="trend" />
            </span>
            <span className="grow">
              <b>Insights</b>
              <small>Sales, busy hours, best sellers</small>
            </span>
            <Icon name="next" />
          </Link>
        )}
      </div>

      <form action="/api/vendor/logout" method="post" style={{ marginTop: 24 }} className="mobile-only">
        <button className="btn btn-light btn-block">
          <Icon name="logout" /> Sign out · {me.name}
        </button>
      </form>
      {owner && <SignOutAll />}
    </>
  );
}

/** Owner only: end every staff session (lost or stolen phone). Kept small: rarely needed. */
function SignOutAll() {
  const toast = useToast();
  const [sure, setSure] = useState(false);
  return (
    <p className="signoutall">
      {sure ? (
        <>
          Every phone will need the PIN again, this one too.{" "}
          <button
            className="link danger"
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
          </button>{" "}
          <button className="link" onClick={() => setSure(false)}>
            Keep
          </button>
        </>
      ) : (
        <button className="link" onClick={() => setSure(true)}>
          Lost a phone? Sign out all devices
        </button>
      )}
    </p>
  );
}
