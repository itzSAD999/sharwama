// Local data store used while we build the screens.
//
// It keeps everything in memory and saves to .data/dev-store.json so data
// survives a dev-server restart. Every exported function here maps to one
// Supabase RPC later (create_order, confirm_payment, transition_order, ...),
// so the screens and API routes won't change when we swap it out.

import "server-only";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  OrderError,
  REFERENCE_RE,
  TERMINAL,
  expiresAtMs,
  applyTransition,
  formatDayCode,
  makeReference,
  normalizeGhPhone,
  serviceDateFor,
} from "../orders/machine";
import type {
  Actor,
  Business,
  CreditEntry,
  Customer,
  DayClose,
  ItemVariant,
  MenuItem,
  MenuSnapshot,
  Modifier,
  Order,
  OrderEvent,
  OrderItem,
  OrderSource,
  OrderStatus,
  PaymentMethod,
  PublicBusiness,
  ReceiptView,
  Refund,
  Staff,
} from "../types";
import { safeEqual, verifyPin } from "./pin";
import { seed } from "./seed";
import { demoHistory } from "./history";
import { DATA_DIR } from "../dataDir";
import { remoteLoad, remoteOn, remotePutFile, remoteRev, remoteSave } from "./remote";
import { cedis } from "../money";
import { vendorView } from "../views";

const STORE_VERSION = 16;

interface State {
  version: number;
  /** Uploaded photo names, so a shared (hosted) store can list them. */
  uploads?: string[];
  businesses: Business[];
  staff: Staff[];
  menuItems: MenuItem[];
  variants: ItemVariant[];
  modifiers: Modifier[];
  orders: Order[];
  events: OrderEvent[];
  refunds: Refund[];
  customers: Customer[];
  credit: CreditEntry[];
  dayCloses: DayClose[];
  dayCounters: Record<string, number>;
}

const FILE = path.join(DATA_DIR, "dev-store.json");
const g = globalThis as unknown as { __store?: State; __rev?: number; __dirty?: boolean; __pendingFiles?: [string, Uint8Array][] };

function fresh(): State {
  const base = seed();
  const past = demoHistory(base.businesses[0], base.menuItems, base.variants);
  return {
    version: STORE_VERSION,
    ...base,
    orders: past.orders,
    events: [],
    refunds: [],
    customers: [],
    credit: [],
    dayCloses: [],
    dayCounters: past.counters,
  };
}

function db(): State {
  if (g.__store?.version === STORE_VERSION) return g.__store;
  if (remoteOn) {
    // syncIn() normally loads it first; this is only a safety net.
    g.__store = fresh();
    g.__dirty = true;
    return g.__store;
  }
  try {
    const s = JSON.parse(fs.readFileSync(FILE, "utf8")) as State;
    // Demo data only: a store from an older build is simply reset.
    g.__store = s.version === STORE_VERSION ? s : fresh();
  } catch {
    g.__store = fresh();
  }
  save();
  return g.__store!;
}

function save() {
  if (remoteOn) {
    g.__dirty = true;
    return;
  }
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(g.__store, null, 1));
}

/**
 * Hosted demo only (shared Redis): bring this server up to date before a request.
 * A tiny version check first; the data itself is fetched only when it changed.
 */
export async function syncIn(): Promise<void> {
  if (!remoteOn) return;
  const rev = await remoteRev();
  if (g.__store && rev === g.__rev && !g.__dirty) return;
  if (rev > 0 && rev !== g.__rev) {
    const got = await remoteLoad();
    if (got) {
      const st = JSON.parse(got.json) as State;
      if (st.version === STORE_VERSION) {
        g.__store = st;
        g.__rev = got.rev;
        g.__dirty = false;
        return;
      }
    }
  }
  if (!g.__store || g.__store.version !== STORE_VERSION || rev === 0) {
    g.__store = fresh();
    g.__dirty = true;
    await syncOut();
  }
}

/** Hosted demo only: after a request, save what changed for every server to see. */
export async function syncOut(): Promise<void> {
  if (!remoteOn) return;
  const files = g.__pendingFiles ?? [];
  g.__pendingFiles = [];
  for (const [name, bytes] of files) await remotePutFile(name, bytes);
  if (!g.__dirty || !g.__store) return;
  g.__dirty = false;
  g.__rev = await remoteSave(JSON.stringify(g.__store));
}

const uuid = () => crypto.randomUUID();

/** Who is acting, and with what authority. */
export interface ActorCtx {
  actor: Actor;
  role: "owner" | "staff" | "customer" | "system";
}

// ---- Businesses & menu ---------------------------------------------------

export function toPublicBusiness(b: Business): PublicBusiness {
  const { slug, name, momoMerchantId, momoNumber, momoAccountName, onlinePaymentsEnabled, isOpen, qrOrdersPaused, phone, onlineFeePesewas, tagline, location, hours } = b;
  return { slug, name, momoMerchantId, momoNumber, momoAccountName, onlinePaymentsEnabled, isOpen, qrOrdersPaused, phone, onlineFeePesewas, tagline, location, hours };
}

export function getBusinessBySlug(slug: string): Business | null {
  return db().businesses.find((b) => b.slug === slug) ?? null;
}

export function getBusiness(id: string): Business | null {
  return db().businesses.find((b) => b.id === id) ?? null;
}

function mustBusiness(id: string): Business {
  const b = getBusiness(id);
  if (!b) throw new OrderError("not_found", "Unknown stand.");
  return b;
}

export function getMenu(slug: string): MenuSnapshot | null {
  const s = db();
  const b = getBusinessBySlug(slug);
  if (!b) return null;
  const items = s.menuItems
    .filter((m) => m.businessId === b.id)
    .sort((a, z) => a.sortOrder - z.sortOrder)
    .map((m) => ({ ...m, variants: s.variants.filter((v) => v.menuItemId === m.id) }));
  const modifiers = s.modifiers.filter((m) => m.businessId === b.id).sort((a, z) => a.sortOrder - z.sortOrder);
  return { business: toPublicBusiness(b), items, modifiers };
}

export function setItemAvailable(businessId: string, itemId: string, isAvailable: boolean): MenuItem & { affected: { id: string; dayCode: string }[] } {
  const m = db().menuItems.find((x) => x.id === itemId && x.businessId === businessId);
  if (!m) throw new OrderError("not_found", "Item not found.");
  m.isAvailable = isAvailable;
  save();
  // Spec §9: orders already placed with this item need a call / swap / cancel.
  const names = new Set([m.name]);
  const affected = isAvailable
    ? []
    : db()
        .orders.filter((o) => o.businessId === businessId && ["awaiting_payment", "queued", "preparing"].includes(o.status) && o.items.some((i) => names.has(i.itemName)))
        .map((o) => ({ id: o.id, dayCode: o.dayCode }));
  return { ...m, affected };
}

export function updateBusinessFlags(businessId: string, ctx: ActorCtx, flags: { isOpen?: boolean; qrOrdersPaused?: boolean }): Business {
  if (ctx.role !== "owner") throw new OrderError("owner_only", "Only the owner can open, close or pause the stand.");
  const b = mustBusiness(businessId);
  if (typeof flags.isOpen === "boolean") b.isOpen = flags.isOpen;
  if (typeof flags.qrOrdersPaused === "boolean") b.qrOrdersPaused = flags.qrOrdersPaused;
  save();
  return b;
}

// ---- Staff ---------------------------------------------------------------

export function loginWithPin(slug: string, pin: string): Staff | null {
  const b = getBusinessBySlug(slug);
  if (!b || !/^\d{4,6}$/.test(pin)) return null;
  return db().staff.find((s) => s.businessId === b.id && verifyPin(pin, s.pinHash)) ?? null;
}

export function getStaff(id: string): Staff | null {
  return db().staff.find((s) => s.id === id) ?? null;
}

function ownerApproves(businessId: string, ctx: ActorCtx, ownerPin?: string): boolean {
  if (ctx.role === "owner") return true;
  if (!ownerPin || !/^\d{4,6}$/.test(ownerPin)) return false;
  return db().staff.some((s) => s.businessId === businessId && s.role === "owner" && verifyPin(ownerPin, s.pinHash));
}

// ---- Customers on credit (spec §3) ----------------------------------------

export function balanceOf(customerId: string): number {
  return db().credit.filter((e) => e.customerId === customerId).reduce((t, e) => t + e.amountPesewas, 0);
}

/** Date the current unpaid run started (balance went from 0 to owed). */
function owedSince(customerId: string): string | null {
  let bal = 0;
  let since: string | null = null;
  for (const e of db().credit.filter((x) => x.customerId === customerId).sort((a, z) => a.createdAt.localeCompare(z.createdAt))) {
    const before = bal;
    bal += e.amountPesewas;
    if (before <= 0 && bal > 0) since = e.createdAt;
    if (bal <= 0) since = null;
  }
  return since;
}

export interface CustomerSummary extends Customer {
  balancePesewas: number;
  owedSince: string | null;
}

export function listCustomers(businessId: string): { customers: CustomerSummary[]; totalOwed: number } {
  const customers = db()
    .customers.filter((c) => c.businessId === businessId)
    .map((c) => ({ ...c, balancePesewas: balanceOf(c.id), owedSince: owedSince(c.id) }))
    .sort((a, z) => {
      if (a.owedSince && z.owedSince) return a.owedSince.localeCompare(z.owedSince);
      if (a.owedSince) return -1;
      if (z.owedSince) return 1;
      return a.name.localeCompare(z.name);
    });
  return { customers, totalOwed: customers.reduce((t, c) => t + Math.max(0, c.balancePesewas), 0) };
}

