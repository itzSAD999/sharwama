"use client";

import { useEffect, useState } from "react";
import { Dish } from "@/components/Dish";
import { Icon } from "@/components/Icon";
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
  const [details, setDetails] = useState(false);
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
                {count} {count === 1 ? "item" : "items"} · {cedis(subtotal)}
              </b>
            </div>
            <button className="link" onClick={onEdit}>
              Edit
            </button>
          </div>

          <div className="co-row">
            <span className="co-k">Ready</span>
            <div className="co-chips">
              {[
                [0, "Now"],
                [15, "15 min"],
                [30, "30 min"],
              ].map(([m, t]) => (
                <button key={m} className={pickup === m ? "on" : ""} onClick={() => setPickup(m as number)}>
                  {t}
                </button>
              ))}
            </div>
          </div>

          <p className="co-k" style={{ marginTop: 16 }}>Pay with</p>
          <div className={`paytiles n${b.onlinePaymentsEnabled ? 3 : 2}`}>
            <button className={`paytile ${pay === "cash" ? "on" : ""}`} onClick={() => setPay("cash")}>
              <Icon name="cash" size={22} />
              <b>Cash</b>
              <small>at the counter</small>
            </button>
            <button className={`paytile ${pay === "momo" ? "on" : ""}`} onClick={() => setPay("momo")}>
              <Icon name="momo" size={22} />
              <b>MoMo</b>
              <small>at the counter</small>
            </button>
            {b.onlinePaymentsEnabled && (
              <button className={`paytile ${pay === "online" ? "on" : ""}`} onClick={() => setPay("online")}>
                <Icon name="bolt" size={22} />
                <b>Pay now</b>
                <small>+{cedis(b.onlineFeePesewas)} · cooked at once</small>
              </button>
            )}
          </div>

          {needsPayer && (
            <label className="fieldwrap" style={{ marginTop: 12 }}>
              <span>{pay === "momo" ? `Your MoMo number · pay merchant ID ${b.momoMerchantId}` : "Your MoMo number"}</span>
              <input className="field" inputMode="tel" autoComplete="tel" placeholder="024 123 4567" value={payer} onChange={(e) => setPayer(e.target.value)} />
            </label>
          )}

          {details ? (
            <div className="co-details">
              <input className="field" placeholder="Name for pickup" autoComplete="given-name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
              <input className="field" placeholder="Room 12, Hall 3 / For Kofi" maxLength={40} value={ref} onChange={(e) => setRef(e.target.value)} />
            </div>
          ) : (
            <button className="co-add" onClick={() => setDetails(true)}>
              {name || ref ? (
                <>
                  For <b>{[name, ref].filter(Boolean).join(" · ")}</b> · change
                </>
              ) : (
                "+ Add your name or room (optional)"
              )}
            </button>
          )}

          {pay !== "online" && <p className="co-foot-note">Pay at the counter within 10 min and we start cooking.</p>}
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
