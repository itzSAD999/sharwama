// Shared domain types. Mirrors section 6 of the spec so the Supabase
// tables can be created from this later without renaming anything.

export type OrderStatus =
  | "awaiting_payment"
  | "queued"
  | "preparing"
  | "ready"
  | "collected"
  | "cancelled"
  | "expired";

export type PaymentStatus = "unpaid" | "pending" | "paid" | "refunded";
/** "credit": handed over on the customer's credit balance (spec §3, Customers on credit). */
export type PaymentMethod = "cash" | "momo_manual" | "online" | "credit";
export type OrderSource = "qr" | "phone" | "walk_in";
/** "customer" | "system" | a staff id */
export type Actor = string;

export interface Business {
  id: string;
  slug: string;
  name: string;
  momoMerchantId: string;
  momoNumber: string;
  momoAccountName: string;
  onlinePaymentsEnabled: boolean;
  isOpen: boolean;
  qrOrdersPaused: boolean;
  timezone: string;
  /** Stand phone shown on receipts. */
  phone: string;
  /** Prefix for the permanent reference number, e.g. SHW. */
  refPrefix: string;
  /** Charge added once per online order (default 50p). */
  onlineFeePesewas: number;
  billingPlan: "trial" | "flat" | "per_order";
  perOrderFeePesewas: number;
  /** Landing page details. */
  tagline: string;
  location: string;
  hours: string;
  /** Sessions issued before this time are refused (owner: "Sign out all devices"). */
  sessionsValidAfter?: string;
  /** Staff can waive up to this per order; more needs the owner's PIN. */
  staffWaiveLimitPesewas: number;
  /** Credit limit for new credit customers. */
  defaultCreditLimitPesewas: number;
}

export interface Staff {
  id: string;
  businessId: string;
  name: string;
  role: "owner" | "staff";
  pinHash: string;
}

export type Tint = "peach" | "lavender" | "lime" | "butter" | "mint" | "sky";

export interface MenuItem {
  id: string;
  businessId: string;
  name: string;
  category: string;
  description: string;
  emoji: string;
  /** Built-in illustration (see FoodArt). */
  art: string;
  /** Real photo of the dish; replaces the illustration when set. */
  imageUrl?: string;
  tint: Tint;
  isAvailable: boolean;
  isFeatured: boolean;
  sortOrder: number;
}

export interface ItemVariant {
  id: string;
  menuItemId: string;
  label: string;
  pricePesewas: number;
}

/** Vendor cards list chips in this fixed order: pepper, sauces, extras, prep. */
export type ModifierGroup = "pepper" | "sauce" | "extra" | "prep";

export interface Modifier {
  id: string;
  businessId: string;
  label: string;
  priceDeltaPesewas: number;
  group: ModifierGroup;
  sortOrder: number;
}

export interface OrderItemModifier {
  id: string;
  label: string;
  priceDeltaPesewas: number;
  group?: ModifierGroup;
}

export interface OrderItem {
  id: string;
  orderId: string;
  variantId: string;
  /** Snapshots taken at order time, so menu edits never change old orders. */
  itemName: string;
  variantLabel: string;
  qty: number;
  unitPricePesewas: number;
  modifiers: OrderItemModifier[];
  note: string;
}

export interface Order {
  id: string;
  businessId: string;
  serviceDate: string; // YYYY-MM-DD in the business timezone
  dayCode: string; // e.g. A042
  source: OrderSource;
  customerName: string;
  customerPhone: string;
  phoneLast4: string;
  deviceId: string;
  /** Set on orders taken offline: the phone's own id, so a re-sent order is never saved twice. */
  clientId?: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod | null;
  paymentStatus: PaymentStatus;
  /** Includes onlineFeePesewas. */
  totalPesewas: number;
  onlineFeePesewas: number;
  receiptToken: string;
  /** Unique forever, e.g. SHW-261214-A042-7KQ. */
  reference: string;
  /** Normalised 233XXXXXXXXX. Set when the customer says they'll pay by MoMo. */
  momoPayerNumber: string;
  momoTxnLast4: string;
  /** null = as soon as possible. */
  pickupAt: string | null;
  /** Short reference from checkout, e.g. "Room 12, Hall 3" or "For Kofi". */
  pickupNote: string;
  /** What she actually took (cash/MoMo at the counter). */
  amountReceivedPesewas: number | null;
  waivedPesewas: number;
  waiveReason: string;
  /** Put on the customer's balance (short payment or full credit sale). */
  owedPesewas: number;
  customerId: string | null;
  note: string;
  createdBy: Actor;
  createdAt: string;
  paidAt: string | null;
  readyAt: string | null;
  collectedAt: string | null;
  cancelReason: string;
  items: OrderItem[];
}

export interface OrderEvent {
  id: string;
  businessId: string;
  orderId: string;
  actor: Actor;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  at: string;
  meta: Record<string, unknown>;
}

export interface Refund {
  id: string;
  businessId: string;
  orderId: string;
  amountPesewas: number;
  method: PaymentMethod;
  by: Actor;
  at: string;
}

export interface Customer {
  id: string;
  businessId: string;
  name: string;
  /** 233XXXXXXXXX, unique per business. */
  phone: string;
  creditLimitPesewas: number;
  note: string;
  createdAt: string;
}

export type CreditEntryType = "credit_sale" | "short_payment" | "repayment" | "write_off";

/** Ledger row: + owed, − repaid. The balance is always the sum, never an edited number. */
export interface CreditEntry {
  id: string;
  businessId: string;
  customerId: string;
  orderId: string | null;
  type: CreditEntryType;
  amountPesewas: number;
  method: "cash" | "momo" | null;
  momoTxnLast4: string;
  staffId: string;
  note: string;
  createdAt: string;
}

export interface DayClose {
  businessId: string;
  serviceDate: string;
  expectedCash: number;
  countedCash: number;
  expectedMomo: number;
  expectedOnline: number;
  totalWaived: number;
  totalOwed: number;
  creditRepaid: number;
  note: string;
  closedBy: string;
  closedAt: string;
}

export interface MenuSnapshot {
  business: PublicBusiness;
  items: (MenuItem & { variants: ItemVariant[] })[];
  modifiers: Modifier[];
}

/** What a customer is allowed to see about the business. */
export type PublicBusiness = Pick<
  Business,
  | "slug"
  | "name"
  | "momoMerchantId"
  | "momoNumber"
  | "momoAccountName"
  | "onlinePaymentsEnabled"
  | "isOpen"
  | "qrOrdersPaused"
  | "phone"
  | "onlineFeePesewas"
  | "tagline"
  | "location"
  | "hours"
>;

/** What the receipt page shows. Only this one order, never other customers' data. */
export interface ReceiptView {
  id: string;
  dayCode: string;
  reference: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod | null;
  subtotalPesewas: number;
  onlineFeePesewas: number;
  totalPesewas: number;
  momoTxnLast4: string;
  /** The customer's own payer number, masked: 233•••••1685. */
  momoPayerMasked: string;
  pickupAt: string | null;
  pickupNote: string;
  customerName: string;
  createdAt: string;
  paidAt: string | null;
  readyAt: string | null;
  collectedAt: string | null;
  expiresAt: string | null;
  items: OrderItem[];
  business: PublicBusiness;
}