export function getCustomerDetail(businessId: string, customerId: string) {
  const s = db();
  const c = s.customers.find((x) => x.id === customerId && x.businessId === businessId);
  if (!c) throw new OrderError("not_found", "Customer not found.");
  const entries = s.credit
    .filter((e) => e.customerId === c.id)
    .sort((a, z) => z.createdAt.localeCompare(a.createdAt))
    .map((e) => {
      const o = e.orderId ? s.orders.find((x) => x.id === e.orderId) : null;
      return { ...e, dayCode: o?.dayCode ?? null, reference: o?.reference ?? null };
    });
  const orders = s.orders.filter((o) => o.customerId === c.id);
  const counts = new Map<string, number>();
  for (const o of orders) for (const i of o.items) counts.set(`${i.variantLabel} ${i.itemName}`, (counts.get(`${i.variantLabel} ${i.itemName}`) ?? 0) + i.qty);
  const usual = [...counts.entries()].sort((a, z) => z[1] - a[1]).slice(0, 2).map(([k]) => k);
  return { customer: c, balancePesewas: balanceOf(c.id), owedSince: owedSince(c.id), entries, usual, orderCount: orders.length };
}

/** Find by phone, or add to the customer book. */
export function upsertCustomer(businessId: string, name: string, phone: string, now = new Date()): Customer {
  const b = mustBusiness(businessId);
  const p = normalizeGhPhone(phone);
  if (!p) throw new OrderError("bad_phone", "Enter a valid phone number, e.g. 024 123 4567.");
  const s = db();
  const existing = s.customers.find((c) => c.businessId === b.id && c.phone === p);
  if (existing) {
    if (name.trim() && !existing.name) existing.name = name.trim();
    return existing;
  }
  if (!name.trim()) throw new OrderError("name_required", "Enter the customer's name.");
  const c: Customer = {
    id: uuid(),
    businessId: b.id,
    name: name.trim().slice(0, 40),
    phone: p,
    creditLimitPesewas: b.defaultCreditLimitPesewas,
    note: "",
    createdAt: now.toISOString(),
  };
  s.customers.push(c);
  save();
  return c;
}

export function setCreditLimit(businessId: string, customerId: string, limitPesewas: number, ctx: ActorCtx): Customer {
  if (ctx.role !== "owner") throw new OrderError("owner_only", "Only the owner can change a credit limit.");
  const c = db().customers.find((x) => x.id === customerId && x.businessId === businessId);
  if (!c) throw new OrderError("not_found", "Customer not found.");
  if (!(Number.isInteger(limitPesewas) && limitPesewas >= 0 && limitPesewas <= 100_000)) throw new OrderError("bad_amount", "Pick a limit between GH₵ 0 and 1,000.");
  c.creditLimitPesewas = limitPesewas;
  save();
  return c;
}

export function recordRepayment(
  businessId: string,
  customerId: string,
  input: { amountPesewas: number; method: "cash" | "momo"; momoTxnLast4?: string; note?: string },
  ctx: ActorCtx,
  now = new Date(),
): CreditEntry {
  const c = db().customers.find((x) => x.id === customerId && x.businessId === businessId);
  if (!c) throw new OrderError("not_found", "Customer not found.");
  const amt = Math.trunc(input.amountPesewas);
  if (!(amt > 0)) throw new OrderError("bad_amount", "Enter the amount paid.");
  const bal = balanceOf(c.id);
  if (amt > bal) throw new OrderError("too_much", `They only owe ${(bal / 100).toFixed(2)}.`);
  const txn = (input.momoTxnLast4 ?? "").replace(/\D/g, "");
  if (input.method === "momo" && !/^\d{4}$/.test(txn)) {
    throw new OrderError("txn_required", "Enter the last 4 digits of the MoMo transaction ID from your SMS.");
  }
  const e: CreditEntry = {
    id: uuid(),
    businessId,
    customerId: c.id,
    orderId: null,
    type: "repayment",
    amountPesewas: -amt,
    method: input.method,
    momoTxnLast4: input.method === "momo" ? txn : "",
    staffId: ctx.actor,
    note: (input.note ?? "").slice(0, 120),
    createdAt: now.toISOString(),
  };
  db().credit.push(e);
  save();
  return e;
}

// ---- Orders --------------------------------------------------------------

export interface CartLine {
  variantId: string;
  qty: number;
  modifierIds: string[];
  note?: string;
}

export interface CreateOrderInput {
  businessId: string;
  source: OrderSource;
  lines: CartLine[];
  customerName?: string;
  customerPhone?: string;
  phoneLast4?: string;
  deviceId?: string;
  note?: string;
  /** Short reference, e.g. "Room 12, Hall 3". */
  pickupNote?: string;
  createdBy: Actor;
  /** How the customer says they'll pay. "online" adds the online charge. */
  payIntent?: "online" | "cash" | "momo";
  /** The number the customer will pay MoMo from (required for "momo"). */
  momoPayerNumber?: string;
  /** 0 = now, or minutes from now. */
  pickupInMin?: number;
  /** Quick Add: the vendor took full payment while entering the order. */
  paidNow?: { method: "cash" | "momo_manual"; momoTxnLast4?: string };
  /** Taken with no data (spec exception 6): Z code from the phone, synced later. */
  offline?: { code: string; clientId: string; createdAt: string };
}

const OFFLINE_CODE_RE = /^Z\d{3}$/;

/** Spam control: only UNPAID holds are capped. Paid orders are never limited. */
const MAX_UNPAID_QR_ORDERS = 5;

