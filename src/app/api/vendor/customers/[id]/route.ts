import { handle, requireVendor } from "@/lib/api";
import { getCustomerDetail, recordRepayment, setCreditLimit } from "@/lib/store";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  return handle(async () => getCustomerDetail((await requireVendor()).businessId, (await ctx.params).id));
}

// Record payment (repayment ledger row).
export async function POST(req: Request, ctx: Ctx) {
  return handle(async () => {
    const s = await requireVendor();
    const b = (await req.json()) as { amountPesewas: number; method: "cash" | "momo"; momoTxnLast4?: string; note?: string };
    recordRepayment(s.businessId, (await ctx.params).id, { ...b, method: b.method === "momo" ? "momo" : "cash", amountPesewas: Number(b.amountPesewas) }, { actor: s.staffId, role: s.role });
    return getCustomerDetail(s.businessId, (await ctx.params).id);
  });
}

// Credit limit (owner).
export async function PATCH(req: Request, ctx: Ctx) {
  return handle(async () => {
    const s = await requireVendor();
    const b = (await req.json()) as { creditLimitPesewas: number };
    setCreditLimit(s.businessId, (await ctx.params).id, Math.round(Number(b.creditLimitPesewas)), { actor: s.staffId, role: s.role });
    return getCustomerDetail(s.businessId, (await ctx.params).id);
  });
}
