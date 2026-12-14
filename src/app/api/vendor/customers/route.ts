import { handle, requireVendor } from "@/lib/api";
import { listCustomers, upsertCustomer } from "@/lib/store";

export async function GET() {
  return handle(async () => listCustomers((await requireVendor()).businessId));
}

export async function POST(req: Request) {
  return handle(async () => {
    const s = await requireVendor();
    const b = (await req.json()) as { name: string; phone: string };
    return upsertCustomer(s.businessId, String(b.name ?? ""), String(b.phone ?? ""));
  });
}
