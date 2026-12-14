import { VShell } from "@/components/vendor/VShell";
import { getAdminMenu, getBusiness } from "@/lib/store";
import { requireMe } from "@/lib/vendorPage";
import { MenuAdminClient } from "./MenuAdminClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Menu & stock · Sharwa Girls" };

export default async function MenuAdminPage() {
  const { me, businessId } = await requireMe();
  const b = getBusiness(businessId)!;
  return (
    <VShell me={me} on="menu" title="Menu & stock" sub="Sold out? Flip the switch and it's greyed out on the menu at once." back="/v">
      <MenuAdminClient initial={getAdminMenu(businessId)} business={{ isOpen: b.isOpen, qrOrdersPaused: b.qrOrdersPaused }} owner={me.role === "owner"} />
    </VShell>
  );
}
