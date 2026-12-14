import { VShell } from "@/components/vendor/VShell";
import { getAdminMenu } from "@/lib/store";
import { requireMe } from "@/lib/vendorPage";
import { QuickAddClient } from "./QuickAddClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Record order · Shawarma Girls" };

export default async function NewOrderPage({ searchParams }: { searchParams: Promise<{ add?: string }> }) {
  const { me, businessId } = await requireMe();
  const { add } = await searchParams;
  return (
    <VShell me={me} on="new" title="Record order">
      <QuickAddClient menu={getAdminMenu(businessId)} businessName={me.businessName} preselect={add} />
    </VShell>
  );
}
