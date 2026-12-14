import "server-only";

// Simple per-IP limit for public endpoints (spec §8: "Rate limit per IP").
// In memory, so it resets on restart; moves to the database or edge with Supabase.
const hits = new Map<string, number[]>();

export function rateLimited(req: Request, key: string, max: number, windowMs: number, now = Date.now()): boolean {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
  const k = `${key}:${ip}`;
  const recent = (hits.get(k) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(k, recent);
    return true;
  }
  recent.push(now);
  hits.set(k, recent);
  if (hits.size > 5000) for (const [kk, ts] of hits) if (!ts.some((t) => now - t < windowMs)) hits.delete(kk);
  return false;
}
