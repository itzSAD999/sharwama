import "server-only";
import path from "node:path";

/**
 * Where the demo store and uploaded photos live. Locally: .data in the project.
 * On Vercel the project folder is read-only, so the demo uses /tmp there:
 * it works, but resets whenever Vercel starts a fresh server, and two servers
 * don't share it. Real data moves to Supabase.
 */
export const DATA_DIR = process.env.DATA_DIR || (process.env.VERCEL ? "/tmp/sharwa-data" : path.join(process.cwd(), ".data"));
