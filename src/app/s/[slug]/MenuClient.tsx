"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Dish } from "@/components/Dish";
import { Icon } from "@/components/Icon";
import { SiteFooter, SiteHeader } from "@/components/site/SiteHeader";
import { Logo } from "@/components/Logo";
import { Tour, type TourStep } from "@/components/Tour";
import { addToCart, describeLine, linePrice, lineKey, useCart, type CartLine } from "@/lib/cart";
import { cedis } from "@/lib/money";
import type { MenuSnapshot } from "@/lib/types";
import { Checkout } from "./Checkout";

type Item = MenuSnapshot["items"][number];

export interface LastOrder {
  id: string;
  token: string;
  dayCode: string;
  at: string;
  lines: Omit<CartLine, "key">[];
}

const CAT_ORDER = ["Shawarma", "Fries", "Drinks", "Combos"];
const rank = (c: string) => (CAT_ORDER.includes(c) ? CAT_ORDER.indexOf(c) : 99);

const TOUR: TourStep[] = [
  { title: "Welcome to Shawarma Girls", body: "Order in 3 taps and skip the queue. Here's a 20-second tour." },
  { target: '[data-tour="cats"]', title: "Jump to a section", body: "Tap Shawarma, Fries, Drinks or Combos to scroll straight there." },
  { target: '[data-tour="popular"]', title: "Swipe the favourites", body: "The big cards are what most people order. Swipe sideways to see them all." },
  { target: '[data-tour="add"]', title: "Tap + to add", body: "Pick a size, tap chips like No pepper, and add a note only if you need one." },
  { target: '[data-tour="bag"]', title: "Your order lives here", body: "Change quantities, edit an item or remove it any time before you pay." },
  { title: "Pay how you like", body: "Cash or MoMo at the counter is free. You get a pickup code and a receipt QR. Show it when your food is ready." },
];

