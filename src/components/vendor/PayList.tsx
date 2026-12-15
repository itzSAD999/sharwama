"use client";

import { useState } from "react";
import { api, ApiError, ago } from "@/lib/client";
import { cedis } from "@/lib/money";
import type { VendorOrder } from "@/lib/views";
import { Icon } from "../Icon";
import { useToast } from "../Toast";
import { VSheet } from "./Sheets";

/**
 * Rush hour: every order waiting for payment on one screen.
 * MoMo rows show amount + payer number big, to match against her own SMS inbox:
 * type the transaction's last 4, tap Paid. Cash rows: one tap.
 */
export function PayList({ orders, onClose, onPaid }: { orders: VendorOrder[]; onClose: () => void; onPaid: (o: VendorOrder) => void }) {
  const waiting = orders
    .filter((o) => o.status === "awaiting_payment" && o.paymentStatus !== "paid")
    .sort((a, b) => Number(b.paymentStatus === "pending") - Number(a.paymentStatus === "pending") || Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const momo = waiting.filter((o) => o.momoPayerNumber);
  const cash = waiting.filter((o) => !o.momoPayerNumber);

  return (
    <VSheet title={`Take payments · ${waiting.length}`} onClose={onClose} wide>
      {!waiting.length && <p className="muted">Nobody is waiting to pay. New ones appear here.</p>}
      {momo.length > 0 && (
        <>
          <p className="label" style={{ marginTop: 0 }}>
            MoMo · match amount + number in your SMS, type the transaction’s last 4
          </p>
          <div className="paylist">
            {momo.map((o) => (
              <MomoRow key={o.id} o={o} onPaid={onPaid} />
            ))}
          </div>
        </>
      )}
      {cash.length > 0 && (
        <>
          <p className="label">Cash · they say the code, you take the money</p>
          <div className="paylist">
            {cash.map((o) => (
              <CashRow key={o.id} o={o} onPaid={onPaid} />
            ))}
          </div>
        </>
      )}
      <p className="muted small" style={{ marginTop: 16 }}>
        Only your own SMS counts. Never a screenshot of theirs.
      </p>
    </VSheet>
  );
}

function usePay(o: VendorOrder, onPaid: (o: VendorOrder) => void) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const pay = async (body: Record<string, unknown>) => {
    setBusy(true);
    try {
      const next = await api<VendorOrder>(`/api/vendor/orders/${o.id}/paid`, { ...body, amountReceivedPesewas: o.totalPesewas });
      onPaid(next);
      toast({ text: `${o.dayCode} paid · in the queue`, tone: "ok" });
    } catch (e) {
      toast({ text: e instanceof ApiError ? e.message : "No connection. Try again.", tone: "err" });
      setBusy(false);
    }
  };
  return { busy, pay };
}

function MomoRow({ o, onPaid }: { o: VendorOrder; onPaid: (o: VendorOrder) => void }) {
  const [txn, setTxn] = useState("");
  const { busy, pay } = usePay(o, onPaid);
  const num = "0" + o.momoPayerNumber.slice(3);
  return (
    <div className={`prow ${o.paymentStatus === "pending" ? "says" : ""}`}>
      <div className="prow-who">
        <b className="prow-amt">{cedis(o.totalPesewas)}</b>
        <span className="prow-num">
          {num.slice(0, -4)}
          <b>{num.slice(-4)}</b>
        </span>
        <small>
          {o.dayCode}
          {o.customerName ? ` · ${o.customerName}` : ""} · {ago(o.createdAt)}
          {o.paymentStatus === "pending" && <em> · says sent</em>}
        </small>
      </div>
      <input
        className="field prow-txn"
        inputMode="numeric"
        maxLength={4}
        placeholder="••••"
        value={txn}
        onChange={(e) => setTxn(e.target.value.replace(/\D/g, ""))}
        onKeyDown={(e) => e.key === "Enter" && txn.length === 4 && pay({ method: "momo_manual", momoTxnLast4: txn })}
        aria-label={`Last 4 digits of the MoMo transaction for ${o.dayCode}`}
      />
      <button className="btn btn-lime prow-go" disabled={txn.length !== 4 || busy} onClick={() => pay({ method: "momo_manual", momoTxnLast4: txn })}>
        {busy ? <span className="spin" /> : <Icon name="check" size={20} />}
        <span>Paid</span>
      </button>
    </div>
  );
}

function CashRow({ o, onPaid }: { o: VendorOrder; onPaid: (o: VendorOrder) => void }) {
  const { busy, pay } = usePay(o, onPaid);
  return (
    <div className="prow">
      <div className="prow-who">
        <b className="prow-amt">{o.dayCode}</b>
        <small>
          {cedis(o.totalPesewas)}
          {o.customerName ? ` · ${o.customerName}` : ""} · {ago(o.createdAt)}
        </small>
      </div>
      <button className="btn btn-lime prow-go wide" disabled={busy} onClick={() => pay({ method: "cash" })}>
        {busy ? <span className="spin" /> : <Icon name="cash" size={20} />}
        <span>Paid cash</span>
      </button>
    </div>
  );
}
