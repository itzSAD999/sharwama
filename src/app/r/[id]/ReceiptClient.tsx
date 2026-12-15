"use client";

import Link from "next/link";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { Logo } from "@/components/Logo";
import { NetLogos } from "@/components/NetLogos";
import { METHOD_WORD } from "@/components/Status";
import { dateDMY, timeHM } from "@/lib/client";
import { cedis } from "@/lib/money";
import type { ReceiptView } from "@/lib/types";

const STEPS = ["Ordered", "Paid", "Cooking", "Ready"];

function headline(r: ReceiptView): { title: string; sub: string; tint: string } {
  switch (r.status) {
    case "awaiting_payment":
      return { title: "Awaiting payment", sub: "Pay at the counter and we'll start cooking.", tint: "t-butter" };
    case "queued":
      return { title: "Paid – we're on it", sub: "You're in the queue.", tint: "t-sky" };
    case "preparing":
      return { title: "Being prepared", sub: "Your food is on the grill.", tint: "t-peach" };
    case "ready":
      return { title: "Ready – show this QR", sub: "Come to the counter and show the QR below.", tint: "t-lime" };
    case "collected":
      return { title: `Collected at ${timeHM(r.collectedAt)}`, sub: "Enjoy your meal!", tint: "t-mint" };
    case "cancelled":
      return { title: "Cancelled", sub: "This order was cancelled. Ask at the stand if you paid.", tint: "t-peach" };
    case "expired":
      return { title: "Expired", sub: "Not paid within 10 minutes. Order again any time.", tint: "t-lavender" };
  }
}

