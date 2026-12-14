import { handle, requireVendor } from "@/lib/api";
import { swapOrderItem } from "@/lib/store";
import { vendorView } from "@/lib/views";

// "Can't make": swap one line for another item (same price or cheaper).
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireVendor();
    const b = (await req.json()) as { orderItemId?: string; variantId?: string };
    return vendorView(swapOrderItem(s.businessId, (await ctx.params).id, String(b.orderItemId ?? ""), String(b.variantId ?? ""), s.staffId));
  });
}
