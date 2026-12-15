import { handle, requireVendor } from "@/lib/api";
import { OrderError } from "@/lib/orders/machine";
import { getInsights } from "@/lib/store";

export async function GET(req: Request) {
  return handle(async () => {
    const s = await requireVendor();
    if (s.role !== "owner") throw new OrderError("owner_only", "Only the owner can see insights.");
    const days = Number(new URL(req.url).searchParams.get("days")) === 30 ? 30 : 7;
    return getInsights(s.businessId, days);
  });
}
