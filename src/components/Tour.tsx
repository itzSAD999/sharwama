"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";

export interface TourStep {
  /** CSS selector of the thing to point at, e.g. [data-tour="menu"]. Missing = centred card. */
  target?: string;
  title: string;
  body: string;
}

/**
 * Interactive guide: dims the page, cuts a spotlight around one element at a
 * time, scrolls to it, and explains it. Shows once per device (storageKey),
 * and can be replayed from a "?" button via the `open` prop.
 */
export function Tour({ steps, storageKey, open, onClose }: { steps: TourStep[]; storageKey: string; open?: boolean; onClose?: () => void }) {
  const [i, setI] = useState(-1);
  const [box, setBox] = useState<DOMRect | null>(null);

  useEffect(() => {
    if (open) setI(0);
  }, [open]);

  useEffect(() => {
    if (open !== undefined) return;
    if (!localStorage.getItem(storageKey)) {
      const t = setTimeout(() => setI(0), 700);
      return () => clearTimeout(t);
    }
  }, [storageKey, open]);

  const step = i >= 0 ? steps[i] : null;

  const measure = useCallback(() => {
    if (!step?.target) return setBox(null);
    const el = document.querySelector(step.target);
    setBox(el ? el.getBoundingClientRect() : null);
  }, [step]);

  useLayoutEffect(() => {
    if (!step) return;
    const el = step.target ? document.querySelector(step.target) : null;
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    measure();
    const t = setTimeout(measure, 380);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [step, measure]);

  const done = () => {
    localStorage.setItem(storageKey, "1");
    setI(-1);
    onClose?.();
  };

  useEffect(() => {
    if (!step) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") done();
      if (e.key === "ArrowRight") setI((x) => Math.min(steps.length - 1, x + 1));
      if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  if (!step) return null;
  const pad = 8;
  const vh = typeof window === "undefined" ? 800 : window.innerHeight;
  const below = box ? box.bottom + 200 < vh || box.top < 220 : true;
  const cardStyle: React.CSSProperties = box
    ? below
      ? { top: Math.min(box.bottom + pad + 14, vh - 230) }
      : { bottom: vh - box.top + pad + 14 }
    : { top: "50%", transform: "translate(-50%, -50%)" };

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label="How it works">
      {box ? (
        <div
          className="tour-hole"
          style={{ top: box.top - pad, left: box.left - pad, width: box.width + pad * 2, height: box.height + pad * 2 }}
        />
      ) : (
        <div className="tour-dim" />
      )}
      <div className="tour-card" style={cardStyle} key={i}>
        <div className="tour-dots">
          {steps.map((_, n) => (
            <i key={n} className={n === i ? "on" : n < i ? "done" : ""} />
          ))}
        </div>
        <p className="tour-n">
          Step {i + 1} of {steps.length}
        </p>
        <h3>{step.title}</h3>
        <p>{step.body}</p>
        <div className="tour-actions">
          <button className="link" onClick={done}>
            Skip
          </button>
          <span style={{ flex: 1 }} />
          {i > 0 && (
            <button className="btn btn-ghost btn-sm" onClick={() => setI(i - 1)}>
              Back
            </button>
          )}
          <button className="btn btn-sm" onClick={() => (i === steps.length - 1 ? done() : setI(i + 1))}>
            {i === steps.length - 1 ? "Got it" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
