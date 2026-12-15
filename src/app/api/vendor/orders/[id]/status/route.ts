import { handle, requireVendor } from "@/lib/api";
import { OrderError } from "@/lib/orders/machine";
import { markReady, transitionOrder } from "@/lib/store";
import type { OrderStatus } from "@/lib/types";
import { vendorView } from "@/lib/views";

const VENDOR_MOVES: OrderStatus[] = ["preparing", "ready", "cancelled"];

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireVendor();
    const { id } = await ctx.params;
    const { to, reason } = (await req.json()) as { to: OrderStatus; reason?: string };
    if (!VENDOR_MOVES.includes(to)) throw new OrderError("not_allowed", "Not a vendor action.");
    if (to === "ready") return vendorView(markReady(s.businessId, id, s.staffId));
    return vendorView(transitionOrder(s.businessId, id, to, s.staffId, { reason }));
  });
}
