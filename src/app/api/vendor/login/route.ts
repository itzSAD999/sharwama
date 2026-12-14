import { handle } from "@/lib/api";
import { OrderError } from "@/lib/orders/machine";
import { createSession } from "@/lib/session";
import { getBusinessBySlug, loginWithPin } from "@/lib/store";

// Simple brute-force guard: 5 wrong PINs locks that device+stand for 5 minutes.
const fails = new Map<string, { n: number; until: number }>();

export async function POST(req: Request) {
  return handle(async () => {
    const { slug, pin } = (await req.json()) as { slug: string; pin: string };
    const key = `${req.headers.get("x-forwarded-for") ?? "local"}:${slug}`;
    const f = fails.get(key);
    if (f && f.until > Date.now()) throw new OrderError("locked", "Too many tries. Wait 5 minutes.");

    const staff = loginWithPin(String(slug ?? ""), String(pin ?? ""));
    if (!staff) {
      const n = (f?.n ?? 0) + 1;
      fails.set(key, { n: n >= 5 ? 0 : n, until: n >= 5 ? Date.now() + 5 * 60_000 : 0 });
      throw new OrderError("bad_pin", "Wrong PIN.");
    }
    fails.delete(key);
    const b = getBusinessBySlug(slug)!;
    await createSession({ staffId: staff.id, businessId: b.id, slug: b.slug, name: staff.name, role: staff.role });
    return { ok: true };
  });
}
