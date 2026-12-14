import "server-only";
import { NextResponse } from "next/server";
import { OrderError } from "./orders/machine";
import { getSession, type VendorSession } from "./session";

/** Wraps a route handler: turns OrderError into a clean 4xx JSON response. */
export async function handle<T>(fn: () => Promise<T> | T): Promise<NextResponse> {
  try {
    return NextResponse.json(await fn());
  } catch (e) {
    if (e instanceof OrderError) {
      const status = e.code === "not_found" ? 404 : e.code === "unauthorized" ? 401 : 409;
      return NextResponse.json({ error: e.code, message: e.message, ...e.extra }, { status });
    }
    console.error(e);
    return NextResponse.json({ error: "server", message: "Something went wrong. Try again." }, { status: 500 });
  }
}

export async function requireVendor(): Promise<VendorSession> {
  const s = await getSession();
  if (!s) throw new OrderError("unauthorized", "Please log in again.");
  return s;
}
