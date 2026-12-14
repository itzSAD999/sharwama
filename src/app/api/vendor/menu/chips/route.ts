import { handle, requireVendor } from "@/lib/api";
import { setModifiers } from "@/lib/store";

export async function PUT(req: Request) {
  return handle(async () => {
    const s = await requireVendor();
    const { chips } = (await req.json()) as { chips: Parameters<typeof setModifiers>[1] };
    return setModifiers(s.businessId, Array.isArray(chips) ? chips : [], { actor: s.staffId, role: s.role });
  });
}