export function MenuClient({ menu, home = false }: { menu: MenuSnapshot; home?: boolean }) {
  const b = menu.business;
  const slug = b.slug;
  const router = useRouter();
  const params = useSearchParams();
  const { lines, set } = useCart(slug, menu);
  const [sheet, setSheet] = useState<{ item: Item; edit?: CartLine } | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkout, setCheckout] = useState(false);
  const [tour, setTour] = useState(false);
  const [last, setLast] = useState<LastOrder | null>(null);
  const [active, setActive] = useState<LastOrder | null>(null);
  const [cat, setCat] = useState("");
  const [q, setQ] = useState("");
  const [savedOnly, setSavedOnly] = useState(false);
  const searching = q.trim().length > 0;
  // Typing in the bar jumps to the results once, so they are in view.
  useEffect(() => {
    if (searching) document.querySelector(".cats")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [searching]);
  const [bump, setBump] = useState(0);

  const canOrder = b.isOpen && !b.qrOrdersPaused;
  const cats = useMemo(() => [...new Set(menu.items.map((i) => i.category))].sort((a, z) => rank(a) - rank(z) || a.localeCompare(z)), [menu]);
  const { hearts } = useHearts();
  // "Most ordered" row: your favourites first, then the stand's popular items.
  const popular = menu.items.filter((i) => i.isFeatured || hearts.includes(i.id));
  const count = lines.reduce((t, l) => t + l.qty, 0);
  const subtotal = lines.reduce((t, l) => t + linePrice(menu, l).total, 0);

  // Returning customers: last order, and whether it is still open.
  useEffect(() => {
    try {
      const l = JSON.parse(localStorage.getItem(`sv_last_${slug}`) ?? "null") as LastOrder | null;
      if (!l) return;
      setLast(l);
      if (Date.now() - Date.parse(l.at) < 6 * 3600_000) {
        fetch(`/api/receipt/${l.id}?t=${encodeURIComponent(l.token)}`, { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((r) => r && !["collected", "cancelled", "expired"].includes(r.status) && setActive(l))
          .catch(() => {});
      }
    } catch {}
  }, [slug]);

  useEffect(() => {
    if (params.get("cart") === "1") setCartOpen(true);
  }, [params]);

  // Highlight the chip of the section on screen.
  useEffect(() => {
    const els = cats.map((c) => document.getElementById(`cat-${c}`)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setCat(e.target.id.slice(4))), { rootMargin: "-140px 0px -60% 0px" });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [cats]);

  const lastLines = useMemo(
    () => (last?.lines ?? []).filter((l) => menu.items.some((i) => i.id === l.itemId && i.isAvailable && i.variants.some((v) => v.id === l.variantId))),
    [last, menu],
  );

  function sameAsLast() {
    let next = lines;
    for (const l of lastLines) next = addToCart(slug, l);
    set(next);
    setCheckout(true);
  }

  function saveLine(item: Item, l: Omit<CartLine, "key" | "itemId">, edit?: CartLine) {
    const line = { ...l, itemId: item.id };
    writeFav(item.id, { variantId: l.variantId, modifierIds: l.modifierIds });
    if (edit) {
      const at = lines.indexOf(edit);
      const rest = lines.filter((x) => x.key !== edit.key);
      const key = lineKey(line);
      const hit = rest.find((x) => x.key === key);
      set(hit ? rest.map((x) => (x === hit ? { ...x, qty: Math.min(20, x.qty + line.qty) } : x)) : [...rest.slice(0, at), { ...line, key }, ...rest.slice(at)]);
    } else {
      set(addToCart(slug, line));
      setBump((n) => n + 1);
    }
    setSheet(null);
  }

  const qtyOf = (id: string) => lines.filter((l) => l.itemId === id).reduce((t, l) => t + l.qty, 0);
  const open = (it: Item) => it.isAvailable && canOrder && setSheet({ item: it });

  // One tap: the bag button adds this phone's usual (or the default size) straight away.
  const [added, setAdded] = useState<{ item: Item; key: string; text: string; n: number } | null>(null);
  function quickAdd(it: Item) {
    if (!it.isAvailable || !canOrder) return;
    const fav = readFav(it.id);
    const v = it.variants.find((x) => x.id === fav?.variantId) ?? it.variants.find((x) => x.label === "Big") ?? it.variants[0];
    const chips = (fav?.modifierIds ?? []).filter((id) => menu.modifiers.some((m) => m.id === id));
    const line = { itemId: it.id, variantId: v.id, qty: 1, modifierIds: chips, note: "" };
    set(addToCart(slug, line));
    setBump((n) => n + 1);
    const label = it.variants.length > 1 ? `${v.label} ${it.name}` : it.name;
    const extras = menu.modifiers.filter((m) => chips.includes(m.id)).map((m) => m.label);
    setAdded({ item: it, key: lineKey(line), text: [label, ...extras].join(" · "), n: Date.now() });
  }
  useEffect(() => {
    if (!added) return;
    const t = setTimeout(() => setAdded(null), 3500);
    return () => clearTimeout(t);
  }, [added]);

  const cartView = (
    <CartView
      menu={menu}
      lines={lines}
      setLines={set}
      onEdit={(l) => {
        const item = menu.items.find((i) => i.id === l.itemId);
        if (item) setSheet({ item, edit: l });
      }}
    />
  );

  return (
    <>
      <SiteHeader
        on="menu"
        onTour={() => setTour(true)}
        track={active ? { href: `/r/${active.id}?t=${active.token}`, label: `Track order ${active.dayCode}` } : undefined}
        search={
          <label className="msearch">
            <Icon name="search" size={20} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search shawarma, fries, drinks…" aria-label="Search the menu" enterKeyHint="search" />
            {q && (
              <button onClick={() => setQ("")} aria-label="Clear search">
                <Icon name="close" size={18} />
              </button>
            )}
          </label>
        }
      >
          <span className={`openpill ${!b.isOpen ? "off" : b.qrOrdersPaused ? "busy" : ""}`}>
            <i /> {!b.isOpen ? "Closed" : b.qrOrdersPaused ? "Busy" : <><span className="long">Open now</span><span className="short">Open</span></>}
          </span>
          <button className={`iconbtn dark ${bump ? "bump" : ""}`} key={bump} onClick={() => setCartOpen(true)} aria-label={`Your order, ${count} items`} data-tour="bag">
            <Icon name="bag" size={20} />
            {count > 0 && <span className="count">{count}</span>}
          </button>
      </SiteHeader>

      <main className="menu-page">
        <div className="menu-grid">
          <div>
            {!b.isOpen && (
              <div className="float-note t-peach" role="status">
                <Icon name="clock" /> Closed – see you tomorrow. {b.hours}
              </div>
            )}
            {b.isOpen && b.qrOrdersPaused && (
              <div className="float-note t-butter" role="status">
                <Icon name="pause" /> Busy right now, please order at the counter.
              </div>
            )}
            {b.isOpen && !b.qrOrdersPaused && b.onlinePaymentsEnabled && (
              <div className="float-note t-lime" role="status">
                <Icon name="bolt" /> Want it ready when you arrive? Pay online.
              </div>
            )}

            {canOrder && lastLines.length > 0 && (
              <button className="again" onClick={sameAsLast}>
                {(() => {
                  const it = menu.items.find((i) => i.id === lastLines[0].itemId);
                  return it ? <Dish item={it} /> : null;
                })()}
                <span className="grow">
                  <b>Same as last time</b>
                  <small>{lastLines.map((l) => `${l.qty}× ${menu.items.find((i) => i.id === l.itemId)?.name}`).join(", ")}</small>
                </span>
                <span className="go">Order</span>
              </button>
            )}


            {popular.length > 0 && !q && !savedOnly && <HeroCards items={popular} canOrder={canOrder} qtyOf={qtyOf} onOpen={open} onAdd={quickAdd} />}

            <nav className="cats" data-tour="cats" aria-label="Menu sections">
              {hearts.length > 0 && (
                <button className={`cat-chip saved ${savedOnly ? "on" : ""}`} onClick={() => setSavedOnly((v) => !v)} aria-pressed={savedOnly}>
                  <span className="cat-pic heart-pic">
                    <Icon name="heart" size={20} filled />
                  </span>
                  <span>Saved</span>
                </button>
              )}
              {cats.map((c) => {
                const pic = menu.items.find((i) => i.category === c && i.imageUrl);
                return (
                  <button
                    key={c}
                    className={`cat-chip ${cat === c ? "on" : ""}`}
                    onClick={() => {
                      setCat(c);
                      setQ("");
                      setSavedOnly(false);
                      document.getElementById(`cat-${c}`)?.scrollIntoView({ behavior: "smooth" });
                    }}
                  >
                    {pic && <Dish item={{ ...pic, tint: "none" }} className="cat-pic" eager />}
                    <span>{c}</span>
                  </button>
                );
              })}
            </nav>


            {cats.map((c) => {
              const needle = q.trim().toLowerCase();
              const list = menu.items.filter(
                (i) => i.category === c && (!savedOnly || hearts.includes(i.id)) && (!needle || i.name.toLowerCase().includes(needle) || i.category.toLowerCase().includes(needle)),
              );
              if (!list.length) return null;
              return (
                <section key={c} id={`cat-${c}`} className="cat-sec">
                  <div className="cat-head">
                    <h2 className="h2">{c}</h2>
                    <small>{list.length} items</small>
                  </div>
                  <div className="snack-list">
                    {list.map((it) => (
                      <SnackCard key={it.id} it={it} q={qtyOf(it.id)} canOrder={canOrder} onOpen={open} onAdd={quickAdd} />
                    ))}
                  </div>
                </section>
              );
            })}

            {(q || savedOnly) && !menu.items.some((i) => (!savedOnly || hearts.includes(i.id)) && (!q.trim() || i.name.toLowerCase().includes(q.trim().toLowerCase()) || i.category.toLowerCase().includes(q.trim().toLowerCase()))) && (
              <p className="msearch-empty">
                Nothing matches “{q}”. <button className="link" onClick={() => { setQ(""); setSavedOnly(false); }}>Show the whole menu</button>
              </p>
            )}
          </div>

        </div>
      </main>
      <SiteFooter b={b} />

      {count > 0 && !cartOpen && !checkout && !sheet && (
        <button className="cartbar" onClick={() => setCheckout(true)}>
          <span className="info">
            {count} {count === 1 ? "item" : "items"} <small>· {cedis(subtotal)}</small>
          </span>
          <span className="go">
            Checkout <Icon name="next" size={18} />
          </span>
        </button>
      )}

      {added && !sheet && !checkout && (
        <div className="added" key={added.n} role="status">
          <Icon name="check" size={18} stroke={3} />
          <span className="grow">
            Added <b>{added.text}</b>
          </span>
          <button
            onClick={() => {
              const l = lines.find((x) => x.key === added.key);
              if (l) setSheet({ item: added.item, edit: l });
              setAdded(null);
            }}
          >
            Change
          </button>
        </div>
      )}

      {sheet && <ItemSheet menu={menu} item={sheet.item} edit={sheet.edit} onClose={() => setSheet(null)} onSave={(l) => saveLine(sheet.item, l, sheet.edit)} />}

      {cartOpen && !sheet && (
        <>
          <div className="scrim" onClick={() => setCartOpen(false)} />
          <div className="sheet" role="dialog" aria-label="Your order">
            <div className="grab" />
            <div className="sheet-body">
              <div className="sheet-head">
                <h2 className="h1" style={{ fontSize: 24 }}>
                  Your order
                </h2>
                <button className="iconbtn sm" onClick={() => setCartOpen(false)} aria-label="Close">
                  <Icon name="close" size={18} />
                </button>
              </div>
              {cartView}
              {count > 0 && (
                <button className="link" onClick={() => setCartOpen(false)}>
                  <Icon name="plus" size={18} /> Add more
                </button>
              )}
            </div>
            {count > 0 && (
              <div className="sheet-foot">
                <button
                  className="btn btn-block btn-lg"
                  disabled={!canOrder}
                  onClick={() => {
                    setCartOpen(false);
                    setCheckout(true);
                  }}
                >
                  Checkout · {cedis(subtotal)}
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {checkout && lines.length > 0 && (
        <Checkout
          menu={menu}
          lines={lines}
          onClose={() => setCheckout(false)}
          onEdit={() => {
            setCheckout(false);
            setCartOpen(true);
          }}
          onPlaced={(o) => {
            const rec: LastOrder = { id: o.id, token: o.token, dayCode: o.dayCode, at: new Date().toISOString(), lines: lines.map(({ key: _k, ...l }) => l) };
            localStorage.setItem(`sv_last_${slug}`, JSON.stringify(rec));
            set([]);
            router.push(`/r/${o.id}?t=${o.token}`);
          }}
        />
      )}

      <Tour steps={TOUR} storageKey="sv_tour_menu" open={tour || undefined} onClose={() => setTour(false)} />
    </>
  );
}

/* ---------------- Product cards (reference style) ---------------- */

/* Favourites (the heart): kept on this phone. */
const HEARTS = "sv_hearts";
function readHearts(): string[] {
  try {
    return JSON.parse(localStorage.getItem(HEARTS) ?? "[]");
  } catch {
    return [];
  }
}
function useHearts() {
  const [h, setH] = useState<string[]>([]);
  useEffect(() => {
    setH(readHearts());
    const on = () => setH(readHearts());
    window.addEventListener("sv-hearts", on);
    return () => window.removeEventListener("sv-hearts", on);
  }, []);
  const toggle = (id: string) => {
    const next = readHearts().includes(id) ? readHearts().filter((x) => x !== id) : [...readHearts(), id];
    localStorage.setItem(HEARTS, JSON.stringify(next));
    window.dispatchEvent(new Event("sv-hearts"));
  };
  return { hearts: h, toggle };
}

function SnackCard({ it, q, canOrder, onOpen, onAdd, hero, behind }: { it: Item; q: number; canOrder: boolean; onOpen: (it: Item) => void; onAdd: (it: Item) => void; hero?: boolean; behind?: boolean }) {
  const { hearts, toggle } = useHearts();
  const loved = hearts.includes(it.id);
  const from = Math.min(...it.variants.map((v) => v.pricePesewas));
  const sizes = it.variants.length > 1 ? `${it.variants.length} sizes` : "";
  const tag = !it.isAvailable ? { icon: "close", text: "Sold out" } : it.isFeatured ? { icon: "flame", text: "Popular" } : null;
  return (
    <article className={`pc t-${it.tint} ${hero ? "hero" : ""} ${behind ? "behind" : ""} ${!it.isAvailable ? "sold" : ""}`}>
      <button className="hit" onClick={() => onOpen(it)} aria-label={`${it.name}, from ${cedis(from)}`} />
      <div className="pc-top">
        <div className="pc-text">
          {tag && (
            <span className="pc-tag">
              <Icon name={tag.icon} size={14} /> {tag.text}
            </span>
          )}
          <h3>{it.name}</h3>
          <p className="pc-meta">
            {it.category}
            {sizes && <> · {sizes}</>}
          </p>
        </div>
        <button className={`pc-heart ${loved ? "on" : ""}`} onClick={() => toggle(it.id)} aria-pressed={loved} aria-label={loved ? `Remove ${it.name} from favourites` : `Save ${it.name} as a favourite`}>
          <Icon name="heart" size={20} filled={loved} />
        </button>
      </div>
      <div className="pc-pic">
        <Dish item={{ ...it, tint: "none" }} className="pc-photo" eager={hero} cutout />
        {q > 0 && <span className="pc-q">{q} in order</span>}
      </div>
      <div className="pc-bar">
        <span className="pc-price">
          {it.variants.length > 1 && <small>from</small>}
          {cedis(from)}
        </span>
        <button className="pc-add" disabled={!it.isAvailable || !canOrder} onClick={() => onAdd(it)} aria-label={`Add ${it.name}`} data-tour={hero ? "add" : undefined}>
          <Icon name="plus" size={18} stroke={2.6} /> <span>Add<span className="long"> to order</span></span>
        </button>
      </div>
    </article>
  );
}

function HeroCards({ items: base, canOrder, qtyOf, onOpen, onAdd }: { items: Item[]; canOrder: boolean; qtyOf: (id: string) => number; onOpen: (it: Item) => void; onAdd: (it: Item) => void }) {
  const row = useRef<HTMLDivElement>(null);
  const { hearts } = useHearts();
  const items = [...base].sort((a, b) => Number(hearts.includes(b.id)) - Number(hearts.includes(a.id)));
  const [i, setI] = useState(0);
  const step = () => {
    const r = row.current;
    const card = r?.querySelector<HTMLElement>(".pc");
    return card ? card.offsetWidth + 14 : 1;
  };
  return (
    <section className="hero-sec" data-tour="popular" aria-label="Most ordered">
      <div className="cat-head">
        <h2 className="h2">Most ordered</h2>
        <small>Swipe</small>
      </div>
      <div className="hero-row" ref={row} onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / step()))}>
        {items.map((it, n) => (
          <SnackCard key={it.id} it={it} q={qtyOf(it.id)} canOrder={canOrder} onOpen={onOpen} onAdd={onAdd} hero behind={n !== i} />
        ))}
      </div>
    </section>
  );
}

/* ---------------- Cart (editable) ---------------- */

export function CartView({ menu, lines, setLines, onEdit }: { menu: MenuSnapshot; lines: CartLine[]; setLines: (l: CartLine[]) => void; onEdit: (l: CartLine) => void }) {
  if (!lines.length) {
    const pic = menu.items.find((i) => i.isFeatured) ?? menu.items[0];
    return (
      <div className="cart-empty">
        {pic && <Dish item={pic} />}
        <b style={{ color: "var(--ink)" }}>Nothing here yet</b>
        <span>Tap + on anything you fancy.</span>
      </div>
    );
  }
  const setQty = (l: CartLine, q: number) => setLines(q <= 0 ? lines.filter((x) => x.key !== l.key) : lines.map((x) => (x.key === l.key ? { ...x, qty: Math.min(20, q) } : x)));
  return (
    <div>
      {lines.map((l) => {
        const p = linePrice(menu, l);
        if (!p.item) return null;
        const d = describeLine(menu, l);
        return (
          <div className="cline" key={l.key}>
            <Dish item={p.item} />
            <div className="grow">
              <b>{p.item.name}</b>
              {d && <div className="sub">{d}</div>}
              {l.note && <div className="note">“{l.note}”</div>}
              <div className="acts">
                <div className="stepper">
                  <button onClick={() => setQty(l, l.qty - 1)} aria-label={l.qty === 1 ? "Remove" : "One less"}>
                    <Icon name={l.qty === 1 ? "trash" : "minus"} size={18} />
                  </button>
                  <b>{l.qty}</b>
                  <button onClick={() => setQty(l, l.qty + 1)} aria-label="One more">
                    <Icon name="plus" size={18} />
                  </button>
                </div>
                <button className="edit" onClick={() => onEdit(l)}>
                  Edit
                </button>
                <span className="price">{cedis(p.total)}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- Item sheet: size, chips, note ---------------- */

type Fav = { variantId: string; modifierIds: string[] };
function readFav(itemId: string): Fav | null {
  try {
    return (JSON.parse(localStorage.getItem("sv_fav") ?? "{}") as Record<string, Fav>)[itemId] ?? null;
  } catch {
    return null;
  }
}
function writeFav(itemId: string, f: Fav) {
  try {
    const all = JSON.parse(localStorage.getItem("sv_fav") ?? "{}") as Record<string, Fav>;
    all[itemId] = f;
    localStorage.setItem("sv_fav", JSON.stringify(all));
  } catch {}
}

export function ItemSheet({
  menu,
  item,
  edit,
  onClose,
  onSave,
  dark = false,
}: {
  menu: Pick<MenuSnapshot, "modifiers">;
  item: Item;
  edit?: Pick<CartLine, "variantId" | "qty" | "modifierIds" | "note">;
  onClose: () => void;
  onSave: (l: Omit<CartLine, "key" | "itemId">) => void;
  dark?: boolean;
}) {
  const defVariant = item.variants.find((v) => v.label === "Big") ?? item.variants[0];
  const [variantId, setVariantId] = useState(edit?.variantId ?? defVariant.id);
  const [mods, setMods] = useState<string[]>(edit?.modifierIds ?? []);
  const [qty, setQty] = useState(edit?.qty ?? 1);
  const [note, setNote] = useState(edit?.note ?? "");
  const [noteOpen, setNoteOpen] = useState(!!edit?.note);
  const chipsFor = item.category === "Drinks" ? [] : menu.modifiers;
  const loaded = useRef(false);

  // This phone's usual for this item (size + chips) comes back first.
  useEffect(() => {
    if (edit || dark) return;
    const fav = readFav(item.id);
    if (!fav) return;
    loaded.current = true;
    if (item.variants.some((v) => v.id === fav.variantId)) setVariantId(fav.variantId);
    setMods(fav.modifierIds.filter((id) => chipsFor.some((m) => m.id === id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Remembered chips: this phone's last free chips (e.g. No pepper) come back on.
  useEffect(() => {
    if (edit || dark || loaded.current) return;
    loaded.current = true;
    try {
      const r = JSON.parse(localStorage.getItem("sv_chips") ?? "[]") as string[];
      const ok = r.filter((id) => chipsFor.some((m) => m.id === id && m.priceDeltaPesewas === 0));
      if (ok.length) setMods(ok);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const unit = (item.variants.find((v) => v.id === variantId)?.pricePesewas ?? 0) + menu.modifiers.filter((m) => mods.includes(m.id)).reduce((t, m) => t + m.priceDeltaPesewas, 0);
  const toggle = (id: string) => {
    const m = menu.modifiers.find((x) => x.id === id)!;
    setMods((cur) => {
      if (cur.includes(id)) return cur.filter((x) => x !== id);
      // No pepper and Extra pepper can't both be on.
      const keep = m.group === "pepper" ? cur.filter((x) => menu.modifiers.find((y) => y.id === x)?.group !== "pepper") : cur;
      return [...keep, id];
    });
  };

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className={`sheet ${dark ? "" : "isheet"}`} role="dialog" aria-label={item.name}>
        <div className="grab" />
        <div className="sheet-body">
          {dark ? (
            <div style={{ position: "relative" }}>
              <Dish item={item} className="sheet-photo" eager />
              <button className="iconbtn sm" style={{ position: "absolute", top: 12, right: 12 }} onClick={onClose} aria-label="Close">
                <Icon name="close" size={18} />
              </button>
            </div>
          ) : (
            <div className={`is-hero t-${item.tint}`}>
              <Dish item={{ ...item, tint: "none" }} className="is-photo" eager cutout />
              <button className="is-close" onClick={onClose} aria-label="Close">
                <Icon name="close" size={20} />
              </button>
            </div>
          )}
          <div className="item-title">
            <h2>{item.name}</h2>
            <span className="amt">{cedis(unit)}</span>
          </div>
          {item.description && <p className="item-desc">{item.description}</p>}

          {item.variants.length > 1 && (
            <>
              <p className="label">Size</p>
              <div className="seg">
                {item.variants.map((v) => (
                  <button key={v.id} className={variantId === v.id ? "on" : ""} onClick={() => setVariantId(v.id)}>
                    {v.label}
                    <small>{cedis(v.pricePesewas)}</small>
                  </button>
                ))}
              </div>
            </>
          )}

          {chipsFor.length > 0 && (
            <>
              <p className="label">How do you like it?</p>
              <div className="chips">
                {chipsFor.map((m) => (
                  <button key={m.id} className={`chip ${mods.includes(m.id) ? "on" : ""}`} onClick={() => toggle(m.id)} aria-pressed={mods.includes(m.id)}>
                    {mods.includes(m.id) && <Icon name="check" size={16} />}
                    {m.label}
                    {m.priceDeltaPesewas > 0 && <small>+{cedis(m.priceDeltaPesewas)}</small>}
                  </button>
                ))}
              </div>
            </>
          )}

          <div style={{ marginTop: 16 }}>
            {noteOpen ? (
              <label className="fieldwrap">
                <span>Note</span>
                <input className="field" maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Less cabbage" autoFocus />
                <small>{80 - note.length} characters left</small>
              </label>
            ) : (
              <button className="link" onClick={() => setNoteOpen(true)}>
                <Icon name="plus" size={18} /> Add note
              </button>
            )}
          </div>
        </div>
        <div className="sheet-foot">
          <div className="stepper lg">
            <button onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="One less">
              <Icon name="minus" size={18} />
            </button>
            <b>{qty}</b>
            <button onClick={() => setQty((q) => Math.min(20, q + 1))} aria-label="One more">
              <Icon name="plus" size={18} />
            </button>
          </div>
          <button
            className={`btn grow ${dark ? "btn-lime" : ""}`}
            onClick={() => {
              if (!dark) localStorage.setItem("sv_chips", JSON.stringify(mods.filter((id) => menu.modifiers.find((m) => m.id === id)?.priceDeltaPesewas === 0)));
              onSave({ variantId, qty, modifierIds: mods, note: note.trim() });
            }}
          >
            {edit ? "Save changes" : "Add to order"} · {cedis(unit * qty)}
          </button>
        </div>
      </div>
    </>
  );
}
