import { handle, requireVendor } from "@/lib/api";
import { OrderError } from "@/lib/orders/machine";
import { createOrder, serveNow, type CartLine } from "@/lib/store";
import { vendorView } from "@/lib/views";

// Quick Add (journeys D and E): phone and walk-in orders go straight to the queue.
// Also receives orders taken offline (Z codes) once data returns.
export async function POST(req: Request) {
  return handle(async () => {
    const s = await requireVendor();
    const b = (await req.json()) as {
      source: "phone" | "walk_in";
      lines: CartLine[];
      customerName?: string;
      customerPhone?: string;
      phoneLast4?: string;
      paid?: { method: "cash" | "momo_manual"; momoTxnLast4?: string } | null;
      note?: string;
      offline?: { code?: string; clientId?: string; createdAt?: string };
      /** Walk-in paid and handed the food right away. */
      servedNow?: boolean;
    };
    if (b.source !== "phone" && b.source !== "walk_in") throw new OrderError("bad_source", "Pick phone or walk-in.");
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    const paid = b.paid && (b.paid.method === "cash" || b.paid.method === "momo_manual") ? { method: b.paid.method, momoTxnLast4: str(b.paid.momoTxnLast4) } : undefined;
    const order = createOrder(
      {
        businessId: s.businessId,
        source: b.source,
        lines: (Array.isArray(b.lines) ? b.lines : []).map((l) => ({
          variantId: String(l.variantId),
          qty: Number(l.qty),
          modifierIds: Array.isArray(l.modifierIds) ? l.modifierIds.map(String) : [],
          note: str(l.note),
        })),
        customerName: str(b.customerName),
        customerPhone: str(b.customerPhone),
        phoneLast4: str(b.phoneLast4),
        note: str(b.note),
        createdBy: s.staffId,
        paidNow: paid,
        offline: b.offline ? { code: str(b.offline.code), clientId: str(b.offline.clientId), createdAt: str(b.offline.createdAt) } : undefined,
      },
      new Date(),
      { actor: s.staffId, role: s.role },
    );
    const done = b.servedNow === true && b.source === "walk_in" && order.paymentStatus === "paid" && order.status === "queued" ? serveNow(s.businessId, order.id, s.staffId) : order;
    // The receipt link is handed back once, so she can WhatsApp it to the caller.
    return { order: vendorView(done), receiptPath: `/r/${order.id}?t=${order.receiptToken}` };
  });
}
