import Link from "next/link";
import { notFound } from "next/navigation";
import { LogoMark } from "@/components/Logo";
import { SiteFooter, SiteHeader } from "@/components/site/SiteHeader";
import { waNumber } from "@/lib/phone";
import { getMenu } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Visit us · Sharwa Girls" };

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export default function VisitPage() {
  const menu = getMenu(process.env.DEFAULT_STAND ?? "demo");
  if (!menu) notFound();
  const b = menu.business;
  const today = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "Africa/Accra" }).format(new Date());
  const tel = b.phone.replace(/\s/g, "");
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
          <div className="mapcard">
            <StandMap />
          </div>
          <div className="stack">
            <section className="vcard t-butter">
              <h2>Opening hours</h2>
              <div className="hours">
                {DAYS.map((d) => (
                  <div key={d} className={d === today ? "today" : ""}>
                    <span>
                      {d}
                      {d === today ? " · today" : ""}
                    </span>
                    <span>{d === "Sunday" ? "Closed" : "11:00 – 23:00"}</span>
                  </div>
                ))}
              </div>
              <p className="small" style={{ marginTop: 8 }}>
                Right now: <b>{b.isOpen ? (b.qrOrdersPaused ? "open, very busy" : "open") : "closed"}</b>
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
        <SiteFooter name={b.name} merchantId={b.momoMerchantId} />
      </main>
    </>
  );
}

/** Illustrated map of the stand's spot: main gate, road, bus stop. */
function StandMap() {
  return (
    <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-label="Map: opposite the main gate, by the bus stop">
      <rect width="400" height="300" fill="#d2f0dc" />
      <path d="M0 170 H400" stroke="#fff" strokeWidth="46" />
      <path d="M0 170 H400" stroke="#e4dfd5" strokeWidth="2" strokeDasharray="14 12" />
      <path d="M250 0 V300" stroke="#fff" strokeWidth="30" />
      <rect x="30" y="40" width="120" height="80" rx="14" fill="#bfe4cb" />
      <rect x="290" y="36" width="90" height="90" rx="14" fill="#bfe4cb" />
      <rect x="30" y="216" width="160" height="66" rx="14" fill="#bfe4cb" />
      <g transform="translate(60 120)">
        <rect x="0" y="0" width="70" height="20" rx="4" fill="#141414" />
        <text x="35" y="14" textAnchor="middle" fontFamily="Arial" fontSize="10" fontWeight="700" fill="#fff">
          MAIN GATE
        </text>
      </g>
      <g transform="translate(280 196)">
        <rect width="70" height="22" rx="6" fill="#ffe08a" />
        <text x="35" y="15" textAnchor="middle" fontFamily="Arial" fontSize="10" fontWeight="700" fill="#141414">
          BUS STOP
        </text>
      </g>
      <g transform="translate(176 178)">
        <circle r="34" fill="#c6f432" opacity=".35" />
        <circle r="22" fill="#c6f432" opacity=".6" />
      </g>
      <foreignObject x="156" y="158" width="40" height="40">
        <div style={{ width: 40, height: 40 }}>
          <LogoMark size={40} />
        </div>
      </foreignObject>
      <g transform="translate(118 216)">
        <rect width="116" height="26" rx="13" fill="#141414" />
        <text x="58" y="17" textAnchor="middle" fontFamily="Arial" fontSize="11" fontWeight="700" fill="#c6f432">
          Sharwa Girls is here
        </text>
      </g>
    </svg>
  );
}