export function ReceiptClient({ initial, token }: { initial: ReceiptView; token: string }) {
  const [r, setR] = useState(initial);
  const [qr, setQr] = useState("");
  const [now, setNow] = useState<number | null>(null);
  const [link, setLink] = useState("");
  const [sending, setSending] = useState(false);

  async function saySent() {
    setSending(true);
    try {
      const res = await fetch(`/api/receipt/${r.id}/sent`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ t: token }) });
      if (res.ok) setR(await res.json());
    } finally {
      setSending(false);
    }
  }

  useEffect(() => {
    const url = `${location.origin}/r/${r.id}?t=${token}`;
    setLink(url);
    QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M" }).then(setQr);
  }, [r.id, token]);

  // Live status: poll every 4 s while the order is still moving.
  useEffect(() => {
    if (["collected", "cancelled", "expired"].includes(r.status)) return;
    const t = setInterval(async () => {
      try {
        const res = await fetch(`/api/receipt/${r.id}?t=${encodeURIComponent(token)}`, { cache: "no-store" });
        if (res.ok) {
          const next = (await res.json()) as ReceiptView;
          if (next.status !== r.status && next.status === "ready") navigator.vibrate?.([120, 60, 120]);
          setR(next);
        }
      } catch {}
    }, 4000);
    return () => clearInterval(t);
  }, [r.id, r.status, token]);

  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const h = headline(r);
  const stepIdx = r.status === "awaiting_payment" ? 0 : r.status === "queued" ? 1 : r.status === "preparing" ? 2 : r.status === "ready" || r.status === "collected" ? 3 : 0;
  const left = r.expiresAt && now ? Math.max(0, Date.parse(r.expiresAt) - now) : null;
  const b = r.business;
  const wa = `https://wa.me/?text=${encodeURIComponent(`My ${b.name} order ${r.dayCode}: ${link}`)}`;
  const closed = ["cancelled", "expired"].includes(r.status);
  const qrCard = () => (
    <section className={`qrcard ${r.status === "ready" ? "ready" : "compact"}`}>
      <b className="h2">{r.status === "ready" ? "Show this at the counter" : "Your receipt QR"}</b>
      <div className="qr" dangerouslySetInnerHTML={{ __html: qr }} aria-label="Receipt QR code" />
      <p className="small muted">{r.status === "ready" ? "She scans it and hands over your food." : "Screenshot this page. The QR works once, at pickup."}</p>
    </section>
  );

  return (
    <>
      <header className="appbar">
        <div className="appbar-in">
          <Link href="/" aria-label="Back to the menu">
            <Logo size={38} sub={`Merchant ID ${b.momoMerchantId}`} />
          </Link>
          <span className="spacer" />
          <a className="iconbtn sm" href={wa} target="_blank" rel="noreferrer" aria-label="Share to WhatsApp">
            <Icon name="share" size={18} />
          </a>
        </div>
      </header>

      <main className="rc">
        <div className="rc-grid">
          <div className="stack">
            <section className={`rc-code ${h.tint}`}>
              <p className="lbl">Your pickup code</p>
              <p className="code">{r.dayCode}</p>
              <p className="st">{h.title}</p>
              <p className="st-sub">
                {h.sub}
                {r.pickupAt && !closed ? ` Pickup ${timeHM(r.pickupAt)}.` : ""}
              </p>
              {r.status === "collected" && <span className="stamp">Collected {timeHM(r.collectedAt)}</span>}
            </section>

            {!closed && (
              <section className="tracker" aria-label="Order progress">
                <div className="track">
                  <span className="fill" style={{ width: `${(stepIdx / 3) * 75}%` }} />
                  {STEPS.map((s, i) => (
                    <div key={s} className={`tstep ${i <= stepIdx ? "done" : ""} ${i === stepIdx ? "now" : ""}`}>
                      <i>{i < stepIdx || r.status === "collected" ? <Icon name="check" size={16} stroke={3} /> : i + 1}</i>
                      {s}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {r.status === "awaiting_payment" && (
              <section className={`paybox ${r.momoPayerMasked ? "t-lavender" : "t-peach"}`}>
                <b className="h2">How to pay</b>
                {r.momoPayerMasked ? (
                  <>
                    <p>
                      Send <b>{cedis(r.totalPesewas)}</b> by MoMo from <b>{r.momoPayerMasked}</b> to merchant ID:
                    </p>
                    <p className="merchant">{b.momoMerchantId}</p>
                    <p className="small">
                      Use <b>{r.dayCode}</b> as the reference. {b.momoAccountName && <>Name shows as <b>{b.momoAccountName}</b>.</>}
                    </p>
                    <NetLogos size={26} />
                    {r.paymentStatus === "pending" ? (
                      <p className="sent-note">Thanks – the stand is checking for your payment. Your order starts as soon as it arrives.</p>
                    ) : (
                      <button className="btn btn-block" style={{ marginTop: 12 }} onClick={saySent} disabled={sending}>
                        {sending ? <span className="spin" /> : "I've sent the MoMo"}
                      </button>
                    )}
                  </>
                ) : (
                  <p>
                    Pay <b>{cedis(r.totalPesewas)}</b> in cash at the counter and say your code <b>{r.dayCode}</b>. Or MoMo merchant ID <b>{b.momoMerchantId}</b> with {r.dayCode} as the reference.
                  </p>
                )}
                {left !== null && (
                  <p className="small" style={{ fontWeight: 700 }}>
                    {left > 0 ? `Held for ${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, "0")} – then it's released.` : "Time's up – this order is being released."}
                  </p>
                )}
              </section>
            )}

            {r.status === "ready" && qrCard()}

            <details className="rc-more">
              <summary>
                <span className="grow">
                  <b>Order details</b>
                  <small>
                    {r.items.reduce((t, i) => t + i.qty, 0)} {r.items.reduce((t, i) => t + i.qty, 0) === 1 ? "item" : "items"} · {cedis(r.totalPesewas)} · {r.paymentStatus === "paid" ? `Paid ${r.paymentMethod ? METHOD_WORD[r.paymentMethod].toLowerCase() : ""}` : r.paymentStatus === "refunded" ? "Refunded" : r.paymentStatus === "pending" ? "Payment being checked" : "Not paid yet"}
                  </small>
                </span>
                <Icon name="down" size={20} className="chev" />
              </summary>
              <div className="rc-more-body">
                {r.items.map((i) => (
                  <div className="ritem" key={i.id}>
                    <div>
                      <b>
                        {i.qty}× {i.itemName}
                      </b>
                      <div className="sub">{[i.variantLabel, ...i.modifiers.map((m) => m.label)].filter(Boolean).join(" · ")}</div>
                      {i.note && <div className="sub">“{i.note}”</div>}
                    </div>
                    <b>{cedis(i.unitPricePesewas * i.qty)}</b>
                  </div>
                ))}
                {r.onlineFeePesewas > 0 && (
                  <div className="sumrow">
                    <span>Online charge</span>
                    <span>+{cedis(r.onlineFeePesewas)}</span>
                  </div>
                )}
                <div className="totalrow">
                  <span>Total</span>
                  <span className="amt">{cedis(r.totalPesewas)}</span>
                </div>
                <div className="rc-kvs">
                  <div className="kv">
                    <span>Payment</span>
                    <span>
                      {r.paymentMethod ? METHOD_WORD[r.paymentMethod] : r.momoPayerMasked ? "MoMo at the counter" : "At the counter"}
                      {r.paidAt ? ` · ${timeHM(r.paidAt)}` : ""}
                    </span>
                  </div>
                  {r.momoTxnLast4 && (
                    <div className="kv">
                      <span>MoMo transaction</span>
                      <span>••••{r.momoTxnLast4}</span>
                    </div>
                  )}
                  <div className="kv">
                    <span>Reference</span>
                    <span className="num">{r.reference}</span>
                  </div>
                  <div className="kv">
                    <span>Ordered</span>
                    <span>
                      {dateDMY(r.createdAt)}, {timeHM(r.createdAt)}
                    </span>
                  </div>
                  {r.pickupAt && (
                    <div className="kv">
                      <span>Pickup</span>
                      <span>{timeHM(r.pickupAt)}</span>
                    </div>
                  )}
                  {(r.customerName || r.pickupNote) && (
                    <div className="kv">
                      <span>For</span>
                      <span>{[r.customerName, r.pickupNote].filter(Boolean).join(" · ")}</span>
                    </div>
                  )}
                </div>
              </div>
            </details>
          </div>

          <div className="rc-side stack">
            {r.status !== "ready" && !closed && qrCard()}
            <div className="rc-links">
              <Link href="/">
                <Icon name="repeat" size={18} /> Order again
              </Link>
              <a href={wa} target="_blank" rel="noreferrer">
                <Icon name="share" size={18} /> Share
              </a>
              {b.phone && (
                <a href={`tel:${b.phone}`}>
                  <Icon name="phone" size={18} /> Call the stand
                </a>
              )}
            </div>
            <p className="small muted" style={{ textAlign: "center" }}>
              Problem with your order? Show this receipt at the stand.
            </p>
          </div>
        </div>
      </main>
    </>
  );
}
