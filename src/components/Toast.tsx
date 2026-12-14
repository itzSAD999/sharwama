"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";

interface ToastItem {
  id: number;
  text: string;
  tone?: "ok" | "err";
  action?: { label: string; run: () => void };
  ms: number;
}

const Ctx = createContext<(t: Omit<ToastItem, "id" | "ms"> & { ms?: number }) => void>(() => {});

/** Toasts: every tap gets feedback; status changes offer Undo for 5 seconds. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const n = useRef(0);
  const push = useCallback((t: Omit<ToastItem, "id" | "ms"> & { ms?: number }) => {
    const id = ++n.current;
    const ms = t.ms ?? 3200;
    setItems((xs) => [...xs.slice(-2), { ...t, id, ms }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), ms);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.tone ?? ""}`}>
            <span>{t.text}</span>
            {t.action && (
              <button
                onClick={() => {
                  t.action!.run();
                  setItems((xs) => xs.filter((x) => x.id !== t.id));
                }}
              >
                {t.action.label}
              </button>
            )}
            <i style={{ animationDuration: `${t.ms}ms` }} />
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
