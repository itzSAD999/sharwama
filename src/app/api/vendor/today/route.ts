import { handle, requireVendor } from "@/lib/api";
import { getToday } from "@/lib/store";

export async function GET() {
  return handle(async () => getToday((await requireVendor()).businessId));
}
