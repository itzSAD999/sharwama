"use client";

import { useEffect, useState } from "react";
import { cedis } from "@/lib/money";
import { dropQueued, OFFLINE_EVENT, readQueue, syncQueue, type QueuedOrder } from "@/lib/offline";
import { Icon } from "../Icon";
import { useToast } from "../Toast";

/** Runs on every staff screen: sends offline orders when data returns, and shows what's waiting. */
export function OfflineSync() {
  const toast = useToast();
  const [q, setQ] = useState<QueuedOrder[]>([]);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const refresh = () => setQ(readQueue());
    const run = async () => {
      if (!readQueue().some((x) => !x.error) || !navigator.onLine) return;
      const r = await syncQueue();
      for (const s of r.saved) toast({ text: s.from === s.to ? `${s.to} synced` : `${s.from} synced as ${s.to} – tell the customer`, tone: "ok" });
      refresh();
    };
    const net = () => {
      setOnline(navigator.onLine);
      void run();
    };
    refresh();
    setOnline(navigator.onLine);
    void run();
    window.addEventListener(OFFLINE_EVENT, refresh);
    window.addEventListener("online", net);
    window.addEventListener("offline", net);
    const id = setInterval(run, 20_000);
    return () => {
      window.removeEventListener(OFFLINE_EVENT, refresh);
      window.removeEventListener("online", net);
      window.removeEventListener("offline", net);
      clearInterval(id);
    };
  }, [toast]);

  const waiting = q.filter((x) => !x.error);
  const failed = q.filter((x) => x.error);
  if (online && !q.length) return null;

  return (
    <div className="offbar" role="status">
      {!online && (
        <span className="off-now">
          <Icon name="wifi" size={16} /> No data · Record order still works
        </span>
      )}
      {waiting.length > 0 && (
        <span>
          {waiting.length} waiting to sync: {waiting.map((x) => x.code).join(", ")}
        </span>
      )}
      {failed.map((x) => (
        <span key={x.clientId} className="off-err">
          {x.code} ({cedis(x.totalPesewas)}) not saved: {x.error}
          <button className="link" onClick={() => dropQueued(x.clientId)}>
            Dismiss
          </button>
        </span>
      ))}
    </div>
  );
}
