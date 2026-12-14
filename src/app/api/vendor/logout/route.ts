import { NextResponse } from "next/server";
import { clearSession } from "@/lib/session";

// Sign out, then back to the PIN screen.
export async function POST(req: Request) {
  await clearSession();
  return NextResponse.redirect(new URL("/v/login", req.url), 303);
}
