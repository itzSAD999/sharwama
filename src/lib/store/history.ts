import { formatDayCode, makeReference, serviceDateFor } from "../orders/machine";
import type { Business, ItemVariant, MenuItem, Order, OrderSource, PaymentMethod } from "../types";

/**
 * Demo only: four weeks of past, collected orders so the owner's Insights have
 * something to show. Deterministic (seeded random), so every reset looks the same.
 * Today is left empty: today's numbers come only from real use and the tests.
 */
export function demoHistory(b: Business, items: MenuItem[], variants: ItemVariant[], now = new Date(), days = 28) {
  let seed = 20261214;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const pick = <T,>(xs: [T, number][]): T => {
    let r = rnd() * xs.reduce((t, [, w]) => t + w, 0);
    for (const [x, w] of xs) if ((r -= w) <= 0) return x;
    return xs[xs.length - 1][0];
  };

  const byName = (n: string) => items.find((i) => i.name === n)!;
  const vOf = (i: MenuItem) => variants.filter((v) => v.menuItemId === i.id);
  const mains: [string, number][] = [["Chicken Shawarma", 38], ["Beef Shawarma", 22], ["Mixed Shawarma", 14], ["Sausage Shawarma", 10], ["Shawarma Combo", 8], ["Loaded Fries", 8]];
  const sides: [string, number][] = [["Plain Fries", 3], ["Sobolo", 5], ["Coca-Cola", 4], ["", 9]];
  // Orders by hour: lunch and after evening lectures.
  const hours: [number, number][] = [[11, 3], [12, 9], [13, 10], [14, 6], [15, 3], [16, 3], [17, 5], [18, 9], [19, 11], [20, 9], [21, 6], [22, 3]];
  const sources: [OrderSource, number][] = [["qr", 52], ["walk_in", 36], ["phone", 12]];

  const orders: Order[] = [];
  const counters: Record<string, number> = {};
  for (let d = days; d >= 1; d--) {
    const day = new Date(now.getTime() - d * 86_400_000);
    const date = serviceDateFor(day, b.timezone);
    if (new Date(date + "T12:00:00Z").getUTCDay() === 0) continue; // closed Sundays
    const dom = Number(date.slice(8));
    const n = Math.round((dom >= 25 ? 30 : 38) + rnd() * 14 - (new Date(date + "T12:00:00Z").getUTCDay() === 6 ? 8 : 0));
    let seq = 0;
    for (let k = 0; k < n; k++) {
      seq++;
      const source = pick(sources);
      // Month end: more cash. QR orders lean MoMo / online.
      const method: PaymentMethod = pick(
        source === "qr"
          ? [["cash", dom >= 25 ? 40 : 28], ["momo_manual", 48], ["online", 24]]
          : [["cash", dom >= 25 ? 62 : 50], ["momo_manual", 45], ["credit", 3]],
      );
      const main = byName(pick(mains));
      const mv = vOf(main);
      const lines = [{ item: main, v: mv[Math.min(mv.length - 1, Math.floor(rnd() * mv.length * 0.9 + 0.3))], qty: rnd() < 0.18 ? 2 : 1 }];
      const side = pick(sides);
      if (side) {
        const si = byName(side);
        lines.push({ item: si, v: vOf(si)[0], qty: 1 });
      }
      const sub = lines.reduce((t, l) => t + l.v.pricePesewas * l.qty, 0);
      const fee = method === "online" ? b.onlineFeePesewas : 0;
      const hour = pick(hours);
      const created = new Date(`${date}T${String(hour).padStart(2, "0")}:${String(Math.floor(rnd() * 60)).padStart(2, "0")}:00Z`);
      const paid = new Date(created.getTime() + (1 + rnd() * 4) * 60_000);
      const ready = new Date(paid.getTime() + (5 + rnd() * 9) * 60_000);
      const collected = new Date(ready.getTime() + (1 + rnd() * 10) * 60_000);
      const code = formatDayCode(date, seq);
      const id = `h${date.replaceAll("-", "")}-${String(seq).padStart(4, "0")}-0000-0000-000000000000`;
      const waived = method === "cash" && rnd() < 0.04 ? 200 : 0;
      orders.push({
        id,
        businessId: b.id,
        serviceDate: date,
        dayCode: code,
        source,
        customerName: "",
        customerPhone: "",
        phoneLast4: source === "phone" ? String(1000 + Math.floor(rnd() * 8999)) : "",
        deviceId: source === "qr" ? `demo-device-${Math.floor(rnd() * 140)}` : "",
        status: "collected",
        paymentMethod: method,
        paymentStatus: "paid",
        totalPesewas: sub + fee,
        onlineFeePesewas: fee,
        receiptToken: id.replaceAll("-", ""),
        reference: makeReference(b.refPrefix, date, code, Uint8Array.from([seq * 7, seq * 13, d * 5])),
        momoPayerNumber: "",
        momoTxnLast4: method === "momo_manual" ? String(1000 + Math.floor(rnd() * 8999)) : "",
        pickupAt: null,
        pickupNote: "",
        amountReceivedPesewas: method === "cash" || method === "momo_manual" ? sub - waived : null,
        waivedPesewas: waived,
        waiveReason: waived ? "Short" : "",
        owedPesewas: 0,
        customerId: null,
        note: "",
        createdBy: source === "qr" ? "customer" : "s0000000-0000-4000-8000-000000000001",
        createdAt: created.toISOString(),
        paidAt: paid.toISOString(),
        readyAt: ready.toISOString(),
        collectedAt: collected.toISOString(),
        cancelReason: "",
        items: lines.map((l, i) => ({
          id: `${id}-${i}`,
          orderId: id,
          variantId: l.v.id,
          itemName: l.item.name,
          variantLabel: l.v.label,
          qty: l.qty,
          unitPricePesewas: l.v.pricePesewas,
          modifiers: [],
          note: "",
        })),
      });
    }
    // A few unpaid QR orders that expired: lost demand, worth seeing.
    for (let e = 0; e < Math.floor(rnd() * 4); e++) {
      seq++;
      const code = formatDayCode(date, seq);
      const id = `h${date.replaceAll("-", "")}-${String(seq).padStart(4, "0")}-0000-0000-000000000000`;
      const main = byName(pick(mains));
      const v = vOf(main)[0];
      const created = new Date(`${date}T${String(pick(hours)).padStart(2, "0")}:15:00Z`);
      orders.push({
        ...orders[orders.length - 1],
        id,
        dayCode: code,
        source: "qr",
        status: "expired",
        paymentMethod: null,
        paymentStatus: "unpaid",
        totalPesewas: v.pricePesewas,
        onlineFeePesewas: 0,
        receiptToken: id.replaceAll("-", ""),
        reference: makeReference(b.refPrefix, date, code, Uint8Array.from([seq * 3, seq * 11, d * 7])),
        momoTxnLast4: "",
        amountReceivedPesewas: null,
        waivedPesewas: 0,
        waiveReason: "",
        createdBy: "customer",
        createdAt: created.toISOString(),
        paidAt: null,
        readyAt: null,
        collectedAt: null,
        items: [{ id: `${id}-0`, orderId: id, variantId: v.id, itemName: main.name, variantLabel: v.label, qty: 1, unitPricePesewas: v.pricePesewas, modifiers: [], note: "" }],
      });
    }
    counters[`${b.id}:${date}`] = seq;
  }
  return { orders, counters };
}
