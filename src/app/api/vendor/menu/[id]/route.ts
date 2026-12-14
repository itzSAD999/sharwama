import { handle, requireVendor } from "@/lib/api";
import { archiveMenuItem, moveMenuItem, setItemAvailable, updateMenuItem, type MenuItemInput } from "@/lib/store";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: Request, ctx: Ctx) {
  return handle(async () => {
    const s = await requireVendor();
    return updateMenuItem(s.businessId, (await ctx.params).id, (await req.json()) as MenuItemInput, { actor: s.staffId, role: s.role });
  });
}

// Sold-out toggle (any staff) or reorder (owner).
export async function PATCH(req: Request, ctx: Ctx) {
  return handle(async () => {
    const s = await requireVendor();
    const { id } = await ctx.params;
    const b = (await req.json()) as { isAvailable?: boolean; move?: -1 | 1 };
    if (b.move === 1 || b.move === -1) {
      moveMenuItem(s.businessId, id, b.move, { actor: s.staffId, role: s.role });
      return { ok: true };
    }
    return setItemAvailable(s.businessId, id, !!b.isAvailable);
  });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  return handle(async () => {
    const s = await requireVendor();
    return archiveMenuItem(s.businessId, (await ctx.params).id, { actor: s.staffId, role: s.role });
  });
}
