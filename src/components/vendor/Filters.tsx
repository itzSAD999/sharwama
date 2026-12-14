"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "../Icon";

export interface ChipGroup<T extends string> {
  value: T;
  set: (v: T) => void;
  options: { k: T; label: string; n?: number }[];
  label: string;
}

/**
 * One filter bar for every staff list: a short search box and a Filter button.
 * The options open in a panel (a bottom sheet on phones), so the list keeps the screen.
 */
export function FilterBar({ q, setQ, placeholder, groups, shown, total, children }: { q?: string; setQ?: (v: string) => void; placeholder?: string; groups: ChipGroup<string>[]; shown?: number; total?: number; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const on = groups.filter((g) => g.value !== g.options[0].k);
  const clear = () => {
    setQ?.("");
    groups.forEach((g) => g.set(g.options[0].k));
  };

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div className="fbar" ref={box}>
      <div className="fline">
        {setQ && (
          <label className="fsearch">
            <Icon name="search" size={18} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder ?? "Search"} aria-label={placeholder ?? "Search"} />
            {q && (
              <button onClick={() => setQ("")} aria-label="Clear search">
                <Icon name="close" size={16} />
              </button>
            )}
          </label>
        )}
        <button className={`fbtn ${on.length ? "on" : ""}`} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Filters">
          <Icon name="filter" size={18} />
          <span className="lbl">Filter</span>
          {on.length > 0 && <span className="n">{on.length}</span>}
        </button>
        {children}
      </div>

      {on.length > 0 && (
        <div className="fpills">
          {on.map((g) => (
            <button key={g.label} onClick={() => g.set(g.options[0].k)} aria-label={`Remove filter ${g.options.find((o) => o.k === g.value)?.label}`}>
              {g.options.find((o) => o.k === g.value)?.label}
              <Icon name="close" size={14} />
            </button>
          ))}
          {shown !== undefined && total !== undefined && (
            <span className="fcount">
              {shown} of {total}
            </span>
          )}
        </div>
      )}

      {open && (
        <>
          <div className="fscrim" onClick={() => setOpen(false)} />
          <div className="fpanel" role="dialog" aria-label="Filters">
            <div className="fpanel-head">
              <b>Filter</b>
              {on.length > 0 && (
                <button className="link" onClick={clear}>
                  Clear all
                </button>
              )}
            </div>
            {groups.map((g) => (
              <div className="fgroup" key={g.label}>
                <small>{g.label}</small>
                <div className="fchips" role="group" aria-label={g.label}>
                  {g.options.map((o) => (
                    <button key={o.k} className={`chip ${g.value === o.k ? "on" : ""}`} onClick={() => g.set(o.k)} aria-pressed={g.value === o.k}>
                      {o.label}
                      {o.n !== undefined && <span className="n">{o.n}</span>}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <button className="btn btn-block fdone" onClick={() => setOpen(false)}>
              {shown !== undefined ? `Show ${shown}` : "Done"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** Lower-case text match across several fields. */
export function matches(q: string, ...fields: (string | null | undefined)[]) {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  return fields.some((f) => f && f.toLowerCase().includes(s));
}
