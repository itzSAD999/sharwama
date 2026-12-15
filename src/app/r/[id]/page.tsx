import { getReceipt, syncIn } from "@/lib/store";
import { ReceiptClient } from "./ReceiptClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your receipt", robots: { index: false } };

export default async function ReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { id } = await params;
  const { t = "" } = await searchParams;
  await syncIn();
  const r = getReceipt(id, t);
  if (!r) {
    return (
      <main className="page">
        <div className="rc-code t-peach" style={{ marginTop: 40 }}>
          <p className="h1">Receipt not found</p>
          <p style={{ marginTop: 8 }}>Check the link, or ask at the counter with your code.</p>
          <a className="btn" style={{ marginTop: 16 }} href="/">
            Back to the menu
          </a>
        </div>
      </main>
    );
  }
  return <ReceiptClient initial={r} token={t} />;
}
