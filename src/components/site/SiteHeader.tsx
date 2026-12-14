import Link from "next/link";
import { Logo } from "../Logo";

export function SiteHeader({ on }: { on?: "how" | "paying" | "visit" }) {
  return (
    <header className="appbar">
      <div className="appbar-in">
        <Link href="/" aria-label="Sharwa Girls menu">
          <Logo size={38} />
        </Link>
        <span className="spacer" />
        <nav aria-label="Pages">
          <Link href="/how-it-works" className={on === "how" ? "on" : ""}>
            How it works
          </Link>
          <Link href="/paying" className={on === "paying" ? "on" : ""}>
            Paying
          </Link>
          <Link href="/visit" className={on === "visit" ? "on" : ""}>
            Visit us
          </Link>
        </nav>
        <Link href="/" className="btn btn-sm">
          Menu
        </Link>
      </div>
    </header>
  );
}

export function SiteFooter({ name, merchantId }: { name: string; merchantId: string }) {
  return (
    <footer className="site-foot">
      <div>
        <b style={{ color: "var(--ink)" }}>{name}</b> · MoMo merchant ID <b style={{ color: "var(--ink)" }}>{merchantId}</b>
      </div>
      <nav>
        <Link href="/">Menu</Link>
        <Link href="/how-it-works">How it works</Link>
        <Link href="/paying">Paying</Link>
        <Link href="/visit">Visit us</Link>
        <Link href="/v/login">Staff</Link>
      </nav>
    </footer>
  );
}