export function createOrder(input: CreateOrderInput, now = new Date(), ctx?: ActorCtx): Order {
  const s = db();
  const b = mustBusiness(input.businessId);
  const off = input.offline;
  if (off) {
    if (input.source === "qr") throw new OrderError("bad_source", "Only recorded orders can be taken offline.");
    if (!off.clientId || off.clientId.length > 64) throw new OrderError("bad_offline", "Missing offline id.");
    // Sent twice (flaky data)? Hand back the one already saved.
    const dup = s.orders.find((o) => o.businessId === b.id && o.clientId === off.clientId);
    if (dup) return dup;
    // Keep the real time it was taken, within the last day and never in the future.
    const at = Date.parse(off.createdAt);
    if (Number.isFinite(at) && at <= now.getTime() && now.getTime() - at < 86_400_000) now = new Date(at);
  }
  if (!b.isOpen && input.source === "qr") throw new OrderError("closed", "Closed – see you tomorrow.");
  if (input.source === "qr" && b.qrOrdersPaused) {
    throw new OrderError("paused", "Busy right now, please order at the counter.");
  }
  if (!input.lines.length) throw new OrderError("empty", "The order is empty.");
  if (input.lines.length > 30) throw new OrderError("too_big", "That's a lot! Please order at the counter.");

  const phone = (input.customerPhone ?? "").replace(/\D/g, "");
  const last4 = input.phoneLast4?.replace(/\D/g, "") || phone.slice(-4);
  if (input.source === "phone" && !/^\d{4}$/.test(last4)) {
    throw new OrderError("last4_required", "Enter the last 4 digits of the caller's number.");
  }

  let payer = "";
  if (input.payIntent === "momo" || input.payIntent === "online") {
    const n = normalizeGhPhone(input.momoPayerNumber || input.customerPhone || "");
    if (!n) throw new OrderError("payer_required", "Enter the MoMo number you'll pay from, e.g. 024 123 4567.");
    payer = n;
  }
  const pickupIn = Math.trunc(Number(input.pickupInMin ?? 0));
  if (![0, 15, 30].includes(pickupIn)) throw new OrderError("bad_pickup", "Pick now, 15 or 30 minutes.");

  // Spam control: at most 5 unpaid QR orders waiting per phone or device.
  // They expire after 10 minutes, so the cap frees itself; paid orders don't count.
  if (input.source === "qr" && input.payIntent !== "online") {
    const open = s.orders.filter(
      (o) =>
        o.businessId === b.id &&
        o.status === "awaiting_payment" &&
        o.paymentStatus !== "paid" &&
        ((input.deviceId && o.deviceId === input.deviceId) || (phone && o.customerPhone === phone)),
    );
    if (open.length >= MAX_UNPAID_QR_ORDERS) {
      throw new OrderError("too_many_open", `You have ${open.length} orders waiting for payment. Pay for those at the counter first, or put everything in one order.`);
    }
  }

  // Prices are computed here from the menu, never trusted from the client.
  const orderId = uuid();
  const items: OrderItem[] = input.lines.map((line) => {
    const variant = s.variants.find((v) => v.id === line.variantId);
    const item = variant && s.menuItems.find((m) => m.id === variant.menuItemId && m.businessId === b.id);
    if (!variant || !item) throw new OrderError("bad_item", "Something in the order is no longer on the menu.");
    if (!item.isAvailable) throw new OrderError("sold_out", `${item.name} just sold out.`);
    const qty = Math.trunc(line.qty);
    if (!(qty >= 1 && qty <= 20)) throw new OrderError("bad_qty", "Pick between 1 and 20.");
    const mods = [...new Set(line.modifierIds)].map((id) => {
      const m = s.modifiers.find((x) => x.id === id && x.businessId === b.id);
      if (!m) throw new OrderError("bad_modifier", "Unknown extra.");
      return { id: m.id, label: m.label, priceDeltaPesewas: m.priceDeltaPesewas, group: m.group };
    });
    return {
      id: uuid(),
      orderId,
      variantId: variant.id,
      itemName: item.name,
      variantLabel: variant.label,
      qty,
      unitPricePesewas: variant.pricePesewas + mods.reduce((t, m) => t + m.priceDeltaPesewas, 0),
      modifiers: mods,
      note: (line.note ?? "").slice(0, 80),
    };
  });

  // Daily code: atomic per-(business, day) counter. See machine.ts.
  const serviceDate = serviceDateFor(now, b.timezone);
  const counterKey = `${b.id}:${serviceDate}`;
  const taken = (c: string) => s.orders.some((o) => o.businessId === b.id && o.serviceDate === serviceDate && o.dayCode === c);
  const seq = (s.dayCounters[counterKey] ?? 0) + 1;
  let dayCode = formatDayCode(serviceDate, seq);
  if (off) {
    // Z codes never clash with online letters. Two phones offline at once: next free Z.
    const want = String(off.code).toUpperCase().replace(/[^A-Z0-9]/g, "");
    dayCode = OFFLINE_CODE_RE.test(want) ? want : "Z001";
    for (let n = Number(dayCode.slice(1)); taken(dayCode) && n < 999; ) dayCode = "Z" + String(++n).padStart(3, "0");
  }
  if (taken(dayCode)) throw new OrderError("code_clash", "Please try again.");

  // Link to the customer book automatically by phone number.
  const normPhone = normalizeGhPhone(phone) ?? (payer || null);
  const customer = normPhone ? s.customers.find((c) => c.businessId === b.id && c.phone === normPhone) : undefined;

  const startStatus: OrderStatus = input.source === "qr" ? "awaiting_payment" : "queued";
  const subtotal = items.reduce((t, i) => t + i.unitPricePesewas * i.qty, 0);
  // Online charge: once per order, never per item, never for counter payments.
  const onlineFee = input.payIntent === "online" ? b.onlineFeePesewas : 0;
  let order: Order = {
    id: orderId,
    businessId: b.id,
    serviceDate,
    dayCode,
    source: input.source,
    customerName: (input.customerName ?? "").trim().slice(0, 40),
    customerPhone: phone,
    phoneLast4: last4,
    deviceId: input.deviceId ?? "",
    ...(off ? { clientId: off.clientId } : {}),
    status: startStatus,
    paymentMethod: null,
    paymentStatus: "unpaid",
    totalPesewas: subtotal + onlineFee,
    onlineFeePesewas: onlineFee,
    receiptToken: randomBytes(20).toString("base64url"), // 160 bits
    reference: makeReference(b.refPrefix, serviceDate, dayCode, randomBytes(3)),
    momoPayerNumber: payer,
    momoTxnLast4: "",
    pickupAt: pickupIn ? new Date(now.getTime() + pickupIn * 60_000).toISOString() : null,
    pickupNote: (input.pickupNote ?? "").trim().slice(0, 40),
    amountReceivedPesewas: null,
    waivedPesewas: 0,
    waiveReason: "",
    owedPesewas: 0,
    customerId: customer?.id ?? null,
    note: (input.note ?? "").slice(0, 200),
    createdBy: input.createdBy,
    createdAt: now.toISOString(),
    paidAt: null,
    readyAt: null,
    collectedAt: null,
    cancelReason: "",
    items,
  };

  const events: OrderEvent[] = [
    {
      id: uuid(),
      businessId: b.id,
      orderId,
      actor: input.createdBy,
      fromStatus: null,
      toStatus: startStatus,
      at: order.createdAt,
      meta: { kind: "created", source: input.source },
    },
  ];
  let credit: CreditEntry[] = [];

  if (input.paidNow) {
    const r = paymentPatch(order, { method: input.paidNow.method, momoTxnLast4: input.paidNow.momoTxnLast4 }, ctx ?? { actor: input.createdBy, role: "staff" }, now);
    order = r.order;
    events.push(...r.events);
    credit = r.credit;
  }

  // Commit everything together.
  if (!off) s.dayCounters[counterKey] = seq;
  s.orders.push(order);
  s.events.push(...events);
  s.credit.push(...credit);
  save();
  return order;
}

// ---- Confirm payment: full, short (waive / owe) or on credit -------------

export const WAIVE_REASONS = ["Short", "Regular", "Staff meal", "Other"] as const;

export interface ConfirmPaymentInput {
  method: "cash" | "momo_manual" | "credit";
  momoTxnLast4?: string;
  /** Cash/MoMo actually received. Defaults to the full total. */
  amountReceivedPesewas?: number;
  /** What to do when less than the total was received. */
  shortfall?: "waive" | "owe";
  waiveReason?: string;
  /** Needed to owe or to sell on credit. */
  customer?: { id: string } | { name: string; phone: string };
  /** Owner's PIN, when a staff member goes over a limit. */
  ownerPin?: string;
}

function resolveCustomer(order: Order, input: ConfirmPaymentInput, now: Date): Customer {
  const s = db();
  if (input.customer && "id" in input.customer) {
    const id = input.customer.id;
    const c = s.customers.find((x) => x.id === id && x.businessId === order.businessId);
    if (!c) throw new OrderError("not_found", "Customer not found.");
    return c;
  }
  if (input.customer) return upsertCustomer(order.businessId, String(input.customer.name ?? ""), String(input.customer.phone ?? ""), now);
  if (order.customerId) return s.customers.find((c) => c.id === order.customerId)!;
  throw new OrderError("customer_required", "Pick or add the customer first.");
}

function paymentPatch(
  order: Order,
  input: ConfirmPaymentInput,
  ctx: ActorCtx,
  now: Date,
): { order: Order; events: OrderEvent[]; credit: CreditEntry[] } {
  if (order.paymentStatus === "paid") throw new OrderError("already_paid", "Already paid.");
  if (order.status === "cancelled" || order.status === "expired") throw new OrderError("not_allowed", `This order is ${order.status}.`);
  const b = mustBusiness(order.businessId);
  const total = order.totalPesewas;
  const credit: CreditEntry[] = [];
  let received = 0;
  let waived = 0;
  let owed = 0;
  let waiveReason = "";
  let customer: Customer | null = null;
  let txn = "";
  const method: PaymentMethod = input.method;

  const entry = (type: CreditEntry["type"], amount: number): CreditEntry => ({
    id: uuid(),
    businessId: order.businessId,
    customerId: customer!.id,
    orderId: order.id,
    type,
    amountPesewas: amount,
    method: null,
    momoTxnLast4: "",
    staffId: ctx.actor,
    note: `Order ${order.dayCode}`,
    createdAt: now.toISOString(),
  });
  const checkLimit = (c: Customer, add: number) => {
    const bal = balanceOf(c.id);
    if (bal + add > c.creditLimitPesewas && !ownerApproves(order.businessId, ctx, input.ownerPin)) {
      throw new OrderError("owner_pin_required", `This takes ${c.name} over their credit limit of GH₵ ${(c.creditLimitPesewas / 100).toFixed(0)}. Owner's PIN needed.`, {
        balance: bal,
        limit: c.creditLimitPesewas,
      });
    }
  };

  if (method === "credit") {
    customer = resolveCustomer(order, input, now);
    checkLimit(customer, total);
    owed = total;
    credit.push(entry("credit_sale", total));
  } else {
    const raw = input.amountReceivedPesewas ?? total;
    received = Math.min(total, Math.max(0, Math.trunc(Number(raw) || 0)));
    const diff = total - received;
    txn = (input.momoTxnLast4 ?? "").replace(/\D/g, "");
    if (method === "momo_manual" && received > 0 && !/^\d{4}$/.test(txn)) {
      throw new OrderError("txn_required", "Enter the last 4 digits of the MoMo transaction ID from your SMS.");
    }
    if (diff > 0) {
      if (input.shortfall === "waive") {
        waiveReason = (input.waiveReason ?? "").trim();
        if (!waiveReason) throw new OrderError("reason_required", "Pick a reason for the waiver.");
        if (diff > b.staffWaiveLimitPesewas && !ownerApproves(order.businessId, ctx, input.ownerPin)) {
          throw new OrderError("owner_pin_required", `Waivers over GH₵ ${(b.staffWaiveLimitPesewas / 100).toFixed(0)} need the owner's PIN.`);
        }
        waived = diff;
      } else if (input.shortfall === "owe") {
        customer = resolveCustomer(order, input, now);
        checkLimit(customer, diff);
        owed = diff;
        credit.push(entry("short_payment", diff));
      } else {
        throw new OrderError("shortfall_choice", "Less than the total: waive the difference or put it on the customer's balance.");
      }
    }
  }

  let next: Order = {
    ...order,
    paymentStatus: "paid",
    paymentMethod: method,
    momoTxnLast4: method === "momo_manual" ? txn : "",
    paidAt: now.toISOString(),
    amountReceivedPesewas: received,
    waivedPesewas: waived,
    waiveReason,
    owedPesewas: owed,
    customerId: customer?.id ?? order.customerId,
    customerName: order.customerName || customer?.name || "",
  };
  const events: OrderEvent[] = [
    {
      id: uuid(),
      businessId: order.businessId,
      orderId: order.id,
      actor: ctx.actor,
      fromStatus: order.status,
      toStatus: order.status,
      at: next.paidAt!,
      meta: {
        kind: "payment",
        from: order.paymentStatus,
        to: "paid",
        method,
        received,
        ...(waived ? { waived, waiveReason } : {}),
        ...(owed ? { owed, customerId: customer?.id } : {}),
        ...(input.ownerPin ? { ownerApproved: true } : {}),
      },
    },
  ];
  if (next.status === "awaiting_payment") {
    const t = applyTransition(next, "queued", { actor: ctx.actor, now });
    next = t.order;
    events.push(t.event);
  }
  return { order: next, events, credit };
}

