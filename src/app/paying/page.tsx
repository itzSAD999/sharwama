import Link from "next/link";
import { notFound } from "next/navigation";
import { CashMark, NetLogos } from "@/components/NetLogos";
import { SiteFooter, SiteHeader } from "@/components/site/SiteHeader";
import { cedis } from "@/lib/money";
import { getMenu } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Paying · Sharwa Girls" };

export default function PayingPage() {
  const menu = getMenu(process.env.DEFAULT_STAND ?? "demo");
  if (!menu) notFound();
  const b = menu.business;
  return (
    <>
      <SiteHeader on="paying" />
      <main className="page">
        <section className="page-hero">
          <h1 className="display">
            Pay <em>your</em> way.
          </h1>
          <p className="lede">Cash or MoMo at the counter is always free. We only start cooking once you've paid, so nothing goes to waste.</p>
        </section>

        <div className="pay-grid">
          <article className="pay-card t-mint">
            <CashMark size={40} />
            <span className="tagx">Free</span>
            <h2>Cash at the counter</h2>
            <ol>
              <li>Order on your phone and get a code like A042.</li>
              <li>Say your code at the counter and hand over the cash.</li>
              <li>Watch your receipt turn to “Being prepared”.</li>
            </ol>
          </article>

          <article className="pay-card t-butter">
            <NetLogos size={34} />
            <span className="tagx">Free</span>
            <h2>MoMo at the counter</h2>
            <p>Send the exact amount to our merchant ID:</p>
            <p className="merchant">{b.momoMerchantId}</p>
            <ol>
              <li>Enter the number you'll pay from at checkout.</li>
              <li>Use your pickup code as the reference.</li>
              <li>She checks her own MoMo SMS, then starts cooking.</li>
            </ol>
          </article>

          <article className="pay-card t-dark">
            <NetLogos size={34} />
            <span className="tagx">{b.onlinePaymentsEnabled ? `+${cedis(b.onlineFeePesewas)} per order` : "Coming soon"}</span>
            <h2>Pay now, online</h2>
            <p>Approve a MoMo prompt on your phone and we start cooking straight away. Order from your hall and walk up when it's ready.</p>
            <p>The {cedis(b.onlineFeePesewas)} charge is once per order, not per item.</p>
          </article>
        </div>

        <h2 className="h1" style={{ margin: "48px 0 16px" }}>
          Questions
        </h2>
        <div className="faq">
          <details>
            <summary>How do I know I'm paying the right stand?</summary>
            <p>
              Check the name <b>{b.momoAccountName}</b> and merchant ID <b>{b.momoMerchantId}</b>. They're on your receipt and on the printed sign at the stand.
            </p>
          </details>
          <details>
            <summary>I sent the MoMo but my order still says “Awaiting payment”.</summary>
            <p>She confirms from her own MoMo SMS, never from a screenshot. Show her your transaction ID at the counter and she'll match it.</p>
          </details>
          <details>
            <summary>What if I sent the wrong amount?</summary>
            <p>Tell her at the counter. She'll record what arrived and you can top up the difference in cash.</p>
          </details>
          <details>
            <summary>Can I get a refund?</summary>
            <p>Yes. If we cancel your paid order, we record a refund and pay you back by the same method.</p>
          </details>
          <details>
            <summary>What happens if I don't pay?</summary>
            <p>Unpaid counter orders are released after 10 minutes. Nothing is charged and nothing is cooked.</p>
          </details>
        </div>

        <div style={{ marginTop: 32 }}>
          <Link href="/" className="btn btn-lg">
            Go to the menu
          </Link>
        </div>
        <SiteFooter name={b.name} merchantId={b.momoMerchantId} />
      </main>
    </>
  );
}
