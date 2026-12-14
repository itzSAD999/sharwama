import { VShell } from "@/components/vendor/VShell";
import { requireMe } from "@/lib/vendorPage";
import { ScanClient } from "./ScanClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Scan · Sharwa Girls" };

export default async function ScanPage() {
  const { me } = await requireMe();
  return (
    <VShell me={me} on="scan" title="Scan & hand over" sub="Check every pickup before food leaves the stand.">
      <ScanClient />
    </VShell>
  );
}
