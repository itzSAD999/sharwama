import { VShell } from "@/components/vendor/VShell";
import { getToday } from "@/lib/store";
import { requireMe } from "@/lib/vendorPage";
import { TodayClient } from "./TodayClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Today · Sharwa Girls" };

export default async function TodayPage() {
  const { me, businessId } = await requireMe();
  return (
    <VShell me={me} on="today" title="Today" sub="Totals by method, then count the cash and close." back="/v">
      <TodayClient initial={getToday(businessId)} owner={me.role === "owner"} />
    </VShell>
  );
}
