import { handle, requireVendor } from "@/lib/api";
import { clearSession } from "@/lib/session";
import { signOutAllDevices } from "@/lib/store";

// Owner: end every staff session (lost or stolen phone). This device signs out too.
export async function POST() {
  return handle(async () => {
    const s = await requireVendor();
    const r = signOutAllDevices(s.businessId, { actor: s.staffId, role: s.role });
    await clearSession();
    return r;
  });
}
