"use client";

import Link from "next/link";
import { Icon } from "../Icon";
import { Logo } from "../Logo";
import { ToastProvider } from "../Toast";

export type VTab = "home" | "queue" | "new" | "scan" | "menu" | "today" | "customers";

export interface Me {
  name: string;
  role: "owner" | "staff";
  businessName: string;
}

const MAIN: { k: VTab; href: string; icon: string; short: string; long: string }[] = [
  { k: "home", href: "/v", icon: "home", short: "Home", long: "Dashboard" },
  { k: "queue", href: "/v/queue", icon: "queue", short: "Queue", long: "Live queue" },
  { k: "new", href: "/v/new", icon: "plus", short: "Record", long: "Record order" },
  { k: "scan", href: "/v/scan", icon: "scan", short: "Scan", long: "Scan & hand over" },
];
const MORE: { k: VTab; href: string; icon: string; long: string }[] = [
  { k: "menu", href: "/v/menu", icon: "menu", long: "Menu & stock" },
  { k: "today", href: "/v/today", icon: "chart", long: "Today & close day" },
  { k: "customers", href: "/v/customers", icon: "people", long: "Customers on credit" },
];

/** Staff app frame: side rail on desktop, bottom tabs on phones. */
export function VShell({ me, on, title, sub, back, actions, children }: { me: Me; on: VTab; title?: string; sub?: string; back?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  const moreOn = MORE.some((m) => m.k === on);
  return (
    <ToastProvider>
      <div className="vs">
        <nav className="vnav" aria-label="Staff">
          <div className="brand">
            <Logo dark size={36} sub={me.businessName === "Sharwa Girls" ? "Staff" : me.businessName} />
          </div>
          {MAIN.map((t) => (
            <Link key={t.k} href={t.href} className={`${on === t.k ? "on" : ""} ${t.k === "new" ? "add" : ""}`}>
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
            <Icon name="menu" />
            <span className="lbl-short">More</span>
          </Link>
          <div className="sep" />
          {MORE.map((t) => (
            <Link key={t.k} href={t.href} className={`desk ${on === t.k ? "on" : ""}`}>
              <Icon name={t.icon} />
              <span className="lbl-long">{t.long}</span>
            </Link>
          ))}
          <div className="bottom">
            <form action="/api/vendor/logout" method="post">
              <button className="desk-out">
                <Icon name="logout" /> Sign out · {me.name}
              </button>
            </form>
          </div>
        </nav>
        <main className="vs-main">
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
