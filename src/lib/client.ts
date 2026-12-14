"use client";

export class ApiError extends Error {
  constructor(public code: string, message: string, public data: Record<string, unknown> = {}) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, body?: unknown, method?: "POST" | "PUT" | "PATCH" | "DELETE"): Promise<T> {
  const res = await fetch(path, {
    method: method ?? (body === undefined ? "GET" : "POST"),
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "network", data.message ?? "No connection. Try again.", data);
  return data as T;
}

export function deviceId(): string {
  let id = localStorage.getItem("sv_device");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("sv_device", id);
  }
  return id;
}

// Fixed locale and time zone, so the server and the phone render the same
// text (a mismatch breaks hydration). Ghana is UTC all year.
const HM = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Africa/Accra" });
const DMY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Accra" });

export function timeHM(iso: string | null): string {
  return iso ? HM.format(new Date(iso)) : "";
}

export function dateDMY(iso: string): string {
  return DMY.format(new Date(iso));
}

export function ago(iso: string, now = Date.now()): string {
  const m = Math.floor((now - Date.parse(iso)) / 60000);
  if (m < 1) return "now";
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

/** Pesewas from a typed cedi amount ("12.5" -> 1250). NaN when empty or bad. */
export function toPesewas(v: string): number {
  const n = Number(v.replace(/[^\d.]/g, ""));
  return v.trim() && Number.isFinite(n) ? Math.round(n * 100) : NaN;
}

export { waNumber } from "./phone";
