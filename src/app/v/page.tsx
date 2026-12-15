import { VShell } from "@/components/vendor/VShell";
import { getAdminMenu, getOutcomes, getToday } from "@/lib/store";
import { requireMe } from "@/lib/vendorPage";
import { DashboardClient } from "./DashboardClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard · Shawarma Girls" };

export default async function VendorHome() {
  const { me, businessId } = await requireMe();
  const menu = getAdminMenu(businessId);
  return (
    <VShell me={me} on="home">
      <DashboardClient me={me} initial={getToday(businessId)} soldOut={menu.items.filter((i) => !i.isAvailable).length} items={menu.items.length} tip={me.role === "owner" ? (getOutcomes(businessId).outcomes[0] ?? null) : null} />
    </VShell>
  );
}