function findOrder(businessId: string, orderId: string): Order {
  const o = db().orders.find((x) => x.id === orderId && x.businessId === businessId);
  if (!o) throw new OrderError("not_found", "Order not found.");
  return o;
}

function replaceOrder(next: Order, events: OrderEvent[], credit: CreditEntry[] = []) {
  const s = db();
  s.orders[s.orders.findIndex((o) => o.id === next.id)] = next;
  s.events.push(...events);
  s.credit.push(...credit);
  save();
}

export function confirmPayment(businessId: string, orderId: string, input: ConfirmPaymentInput, ctx: ActorCtx, now = new Date()): Order {
  const r = paymentPatch(findOrder(businessId, orderId), input, ctx, now);
  replaceOrder(r.order, r.events, r.credit);
  return r.order;
}

/** The one entry point for vendor status changes. */
export function transitionOrder(
  businessId: string,
  orderId: string,
  to: OrderStatus,
  actor: Actor,
  opts: { reason?: string; refundMethod?: PaymentMethod } = {},
  now = new Date(),
): Order {
  if (to === "collected") throw new OrderError("use_collect", "Hand over through the pickup check.");
  const order = findOrder(businessId, orderId);
  const t = applyTransition(order, to, { actor, now, reason: opts.reason });
  let next = t.order;
  if (to === "cancelled" && order.paymentStatus === "paid") {
    const refund: Refund = {
      id: uuid(),
      businessId,
      orderId,
      amountPesewas: order.amountReceivedPesewas ?? order.totalPesewas,
      method: opts.refundMethod ?? order.paymentMethod ?? "cash",
      by: actor,
      at: now.toISOString(),
    };
    db().refunds.push(refund);
    next = { ...next, paymentStatus: "refunded" };
    t.event.meta = { ...t.event.meta, refund };
    // Anything put on a customer's balance for this order is written off.
    if (order.owedPesewas > 0 && order.customerId) {
      db().credit.push({
        id: uuid(),
        businessId,
        customerId: order.customerId,
        orderId,
        type: "write_off",
        amountPesewas: -order.owedPesewas,
        method: null,
        momoTxnLast4: "",
        staffId: actor,
        note: `Order ${order.dayCode} cancelled`,
        createdAt: now.toISOString(),
      });
    }
  }
  replaceOrder(next, [t.event]);
  return next;
}

/**
 * "Can't make" (spec exception 3): swap one line of an open order for another item.
 * Same price or cheaper only; when the order is paid, the difference gets a refund record.
 * Dearer swaps are refused: cancel and re-order instead, so money always matches.
 */
export function swapOrderItem(businessId: string, orderId: string, orderItemId: string, variantId: string, actor: Actor, now = new Date()): Order {
  const s = db();
  const order = findOrder(businessId, orderId);
  if (!["awaiting_payment", "queued", "preparing", "ready"].includes(order.status)) throw new OrderError("bad_state", "This order can't be changed any more.");
  const line = order.items.find((i) => i.id === orderItemId);
  if (!line) throw new OrderError("not_found", "That item isn't on this order.");
  const variant = s.variants.find((v) => v.id === variantId);
  const item = variant && s.menuItems.find((m) => m.id === variant.menuItemId && m.businessId === businessId);
  if (!variant || !item) throw new OrderError("not_found", "Pick something from the menu.");
  if (!item.isAvailable) throw new OrderError("sold_out", `${item.name} is sold out too.`);
  const mods = item.category === "Drinks" ? [] : line.modifiers.filter((m) => s.modifiers.some((x) => x.id === m.id && x.businessId === businessId));
  const unit = variant.pricePesewas + mods.reduce((t, m) => t + m.priceDeltaPesewas, 0);
  if (unit > line.unitPricePesewas) throw new OrderError("costs_more", "That costs more. Cancel this order and record a new one instead.");
  const diff = (line.unitPricePesewas - unit) * line.qty;
  const items = order.items.map((i) => (i.id === line.id ? { ...i, variantId: variant.id, itemName: item.name, variantLabel: variant.label, unitPricePesewas: unit, modifiers: mods } : i));
  const next: Order = { ...order, items, totalPesewas: order.totalPesewas - diff };
  const meta: Record<string, unknown> = { swap: { from: `${line.variantLabel} ${line.itemName}`, to: `${variant.label} ${item.name}`, qty: line.qty, diffPesewas: diff } };
  if (diff > 0 && order.paymentStatus === "paid") {
    const refund: Refund = { id: uuid(), businessId, orderId, amountPesewas: diff, method: order.paymentMethod ?? "cash", by: actor, at: now.toISOString() };
    s.refunds.push(refund);
    meta.refund = refund;
  }
  const event = { id: uuid(), businessId, orderId, actor, fromStatus: order.status, toStatus: order.status, at: now.toISOString(), meta };
  replaceOrder(next, [event]);
  return next;
}

/** Bulk "Start all" for rush hour. Each order still gets its own event. */
export function startOrders(businessId: string, ids: string[], actor: Actor, now = new Date()): Order[] {
  return ids.map((id) => transitionOrder(businessId, id, "preparing", actor, {}, now));
}

export function expireStale(now = new Date()) {
  const s = db();
  let changed = false;
  for (const o of s.orders) {
    if (o.status === "awaiting_payment" && o.paymentStatus !== "paid" && now.getTime() >= expiresAtMs(o)) {
      const t = applyTransition(o, "expired", { actor: "system", now });
      Object.assign(o, t.order);
      s.events.push(t.event);
      changed = true;
    }
  }
  if (changed) save();
}

// ---- Pickup verification (spec section 5 & journey F) --------------------

export type PickupProof = { token: string } | { check: string };

export interface PickupCheck {
  order: Order;
  /** What the vendor must ask for when there's no receipt token. */
  needs: "none" | "last4" | "name" | "slip";
}

export function checkKind(o: Pick<Order, "source" | "phoneLast4" | "customerName">): PickupCheck["needs"] {
  if (o.source === "phone" || (o.source === "qr" && o.phoneLast4)) return "last4";
  if (o.customerName) return "name";
  return "slip";
}

export function findByToken(businessId: string, orderId: string, token: string): PickupCheck {
  const o = db().orders.find((x) => x.id === orderId);
  if (!o || o.businessId !== businessId || !safeEqual(o.receiptToken, token)) {
    throw new OrderError("bad_receipt", "This receipt isn't valid for this stand.");
  }
  return { order: o, needs: "none" };
}

export function findByCode(businessId: string, code: string, now = new Date()): PickupCheck {
  const b = mustBusiness(businessId);
  const today = serviceDateFor(now, b.timezone);
  const c = code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
  // Either today's pickup code (A042) or the permanent reference (SHW-261214-A042-7KQ).
  const o = REFERENCE_RE.test(c)
    ? db().orders.find((x) => x.businessId === businessId && x.reference === c)
    : db().orders.find((x) => x.businessId === businessId && x.serviceDate === today && x.dayCode === c);
  if (!o) throw new OrderError("not_found", REFERENCE_RE.test(c) ? `No order with reference ${c}.` : `No order ${c} today.`);
  return { order: o, needs: checkKind(o) };
}

