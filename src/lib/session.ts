import "server-only";
import { OrderError } from "./orders/machine";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

const COOKIE = "sv_session";
const TTL_SECONDS = 12 * 60 * 60; // short sessions: one working day

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s && process.env.NODE_ENV === "production") throw new OrderError("setup", "Server setup: SESSION_SECRET is missing. Add it in the hosting settings (Vercel → Settings → Environment Variables) and redeploy.");
  return new TextEncoder().encode(s ?? "dev-only-secret-change-me-dev-only-secret");
}

export interface VendorSession {
  staffId: string;
  businessId: string;
  slug: string;
  name: string;
  role: "owner" | "staff";
}

export async function createSession(s: VendorSession) {
  const jwt = await new SignJWT({ ...s })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${TTL_SECONDS}s`)
    .sign(secret());
  (await cookies()).set(COOKIE, jwt, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: TTL_SECONDS,
  });
}

export async function getSession(): Promise<VendorSession | null> {
  const jwt = (await cookies()).get(COOKIE)?.value;
  if (!jwt) return null;
  try {
    const { payload } = await jwtVerify(jwt, secret());
    const s = payload as unknown as VendorSession & { iat?: number };
    // Refuse sessions issued before the owner signed every device out.
    const { getBusiness } = await import("./store");
    const cutoff = getBusiness(s.businessId)?.sessionsValidAfter;
    if (cutoff && (s.iat ?? 0) * 1000 + 999 < Date.parse(cutoff)) return null;
    return s;
  } catch {
    return null;
  }
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}
