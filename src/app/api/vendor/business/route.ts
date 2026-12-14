import { handle, requireVendor } from "@/lib/api";
import { toPublicBusiness, updateBusinessFlags } from "@/lib/store";

// Open / Closed and Pause QR orders (owner).
export async function PATCH(req: Request) {
  return handle(async () => {
    const s = await requireVendor();
    const b = (await req.json()) as { isOpen?: boolean; qrOrdersPaused?: boolean };
    return toPublicBusiness(updateBusinessFlags(s.businessId, { actor: s.staffId, role: s.role }, b));
  });
}
