import Link from "next/link";
import { notFound } from "next/navigation";
import { LogoMark } from "@/components/Logo";
import { SiteFooter, SiteHeader } from "@/components/site/SiteHeader";
import { waNumber } from "@/lib/phone";
import { getMenu, syncIn } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Visit us · Shawarma Girls" };


export default async function VisitPage() {
  await syncIn();
  const menu = getMenu(process.env.DEFAULT_STAND ?? "demo");
  if (!menu) notFound();
  const b = menu.business;
  const tel = b.phone.replace(/\s/g, "");
  // Placeholder pin until the stand's real spot is set: STAND_MAP_QUERY="lat,lng" or a place name.
  const place = process.env.STAND_MAP_QUERY ?? "Accra, Ghana";
  const mapSrc = `https://www.google.com/maps?q=${encodeURIComponent(place)}&z=16&output=embed`;
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`;
  return (
    <>
      <SiteHeader on="visit" />
      <main className="page">
        <section className="page-hero">
          <h1 className="display">
            Come <em>say hi</em>.
          </h1>
          <p className="lede">{b.location}. Order on your phone on the way and your food is ready when you arrive.</p>
        </section>

        <div className="visit-grid">
          <div className="mapcard gmap">
            <iframe src={mapSrc} title={`Map to ${b.name}`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
            <div className="gmap-card">
              <LogoMark size={40} />
              <span className="grow">
                <b>{b.name}</b>
                <small>{b.location}</small>
              </span>
              <a className="btn btn-sm" href={directions} target="_blank" rel="noreferrer">
                Directions
              </a>
            </div>
          </div>
          <div className="stack">
            <section className="vcard t-butter">
              <h2>Opening hours</h2>
              <p className="hours-now">
                <span className={`dot ${b.isOpen ? "on" : ""}`} />
                {b.isOpen ? (b.qrOrdersPaused ? "Open now · very busy" : "Open now") : "Closed now"}
              </p>
              <p className="hours-line">
                <b>Mon – Sat</b> 11:00 – 23:00
              </p>
              <p className="hours-line muted">
                <b>Sunday</b> closed
              </p>
            </section>
            <section className="vcard t-dark">
              <h2>Call or WhatsApp</h2>
              <p className="big">{b.phone}</p>
              <div className="row" style={{ marginTop: 8, flexWrap: "wrap" }}>
                <a className="btn btn-lime btn-sm" href={`tel:${tel}`}>
                  Call
                </a>
                <a className="btn btn-ghost btn-sm" href={`https://wa.me/${waNumber(b.phone)}`} target="_blank" rel="noreferrer">
                  WhatsApp
                </a>
              </div>
            </section>
            <section className="vcard t-lavender">
              <h2>Paying by MoMo?</h2>
              <p className="big">Merchant ID {b.momoMerchantId}</p>
              <p className="small">Account name: {b.momoAccountName}</p>
            </section>
          </div>
        </div>

        <div style={{ marginTop: 32 }}>
          <Link href="/" className="btn btn-lg">
            Order ahead
          </Link>
        </div>
        <SiteFooter b={b} />
      </main>
    </>
  );
}
