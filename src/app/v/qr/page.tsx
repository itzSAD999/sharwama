import { VShell } from "@/components/vendor/VShell";
import { getBusiness } from "@/lib/store";
import { requireMe } from "@/lib/vendorPage";
import { QrClient } from "./QrClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your QR code · Shawarma Girls" };

export default async function QrPage() {
  const { me, businessId } = await requireMe();
  const b = getBusiness(businessId)!;
  return (
    <VShell me={me} on="qr" title="Your QR code" back="/v">
      <QrClient slug={b.slug} name={b.name} merchantId={b.momoMerchantId} siteUrl={process.env.NEXT_PUBLIC_SITE_URL ?? ""} />
    </VShell>
  );
}
