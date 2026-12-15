import assert from "node:assert/strict";
import { test } from "node:test";
import {
  OrderError,
  REFERENCE_RE,
  applyTransition,
  dayLetter,
  formatDayCode,
  makeReference,
  normalizeGhPhone,
  serviceDateFor,
} from "../src/lib/orders/machine.ts";

test("reference number format SHW-261214-A042-7KQ", () => {
  const ref = makeReference("SHW", "2026-12-14", "A042", new Uint8Array([1, 2, 3]));
  assert.match(ref, /^SHW-261214-A042-[A-Z2-9]{3}$/);
  assert.ok(REFERENCE_RE.test(ref));
});

test("MoMo payer numbers normalise to 233XXXXXXXXX", () => {
  assert.equal(normalizeGhPhone("024 123 4567"), "233241234567");
  assert.equal(normalizeGhPhone("+233 50 520 1685"), "233505201685");
  assert.equal(normalizeGhPhone("233505201685"), "233505201685");
  assert.equal(normalizeGhPhone("12345"), null);
});
import type { Order } from "../src/lib/types.ts";

const T0 = new Date("2026-12-14T18:00:00Z");
const ctx = (actor = "staff-1", now = T0, reason?: string) => ({ actor, now, reason });

function order(p: Partial<Order> = {}): Order {
  return {
    id: "o1", businessId: "b1", serviceDate: "2026-12-14", dayCode: "A001", source: "qr",
    customerName: "", customerPhone: "", phoneLast4: "", deviceId: "", status: "awaiting_payment",
    paymentMethod: null, paymentStatus: "unpaid", totalPesewas: 5000, receiptToken: "t", momoPayerNumber: "",
    momoTxnLast4: "", note: "", createdBy: "customer", createdAt: T0.toISOString(), paidAt: null, readyAt: null,
    collectedAt: null, cancelReason: "", items: [], onlineFeePesewas: 0, reference: "SHW-261214-A001-ABC", pickupAt: null,
    pickupNote: "", amountReceivedPesewas: null, waivedPesewas: 0, waiveReason: "", owedPesewas: 0, customerId: null, ...p,
  };
}

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as OrderError).code;
  }
  return "ok";
};

test("unpaid order cannot join the queue", () => {
  assert.equal(code(() => applyTransition(order(), "queued", ctx())), "not_paid");
  assert.equal(code(() => applyTransition(order({ paymentStatus: "paid" }), "queued", ctx())), "ok");
});

test("happy path writes one event per step", () => {
  let o = order({ paymentStatus: "paid" });
  for (const to of ["queued", "preparing", "ready", "collected"] as const) {
    const r = applyTransition(o, to, ctx());
    assert.equal(r.event.fromStatus, o.status);
    assert.equal(r.event.toStatus, to);
    o = r.order;
  }
  assert.ok(o.readyAt && o.collectedAt);
});

test("skipping steps or going backwards is refused", () => {
  assert.equal(code(() => applyTransition(order({ status: "queued", paymentStatus: "paid" }), "ready", ctx())), "not_allowed");
  assert.equal(code(() => applyTransition(order({ status: "preparing", paymentStatus: "paid" }), "queued", ctx())), "not_allowed");
});

test("collected only once", () => {
  const o = order({ status: "collected", paymentStatus: "paid", collectedAt: T0.toISOString() });
  assert.equal(code(() => applyTransition(o, "collected", ctx())), "already_collected");
});

test("pay-on-pickup order must be paid before hand over", () => {
  assert.equal(code(() => applyTransition(order({ status: "ready" }), "collected", ctx())), "not_paid");
});

test("expiry: system only, after 10 minutes, never when paid", () => {
  const later = new Date(T0.getTime() + 10 * 60_000);
  assert.equal(code(() => applyTransition(order(), "expired", ctx("staff-1", later))), "not_allowed");
  assert.equal(code(() => applyTransition(order(), "expired", ctx("system", new Date(T0.getTime() + 60_000)))), "not_allowed");
  assert.equal(code(() => applyTransition(order(), "expired", ctx("system", later))), "ok");
});

test("customer said 'I've sent it': held 20 minutes, not 10", () => {
  const p = order({ paymentStatus: "pending" });
  assert.equal(code(() => applyTransition(p, "expired", ctx("system", new Date(T0.getTime() + 15 * 60_000)))), "not_allowed");
  assert.equal(code(() => applyTransition(p, "expired", ctx("system", new Date(T0.getTime() + 20 * 60_000)))), "ok");
  assert.equal(code(() => applyTransition(p, "queued", ctx())), "not_paid");
});

test("cancel needs a reason", () => {
  assert.equal(code(() => applyTransition(order(), "cancelled", ctx())), "reason_required");
  assert.equal(applyTransition(order(), "cancelled", ctx("s", T0, "Customer left")).order.cancelReason, "Customer left");
});

test("day codes: letter changes every day, never I/O/Z", () => {
  assert.equal(formatDayCode("2026-12-14", 42).slice(1), "042");
  const seen: string[] = [];
  for (let d = 0; d < 60; d++) {
    const date = new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10);
    const l = dayLetter(date);
    assert.ok(!"IOZ".includes(l));
    if (seen.length) assert.notEqual(l, seen[seen.length - 1]);
    seen.push(l);
  }
  assert.equal(serviceDateFor(new Date("2026-12-14T23:59:00Z"), "Africa/Accra"), "2026-12-14");
});
