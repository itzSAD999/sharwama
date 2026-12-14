"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Dish } from "@/components/Dish";
import { Icon } from "@/components/Icon";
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
  { title: "Welcome to Sharwa Girls", body: "Order in 3 taps and skip the queue. Here's a 20-second tour." },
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
  const [bump, setBump] = useState(0);

  const canOrder = b.isOpen && !b.qrOrdersPaused;
  const cats = useMemo(() => [...new Set(menu.items.map((i) => i.category))].sort((a, z) => rank(a) - rank(z) || a.localeCompare(z)), [menu]);
  const popular = menu.items.filter((i) => i.isFeatured);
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
      <header className="appbar">
        <div className="appbar-in">
          <Link href={home ? "/" : `/s/${slug}`} aria-label={`${b.name} menu`}>
            <Logo size={38} />
          </Link>
          <span className="spacer" />
          {active ? (
            <Link className="trackbtn" href={`/r/${active.id}?t=${active.token}`}>
              <i /> Track {active.dayCode}
            </Link>
          ) : (
            <span className={`openpill ${!b.isOpen ? "off" : b.qrOrdersPaused ? "busy" : ""}`}>
              <i /> {!b.isOpen ? "Closed" : b.qrOrdersPaused ? "Busy" : <><span className="long">Open now</span><span className="short">Open</span></>}
            </span>
          )}
          <button className="iconbtn sm" onClick={() => setTour(true)} aria-label="How to order">
            <Icon name="help" size={20} />
          </button>
          <button className={`iconbtn dark ${bump ? "bump" : ""}`} key={bump} onClick={() => setCartOpen(true)} aria-label={`Your order, ${count} items`} data-tour="bag">
            <Icon name="bag" size={20} />
            {count > 0 && <span className="count">{count}</span>}
          </button>
        </div>
      </header>

      <main className="menu-page">
        <div className="menu-grid">
          <div>
            {!b.isOpen && (
              <div className="banner t-peach">
                <Icon name="clock" /> Closed – see you tomorrow. {b.hours}
              </div>
            )}
            {b.isOpen && b.qrOrdersPaused && (
              <div className="banner t-butter">
                <Icon name="pause" /> Busy right now, please order at the counter.
              </div>
            )}
            {b.isOpen && !b.qrOrdersPaused && b.onlinePaymentsEnabled && (
              <div className="banner t-lime">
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


            {popular.length > 0 && <HeroCards items={popular} canOrder={canOrder} qtyOf={qtyOf} onOpen={open} />}

            <nav className="cats" data-tour="cats" aria-label="Menu sections">
              {cats.map((c) => (
                <button
                  key={c}
                  className={`chip ${cat === c ? "on" : ""}`}
                  onClick={() => {
                    setCat(c);
                    document.getElementById(`cat-${c}`)?.scrollIntoView({ behavior: "smooth" });
                  }}
                >
                  {c}
                </button>
              ))}
            </nav>


            {cats.map((c) => {
              const list = menu.items.filter((i) => i.category === c);
              return (
                <section key={c} id={`cat-${c}`} className="cat-sec">
                  <div className="cat-head">
                    <h2 className="h2">{c}</h2>
                    <small>{list.length} items</small>
                  </div>
                  <div className="tiles-grid one">
                    {list.map((it) => {
                      const from = Math.min(...it.variants.map((v) => v.pricePesewas));
                      const q = qtyOf(it.id);
                      return (
                        <article key={it.id} className={`ptile t-${it.tint} ${!it.isAvailable ? "sold" : ""}`}>
                          <button className="hit" onClick={() => open(it)} aria-label={`${it.name}, from ${cedis(from)}`} />
                          <Dish item={{ ...it, tint: "none" }} className="ptile-photo" />
                          {q > 0 && <span className="incart">{q}</span>}
                          <div className="ptile-body">
                            {!it.isAvailable && <span className="soldtag">Sold out</span>}
                            <h3>{it.name}</h3>
                          </div>
                          <div className="ptile-foot">
                            <span className="price">
                              {it.variants.length > 1 && <small>from</small>}
                              {cedis(from)}
                            </span>
                            <button className="plus" disabled={!it.isAvailable || !canOrder} onClick={() => open(it)} aria-label={`Add ${it.name}`}>
                              <Icon name="plus" size={20} />
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              );
            })}

            <footer className="site-foot">
              <div>
                <b style={{ color: "var(--ink)" }}>{b.name}</b> · MoMo merchant ID <b style={{ color: "var(--ink)" }}>{b.momoMerchantId}</b>
                <br />
                Check it matches the sign at the stand before you pay.
              </div>
              <nav>
                <Link href="/how-it-works">How it works</Link>
                <Link href="/paying">Paying</Link>
                <Link href="/visit">Visit us</Link>
                <Link href="/v/login">Staff</Link>
              </nav>
            </footer>
          </div>

        </div>
      </main>

      {count > 0 && !cartOpen && !checkout && !sheet && (
        <button className="cartbar" onClick={() => setCartOpen(true)}>
          <span className="info">
            {count} {count === 1 ? "item" : "items"} <small>· {cedis(subtotal)}</small>
          </span>
          <span className="go">
            View order <Icon name="next" size={18} />
          </span>
        </button>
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

/* ---------------- Hero: big product cards ---------------- */

function HeroCards({ items, canOrder, qtyOf, onOpen }: { items: Item[]; canOrder: boolean; qtyOf: (id: string) => number; onOpen: (it: Item) => void }) {
  const row = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const touched = useRef(false);

  // Auto-advance until the customer touches it.
  useEffect(() => {
    const t = setInterval(() => {
      if (touched.current || !row.current) return;
      const next = (i + 1) % items.length;
      row.current.scrollTo({ left: next * row.current.clientWidth, behavior: "smooth" });
    }, 5000);
    return () => clearInterval(t);
  }, [i, items.length]);

  return (
    <section className="hero-sec" data-tour="popular" aria-label="Most ordered">
      <div
        className="hero-row"
        ref={row}
        onPointerDown={() => (touched.current = true)}
        onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
      >
        {items.map((it, n) => {
          const from = Math.min(...it.variants.map((v) => v.pricePesewas));
          const q = qtyOf(it.id);
          return (
            <article key={it.id} className={`hero-card t-${it.tint} ${!it.isAvailable ? "sold" : ""}`}>
              <button className="hit" onClick={() => onOpen(it)} aria-label={`${it.name}, from ${cedis(from)}`} />
              <Dish item={{ ...it, tint: "none" }} className="hero-photo" eager={n === 0} />
              <div className="hero-info">
                <span className="hero-kicker">{n === 0 ? "Most ordered" : "Popular"}{q > 0 ? ` · ${q} in your order` : ""}</span>
                <h2>{it.name}</h2>
                <div className="hero-buy">
                  <span className="price">
                    <small>from</small>
                    {cedis(from)}
                  </span>
                  <button className="btn" disabled={!it.isAvailable || !canOrder} onClick={() => onOpen(it)} data-tour={n === 0 ? "add" : undefined}>
                    {it.isAvailable ? (
                      <>
                        <Icon name="plus" size={20} /> Order
                      </>
                    ) : (
                      "Sold out"
                    )}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {items.length > 1 && (
        <div className="hero-dots" role="tablist" aria-label="Choose a dish">
          {items.map((it, n) => (
            <button
              key={it.id}
              className={n === i ? "on" : ""}
              aria-label={it.name}
              onClick={() => {
                touched.current = true;
                row.current?.scrollTo({ left: n * row.current.clientWidth, behavior: "smooth" });
              }}
            />
          ))}
        </div>
      )}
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
      <div className="sheet" role="dialog" aria-label={item.name}>
        <div className="grab" />
        <div className="sheet-body">
          <div style={{ position: "relative" }}>
            <Dish item={item} className="sheet-photo" eager />
            <button className="iconbtn sm" style={{ position: "absolute", top: 12, right: 12 }} onClick={onClose} aria-label="Close">
              <Icon name="close" size={18} />
            </button>
          </div>
          <div className="item-title">
            <h2>{item.name}</h2>
            <span className="amt">{cedis(unit)}</span>
          </div>
          <p className="item-desc">{item.description}</p>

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
            {edit ? "Save" : "Add"} · {cedis(unit * qty)}
          </button>
        </div>
      </div>
    </>
  );
}
