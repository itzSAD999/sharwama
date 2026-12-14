import { VShell } from "@/components/vendor/VShell";
import { getQueue } from "@/lib/store";
import { requireMe } from "@/lib/vendorPage";
import { vendorView } from "@/lib/views";
import { QueueClient } from "./QueueClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Queue · Shawarma Girls" };

export default async function QueuePage() {
  const { me, businessId } = await requireMe();
  return (
    <VShell me={me} on="queue">
      <QueueClient initial={getQueue(businessId).map(vendorView)} />
    </VShell>
  );
}
