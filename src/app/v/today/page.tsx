import { VShell } from "@/components/vendor/VShell";
import { getToday } from "@/lib/store";
import { requireMe } from "@/lib/vendorPage";
import { TodayClient } from "./TodayClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Today · Shawarma Girls" };

export default async function TodayPage() {
  const { me, businessId } = await requireMe();
  return (
    <VShell me={me} on="today" title="Today & close" back="/v">
      <TodayClient initial={getToday(businessId)} owner={me.role === "owner"} />
    </VShell>
  );
}
