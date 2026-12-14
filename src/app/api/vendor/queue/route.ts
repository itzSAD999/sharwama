import { handle, requireVendor } from "@/lib/api";
import { getQueue } from "@/lib/store";
import { vendorView } from "@/lib/views";

export async function GET() {
  return handle(async () => {
    const s = await requireVendor();
    return { orders: getQueue(s.businessId).map(vendorView), serverTime: new Date().toISOString() };
  });
}
