// The order state machine (spec section 4).
//
// This is the ONLY place that decides whether an order may change status.
// Every status change in the app goes through `checkTransition` and then
// `applyTransition`, which also produces the order_events row. When we move
// to Supabase this becomes one plpgsql function with the same table.

import type { Actor, Order, OrderEvent, OrderStatus } from "../types";

export const UNPAID_EXPIRY_MS = 10 * 60 * 1000;
/** Customer tapped "I've sent it": hold 10 more minutes while her SMS arrives (exception 2). */
export const PENDING_GRACE_MS = 10 * 60 * 1000;

/** When an unpaid order is released. */
export function expiresAtMs(order: Pick<Order, "createdAt" | "paymentStatus">): number {
  return Date.parse(order.createdAt) + UNPAID_EXPIRY_MS + (order.paymentStatus === "pending" ? PENDING_GRACE_MS : 0);
}
export const UNCOLLECTED_FLAG_MS = 45 * 60 * 1000;

const ALLOWED: Record<OrderStatus, readonly OrderStatus[]> = {
  awaiting_payment: ["queued", "expired", "cancelled"],
  queued: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["collected", "cancelled"],
  collected: [],
  cancelled: [],
  expired: [],
};

export const TERMINAL: readonly OrderStatus[] = ["collected", "cancelled", "expired"];

export class OrderError extends Error {
  code: string;
  extra: Record<string, unknown>;
  constructor(code: string, message: string, extra: Record<string, unknown> = {}) {
    super(message);
    this.code = code;
    this.extra = extra;
  }
}

export interface TransitionContext {
  actor: Actor;
  now: Date;
  reason?: string;
}

export function checkTransition(order: Order, to: OrderStatus, ctx: TransitionContext): void {
  const from = order.status;

  if (to === "collected" && from === "collected") {
    throw new OrderError("already_collected", "Already collected", {
      collectedAt: order.collectedAt,
    });
  }
  if (!ALLOWED[from].includes(to)) {
    throw new OrderError("not_allowed", `An order can't go from ${from} to ${to}.`);
  }
  if (from === "awaiting_payment" && to === "queued" && order.paymentStatus !== "paid") {
    throw new OrderError("not_paid", "Mark the order paid before it joins the queue.");
  }
  if (to === "collected" && order.paymentStatus !== "paid") {
    throw new OrderError("not_paid", "Take payment before handing over.");
  }
  if (to === "expired") {
    if (ctx.actor !== "system") throw new OrderError("not_allowed", "Only the system expires orders.");
    if (order.paymentStatus === "paid") throw new OrderError("not_allowed", "Paid orders never expire.");
    if (ctx.now.getTime() < expiresAtMs(order)) throw new OrderError("not_allowed", "Too early to expire.");
  }
  if (to === "cancelled" && !ctx.reason?.trim()) {
    throw new OrderError("reason_required", "Give a reason to cancel.");
  }
}

/**
 * Applies an already-checked transition to a copy of the order and returns
 * the new order and its audit event. Pure: the store persists both together.
 */
export function applyTransition(
  order: Order,
  to: OrderStatus,
  ctx: TransitionContext,
  meta: Record<string, unknown> = {},
): { order: Order; event: OrderEvent } {
  checkTransition(order, to, ctx);
  const at = ctx.now.toISOString();
  const next: Order = { ...order, status: to };
  if (to === "ready") next.readyAt = at;
  if (to === "collected") next.collectedAt = at;
  if (to === "cancelled") next.cancelReason = ctx.reason!.trim();

  const event: OrderEvent = {
    id: crypto.randomUUID(),
    businessId: order.businessId,
    orderId: order.id,
    actor: ctx.actor,
    fromStatus: order.status,
    toStatus: to,
    at,
    meta: ctx.reason ? { ...meta, reason: ctx.reason.trim() } : meta,
  };
  return { order: next, event };
}

// ---- Daily pickup codes -------------------------------------------------
//
// Code = one letter for the day + a 3-digit sequence: A042.
// The letter cycles through 23 letters (no I/O, which look like 1/0, and no
// Z, which is reserved for offline codes like Z-007), so two consecutive
// days never share a letter.
//
// Uniqueness rule: the sequence comes from one counter row per
// (business_id, service_date), incremented atomically in the same
// transaction that inserts the order:
//   insert into day_counters (business_id, service_date, last_seq) values ($1,$2,1)
//   on conflict (business_id, service_date)
//   do update set last_seq = day_counters.last_seq + 1
//   returning last_seq;
// The row lock serialises concurrent orders for one stand, and a unique
// (business_id, service_date, day_code) constraint is the backstop.

export const DAY_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXY";

export function dayLetter(serviceDate: string): string {
  const days = Math.floor(Date.parse(serviceDate + "T00:00:00Z") / 86_400_000);
  return DAY_LETTERS[((days % DAY_LETTERS.length) + DAY_LETTERS.length) % DAY_LETTERS.length];
}

export function formatDayCode(serviceDate: string, seq: number): string {
  return dayLetter(serviceDate) + String(seq).padStart(3, "0");
}

// ---- Reference numbers ---------------------------------------------------
// SHW-261214-A042-7KQ: prefix, YYMMDD, pickup code, 3 random check chars.
// Unique forever, so orders can be cross-checked after codes reset.

const REF_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I

export function makeReference(prefix: string, serviceDate: string, dayCode: string, random: Uint8Array): string {
  const ymd = serviceDate.slice(2).replaceAll("-", "");
  const check = Array.from(random.slice(0, 3), (b) => REF_CHARS[b % REF_CHARS.length]).join("");
  return `${prefix}-${ymd}-${dayCode}-${check}`;
}

export const REFERENCE_RE = /^[A-Z]{2,5}-\d{6}-[A-Z]\d{3,4}-[A-Z0-9]{3}$/;

// ---- Ghana phone numbers -------------------------------------------------
// MoMo matching uses the payer number, normalised to 233XXXXXXXXX.

export function normalizeGhPhone(input: string): string | null {
  let d = String(input ?? "").replace(/\D/g, "");
  if (d.startsWith("00233")) d = d.slice(2);
  if (d.length === 10 && d.startsWith("0")) d = "233" + d.slice(1);
  if (d.length === 9) d = "233" + d;
  return /^233[2-5]\d{8}$/.test(d) ? d : null;
}

export function serviceDateFor(now: Date, timeZone: string): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
}
