import { handle } from "@/lib/api";
import { OrderError } from "@/lib/orders/machine";
import { rateLimited } from "@/lib/rateLimit";
import { createOrder, getBusinessBySlug, type CartLine } from "@/lib/store";

// Customer QR checkout. Always creates an `awaiting_payment` order.
export async function POST(req: Request) {
  return handle(async () => {
    if (rateLimited(req, "orders", 12, 60_000)) throw new OrderError("rate_limited", "Too many orders from here. Wait a minute and try again.");
    const body = (await req.json()) as {
      slug: string;
      lines: CartLine[];
      customerName?: string;
      customerPhone?: string;
      deviceId?: string;
      payMode: "online" | "cash" | "momo";
      momoPayerNumber?: string;
      pickupInMin?: number;
      pickupNote?: string;
    };
    const b = getBusinessBySlug(String(body.slug ?? ""));
    if (!b) throw new OrderError("not_found", "Unknown stand.");
    const payMode = body.payMode;
    if (payMode !== "online" && payMode !== "cash" && payMode !== "momo") throw new OrderError("bad_pay", "Pick how you'll pay.");
    if (payMode === "online" && !b.onlinePaymentsEnabled) {
      throw new OrderError("online_off", "Online payment isn't available yet. Pay at the counter.");
    }
    const lines = Array.isArray(body.lines) ? body.lines : [];
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    const order = createOrder({
      businessId: b.id,
      source: "qr",
      lines: lines.map((l) => ({
        variantId: String(l.variantId),
        qty: Number(l.qty),
        modifierIds: Array.isArray(l.modifierIds) ? l.modifierIds.map(String) : [],
        note: str(l.note),
      })),
      customerName: str(body.customerName),
      customerPhone: str(body.customerPhone),
      deviceId: str(body.deviceId).slice(0, 64),
      payIntent: payMode,
      momoPayerNumber: str(body.momoPayerNumber),
      pickupInMin: Number(body.pickupInMin ?? 0),
      pickupNote: str(body.pickupNote),
      createdBy: "customer",
    });
    return { id: order.id, token: order.receiptToken, dayCode: order.dayCode };
  });
}
