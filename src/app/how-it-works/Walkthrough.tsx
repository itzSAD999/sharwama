"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Dish } from "@/components/Dish";
import { Icon } from "@/components/Icon";
import { LogoMark } from "@/components/Logo";
import { cedis } from "@/lib/money";
import type { MenuSnapshot } from "@/lib/types";

type Item = MenuSnapshot["items"][number];

interface Step {
  hot: string;
  title: string;
  body: string;
}

// Learn by doing: the visitor taps through a practice order. Nothing is sent.
const STEPS: Step[] = [
  { hot: "item", title: "Tap a shawarma", body: "The menu opens straight away. Tap any card to see it." },
  { hot: "size", title: "Pick a size", body: "Small, Big or Special. The price updates as you tap." },
  { hot: "chip", title: "Tap how you like it", body: "Chips like No pepper replace typing. Your phone remembers them next time." },
  { hot: "add", title: "Add it to your order", body: "One tap. You can change or remove it later." },
  { hot: "bar", title: "Open your order", body: "This bar shows what's in your order and the total." },
  { hot: "checkout", title: "Go to checkout", body: "Everything is on one screen. No forms to fill." },
  { hot: "cash", title: "Choose how to pay", body: "Cash or MoMo at the counter is free. Pay now online is coming soon." },
  { hot: "place", title: "Place the order", body: "You get a pickup code at once. This is practice, so nothing is sent." },
  { hot: "pay", title: "Pay at the counter", body: "Say your code and pay. She taps Paid and your food goes on the grill." },
  { hot: "qr", title: "Show the QR when it's ready", body: "Your receipt turns green. She scans the QR and hands over your food." },
];

