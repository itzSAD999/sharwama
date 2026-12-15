import { redirect } from "next/navigation";
import { VShell } from "@/components/vendor/VShell";
import { getInsights, getOutcomes } from "@/lib/store";
import { requireMe } from "@/lib/vendorPage";
import { InsightsClient } from "./InsightsClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Insights · Shawarma Girls" };

export default async function InsightsPage() {
  const { me, businessId } = await requireMe();
  if (me.role !== "owner") redirect("/v");
  return (
    <VShell me={me} on="insights" title="Insights" back="/v">
      <InsightsClient initial={getInsights(businessId, 7)} outcomes={getOutcomes(businessId)} />
    </VShell>
  );
}
