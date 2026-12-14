"use client";

import { useEffect, useState } from "react";
import { Dish } from "@/components/Dish";
import { Icon } from "@/components/Icon";
import { NetLogos } from "@/components/NetLogos";
import { type CartLine, linePrice } from "@/lib/cart";
import { api, ApiError, deviceId } from "@/lib/client";
import { cedis } from "@/lib/money";
import type { MenuSnapshot } from "@/lib/types";

type PayMode = "online" | "cash" | "momo";

/** One screen, no steps: when, who, how to pay, total, one button. */
export function Checkout({
  menu,
  lines,
  onClose,
  onEdit,
  onPlaced,
}: {
  menu: MenuSnapshot;
  lines: CartLine[];
  onClose: () => void;
  onEdit: () => void;
  onPlaced: (o: { id: string; token: string; dayCode: string }) => void;
}) {
  const b = menu.business;
  const [pickup, setPickup] = useState(0);
  const [pay, setPay] = useState<PayMode>("cash");
  const [name, setName] = useState("");
  const [ref, setRef] = useState("");
  const [payer, setPayer] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // Prefill everything this phone already knows.
  useEffect(() => {
    setName(localStorage.getItem("sv_name") ?? "");
    setRef(localStorage.getItem("sv_ref") ?? "");
    setPayer(localStorage.getItem("sv_payer") ?? "");
    const p = localStorage.getItem("sv_pay") as PayMode | null;
    if (p === "momo" || p === "cash" || (p === "online" && b.onlinePaymentsEnabled)) setPay(p);
  }, [b.onlinePaymentsEnabled]);

  const subtotal = lines.reduce((t, l) => t + linePrice(menu, l).total, 0);
  const fee = pay === "online" ? b.onlineFeePesewas : 0;
  const total = subtotal + fee;
  const count = lines.reduce((t, l) => t + l.qty, 0);
  const needsPayer = pay === "momo" || pay === "online";
  const payerOk = !needsPayer || payer.replace(/\D/g, "").length >= 9;

  async function place() {
    setErr("");
    setBusy(true);
    try {
      localStorage.setItem("sv_name", name.trim());
      localStorage.setItem("sv_ref", ref.trim());
      localStorage.setItem("sv_pay", pay);
      if (needsPayer) localStorage.setItem("sv_payer", payer.trim());
      const o = await api<{ id: string; token: string; dayCode: string }>("/api/orders", {
        slug: b.slug,
        lines: lines.map((l) => ({ variantId: l.variantId, qty: l.qty, modifierIds: l.modifierIds, note: l.note })),
        customerName: name.trim(),
        customerPhone: needsPayer ? payer : "",
        momoPayerNumber: needsPayer ? payer : "",
        payMode: pay,
        pickupInMin: pickup,
        pickupNote: ref.trim(),
        deviceId: deviceId(),
      });
      onPlaced(o);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "No connection. Try again.");
      setBusy(false);
    }
  }

  const items = lines.map((l) => linePrice(menu, l).item).filter(Boolean).slice(0, 3);

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-label="Checkout">
        <div className="grab" />
        <div className="sheet-body">
          <div className="sheet-head">
            <button className="iconbtn sm" onClick={onClose} aria-label="Back">
              <Icon name="back" size={18} />
            </button>
            <h2 className="h1" style={{ fontSize: 24 }}>
              Checkout
            </h2>
          </div>

          <div className="co-sum">
            <div className="thumbs">
              {items.map((it, i) => (
                <Dish key={i} item={it!} />
              ))}
            </div>
            <div className="grow">
              <b>
                {count} {count === 1 ? "item" : "items"}
              </b>
              <div className="small muted">{cedis(subtotal)}</div>
            </div>
            <button className="link" onClick={onEdit}>
              Edit
            </button>
          </div>

          <p className="label">When do you want it?</p>
          <div className="seg">
            {[
              [0, "Now"],
              [15, "In 15 min"],
              [30, "In 30 min"],
            ].map(([m, t]) => (
              <button key={m} className={pickup === m ? "on" : ""} onClick={() => setPickup(m as number)}>
                {t}
              </button>
            ))}
          </div>

          <p className="label">How will you pay?</p>
          <div className="stack-sm">
            <button className={`payopt ${pay === "online" ? "on" : ""}`} disabled={!b.onlinePaymentsEnabled} onClick={() => setPay("online")}>
              <span className="radio" />
              <span className="grow">
                <b>Pay now</b>
                <small>{b.onlinePaymentsEnabled ? `MoMo prompt on your phone · +${cedis(b.onlineFeePesewas)} charge` : "Coming soon"}</small>
              </span>
              <NetLogos size={26} />
            </button>
            <button className={`payopt ${pay === "cash" ? "on" : ""}`} onClick={() => setPay("cash")}>
              <span className="radio" />
              <span className="grow">
                <b>
                  Cash at the counter <span className="free">Free</span>
                </b>
                <small>Pay when you pick up your code</small>
              </span>
            </button>
            <button className={`payopt ${pay === "momo" ? "on" : ""}`} onClick={() => setPay("momo")}>
              <span className="radio" />
              <span className="grow">
                <b>
                  MoMo at the counter <span className="free">Free</span>
                </b>
                <small>Send to merchant ID {b.momoMerchantId}</small>
              </span>
              <NetLogos size={26} />
            </button>
          </div>

          {needsPayer && (
            <label className="fieldwrap" style={{ marginTop: 16 }}>
              <span>Number you'll pay from</span>
              <input className="field" inputMode="tel" autoComplete="tel" placeholder="024 123 4567" value={payer} onChange={(e) => setPayer(e.target.value)} />
              <small>So she can match your MoMo to this order.</small>
            </label>
          )}

          <p className="label">Your details (optional)</p>
          <div className="stack-sm">
            <input className="field" placeholder="Name for pickup" autoComplete="given-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
            <input className="field" placeholder="Short reference, e.g. Room 12, Hall 3" maxLength={40} value={ref} onChange={(e) => setRef(e.target.value)} />
          </div>

          <div style={{ marginTop: 24 }}>
            <div className="sumrow">
              <span>Subtotal</span>
              <span>{cedis(subtotal)}</span>
            </div>
            {fee > 0 && (
              <div className="sumrow">
                <span>Online charge</span>
                <span>+{cedis(fee)}</span>
              </div>
            )}
            <div className="totalrow">
              <span>Total</span>
              <span className="amt">{cedis(total)}</span>
            </div>
          </div>
          {pay !== "online" && <p className="small muted" style={{ marginTop: 8 }}>We start cooking once you've paid at the counter. Unpaid orders are released after 10 minutes.</p>}
          {err && (
            <p className="err" style={{ marginTop: 12 }}>
              {err}
            </p>
          )}
        </div>
        <div className="sheet-foot">
          <button className="btn btn-block btn-lg" disabled={busy || !payerOk} onClick={place}>
            {busy ? <span className="spin" /> : pay === "online" ? `Pay ${cedis(total)} now` : `Place order · ${cedis(total)}`}
          </button>
        </div>
      </div>
    </>
  );
}
