"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "../Icon";
import { Logo } from "../Logo";
import { ToastProvider } from "../Toast";
import { OfflineSync } from "./OfflineSync";

export type VTab = "home" | "queue" | "new" | "scan" | "menu" | "today" | "insights" | "customers" | "qr";

export interface Me {
  name: string;
  role: "owner" | "staff";
  businessName: string;
}

const MAIN: { k: VTab; href: string; icon: string; short: string; long: string }[] = [
  { k: "home", href: "/v", icon: "home", short: "Home", long: "Dashboard" },
  { k: "queue", href: "/v/queue", icon: "queue", short: "Orders", long: "Orders" },
  { k: "new", href: "/v/new", icon: "plus", short: "Record", long: "Record order" },
  { k: "scan", href: "/v/scan", icon: "scan", short: "Hand over", long: "Hand over" },
];
const MORE: { k: VTab; href: string; icon: string; long: string; owner?: boolean }[] = [
  { k: "menu", href: "/v/menu", icon: "menu", long: "Menu & sold out" },
  { k: "today", href: "/v/today", icon: "chart", long: "Today & close" },
  { k: "insights", href: "/v/insights", icon: "trend", long: "Insights", owner: true },
  { k: "customers", href: "/v/customers", icon: "people", long: "Credit" },
  { k: "qr", href: "/v/qr", icon: "qr", long: "Your QR code" },
];

/** Staff app frame: side rail on desktop, bottom tabs on phones. */
export function VShell({ me, on, title, sub, back, actions, children }: { me: Me; on: VTab; title?: string; sub?: string; back?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  const moreOn = MORE.some((m) => m.k === on);
  // Desktop rail can collapse to icons; remembered on this device.
  const [mini, setMini] = useState(false);
  useEffect(() => setMini(localStorage.getItem("sv_rail_mini") === "1"), []);
  const toggle = () => {
    localStorage.setItem("sv_rail_mini", mini ? "0" : "1");
    setMini(!mini);
  };
  return (
    <ToastProvider>
      <div className={`vs ${mini ? "mini" : ""}`}>
        <nav className="vnav" aria-label="Staff">
          <div className="brand">
            <Logo dark size={36} sub={me.businessName === "Shawarma Girls" ? "Staff" : me.businessName} />
            <button className="rail-toggle" onClick={toggle} aria-label={mini ? "Expand sidebar" : "Collapse sidebar"} title={mini ? "Expand" : "Collapse"}>
              <Icon name={mini ? "next" : "back"} size={18} />
            </button>
          </div>
          {MAIN.map((t) => (
            <Link key={t.k} href={t.href} title={t.long} className={`${on === t.k ? "on" : ""} ${t.k === "new" ? "add" : ""}`}>
              {t.k === "new" ? (
                <span className="circle">
                  <Icon name="plus" size={22} stroke={2.6} />
                </span>
              ) : (
                <Icon name={t.icon} />
              )}
              <span className="lbl-short">{t.short}</span>
              <span className="lbl-long">{t.long}</span>
            </Link>
          ))}
          <Link href="/v#manage" className={`more-tab ${moreOn ? "on" : ""}`} style={{}}>
            <Icon name="burger" />
            <span className="lbl-short">More</span>
          </Link>
          <div className="sep" />
          {MORE.filter((t) => !t.owner || me.role === "owner").map((t) => (
            <Link key={t.k} href={t.href} title={t.long} className={`desk ${on === t.k ? "on" : ""}`}>
              <Icon name={t.icon} />
              <span className="lbl-long">{t.long}</span>
            </Link>
          ))}
          <div className="bottom">
            <form action="/api/vendor/logout" method="post">
              <button className="desk-out" title="Sign out">
                <Icon name="logout" /> <span className="lbl-long">Sign out · {me.name}</span>
              </button>
            </form>
          </div>
        </nav>
        <main className="vs-main">
          <OfflineSync />
          {(title || back) && (
            <header className="vs-top">
              {back && (
                <Link href={back} className="iconbtn" aria-label="Back">
                  <Icon name="back" />
                </Link>
              )}
              <div className="t">
                {title && <h1>{title}</h1>}
                {sub && <p>{sub}</p>}
              </div>
              {actions}
            </header>
          )}
          {children}
        </main>
      </div>
    </ToastProvider>
  );
}