function norm(s: string) {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Hand over. Re-verifies the proof on the server: the code alone never releases food. */
/**
 * Walk-in, paid, food handed over at the counter in the same moment (one person
 * serving). Still walks every step of the state machine, so each is logged.
 */
export function serveNow(businessId: string, orderId: string, actor: Actor, now = new Date()): Order {
  let o = findOrder(businessId, orderId);
  if (o.source !== "walk_in") throw new OrderError("not_allowed", "Only walk-ins are handed over on the spot.");
  const events: OrderEvent[] = [];
  for (const to of ["preparing", "ready", "collected"] as const) {
    const t = applyTransition(o, to, { actor, now }, to === "collected" ? { verifiedBy: "at_counter" } : {});
    o = t.order;
    events.push(t.event);
  }
  replaceOrder(o, events);
  return o;
}

/** One tap "Ready" for a paid order that was never started: logs preparing, then ready. */
export function markReady(businessId: string, orderId: string, actor: Actor, now = new Date()): Order {
  let o = findOrder(businessId, orderId);
  if (o.status !== "queued") return transitionOrder(businessId, orderId, "ready", actor, {}, now);
  const events: OrderEvent[] = [];
  for (const to of ["preparing", "ready"] as const) {
    const t = applyTransition(o, to, { actor, now });
    o = t.order;
    events.push(t.event);
  }
  replaceOrder(o, events);
  return o;
}

export function collectOrder(businessId: string, orderId: string, proof: PickupProof, actor: Actor, now = new Date()): Order {
  const order = findOrder(businessId, orderId);
  let method: string;
  if ("token" in proof) {
    if (!safeEqual(order.receiptToken, proof.token)) throw new OrderError("bad_receipt", "Receipt doesn't match.");
    method = "receipt_qr";
  } else {
    const needs = checkKind(order);
    const given = proof.check ?? "";
    const ok =
      needs === "last4"
        ? given.replace(/\D/g, "") === order.phoneLast4
        : needs === "name"
          ? norm(given) === norm(order.customerName)
          : given === "slip";
    if (!ok) throw new OrderError("check_failed", needs === "last4" ? "Last 4 digits don't match." : "Name doesn't match.");
    method = needs;
  }
  const t = applyTransition(order, "collected", { actor, now }, { verifiedBy: method });
  replaceOrder(t.order, [t.event]);
  return t.order;
}

// ---- Reads ----------------------------------------------------------------

export function getReceipt(orderId: string, token: string, now = new Date()): ReceiptView | null {
  expireStale(now);
  const o = db().orders.find((x) => x.id === orderId);
  if (!o || !safeEqual(o.receiptToken, token)) return null;
  const b = mustBusiness(o.businessId);
  return {
    id: o.id,
    dayCode: o.dayCode,
    reference: o.reference,
    status: o.status,
    paymentStatus: o.paymentStatus,
    paymentMethod: o.paymentMethod,
    subtotalPesewas: o.totalPesewas - o.onlineFeePesewas,
    onlineFeePesewas: o.onlineFeePesewas,
    totalPesewas: o.totalPesewas,
    momoTxnLast4: o.momoTxnLast4,
    momoPayerMasked: o.momoPayerNumber ? `${o.momoPayerNumber.slice(0, 3)}•••••${o.momoPayerNumber.slice(-4)}` : "",
    pickupAt: o.pickupAt,
    pickupNote: o.pickupNote,
    customerName: o.customerName,
    createdAt: o.createdAt,
    paidAt: o.paidAt,
    readyAt: o.readyAt,
    collectedAt: o.collectedAt,
    expiresAt: o.status === "awaiting_payment" ? new Date(expiresAtMs(o)).toISOString() : null,
    items: o.items,
    business: toPublicBusiness(b),
  };
}

/**
 * Customer says "I've sent the MoMo" (exception 2). Only flags the order as pending
 * and gives 10 more minutes: it is never paid until the vendor sees her own SMS.
 */
export function customerSaysSent(orderId: string, token: string, now = new Date()): ReceiptView | null {
  expireStale(now);
  const o = db().orders.find((x) => x.id === orderId);
  if (!o || !safeEqual(o.receiptToken, token)) return null;
  if (o.status === "awaiting_payment" && o.paymentStatus === "unpaid") {
    o.paymentStatus = "pending";
    db().events.push({ id: uuid(), businessId: o.businessId, orderId: o.id, actor: "customer", fromStatus: o.status, toStatus: o.status, at: now.toISOString(), meta: { kind: "customer_says_sent" } });
    save();
  }
  return getReceipt(orderId, token, now);
}

export function getQueue(businessId: string, now = new Date()): Order[] {
  expireStale(now);
  const b = mustBusiness(businessId);
  const today = serviceDateFor(now, b.timezone);
  return db().orders.filter(
    (o) => o.businessId === businessId && (!TERMINAL.includes(o.status) || (o.serviceDate === today && o.status === "collected")),
  );
}

// ---- Today / Close day (journey G) ----------------------------------------

export function getToday(businessId: string, now = new Date()) {
  expireStale(now);
  const s = db();
  const b = mustBusiness(businessId);
  const today = serviceDateFor(now, b.timezone);
  const isToday = (iso: string) => serviceDateFor(new Date(iso), b.timezone) === today;
  const orders = s.orders.filter((o) => o.businessId === b.id && o.serviceDate === today);
  const paid = orders.filter((o) => o.paymentStatus === "paid");
  const sum = (xs: number[]) => xs.reduce((t, x) => t + x, 0);
  const byMethod = (m: PaymentMethod) => sum(paid.filter((o) => o.paymentMethod === m).map((o) => (m === "online" ? o.totalPesewas : o.amountReceivedPesewas ?? 0)));
  const credit = s.credit.filter((e) => e.businessId === b.id && isToday(e.createdAt));
  const repaid = credit.filter((e) => e.type === "repayment");
  const repaidCash = -sum(repaid.filter((e) => e.method === "cash").map((e) => e.amountPesewas));
  const repaidMomo = -sum(repaid.filter((e) => e.method === "momo").map((e) => e.amountPesewas));
  const refunds = s.refunds.filter((r) => r.businessId === b.id && isToday(r.at));
  const cashRefunds = sum(refunds.filter((r) => r.method === "cash").map((r) => r.amountPesewas));
  const counts = new Map<string, number>();
  for (const o of orders.filter((x) => x.paymentStatus === "paid")) for (const i of o.items) counts.set(i.itemName, (counts.get(i.itemName) ?? 0) + i.qty);

  const cash = byMethod("cash");
  const momo = byMethod("momo_manual");
  const online = byMethod("online");
  return {
    date: today,
    isOpen: b.isOpen,
    qrOrdersPaused: b.qrOrdersPaused,
    orders: orders.filter((o) => o.status !== "expired").length,
    inQueue: orders.filter((o) => !TERMINAL.includes(o.status)).length,
    awaitingPayment: orders.filter((o) => o.status === "awaiting_payment").length,
    ready: orders.filter((o) => o.status === "ready").length,
    collected: orders.filter((o) => o.status === "collected").length,
    cancelled: orders.filter((o) => o.status === "cancelled").length,
    sales: cash + momo + online,
    cash,
    momo,
    online,
    waived: sum(paid.map((o) => o.waivedPesewas)),
    creditGiven: sum(credit.filter((e) => e.type === "credit_sale" || e.type === "short_payment").map((e) => e.amountPesewas)),
    creditRepaid: repaidCash + repaidMomo,
    repaidCash,
    repaidMomo,
    refunds: sum(refunds.map((r) => r.amountPesewas)),
    expectedCash: cash + repaidCash - cashRefunds,
    expectedMomo: momo + repaidMomo,
    list: [...orders].sort((a, z) => z.createdAt.localeCompare(a.createdAt)).map(vendorView),
    best: { today: getBestSellers(b.id, 1, now), week: getBestSellers(b.id, 7, now) },
    topItems: [...counts.entries()].sort((a, z) => z[1] - a[1]).slice(0, 4).map(([name, qty]) => ({ name, qty })),
    totalOwed: listCustomers(b.id).totalOwed,
    closed: s.dayCloses.find((d) => d.businessId === b.id && d.serviceDate === today) ?? null,
  };
}

/** Most-ordered items over the last `days` service days (paid orders only). */
export function getBestSellers(businessId: string, days: number, now = new Date()) {
  const s = db();
  const b = mustBusiness(businessId);
  const since = serviceDateFor(new Date(now.getTime() - (days - 1) * 86_400_000), b.timezone);
  const rows = new Map<string, { name: string; qty: number; revenue: number; orders: number }>();
  for (const o of s.orders) {
    if (o.businessId !== b.id || o.paymentStatus !== "paid" || o.serviceDate < since) continue;
    const seen = new Set<string>();
    for (const i of o.items) {
      const r = rows.get(i.itemName) ?? { name: i.itemName, qty: 0, revenue: 0, orders: 0 };
      r.qty += i.qty;
      r.revenue += i.qty * i.unitPricePesewas;
      if (!seen.has(i.itemName)) r.orders += 1;
      seen.add(i.itemName);
      rows.set(i.itemName, r);
    }
  }
  return [...rows.values()]
    .sort((a, z) => z.qty - a.qty || z.revenue - a.revenue)
    .slice(0, 5)
    .map((r) => {
      const m = s.menuItems.find((x) => x.businessId === b.id && x.name === r.name);
      return { ...r, itemId: m?.id ?? null, imageUrl: m?.imageUrl ?? null, isAvailable: m?.isAvailable ?? false };
    });
}

/** Owner: end every staff session, e.g. after a phone is lost. */
export function signOutAllDevices(businessId: string, ctx: ActorCtx, now = new Date()) {
  if (ctx.role !== "owner") throw new OrderError("owner_only", "Only the owner can sign out every device.");
  const b = mustBusiness(businessId);
  b.sessionsValidAfter = now.toISOString();
  save();
  return { ok: true };
}

export function closeDay(businessId: string, countedCash: number, note: string, ctx: ActorCtx, now = new Date()): DayClose {
  if (ctx.role !== "owner") throw new OrderError("owner_only", "Only the owner can close the day.");
  const t = getToday(businessId, now);
  if (t.closed) throw new OrderError("already_closed", "Today is already closed.");
  const counted = Math.trunc(countedCash);
  if (!(counted >= 0)) throw new OrderError("bad_amount", "Enter the cash you counted.");
  if (counted !== t.expectedCash && !note.trim()) throw new OrderError("note_required", "Cash doesn't match. Add a short note about the difference.");
  const close: DayClose = {
    businessId,
    serviceDate: t.date,
    expectedCash: t.expectedCash,
    countedCash: counted,
    expectedMomo: t.expectedMomo,
    expectedOnline: t.online,
    totalWaived: t.waived,
    totalOwed: t.creditGiven,
    creditRepaid: t.creditRepaid,
    note: note.trim().slice(0, 200),
    closedBy: ctx.actor,
    closedAt: now.toISOString(),
  };
  db().dayCloses.push(close);
  const b = mustBusiness(businessId);
  b.isOpen = false;
  save();
  return close;
}

// ---- Menu management (owner) ---------------------------------------------

export interface MenuItemInput {
  name: string;
  category: string;
  description: string;
  imageUrl?: string;
  tint?: MenuItem["tint"];
  isFeatured?: boolean;
  /** Sizes and prices; ids keep existing variants so old orders stay linked. */
  variants: { id?: string; label: string; pricePesewas: number }[];
}

const TINTS: MenuItem["tint"][] = ["peach", "lavender", "lime", "butter", "mint", "sky"];

function cleanItem(input: MenuItemInput) {
  const name = input.name?.trim().slice(0, 40);
  if (!name) throw new OrderError("name_required", "Give the item a name.");
  const category = (input.category?.trim() || "Shawarma").slice(0, 24);
  if (!Array.isArray(input.variants) || !input.variants.length) throw new OrderError("price_required", "Add at least one size with a price.");
  if (input.variants.length > 5) throw new OrderError("too_many", "Up to 5 sizes.");
  const variants = input.variants.map((v) => {
    const label = (v.label?.trim() || "Regular").slice(0, 16);
    const p = Math.round(Number(v.pricePesewas));
    if (!(p > 0 && p <= 100_000)) throw new OrderError("bad_price", `Enter a price for ${label}.`);
    return { id: v.id, label, pricePesewas: p };
  });
  const img = input.imageUrl?.trim() ?? "";
  if (img && !/^(\/images\/|\/media\/|https:\/\/)/.test(img)) throw new OrderError("bad_image", "Use one of the photos or upload one.");
  return { name, category, description: (input.description ?? "").trim().slice(0, 120), imageUrl: img || undefined, variants };
}

function artFor(category: string, name: string) {
  const n = name.toLowerCase();
  if (category === "Drinks") return n.includes("sobolo") ? "sobolo" : "cola";
  if (category === "Fries") return n.includes("loaded") ? "fries-loaded" : "fries";
  return n.includes("beef") ? "shawarma-beef" : n.includes("mix") ? "shawarma-mixed" : "shawarma-chicken";
}

export function addMenuItem(businessId: string, input: MenuItemInput, ctx: ActorCtx) {
  if (ctx.role !== "owner") throw new OrderError("owner_only", "Only the owner can change the menu.");
  const s = db();
  const c = cleanItem(input);
  const mine = s.menuItems.filter((m) => m.businessId === businessId);
  const id = uuid();
  const item: MenuItem = {
    id,
    businessId,
    name: c.name,
    category: c.category,
    description: c.description,
    emoji: c.category === "Drinks" ? "🥤" : c.category === "Fries" ? "🍟" : "🌯",
    art: artFor(c.category, c.name),
    imageUrl: c.imageUrl,
    tint: input.tint && TINTS.includes(input.tint) ? input.tint : TINTS[mine.length % TINTS.length],
    isAvailable: true,
    isFeatured: !!input.isFeatured,
    sortOrder: Math.max(0, ...mine.map((m) => m.sortOrder)) + 1,
  };
  s.menuItems.push(item);
  c.variants.forEach((v) => s.variants.push({ id: uuid(), menuItemId: id, label: v.label, pricePesewas: v.pricePesewas }));
  save();
  return item;
}

export function updateMenuItem(businessId: string, itemId: string, input: MenuItemInput, ctx: ActorCtx) {
  if (ctx.role !== "owner") throw new OrderError("owner_only", "Only the owner can change the menu.");
  const s = db();
  const item = s.menuItems.find((m) => m.id === itemId && m.businessId === businessId);
  if (!item) throw new OrderError("not_found", "Item not found.");
  const c = cleanItem(input);
  Object.assign(item, {
    name: c.name,
    category: c.category,
    description: c.description,
    imageUrl: c.imageUrl,
    isFeatured: input.isFeatured ?? item.isFeatured,
    tint: input.tint && TINTS.includes(input.tint) ? input.tint : item.tint,
  });
  // Old variant rows are never deleted (old orders point at them); dropped
  // sizes are detached from the item instead.
  const keep = new Set<string>();
  for (const v of c.variants) {
    const existing = v.id ? s.variants.find((x) => x.id === v.id && x.menuItemId === item.id) : undefined;
    if (existing) {
      existing.label = v.label;
      existing.pricePesewas = v.pricePesewas;
      keep.add(existing.id);
    } else {
      const nv = { id: uuid(), menuItemId: item.id, label: v.label, pricePesewas: v.pricePesewas };
      s.variants.push(nv);
      keep.add(nv.id);
    }
  }
  for (const v of s.variants) if (v.menuItemId === item.id && !keep.has(v.id)) v.menuItemId = `retired:${item.id}`;
  save();
  return item;
}

/** Hide an item from the menu for good (kept in the data for old orders). */
export function archiveMenuItem(businessId: string, itemId: string, ctx: ActorCtx) {
  if (ctx.role !== "owner") throw new OrderError("owner_only", "Only the owner can change the menu.");
  const s = db();
  const item = s.menuItems.find((m) => m.id === itemId && m.businessId === businessId);
  if (!item) throw new OrderError("not_found", "Item not found.");
  item.businessId = `archived:${businessId}`;
  save();
  return item;
}

export function moveMenuItem(businessId: string, itemId: string, dir: -1 | 1, ctx: ActorCtx) {
  if (ctx.role !== "owner") throw new OrderError("owner_only", "Only the owner can change the menu.");
  const list = db().menuItems.filter((m) => m.businessId === businessId).sort((a, z) => a.sortOrder - z.sortOrder);
  const i = list.findIndex((m) => m.id === itemId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i].sortOrder, list[j].sortOrder] = [list[j].sortOrder, list[i].sortOrder];
  save();
}

