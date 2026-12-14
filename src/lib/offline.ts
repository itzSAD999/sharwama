"use client";

// Offline Record order (spec exception 6): with no data, orders are kept on this
// phone with a Z code (Z001, Z002 …) and sent to the server when data returns.
// Each one carries its own id, so sending it twice never makes two orders.

export interface QueuedOrder {
  clientId: string;
  code: string;
  createdAt: string;
  totalPesewas: number;
  paid: boolean;
  body: Record<string, unknown>;
  error?: string;
}

const KEY = "sv_offline_queue";
export const OFFLINE_EVENT = "sv-offline-change";

export function readQueue(): QueuedOrder[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as QueuedOrder[];
  } catch {
    return [];
  }
}

function writeQueue(q: QueuedOrder[]) {
  localStorage.setItem(KEY, JSON.stringify(q));
  window.dispatchEvent(new Event(OFFLINE_EVENT));
}

/** Next Z code for today on this phone. */
function nextCode(): string {
  const day = new Date().toISOString().slice(0, 10); // Ghana is UTC all year
  const k = `sv_zseq_${day}`;
  const n = Number(localStorage.getItem(k) ?? "0") + 1;
  localStorage.setItem(k, String(n));
  return "Z" + String(Math.min(n, 999)).padStart(3, "0");
}

export function queueOrder(body: Record<string, unknown>, totalPesewas: number, paid: boolean): QueuedOrder {
  const q: QueuedOrder = { clientId: crypto.randomUUID(), code: nextCode(), createdAt: new Date().toISOString(), totalPesewas, paid, body };
  writeQueue([...readQueue(), q]);
  return q;
}

export function dropQueued(clientId: string) {
  writeQueue(readQueue().filter((x) => x.clientId !== clientId));
}

/** A fetch that never reached the server (no data), as opposed to the server saying no. */
export function isNetworkError(e: unknown): boolean {
  return e instanceof TypeError || (typeof navigator !== "undefined" && navigator.onLine === false);
}

let syncing = false;

/** Send everything waiting. Returns the codes the server saved, old → new when they changed. */
export async function syncQueue(): Promise<{ saved: { from: string; to: string }[]; failed: QueuedOrder[] }> {
  const saved: { from: string; to: string }[] = [];
  if (syncing) return { saved, failed: [] };
  syncing = true;
  try {
    for (const item of readQueue()) {
      if (item.error) continue;
      try {
        const res = await fetch("/api/vendor/orders/quick", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...item.body, offline: { code: item.code, clientId: item.clientId, createdAt: item.createdAt } }),
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          dropQueued(item.clientId);
          saved.push({ from: item.code, to: data.order?.dayCode ?? item.code });
        } else if (res.status === 401) {
          break; // signed out: try again after the PIN
        } else if (res.status >= 400 && res.status < 500) {
          writeQueue(readQueue().map((x) => (x.clientId === item.clientId ? { ...x, error: data.message ?? "Couldn't save." } : x)));
        } else break;
      } catch {
        break; // still no data
      }
    }
  } finally {
    syncing = false;
  }
  return { saved, failed: readQueue().filter((x) => x.error) };
}
