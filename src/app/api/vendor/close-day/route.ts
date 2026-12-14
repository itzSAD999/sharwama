import { handle, requireVendor } from "@/lib/api";
import { closeDay } from "@/lib/store";

export async function POST(req: Request) {
  return handle(async () => {
    const s = await requireVendor();
    const b = (await req.json()) as { countedCashPesewas: number; note?: string };
    return closeDay(s.businessId, Number(b.countedCashPesewas), String(b.note ?? ""), { actor: s.staffId, role: s.role });
  });
}