export function Walkthrough({ menu }: { menu: MenuSnapshot }) {
  const item = (menu.items.find((i) => i.isFeatured && i.variants.length > 1) ?? menu.items[0]) as Item;
  const variant = item.variants.find((v) => v.label === "Big") ?? item.variants[0];
  const chip = menu.modifiers.find((m) => m.priceDeltaPesewas === 0) ?? menu.modifiers[0];
  const [step, setStep] = useState(0);
  const [screen, setScreen] = useState<"menu" | "item" | "cart" | "checkout" | "receipt">("menu");
  const [rstatus, setRstatus] = useState<"awaiting" | "cooking" | "ready" | "collected">("awaiting");
  const [sizeOn, setSizeOn] = useState(false);
  const [chipOn, setChipOn] = useState(false);
  const [inCart, setInCart] = useState(false);
  const [cashOn, setCashOn] = useState(false);
  const [flash, setFlash] = useState(false);
  const [reward, setReward] = useState(0);
  const [nudge, setNudge] = useState({ n: 0, step: -1 });
  const phone = useRef<HTMLDivElement>(null);
  const [hand, setHand] = useState<{ x: number; y: number } | null>(null);
  const done = step >= STEPS.length;
  const cur = STEPS[step];

  // Point the hand at the element for this step.
  useLayoutEffect(() => {
    const place = () => {
      const root = phone.current;
      const el = root?.querySelector<HTMLElement>(`[data-hot="${cur?.hot}"]`);
      if (!root || !el) return setHand(null);
      const scr = root.querySelector<HTMLElement>(".scr");
      const r = el.getBoundingClientRect();
      const p = root.getBoundingClientRect();
      if (scr && (r.bottom > p.bottom - 20 || r.top < p.top + 60)) el.scrollIntoView({ block: "center", behavior: "smooth" });
      setHand({ x: r.left - p.left + r.width / 2, y: r.top - p.top + r.height / 2 });
    };
    place();
    const t = setTimeout(place, 350);
    window.addEventListener("resize", place);
    const scr = phone.current?.querySelector(".scr");
    scr?.addEventListener("scroll", place);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", place);
      scr?.removeEventListener("scroll", place);
    };
  }, [step, screen, cur]);

  const go = (hotName: string, fn: () => void) => () => {
    if (cur?.hot !== hotName) return;
    fn();
    setFlash(true);
    setReward((r) => r + 1);
    setTimeout(() => setFlash(false), 500);
    setStep((s) => s + 1);
  };
  const wrong = nudge.step === step;
  const hot = (h: string) => (cur?.hot === h ? "hot" : "");

  function restart() {
    setStep(0);
    setScreen("menu");
    setRstatus("awaiting");
    setSizeOn(false);
    setChipOn(false);
    setInCart(false);
    setCashOn(false);
    setReward(0);
    setNudge({ n: 0, step: -1 });
  }

  // After paying, the receipt moves on by itself, like the real thing.
  useEffect(() => {
    if (rstatus !== "cooking") return;
    const t = setTimeout(() => setRstatus("ready"), 1800);
    return () => clearTimeout(t);
  }, [rstatus]);

  const price = variant.pricePesewas;
  const xp = Math.min(step, STEPS.length) * 10 + (done ? 20 : 0);

  return (
    <div className="learn">
      <div>
        <div
          className="phone"
          ref={phone}
          aria-label="Practice phone"
          onClickCapture={(e) => {
            if (done || !cur) return;
            const inHot = (e.target as HTMLElement).closest(`[data-hot="${cur.hot}"]`);
            if (!inHot) setNudge((x) => ({ n: x.n + 1, step }));
          }}
        >
          <div className="ptop">
            <LogoMark size={30} />
            <b style={{ fontSize: 15 }}>
              Shawarma<span style={{ color: "#e0603a" }}> Girls</span>
            </b>
            <span className="spacer" style={{ flex: 1 }} />
            <span className="openpill">
              <i /> Open
            </span>
          </div>

          <div className="scr">
            {screen === "menu" || screen === "item" || screen === "cart" ? (
              <>
                <div className="cats" style={{ margin: "12px 0", overflow: "hidden" }}>
                  {["Shawarma", "Fries", "Drinks"].map((k, i) => (
                    <span key={k} className={`cat-chip ${i === 0 ? "on" : ""}`} style={{ minHeight: 40, fontSize: 13 }}>
                      {k}
                    </span>
                  ))}
                </div>
                <div className="snack-list">
                  {menu.items.slice(0, 3).map((it) => {
                    const me = it.id === item.id;
                    return (
                      <button
                        key={it.id}
                        className={`snack t-${it.tint} ${me ? hot("item") : ""}`}
                        data-hot={me ? "item" : undefined}
                        style={{ textAlign: "left", width: "100%" }}
                        onClick={me ? go("item", () => setScreen("item")) : undefined}
                      >
                        <span className="snack-text">
                          <h3 style={{ fontSize: 19 }}>{it.name}</h3>
                        </span>
                        <span className="snack-pic">
                          <Dish item={{ ...it, tint: "none" }} className="snack-photo" />
                          {me && inCart && <span className="snack-q">1 in order</span>}
                          <span className="snack-price" style={{ fontSize: 15, padding: "8px 12px" }}>
                            {cedis(Math.min(...it.variants.map((v) => v.pricePesewas)))}
                          </span>
                          <span className="snack-bag" style={{ width: 44, height: 44 }}>
                            <Icon name="bag" size={18} />
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : null}

            {screen === "checkout" && (
              <div className="stack-sm" style={{ paddingTop: 16 }}>
                <h3 className="h1" style={{ fontSize: 24 }}>
                  Checkout
                </h3>
                <p className="label" style={{ marginTop: 8 }}>
                  How will you pay?
                </p>
                <div className={`payopt ${cashOn ? "on" : ""} ${hot("cash")}`} data-hot="cash" onClick={go("cash", () => setCashOn(true))} role="button">
                  <span className="radio" />
                  <span className="grow">
                    <b>
                      Cash at the counter <span className="free">Free</span>
                    </b>
                    <small>Pay when you pick up</small>
                  </span>
                </div>
                <div className="payopt">
                  <span className="radio" />
                  <span className="grow">
                    <b>
                      MoMo at the counter <span className="free">Free</span>
                    </b>
                    <small>Merchant ID {menu.business.momoMerchantId}</small>
                  </span>
                </div>
                <div className="payopt" style={{ opacity: 0.5 }}>
                  <span className="radio" />
                  <span className="grow">
                    <b>Pay now</b>
                    <small>Coming soon</small>
                  </span>
                </div>
                <div className="totalrow" style={{ marginTop: 8 }}>
                  <span>Total</span>
                  <span className="amt">{cedis(price)}</span>
                </div>
                <button className={`btn btn-block ${hot("place")}`} data-hot="place" disabled={!cashOn} onClick={go("place", () => setScreen("receipt"))}>
                  Place order · {cedis(price)}
                </button>
              </div>
            )}

            {screen === "receipt" && (
              <div className="stack-sm" style={{ paddingTop: 16 }}>
                <div className={`rc-code ${rstatus === "awaiting" ? "t-butter" : rstatus === "cooking" ? "t-peach" : rstatus === "ready" ? "t-lime" : "t-mint"}`} style={{ padding: 20 }}>
                  <p className="lbl">Your pickup code</p>
                  <p className="code" style={{ fontSize: 72 }}>
                    A042
                  </p>
                  <p className="st">{rstatus === "awaiting" ? "Awaiting payment" : rstatus === "cooking" ? "Paid – we're on it" : rstatus === "ready" ? "Ready – show this QR" : "Collected. Enjoy!"}</p>
                  {rstatus === "collected" && <span className="stamp">Collected</span>}
                </div>
                {rstatus === "awaiting" && (
                  <button className={`btn btn-block ${hot("pay")}`} data-hot="pay" onClick={go("pay", () => setRstatus("cooking"))}>
                    I've paid at the counter
                  </button>
                )}
                {rstatus === "cooking" && (
                  <p className="small muted" style={{ textAlign: "center" }}>
                    <span className="spin" style={{ width: 14, height: 14, verticalAlign: -2 }} /> Cooking…
                  </p>
                )}
                {(rstatus === "ready" || rstatus === "collected") && (
                  <button className={`qrcard ${rstatus === "ready" ? "ready" : ""} ${hot("qr")}`} data-hot="qr" onClick={go("qr", () => setRstatus("collected"))}>
                    <b>{rstatus === "ready" ? "Show this at the counter" : "Handed over"}</b>
                    <FakeQr />
                  </button>
                )}
              </div>
            )}
          </div>

          {(screen === "menu" || screen === "item") && inCart && (
            <button className={`cartbar ${hot("bar")}`} data-hot="bar" onClick={go("bar", () => setScreen("cart"))}>
              <span className="info">
                1 item <small>· {cedis(price)}</small>
              </span>
              <span className="go">
                View order <Icon name="next" size={16} />
              </span>
            </button>
          )}

          {screen === "item" && (
            <>
              <div className="scrim" />
              <div className="sheet">
                <div className="grab" />
                <div className="sheet-body">
                  <Dish item={item} className="sheet-photo" />
                  <div className="item-title">
                    <h2>{item.name}</h2>
                    <span className="amt">{cedis(sizeOn ? price : item.variants[0].pricePesewas)}</span>
                  </div>
                  <p className="label">Size</p>
                  <div className="seg">
                    {item.variants.map((v) => (
                      <button
                        key={v.id}
                        className={`${sizeOn && v.id === variant.id ? "on" : ""} ${v.id === variant.id ? hot("size") : ""}`}
                        data-hot={v.id === variant.id ? "size" : undefined}
                        onClick={v.id === variant.id ? go("size", () => setSizeOn(true)) : undefined}
                      >
                        {v.label}
                        <small>{cedis(v.pricePesewas)}</small>
                      </button>
                    ))}
                  </div>
                  <p className="label">How do you like it?</p>
                  <div className="chips">
                    {menu.modifiers.slice(0, 4).map((m) => (
                      <button
                        key={m.id}
                        className={`chip ${chipOn && m.id === chip.id ? "on" : ""} ${m.id === chip.id ? hot("chip") : ""}`}
                        data-hot={m.id === chip.id ? "chip" : undefined}
                        onClick={m.id === chip.id ? go("chip", () => setChipOn(true)) : undefined}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="sheet-foot">
                  <button
                    className={`btn btn-block ${hot("add")}`}
                    data-hot="add"
                    onClick={go("add", () => {
                      setInCart(true);
                      setScreen("menu");
                    })}
                  >
                    Add · {cedis(price)}
                  </button>
                </div>
              </div>
            </>
          )}

          {screen === "cart" && (
            <>
              <div className="scrim" />
              <div className="sheet">
                <div className="grab" />
                <div className="sheet-body">
                  <h2 className="h1" style={{ fontSize: 22, marginBottom: 8 }}>
                    Your order
                  </h2>
                  <div className="cline">
                    <Dish item={item} />
                    <div className="grow">
                      <b>{item.name}</b>
                      <div className="sub">
                        {variant.label} · {chip.label}
                      </div>
                      <div className="acts">
                        <div className="stepper">
                          <button tabIndex={-1}>
                            <Icon name="trash" size={16} />
                          </button>
                          <b>1</b>
                          <button tabIndex={-1}>
                            <Icon name="plus" size={16} />
                          </button>
                        </div>
                        <span className="edit">Edit</span>
                        <span className="price">{cedis(price)}</span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="sheet-foot">
                  <button className={`btn btn-block ${hot("checkout")}`} data-hot="checkout" onClick={go("checkout", () => setScreen("checkout"))}>
                    Checkout · {cedis(price)}
                  </button>
                </div>
              </div>
            </>
          )}

          {reward > 0 && (
            <span className="reward" key={`r${reward}`}>
              {done ? "Order complete! +20 XP" : PRAISE[(reward - 1) % PRAISE.length] + " +10 XP"}
            </span>
          )}
          {done &&
            CONFETTI.map((c, i) => <i key={`c${reward}-${i}`} className="confetti" style={{ background: c.color, ["--x" as string]: `${c.x}px`, ["--y" as string]: `${c.y}px`, animationDelay: `${c.d}ms` }} />)}
          {hand && !done && cur && (
            <div
              className={`coach ${hand.y > 330 ? "above" : "below"} ${wrong ? "wrong" : ""}`}
              key={`c${step}-${nudge.n}`}
              style={{ left: Math.min(Math.max(hand.x, 120), (phone.current?.clientWidth ?? 340) - 120), top: hand.y > 330 ? hand.y - 34 : hand.y + 34 }}
              role="status"
            >
              {wrong ? <b>Not quite – tap the glowing spot</b> : <b>{cur.title}</b>}
              <small>
                Step {step + 1} of {STEPS.length}
              </small>
            </div>
          )}
          {hand && !done && (
            <svg className="hand" style={{ left: hand.x - 6, top: hand.y - 4 }} viewBox="0 0 48 48" aria-hidden>
              <circle cx="10" cy="8" r="7" fill="#c6f432" opacity=".55" />
              <path d="M10 6c2 0 3.4 1.4 3.4 3.4v12.2l1.6-.4c1.8-.4 3.4.6 3.8 2.2l.1.6 2-.2c1.8-.2 3.3.9 3.6 2.6l1.9-.1c1.9-.1 3.4 1.3 3.5 3.2l.4 6.9c.3 5.2-3.6 9.6-8.8 9.6h-3.6c-2.6 0-5-1.2-6.6-3.3L4.5 32c-1.2-1.6-.9-3.8.7-5 1.4-1 3.3-.9 4.5.3l-3.1-17.9C6.6 7.6 8 6 10 6Z" fill="#fff" stroke="#141414" strokeWidth="2" strokeLinejoin="round" />
            </svg>
          )}
        </div>
      </div>

      <aside className="guide" aria-live="polite">
        <div className="guide-k">
          <span>{done ? "Level complete" : `Step ${step + 1} of ${STEPS.length}`}</span>
          <b>{xp} XP</b>
        </div>
        <div className="xp" aria-hidden>
          <i style={{ width: `${(step / STEPS.length) * 100}%` }} />
        </div>
        {done && <Medal />}
        <h2>{done ? "That's how it works." : cur.title}</h2>
        <p className="guide-body">{done ? "You just placed a practice order, paid, and picked it up. The real thing is exactly the same." : cur.body}</p>
        <div className="guide-steps">
          {STEPS.map((s, i) => (
            <div key={s.hot} className={`gstep ${i < step ? "done" : ""} ${i === step ? "now" : ""} ${i === step && flash ? "flash" : ""}`}>
              <i>{i < step ? <Icon name="check" size={14} stroke={3} /> : i + 1}</i>
              {s.title}
            </div>
          ))}
        </div>
        <div className="row" style={{ marginTop: 16, flexWrap: "wrap" }}>
          {done ? (
            <Link href="/" className="btn btn-lime btn-lg">
              Order for real
            </Link>
          ) : (
            <span className="small" style={{ color: "var(--d-muted)" }}>
              Tap the highlighted spot on the phone.
            </span>
          )}
          <button className="link" onClick={restart} style={{ color: "#fff" }}>
            Start again
          </button>
        </div>
      </aside>
    </div>
  );
}

const PRAISE = ["Nice!", "Good pick!", "Smart!", "Added!", "Easy!", "One screen!", "Free!", "Code ready!", "Cooking!", "Done!"];
const COLORS = ["#c6f432", "#ffdccf", "#e2d8fb", "#ffe08a", "#d7e7ff", "#ffffff"];
const CONFETTI = Array.from({ length: 28 }, (_, i) => ({
  color: COLORS[i % COLORS.length],
  x: Math.round(Math.cos((i / 28) * Math.PI * 2) * (90 + (i % 5) * 22)),
  y: Math.round(Math.sin((i / 28) * Math.PI * 2) * (90 + (i % 4) * 26) + 60),
  d: (i % 6) * 40,
}));

/** "Shawarma Pro" badge for finishing the walkthrough. */
function Medal() {
  return (
    <div className="badge-won">
      <svg className="medal" viewBox="0 0 120 120" aria-label="Shawarma Pro badge">
        <path d="M38 6h18l8 34H46ZM82 6H64l-8 34h18Z" fill="#e0603a" />
        <circle cx="60" cy="72" r="42" fill="#c6f432" />
        <circle cx="60" cy="72" r="33" fill="#141414" />
        <path d="M60 50l6.4 13 14.3 2.1-10.4 10.1 2.5 14.3L60 82.7l-12.8 6.8 2.5-14.3-10.4-10.1 14.3-2.1Z" fill="#c6f432" />
      </svg>
      <b style={{ fontSize: 20 }}>Shawarma Pro unlocked</b>
    </div>
  );
}

function FakeQr() {
  // Decorative QR-like pattern for the practice receipt.
  const cells: React.ReactNode[] = [];
  let seed = 7;
  for (let y = 0; y < 21; y++)
    for (let x = 0; x < 21; x++) {
      seed = (seed * 9301 + 49297) % 233280;
      const finder = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13);
      const on = finder ? x % 6 === 0 || y % 6 === 0 || (x % 7 >= 2 && x % 7 <= 4 && y % 7 >= 2 && y % 7 <= 4) || x === 20 || y === 20 || x === 14 || y === 14 : seed / 233280 > 0.55;
      if (on) cells.push(<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />);
    }
  return (
    <svg viewBox="0 0 21 21" width="150" height="150" shapeRendering="crispEdges" aria-hidden>
      {cells}
    </svg>
  );
}