export function setModifiers(businessId: string, chips: { id?: string; label: string; priceDeltaPesewas: number; group: Modifier["group"] }[], ctx: ActorCtx) {
  if (ctx.role !== "owner") throw new OrderError("owner_only", "Only the owner can change the menu.");
  if (chips.length > 8) throw new OrderError("too_many", "Keep it to 8 chips or fewer.");
  const s = db();
  const groups: Modifier["group"][] = ["pepper", "sauce", "extra", "prep"];
  const next: Modifier[] = chips.map((c, i) => {
    const label = c.label?.trim().slice(0, 24);
    if (!label) throw new OrderError("name_required", "Every chip needs a label.");
    const old = c.id ? s.modifiers.find((m) => m.id === c.id && m.businessId === businessId) : undefined;
    return {
      id: old?.id ?? uuid(),
      businessId,
      label,
      priceDeltaPesewas: Math.max(0, Math.min(10_000, Math.round(Number(c.priceDeltaPesewas) || 0))),
      group: groups.includes(c.group) ? c.group : "extra",
      sortOrder: i,
    };
  });
  // Removed chips are kept (old orders snapshot labels anyway) but detached.
  for (const m of s.modifiers) if (m.businessId === businessId && !next.some((n) => n.id === m.id)) m.businessId = `retired:${businessId}`;
  s.modifiers = [...s.modifiers.filter((m) => m.businessId !== businessId), ...next];
  save();
  return next;
}

export function listPhotos(): string[] {
  const dir = path.join(process.cwd(), "public", "images", "menu");
  const up = path.join(DATA_DIR, "uploads");
  const a = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).map((f) => `/images/menu/${f}`) : [];
  const local = fs.existsSync(up) ? fs.readdirSync(up).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)) : [];
  const b = [...new Set([...local, ...(remoteOn ? (db().uploads ?? []) : [])])].map((f) => `/media/${f}`);
  return [...a, ...b];
}

export function saveUpload(bytes: Uint8Array, type: string): string {
  const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : type === "image/jpeg" ? "jpg" : null;
  if (!ext) throw new OrderError("bad_image", "Use a JPG, PNG or WebP photo.");
  if (bytes.byteLength > 3 * 1024 * 1024) throw new OrderError("too_big", "Photo is over 3 MB. Pick a smaller one.");
  const dir = path.join(DATA_DIR, "uploads");
  fs.mkdirSync(dir, { recursive: true });
  const name = `${randomBytes(8).toString("hex")}.${ext}`;
  fs.writeFileSync(path.join(dir, name), bytes);
  if (remoteOn) {
    (g.__pendingFiles ??= []).push([name, bytes]);
    const st = db();
    st.uploads = [...(st.uploads ?? []), name];
    save();
  }
  return `/media/${name}`;
}

/** Owner view of the menu: every item, including sold-out ones. */
export function getAdminMenu(businessId: string) {
  const s = db();
  const items = s.menuItems
    .filter((m) => m.businessId === businessId)
    .sort((a, z) => a.sortOrder - z.sortOrder)
    .map((m) => ({ ...m, variants: s.variants.filter((v) => v.menuItemId === m.id) }));
  return { items, modifiers: s.modifiers.filter((m) => m.businessId === businessId).sort((a, z) => a.sortOrder - z.sortOrder), photos: listPhotos() };
}


// ---- Owner insights ------------------------------------------------------
// Sales over a period, compared with the period before. Paid orders only for
// money; expired (unpaid) QR orders are shown as lost demand.

