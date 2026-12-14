import { handle, requireVendor } from "@/lib/api";
import { OrderError } from "@/lib/orders/machine";
import { confirmPayment, type ConfirmPaymentInput } from "@/lib/store";
import { vendorView } from "@/lib/views";

// Confirm payment: Paid – Cash / Paid – MoMo / On credit, with short payments
// (waive or owe). Online payments only ever come from the webhook.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const s = await requireVendor();
    const { id } = await ctx.params;
    const body = (await req.json()) as ConfirmPaymentInput;
    if (!["cash", "momo_manual", "credit"].includes(body.method)) throw new OrderError("bad_method", "Pick cash, MoMo or credit.");
    const input: ConfirmPaymentInput = {
      method: body.method,
      momoTxnLast4: typeof body.momoTxnLast4 === "string" ? body.momoTxnLast4 : undefined,
      amountReceivedPesewas: body.amountReceivedPesewas == null ? undefined : Number(body.amountReceivedPesewas),
      shortfall: body.shortfall === "waive" || body.shortfall === "owe" ? body.shortfall : undefined,
      waiveReason: typeof body.waiveReason === "string" ? body.waiveReason.slice(0, 40) : undefined,
      customer: body.customer,
      ownerPin: typeof body.ownerPin === "string" ? body.ownerPin : undefined,
    };
    return vendorView(confirmPayment(s.businessId, id, input, { actor: s.staffId, role: s.role }));
  });
}
