"use client";

import { useCallback, useEffect, useState } from "react";
import type { MenuSnapshot } from "./types";

export interface CartLine {
  key: string;
  itemId: string;
  variantId: string;
  qty: number;
  modifierIds: string[];
  note: string;
}

type Item = MenuSnapshot["items"][number];

const keyFor = (slug: string) => `sv_cart_${slug}`;

export function readCart(slug: string): CartLine[] {
  try {
    const v = JSON.parse(localStorage.getItem(keyFor(slug)) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function writeCart(slug: string, lines: CartLine[]) {
  localStorage.setItem(keyFor(slug), JSON.stringify(lines));
}

/** Same item + size + chips + note = same line, so qty just goes up. */
export function lineKey(l: Omit<CartLine, "key" | "qty">) {
  return [l.variantId, [...l.modifierIds].sort().join("."), l.note.trim().toLowerCase()].join("|");
}

export function addToCart(slug: string, l: Omit<CartLine, "key">) {
  const lines = readCart(slug);
  const key = lineKey(l);
  const hit = lines.find((x) => x.key === key);
  if (hit) hit.qty = Math.min(20, hit.qty + l.qty);
  else lines.push({ ...l, key });
  writeCart(slug, lines);
  return lines;
}

/** Cart that lives on the phone, so it survives reloads and the landing page can fill it. */
export function useCart(slug: string, menu: MenuSnapshot) {
  const [lines, setLines] = useState<CartLine[]>([]);
  useEffect(() => {
    // Drop anything no longer on the menu.
    const ok = readCart(slug).filter((l) => menu.items.some((i) => i.id === l.itemId && i.variants.some((v) => v.id === l.variantId)));
    setLines(ok);
  }, [slug, menu]);

  const set = useCallback(
    (next: CartLine[]) => {
      setLines(next);
      writeCart(slug, next);
    },
    [slug],
  );

  return { lines, set };
}

export function linePrice(menu: MenuSnapshot, l: CartLine) {
  const item = menu.items.find((i) => i.id === l.itemId) as Item | undefined;
  const v = item?.variants.find((x) => x.id === l.variantId);
  const mods = menu.modifiers.filter((m) => l.modifierIds.includes(m.id));
  const unit = (v?.pricePesewas ?? 0) + mods.reduce((t, m) => t + m.priceDeltaPesewas, 0);
  return { item, variant: v, mods, unit, total: unit * l.qty };
}

export function describeLine(menu: MenuSnapshot, l: CartLine) {
  const { item, variant, mods } = linePrice(menu, l);
  const parts = [item && item.variants.length > 1 ? variant?.label : null, ...mods.map((m) => m.label)].filter(Boolean);
  return parts.join(" · ");
}
