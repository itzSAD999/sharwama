"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { Logo } from "@/components/Logo";
import { useToast } from "@/components/Toast";

/** The stand's ordering QR: download, print as a poster, or share the link. */
export function QrClient({ slug, name, merchantId, siteUrl }: { slug: string; name: string; merchantId: string; siteUrl: string }) {
  const toast = useToast();
  const [url, setUrl] = useState("");
  const [svg, setSvg] = useState("");

  useEffect(() => {
    const u = `${(siteUrl || location.origin).replace(/\/$/, "")}/s/${slug}`;
    setUrl(u);
    QRCode.toString(u, { type: "svg", margin: 0, errorCorrectionLevel: "M" }).then(setSvg);
  }, [slug, siteUrl]);

  async function download() {
    const data = await QRCode.toDataURL(url, { width: 1200, margin: 2, errorCorrectionLevel: "M" });
    const a = document.createElement("a");
    a.href = data;
    a.download = `${slug}-order-qr.png`;
    a.click();
  }

  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: name, text: `Order from ${name}`, url });
      else {
        await navigator.clipboard.writeText(url);
        toast({ text: "Link copied", tone: "ok" });
      }
    } catch {
      /* closed the share sheet */
    }
  }

  const local = /localhost|127\.0\.0\.1|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|10\./.test(url);

  return (
    <div className="qrpage">
      <section className="poster" aria-label="QR poster">
        <Logo size={44} />
        <h2>Scan to order</h2>
        <p>Skip the queue. Pay cash, MoMo or online.</p>
        <div className="poster-qr" dangerouslySetInnerHTML={{ __html: svg }} aria-label="Ordering QR code" />
        <p className="poster-mid">
          MoMo merchant ID <b>{merchantId}</b>
        </p>
        <p className="poster-url">{url.replace(/^https?:\/\//, "")}</p>
      </section>

      <div className="qr-actions">
        <button className="btn btn-lime btn-lg" onClick={() => window.print()}>
          Print poster
        </button>
        <button className="btn btn-light btn-lg" onClick={download} disabled={!url}>
          Download QR
        </button>
        <button className="btn btn-light btn-lg" onClick={share} disabled={!url}>
          <Icon name="share" size={18} /> Share link
        </button>
      </div>
      {local && (
        <p className="note-box" style={{ marginTop: 16 }}>
          This QR points to a test address that only works on this Wi-Fi. Once the app is online, set NEXT_PUBLIC_SITE_URL and print it again.
        </p>
      )}
      <p className="muted small" style={{ marginTop: 12 }}>
        Laminate it and check it each morning: if someone sticks their own QR over it, customers would pay the wrong person.
      </p>
    </div>
  );
}
