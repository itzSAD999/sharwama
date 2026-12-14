import { handle, requireVendor } from "@/lib/api";
import { addMenuItem, getAdminMenu, type MenuItemInput } from "@/lib/store";

export async function GET() {
  return handle(async () => getAdminMenu((await requireVendor()).businessId));
}

export async function POST(req: Request) {
  return handle(async () => {
    const s = await requireVendor();
    return addMenuItem(s.businessId, (await req.json()) as MenuItemInput, { actor: s.staffId, role: s.role });
  });
}
