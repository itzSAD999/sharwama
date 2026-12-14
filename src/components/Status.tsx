import type { OrderStatus, PaymentMethod } from "@/lib/types";

// Status is always colour + word (spec 7b): grey awaiting, blue queued,
// amber preparing, green ready, dark collected, red expired/cancelled.
export const STATUS_WORD: Record<OrderStatus, string> = {
  awaiting_payment: "Awaiting payment",
  queued: "Queued",
  preparing: "Preparing",
  ready: "Ready",
  collected: "Collected",
  cancelled: "Cancelled",
  expired: "Expired",
};

export function StatusBadge({ status, className }: { status: OrderStatus; className?: string }) {
  return (
    <span className={`status s-${status} ${className ?? ""}`}>
      <i />
      {STATUS_WORD[status]}
    </span>
  );
}

export const METHOD_WORD: Record<PaymentMethod, string> = {
  cash: "Cash",
  momo_manual: "MoMo",
  online: "Online",
  credit: "On credit",
};

/** Mobile-money networks as colour marks (no third-party logo files). */
export function Networks({ size = "md" }: { size?: "sm" | "md" }) {
  return (
    <span className={`nets ${size}`} aria-label="MTN MoMo, Telecel Cash, AT Money">
      <span className="net mtn">MTN</span>
      <span className="net tel">Telecel</span>
      <span className="net at">AT</span>
    </span>
  );
}
