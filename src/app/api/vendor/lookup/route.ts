import { handle, requireVendor } from "@/lib/api";
import { OrderError } from "@/lib/orders/machine";
import { findByCode, findByToken } from "@/lib/store";
import { vendorView } from "@/lib/views";

// Find an order for pickup, either from a scanned receipt URL or a spoken code.
export async function POST(req: Request) {
  return handle(async () => {
    const s = await requireVendor();
    const body = (await req.json()) as { receiptUrl?: string; code?: string };
    let r;
    if (body.receiptUrl) {
      let url: URL;
      try {
        url = new URL(body.receiptUrl, "http://x");
      } catch {
        throw new OrderError("bad_receipt", "That QR isn't one of our receipts.");
      }
      const m = url.pathname.match(/\/r\/([0-9a-f-]{36})$/i);
      const token = url.searchParams.get("t");
      if (!m || !token) throw new OrderError("bad_receipt", "That QR isn't one of our receipts.");
      r = findByToken(s.businessId, m[1], token);
      return { order: vendorView(r.order), needs: r.needs, token };
    }
    r = findByCode(s.businessId, String(body.code ?? ""));
    return { order: vendorView(r.order), needs: r.needs };
  });
}
