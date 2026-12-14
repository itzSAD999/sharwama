import { VShell } from "@/components/vendor/VShell";
import { requireMe } from "@/lib/vendorPage";
import { ScanClient } from "./ScanClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Scan · Shawarma Girls" };

export default async function ScanPage() {
  const { me } = await requireMe();
  return (
    <VShell me={me} on="scan" title="Hand over">
      <ScanClient />
    </VShell>
  );
}
