import { handle } from "@/lib/api";
import { OrderError } from "@/lib/orders/machine";
import { getReceipt } from "@/lib/store";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await ctx.params;
    const t = new URL(req.url).searchParams.get("t") ?? "";
    const r = getReceipt(id, t);
    if (!r) throw new OrderError("not_found", "Receipt not found.");
    return r;
  });
}
