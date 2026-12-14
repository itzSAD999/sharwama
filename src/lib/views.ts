import type { Order } from "./types";

/** Order as the vendor screens see it: no receipt token, no device id. */
export type VendorOrder = Omit<Order, "receiptToken" | "deviceId">;

export function vendorView(o: Order): VendorOrder {
  const { receiptToken: _t, deviceId: _d, ...rest } = o;
  return rest;
}
