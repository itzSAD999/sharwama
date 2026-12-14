import { handle, requireVendor } from "@/lib/api";
import { OrderError } from "@/lib/orders/machine";
import { saveUpload } from "@/lib/store";

// Dish photo upload (dev store). Moves to Supabase Storage later.
export async function POST(req: Request) {
  return handle(async () => {
    const s = await requireVendor();
    if (s.role !== "owner") throw new OrderError("owner_only", "Only the owner can change the menu.");
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new OrderError("bad_image", "Pick a photo.");
    return { url: saveUpload(new Uint8Array(await file.arrayBuffer()), file.type) };
  });
}
