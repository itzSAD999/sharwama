import { handle, requireVendor } from "@/lib/api";
import { startOrders } from "@/lib/store";
import { vendorView } from "@/lib/views";

// "Start all": move several queued orders to preparing in one tap.
export async function POST(req: Request) {
  return handle(async () => {
    const s = await requireVendor();
    const { ids } = (await req.json()) as { ids: string[] };
    return startOrders(s.businessId, (ids ?? []).map(String).slice(0, 30), s.staffId).map(vendorView);
  });
}