export function getInsights(businessId: string, days: number, now = new Date()) {
  const s = db();
  const b = mustBusiness(businessId);
  const dateAt = (back: number) => serviceDateFor(new Date(now.getTime() - back * 86_400_000), b.timezone);
  // Completed days only: today is still running (it has its own page).
  const to = dateAt(1);
  const from = dateAt(days);
  const prevFrom = dateAt(2 * days);
  const mine = s.orders.filter((o) => o.businessId === b.id && o.serviceDate >= prevFrom && o.serviceDate <= to);
  const cur = mine.filter((o) => o.serviceDate >= from);
  const prev = mine.filter((o) => o.serviceDate < from);
  const paid = (xs: Order[]) => xs.filter((o) => o.paymentStatus === "paid" && o.status !== "cancelled");
  const money = (xs: Order[]) => paid(xs).reduce((t, o) => t + o.totalPesewas - o.waivedPesewas, 0);

  const P = paid(cur);
  const revenue = money(cur);
  const prevRevenue = money(prev);

  const series: { date: string; revenue: number; orders: number }[] = [];
  for (let i = days; i >= 1; i--) {
    const d = dateAt(i);
    const xs = P.filter((o) => o.serviceDate === d);
    series.push({ date: d, revenue: xs.reduce((t, o) => t + o.totalPesewas - o.waivedPesewas, 0), orders: xs.length });
  }

  const methods = { cash: 0, momo_manual: 0, online: 0, credit: 0 } as Record<PaymentMethod, number>;
  for (const o of P) if (o.paymentMethod) methods[o.paymentMethod] += o.totalPesewas - o.waivedPesewas;
  const channels = { qr: 0, phone: 0, walk_in: 0 } as Record<OrderSource, number>;
  for (const o of P) channels[o.source] += 1;

  const hours = Array.from({ length: 24 }, () => 0);
  for (const o of P) hours[Number(new Intl.DateTimeFormat("en-GB", { timeZone: b.timezone, hour: "2-digit", hour12: false }).format(new Date(o.createdAt))) % 24] += 1;

  const weekdays = Array.from({ length: 7 }, () => ({ revenue: 0, days: new Set<string>() }));
  for (const o of P) {
    const w = new Date(o.serviceDate + "T12:00:00Z").getUTCDay();
    weekdays[w].revenue += o.totalPesewas - o.waivedPesewas;
    weekdays[w].days.add(o.serviceDate);
  }

  const items = new Map<string, { name: string; qty: number; revenue: number }>();
  for (const o of P) for (const i of o.items) {
    const r = items.get(i.itemName) ?? { name: i.itemName, qty: 0, revenue: 0 };
    r.qty += i.qty;
    r.revenue += i.qty * i.unitPricePesewas;
    items.set(i.itemName, r);
  }
  const top = [...items.values()].sort((a, z) => z.revenue - a.revenue).slice(0, 6).map((r) => ({ ...r, imageUrl: s.menuItems.find((m) => m.businessId === b.id && m.name === r.name)?.imageUrl ?? null }));

  const mins = (a: string | null, z: string | null) => (a && z ? (Date.parse(z) - Date.parse(a)) / 60_000 : null);
  const avg = (xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => x !== null);
    return v.length ? Math.round(v.reduce((t, x) => t + x, 0) / v.length) : null;
  };
  const expired = cur.filter((o) => o.status === "expired");
  const devices = new Map<string, number>();
  for (const o of P) {
    const k = o.customerPhone || o.deviceId;
    if (k) devices.set(k, (devices.get(k) ?? 0) + 1);
  }
  const owed = s.credit.filter((c) => c.businessId === b.id).reduce((t, c) => t + c.amountPesewas, 0);

  return {
    days,
    from,
    to,
    revenue,
    orders: P.length,
    avgOrder: P.length ? Math.round(revenue / P.length) : 0,
    prevRevenue,
    prevOrders: paid(prev).length,
    series,
    methods,
    channels,
    hours,
    weekdays: weekdays.map((w) => (w.days.size ? Math.round(w.revenue / w.days.size) : 0)),
    top,
    waived: P.reduce((t, o) => t + o.waivedPesewas, 0),
    owed,
    lost: { count: expired.length, value: expired.reduce((t, o) => t + o.totalPesewas, 0) },
    cancelled: cur.filter((o) => o.status === "cancelled").length,
    prepMin: avg(P.map((o) => mins(o.paidAt, o.readyAt))),
    pickupMin: avg(P.map((o) => mins(o.readyAt, o.collectedAt))),
    returning: { customers: devices.size, repeat: [...devices.values()].filter((n) => n > 1).length },
  };
}
export type Insights = ReturnType<typeof getInsights>;

// ---- Outcome engine --------------------------------------------------------
// Turns the last 4 completed weeks into actions, each with the evidence, what to
// do, a rough weekly value where one can honestly be estimated, and where to go.
// Plus a prep forecast for the next open day (same weekday, last 4 weeks).

export interface Outcome {
  id: string;
  priority: "high" | "medium" | "low";
  title: string;
  why: string;
  action: string;
  /** Rough extra money per week, pesewas. null when there is no honest estimate. */
  weeklyPesewas: number | null;
  link?: { href: string; label: string };
}

