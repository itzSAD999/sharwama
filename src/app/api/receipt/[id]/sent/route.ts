import { handle } from "@/lib/api";
import { OrderError } from "@/lib/orders/machine";
import { rateLimited } from "@/lib/rateLimit";
import { customerSaysSent } from "@/lib/store";

// Customer taps "I've sent the MoMo". Flags the order; never marks it paid.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    if (rateLimited(req, "sent", 20, 60_000)) throw new OrderError("rate_limited", "Too many taps. Wait a minute.");
    const { id } = await ctx.params;
    const b = (await req.json().catch(() => ({}))) as { t?: string };
    const r = customerSaysSent(id, String(b.t ?? ""));
    if (!r) throw new OrderError("not_found", "Receipt not found.");
    return r;
  });
}
