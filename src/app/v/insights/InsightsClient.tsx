"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { api } from "@/lib/client";
import { cedis } from "@/lib/money";
import type { Insights } from "@/lib/store";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const METHOD: Record<string, string> = { cash: "Cash", momo_manual: "MoMo at counter", online: "Online", credit: "On credit" };
const CHANNEL: Record<string, string> = { qr: "QR self-order", walk_in: "Walk-in", phone: "Phone call" };
const gh = (p: number) => "GH₵ " + Math.round(p / 100).toLocaleString("en-GB"); // whole cedis, 15,765
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const dayLabel = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", timeZone: "UTC" });

export function InsightsClient({ initial }: { initial: Insights }) {
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function load(days: number) {
    if (days === data.days) return;
    setBusy(true);
    try {
      setData(await api<Insights>(`/api/vendor/insights?days=${days}`));
    } finally {
      setBusy(false);
    }
  }

  const d = data;
  const change = d.prevRevenue ? Math.round(((d.revenue - d.prevRevenue) / d.prevRevenue) * 100) : null;
  const ordersChange = d.prevOrders ? Math.round(((d.orders - d.prevOrders) / d.prevOrders) * 100) : null;
  const peak = d.hours.indexOf(Math.max(...d.hours));
  const bestDay = d.weekdays.indexOf(Math.max(...d.weekdays));
  const topShare = d.top[0] ? pct(d.top[0].revenue, d.top.reduce((t, x) => t + x.revenue, 0)) : 0;
  const counter = d.methods.cash + d.methods.momo_manual;
  const totalMethods = Object.values(d.methods).reduce((t, x) => t + x, 0);
  const totalChannels = Object.values(d.channels).reduce((t, x) => t + x, 0);
  const maxDay = Math.max(1, ...d.series.map((s) => s.revenue));
  const openHours = d.hours.map((n, h) => ({ h, n })).filter(({ h }) => h >= 11 && h <= 22);
  const maxHour = Math.max(1, ...openHours.map((x) => x.n));
  const maxItem = Math.max(1, ...d.top.map((t) => t.revenue));
  const empty = d.orders === 0;

  return (
    <div className={`ins ${busy ? "busy" : ""}`}>
      <div className="ins-range" role="tablist" aria-label="Period">
        {[7, 30].map((n) => (
          <button key={n} role="tab" aria-selected={d.days === n} className={`chip ${d.days === n ? "on" : ""}`} onClick={() => load(n)}>
            Last {n} days
          </button>
        ))}
      </div>

      {empty ? (
        <div className="empty">No paid orders in this period yet. Insights fill in as you sell.</div>
      ) : (
        <>
          <section className="ins-take" aria-label="Takeaways">
            <p>
              <Icon name="flame" size={18} />
              <span>
                Busiest around <b>{String(peak).padStart(2, "0")}:00–{String(peak + 1).padStart(2, "0")}:00</b>. Best day: <b>{WEEKDAYS[bestDay]}</b>, about {gh(d.weekdays[bestDay])}.
              </span>
            </p>
            {d.top[0] && (
              <p>
                <Icon name="star" size={18} />
                <span>
                  <b>{d.top[0].name}</b> brings in {topShare}% of item sales.
                </span>
              </p>
            )}
            {d.lost.count > 0 && (
              <p>
                <Icon name="timer" size={18} />
                <span>
                  {d.lost.count} unpaid QR orders expired ({gh(d.lost.value)}). Online payment would keep these.
                </span>
              </p>
            )}
          </section>

          <section className="ins-kpis">
            <Kpi label="Sales" value={gh(d.revenue)} change={change} />
            <Kpi label="Orders" value={String(d.orders)} change={ordersChange} />
            <Kpi label="Average order" value={cedis(d.avgOrder)} />
            <Kpi label="Making time" value={d.prepMin !== null ? `${d.prepMin} min` : "–"} sub="paid → ready" />
          </section>

          <section className="ins-card">
            <header>
              <h2>Sales per day</h2>
              <small>
                {dayLabel(d.from)} – {dayLabel(d.to)} · today not included
              </small>
            </header>
            <div className={`ibars ${d.days === 30 ? "dense" : ""}`} role="list" aria-label="Sales per day">
              {d.series.map((s, i) => (
                <div key={s.date} className="ibar" role="listitem" tabIndex={0} aria-label={`${dayLabel(s.date)}: ${gh(s.revenue)}, ${s.orders} orders`}>
                  <span className="fill" style={{ height: `${Math.max(s.revenue ? 2 : 0, (s.revenue / maxDay) * 100)}%` }} />
                  <span className="tip">
                    <b>{gh(s.revenue)}</b> {dayLabel(s.date)} · {s.orders} orders
                  </span>
                  {(d.days === 7 || i % 5 === 0 || i === d.series.length - 1) && <small className="x">{d.days === 7 ? WEEKDAYS[new Date(s.date + "T12:00:00Z").getUTCDay()] : Number(s.date.slice(8))}</small>}
                </div>
              ))}
            </div>
          </section>

          <div className="ins-two">
            <section className="ins-card">
              <header>
                <h2>Busiest hours</h2>
                <small>orders, by time ordered</small>
              </header>
              <div className="ibars" role="list" aria-label="Orders by hour">
                {openHours.map(({ h, n }) => (
                  <div key={h} className="ibar" role="listitem" tabIndex={0} aria-label={`${h}:00: ${n} orders`}>
                    <span className="fill" style={{ height: `${Math.max(n ? 2 : 0, (n / maxHour) * 100)}%` }} />
                    <span className="tip">
                      <b>{n} orders</b> {h}:00–{h + 1}:00
                    </span>
                    {h % 2 === 1 && <small className="x">{h}</small>}
                  </div>
                ))}
              </div>
            </section>

            <section className="ins-card">
              <header>
                <h2>Top sellers</h2>
                <small>by sales</small>
              </header>
              <ul className="ins-top">
                {d.top.map((t) => (
                  <li key={t.name}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {t.imageUrl ? <img src={t.imageUrl} alt="" width={40} height={40} /> : <span className="ph" />}
                    <div className="grow">
                      <div className="row">
                        <b>{t.name}</b>
                        <span>{gh(t.revenue)}</span>
                      </div>
                      <div className="meter">
                        <i style={{ width: `${(t.revenue / maxItem) * 100}%` }} />
                      </div>
                      <small>{t.qty} sold</small>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <div className="ins-two">
            <section className="ins-card">
              <header>
                <h2>How people pay</h2>
                <small>{pct(counter, totalMethods)}% at the counter</small>
              </header>
              <Split rows={Object.entries(d.methods).filter(([, v]) => v > 0).map(([k, v]) => ({ k, label: METHOD[k], value: gh(v), share: pct(v, totalMethods) }))} />
            </section>
            <section className="ins-card">
              <header>
                <h2>Where orders come from</h2>
                <small>{totalChannels} orders</small>
              </header>
              <Split rows={Object.entries(d.channels).filter(([, v]) => v > 0).map(([k, v]) => ({ k, label: CHANNEL[k], value: `${v}`, share: pct(v, totalChannels) }))} />
            </section>
          </div>

          <section className="ins-facts">
            <Fact icon="timer" label="Wait at pickup" value={d.pickupMin !== null ? `${d.pickupMin} min` : "–"} sub="ready → handed over" />
            <Fact icon="repeat" label="Came back" value={`${d.returning.repeat} of ${d.returning.customers}`} sub="customers ordered more than once" />
            <Fact icon="tag" label="Waived" value={gh(d.waived)} sub="discounts and short payments" />
            <Fact icon="people" label="Owed to you" value={gh(d.owed)} sub="credit not yet repaid" />
          </section>
        </>
      )}
    </div>
  );
}

function Kpi({ label, value, change, sub }: { label: string; value: string; change?: number | null; sub?: string }) {
  return (
    <div className="kpi">
      <small>{label}</small>
      <b>{value}</b>
      {change !== undefined && change !== null ? (
        <span className={`chg ${change >= 0 ? "up" : "down"}`}>
          <Icon name={change >= 0 ? "up" : "down"} size={14} stroke={2.6} />
          {Math.abs(change)}% vs previous
        </span>
      ) : (
        sub && <span className="chg">{sub}</span>
      )}
    </div>
  );
}

function Split({ rows }: { rows: { k: string; label: string; value: string; share: number }[] }) {
  return (
    <ul className="ins-split">
      {rows.map((r) => (
        <li key={r.k}>
          <div className="row">
            <span>{r.label}</span>
            <b>
              {r.value} <small>{r.share}%</small>
            </b>
          </div>
          <div className="meter">
            <i style={{ width: `${r.share}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Fact({ icon, label, value, sub }: { icon: string; label: string; value: string; sub: string }) {
  return (
    <div className="fact">
      <span className="ic">
        <Icon name={icon} size={20} />
      </span>
      <div>
        <small>{label}</small>
        <b>{value}</b>
        <span>{sub}</span>
      </div>
    </div>
  );
}
