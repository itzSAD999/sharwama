import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "@/lib/dataDir";

// Serves uploaded dish photos from .data/uploads.
export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  if (!/^[a-f0-9]{16}\.(jpg|png|webp)$/.test(file)) return new Response("Not found", { status: 404 });
  const p = path.join(DATA_DIR, "uploads", file);
  if (!fs.existsSync(p)) return new Response("Not found", { status: 404 });
  const type = file.endsWith(".png") ? "image/png" : file.endsWith(".webp") ? "image/webp" : "image/jpeg";
  return new Response(fs.readFileSync(p), { headers: { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
}