export function getOutcomes(businessId: string, now = new Date()) {
  const s = db();
  const b = mustBusiness(businessId);
  const DAYS = 28;
  const dateAt = (back: number) => serviceDateFor(new Date(now.getTime() - back * 86_400_000), b.timezone);
  const from = dateAt(DAYS);
  const to = dateAt(1);
  const all = s.orders.filter((o) => o.businessId === b.id && o.serviceDate >= from && o.serviceDate <= to);
  const paid = all.filter((o) => o.paymentStatus === "paid" && o.status !== "cancelled");
  const openDays = new Set(paid.map((o) => o.serviceDate)).size || 1;
  const perWeek = (x: number) => Math.round((x / openDays) * 6); // 6 open days a week
  const sales = paid.reduce((t, o) => t + o.totalPesewas - o.waivedPesewas, 0);
  const out: Outcome[] = [];
  const hourOf = (iso: string) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: b.timezone, hour: "2-digit", hour12: false }).format(new Date(iso))) % 24;
  const priceOf = (name: string, label?: string) => {
    const m = s.menuItems.find((i) => i.businessId === b.id && i.name === name);
    const vs = m ? s.variants.filter((v) => v.menuItemId === m.id) : [];
    return (label ? vs.find((v) => v.label === label) : vs[0])?.pricePesewas ?? 0;
  };

  // 1. Unpaid QR orders that expired: food nobody paid for in time.
  const expired = all.filter((o) => o.status === "expired");
  if (expired.length >= 3) {
    const lost = expired.reduce((t, o) => t + o.totalPesewas, 0);
    out.push({
      id: "lost-orders",
      priority: "high",
      title: b.onlinePaymentsEnabled ? "Win back orders that expire unpaid" : "Turn on online payment",
      why: `${expired.length} QR orders (${cedis(lost)}) expired unpaid in 4 weeks.`,
      action: b.onlinePaymentsEnabled
        ? "On the menu, the line \"Want it ready when you arrive? Pay online\" is already showing. Remind customers at the counter that paying online saves the order."
        : "Customers who pay online can't let the order expire. Even if half of these had paid online, that is money you lost.",
      weeklyPesewas: perWeek(lost * 0.5),
      link: b.onlinePaymentsEnabled ? undefined : { href: "/paying", label: "How online pay works" },
    });
  }

  // 2. Add-ons: a drink or fries with the shawarma.
  const mainsOnly = paid.filter((o) => o.items.some((i) => /Shawarma/.test(i.itemName)));
  const withSide = mainsOnly.filter((o) => o.items.some((i) => /Fries|Sobolo|Cola|Drink/i.test(i.itemName) || i.itemName.includes("Combo")));
  const attach = mainsOnly.length ? withSide.length / mainsOnly.length : 1;
  if (mainsOnly.length >= 30 && attach < 0.45) {
    const target = 0.45;
    const drink = priceOf("Sobolo") || 1000;
    out.push({
      id: "add-ons",
      priority: "high",
      title: "Offer a drink with every shawarma",
      why: `Only ${Math.round(attach * 100)}% of shawarma orders include a drink or fries.`,
      action: `Ask "Sobolo with that?" at the counter, and feature the Combo on the menu. Getting to ${Math.round(target * 100)}% adds about one ${cedis(drink)} drink per ${Math.round(1 / (target - attach))} orders.`,
      weeklyPesewas: perWeek(mainsOnly.length * (target - attach) * drink),
      link: { href: "/v/menu", label: "Feature the Combo" },
    });
  }

  // 3. Small → Big.
  let small = 0, upgrade = 0;
  for (const o of paid) for (const i of o.items) if (i.variantLabel === "Small") {
    small += i.qty;
    upgrade += Math.max(0, priceOf(i.itemName, "Big") - i.unitPricePesewas) * i.qty;
  }
  const shawarmaQty = paid.reduce((t, o) => t + o.items.filter((i) => /Shawarma/.test(i.itemName)).reduce((u, i) => u + i.qty, 0), 0);
  if (shawarmaQty && small / shawarmaQty > 0.25 && upgrade > 0) {
    out.push({
      id: "upsize",
      priority: "medium",
      title: "Suggest Big instead of Small",
      why: `${Math.round((small / shawarmaQty) * 100)}% of shawarmas sold are Small.`,
      action: "Ask \"Big one for a little more?\". If 1 in 5 Small buyers says yes, that is the amount shown.",
      weeklyPesewas: perWeek(upgrade * 0.2),
    });
  }

  // 4. Money owed.
  const owedBy = new Map<string, number>();
  for (const c of s.credit) if (c.businessId === b.id) owedBy.set(c.customerId, (owedBy.get(c.customerId) ?? 0) + c.amountPesewas);
  const debtors = [...owedBy.values()].filter((v) => v > 0);
  const owed = debtors.reduce((t, v) => t + v, 0);
  if (owed > 0) {
    out.push({
      id: "credit",
      priority: owed > 5000 ? "high" : "medium",
      title: `Collect ${cedis(owed)} owed to you`,
      why: `${debtors.length} customer${debtors.length === 1 ? "" : "s"} still owe${debtors.length === 1 ? "s" : ""} you money.`,
      action: "Send each one the WhatsApp reminder from the Credit page. It is free and polite.",
      weeklyPesewas: null,
      link: { href: "/v/customers", label: "Open Credit" },
    });
  }

  // 5. Waivers.
  const waived = paid.reduce((t, o) => t + o.waivedPesewas, 0);
  if (sales && waived / sales > 0.015) {
    out.push({
      id: "waivers",
      priority: "medium",
      title: "Cut down on waived money",
      why: `${cedis(waived)} waived in 4 weeks (${(waived / sales * 100).toFixed(1)}% of sales).`,
      action: "Put short payments on the customer's credit instead of waiving, so you can collect later.",
      weeklyPesewas: perWeek(waived * 0.5),
      link: { href: "/v/today", label: "See today's waivers" },
    });
  }

  // 6. Making time at the busiest hour vs the rest.
  const hours = Array.from({ length: 24 }, () => 0);
  for (const o of paid) hours[hourOf(o.createdAt)]++;
  const peak = hours.indexOf(Math.max(...hours));
  const prep = (xs: Order[]) => {
    const v = xs.filter((o) => o.paidAt && o.readyAt).map((o) => (Date.parse(o.readyAt!) - Date.parse(o.paidAt!)) / 60_000);
    return v.length ? v.reduce((t, x) => t + x, 0) / v.length : null;
  };
  const atPeak = prep(paid.filter((o) => Math.abs(hourOf(o.createdAt) - peak) <= 1));
  const offPeak = prep(paid.filter((o) => Math.abs(hourOf(o.createdAt) - peak) > 1));
  if (atPeak && offPeak && atPeak > 8 && atPeak > offPeak * 1.25) {
    out.push({
      id: "peak-prep",
      priority: "medium",
      title: `Prep before ${String(peak - 1).padStart(2, "0")}:00`,
      why: `Making takes ${Math.round(atPeak)} min around ${peak}:00, against ${Math.round(offPeak)} min the rest of the day.`,
      action: "Slice meat, cut cabbage and warm pita before the rush. Use \"Make now\" on Orders to cook in batches.",
      weeklyPesewas: null,
      link: { href: "/v/queue", label: "Open Orders" },
    });
  } else if (atPeak && atPeak > 12) {
    out.push({
      id: "prep-time",
      priority: "medium",
      title: "Make orders faster",
      why: `Orders take ${Math.round(atPeak)} min from paid to ready at the busiest hour.`,
      action: "Prep fillings ahead and cook in batches with \"Make now\".",
      weeklyPesewas: null,
    });
  }

  // 7. Food waiting after it is ready.
  const waits = paid.filter((o) => o.readyAt && o.collectedAt).map((o) => (Date.parse(o.collectedAt!) - Date.parse(o.readyAt!)) / 60_000);
  const wait = waits.length ? waits.reduce((t, x) => t + x, 0) / waits.length : 0;
  if (wait > 7) {
    out.push({
      id: "pickup",
      priority: "low",
      title: "Food waits too long after it's ready",
      why: `On average ${Math.round(wait)} min between Ready and handed over. Shawarma gets cold.`,
      action: "Call out codes as soon as they're ready, and tap the phone icon to call phone customers.",
      weeklyPesewas: null,
    });
  }

  // 8. Quiet weekday.
  const byDay = Array.from({ length: 7 }, () => ({ total: 0, days: new Set<string>() }));
  for (const o of paid) {
    const w = new Date(o.serviceDate + "T12:00:00Z").getUTCDay();
    byDay[w].total += o.totalPesewas - o.waivedPesewas;
    byDay[w].days.add(o.serviceDate);
  }
  const avgs = byDay.map((d) => (d.days.size ? d.total / d.days.size : null));
  const open = avgs.filter((x): x is number => x !== null);
  const mean = open.length ? open.reduce((t, x) => t + x, 0) / open.length : 0;
  const quiet = avgs.reduce<number | null>((q, v, i) => (v !== null && v < mean * 0.8 && (q === null || v < (avgs[q] ?? Infinity)) ? i : q), null);
  if (quiet !== null) {
    const name = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][quiet];
    out.push({
      id: "quiet-day",
      priority: "low",
      title: `${name}s are quiet`,
      why: `${name} brings about ${cedis(Math.round(avgs[quiet]! / 100) * 100)}, against ${cedis(Math.round(mean / 100) * 100)} on an average day.`,
      action: `Try a ${name} Combo deal, or post the menu link in student WhatsApp groups that morning.`,
      weeklyPesewas: Math.round((mean - avgs[quiet]!) * 0.25),
      link: { href: "/v/qr", label: "Get the menu link" },
    });
  }

  // 9. Slow sellers.
  const qty = new Map<string, number>();
  for (const m of s.menuItems) if (m.businessId === b.id && m.isAvailable) qty.set(m.name, 0);
  for (const o of paid) for (const i of o.items) if (qty.has(i.itemName)) qty.set(i.itemName, qty.get(i.itemName)! + i.qty);
  const totalQty = [...qty.values()].reduce((t, x) => t + x, 0);
  const slow = [...qty.entries()].filter(([, n]) => totalQty && n / totalQty < 0.03).map(([n]) => n);
  if (slow.length) {
    out.push({
      id: "slow-sellers",
      priority: "low",
      title: `${slow.join(", ")} hardly sell${slow.length === 1 ? "s" : ""}`,
      why: `Under 3% of items sold in 4 weeks.`,
      action: "Feature it in \"Most ordered\" for a week, or take it off the menu to keep stock simple.",
      weeklyPesewas: null,
      link: { href: "/v/menu", label: "Edit menu" },
    });
  }

  // 10. QR share.
  const qr = paid.filter((o) => o.source === "qr").length;
  if (paid.length >= 30 && qr / paid.length < 0.4) {
    out.push({
      id: "qr-share",
      priority: "low",
      title: "Get more people ordering by QR",
      why: `Only ${Math.round((qr / paid.length) * 100)}% of orders come through the QR menu. The rest take your time at the counter.`,
      action: "Print the QR poster for the counter and the queue line.",
      weeklyPesewas: null,
      link: { href: "/v/qr", label: "Print the poster" },
    });
  }

  const rank = { high: 0, medium: 1, low: 2 };
  out.sort((a, z) => rank[a.priority] - rank[z.priority] || (z.weeklyPesewas ?? 0) - (a.weeklyPesewas ?? 0));

  // Prep forecast: next open day, from the same weekday over the last 4 weeks.
  let next = new Date(now.getTime() + 86_400_000);
  while (new Date(serviceDateFor(next, b.timezone) + "T12:00:00Z").getUTCDay() === 0) next = new Date(next.getTime() + 86_400_000);
  const nextDate = serviceDateFor(next, b.timezone);
  const wd = new Date(nextDate + "T12:00:00Z").getUTCDay();
  const same = paid.filter((o) => new Date(o.serviceDate + "T12:00:00Z").getUTCDay() === wd);
  const sameDays = new Set(same.map((o) => o.serviceDate)).size;
  const portions = new Map<string, { name: string; total: number; sizes: Map<string, number> }>();
  for (const o of same) for (const i of o.items) {
    const p = portions.get(i.itemName) ?? { name: i.itemName, total: 0, sizes: new Map() };
    p.total += i.qty;
    p.sizes.set(i.variantLabel, (p.sizes.get(i.variantLabel) ?? 0) + i.qty);
    portions.set(i.itemName, p);
  }
  const per = (n: number) => (sameDays ? Math.ceil(n / sameDays) : 0);
  const sameHours = Array.from({ length: 24 }, () => 0);
  for (const o of same) sameHours[hourOf(o.createdAt)]++;
  const forecast = {
    date: nextDate,
    basedOnDays: sameDays,
    orders: per(same.length),
    sales: sameDays ? Math.round(same.reduce((t, o) => t + o.totalPesewas - o.waivedPesewas, 0) / sameDays) : 0,
    peakHour: sameHours.indexOf(Math.max(...sameHours)),
    items: [...portions.values()]
      .sort((a, z) => z.total - a.total)
      .map((p) => ({ name: p.name, qty: per(p.total), sizes: [...p.sizes.entries()].sort((a, z) => z[1] - a[1]).map(([label, n]) => ({ label, qty: per(n) })) })),
  };

  return { outcomes: out, forecast };
}
export type Outcomes = ReturnType<typeof getOutcomes>;
