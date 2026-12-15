"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { PublicBusiness } from "@/lib/types";
import { Icon } from "../Icon";
import { Logo } from "../Logo";

type Page = "menu" | "how" | "paying" | "visit";

const LINKS: { k: Page; href: string; label: string }[] = [
  { k: "menu", href: "/", label: "Menu" },
  { k: "how", href: "/how-it-works", label: "How it works" },
  { k: "paying", href: "/paying", label: "Paying" },
  { k: "visit", href: "/visit", label: "Visit us" },
];

/**
 * The one header for every customer page: logo, page links (a drawer on phones),
 * and whatever actions the page needs on the right (status, track, bag).
 */
export function SiteHeader({
  on,
  children,
  onTour,
  search,
  track,
}: {
  on?: Page;
  children?: React.ReactNode;
  onTour?: () => void;
  /** Search box shown inside the bar (menu page). */
  search?: React.ReactNode;
  /** The customer's live order, listed with the page links. */
  track?: { href: string; label: string };
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <header className={`appbar ${search ? "has-search" : ""}`}>
      <div className="appbar-in">
        <Link href="/" aria-label="Shawarma Girls menu" className="appbar-logo">
          <Logo size={38} />
        </Link>
        {search && <div className="appsearch">{search}</div>}
        <nav className="appnav" aria-label="Pages">
          {track && (
            <Link href={track.href} className="tracklink">
              <i /> {track.label}
            </Link>
          )}
          {LINKS.map((l) => (
            <Link key={l.k} href={l.href} className={on === l.k ? "on" : ""} aria-current={on === l.k ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
        </nav>
        {!search && <span className="spacer" />}
        {children ?? (
          <Link href="/" className="btn btn-sm">
            Order now
          </Link>
        )}
        <button className="iconbtn sm burger" onClick={() => setOpen(true)} aria-label={track ? `Open menu – ${track.label}` : "Open menu"} aria-expanded={open}>
          <Icon name="burger" size={20} />
          {track && <span className="live-dot" />}
        </button>
      </div>
      {search && <div className="appsearch-row">{search}</div>}

      {open && (
        <>
          <div className="scrim drawer-scrim" onClick={() => setOpen(false)} />
          <aside className="drawer" aria-label="Pages">
            <div className="drawer-head">
              <Logo size={36} />
              <button className="iconbtn sm" onClick={() => setOpen(false)} aria-label="Close menu">
                <Icon name="close" size={20} />
              </button>
            </div>
            <nav>
              {track && (
                <Link href={track.href} className="drawer-track" onClick={() => setOpen(false)}>
                  <span className="dt-ic">
                    <Icon name="timer" size={20} />
                  </span>
                  <span className="grow">
                    <b>{track.label}</b>
                    <small>See if it's ready</small>
                  </span>
                  <Icon name="next" size={18} />
                </Link>
              )}
              {LINKS.map((l) => (
                <Link key={l.k} href={l.href} className={on === l.k ? "on" : ""} onClick={() => setOpen(false)}>
                  {l.label}
                  <Icon name="next" size={18} />
                </Link>
              ))}
            </nav>
            {onTour && (
              <button
                className="btn btn-light btn-block"
                onClick={() => {
                  setOpen(false);
                  onTour();
                }}
              >
                <Icon name="help" size={18} /> Show me how to order
              </button>
            )}
            <Link href="/v/login" className="drawer-staff" onClick={() => setOpen(false)}>
              Staff login
            </Link>
          </aside>
        </>
      )}
    </header>
  );
}

/** Standard site footer: brand, page links, the stand's details, legal line. */
export function SiteFooter({ b }: { b: PublicBusiness }) {
  return (
    <footer className="foot">
      <div className="foot-in">
        <div className="foot-brand">
          <Logo size={44} dark />
          <p>{b.tagline || "Hot shawarma, ordered ahead. Skip the queue."}</p>
          <div className="foot-merchant">
            <small>MoMo merchant ID</small>
            <b>{b.momoMerchantId}</b>
            <span>Check it matches the sign at the stand before you pay.</span>
          </div>
        </div>
        <div className="foot-col">
          <h4>Order</h4>
          <Link href="/">Menu</Link>
          <Link href="/?cart=1">Your order</Link>
          <Link href="/how-it-works">How it works</Link>
        </div>
        <div className="foot-col">
          <h4>Help</h4>
          <Link href="/paying">Paying &amp; refunds</Link>
          <Link href="/visit">Find the stand</Link>
          <a href={`tel:${b.phone}`}>Call {b.phone}</a>
        </div>
        <div className="foot-col">
          <h4>Opening hours</h4>
          <span>{b.hours}</span>
          <span>{b.location}</span>
          <span className={`foot-open ${b.isOpen ? "" : "off"}`}>
            <i /> {b.isOpen ? "Open now" : "Closed now"}
          </span>
        </div>
      </div>
      <div className="foot-bottom">
        <span>© {new Date().getFullYear()} {b.name}</span>
        <span className="grow" />
        <Link href="/v/login">Staff login</Link>
      </div>
    </footer>
  );
}
