import { VShell } from "@/components/vendor/VShell";
import { getAdminMenu } from "@/lib/store";
import { requireMe } from "@/lib/vendorPage";
import { QuickAddClient } from "./QuickAddClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Record order · Sharwa Girls" };

export default async function NewOrderPage() {
  const { me, businessId } = await requireMe();
  return (
    <VShell me={me} on="new" title="Record an order" sub="Walk-in or phone call. Tap the food, who it's for, how they paid.">
      <QuickAddClient menu={getAdminMenu(businessId)} businessName={me.businessName} />
    </VShell>
  );
}
