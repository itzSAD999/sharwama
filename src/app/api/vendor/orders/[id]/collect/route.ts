import { handle, requireVendor } from "@/lib/api";
import { OrderError } from "@/lib/orders/machine";
import { collectOrder } from "@/lib/store";
import { vendorView } from "@/lib/views";

// Hand over. Needs the receipt token, or the code-check answer (last 4 / name).
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireVendor();
    const { id } = await ctx.params;
    const body = (await req.json()) as { token?: string; check?: string };
    const proof = body.token ? { token: String(body.token) } : typeof body.check === "string" ? { check: body.check } : null;
    if (!proof) throw new OrderError("check_required", "Scan the receipt or check the customer's details.");
    return vendorView(collectOrder(s.businessId, id, proof, s.staffId));
  });
}
