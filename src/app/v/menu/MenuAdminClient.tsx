"use client";

import { useState } from "react";
import { FilterBar, matches } from "@/components/vendor/Filters";
import { Dish } from "@/components/Dish";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { useBusy, VSheet } from "@/components/vendor/Sheets";
import { api, ApiError, toPesewas } from "@/lib/client";
import { cedis } from "@/lib/money";
import type { getAdminMenu } from "@/lib/store";
import type { Modifier, PublicBusiness, Tint } from "@/lib/types";

type AdminMenu = ReturnType<typeof getAdminMenu>;
type Item = AdminMenu["items"][number];

const CATS = ["Shawarma", "Fries", "Drinks", "Combos"];
const TINTS: Tint[] = ["peach", "lavender", "lime", "butter", "mint", "sky"];
const GROUPS: { k: Modifier["group"]; label: string }[] = [
  { k: "pepper", label: "Pepper" },
  { k: "sauce", label: "Sauce" },
  { k: "extra", label: "Extra" },
  { k: "prep", label: "Prep" },
];

export function MenuAdminClient({ initial, business, owner }: { initial: AdminMenu; business: Pick<PublicBusiness, "isOpen" | "qrOrdersPaused">; owner: boolean }) {
  const toast = useToast();
  const [menu, setMenu] = useState(initial);
  const [biz, setBiz] = useState(business);
  const [edit, setEdit] = useState<Item | "new" | null>(null);
  const [chipsOpen, setChipsOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sec, setSec] = useState("all");
  const [avail, setAvail] = useState("all");

  const reload = async () => setMenu(await api<AdminMenu>("/api/vendor/menu"));
  const fail = (e: unknown) => toast({ text: e instanceof ApiError ? e.message : "Couldn't save.", tone: "err" });

  async function toggle(it: Item) {
    setMenu((m) => ({ ...m, items: m.items.map((x) => (x.id === it.id ? { ...x, isAvailable: !x.isAvailable } : x)) }));
    try {
      const r = await api<{ affected?: { id: string; dayCode: string }[] }>(`/api/vendor/menu/${it.id}`, { isAvailable: !it.isAvailable }, "PATCH");
      const hit = r.affected ?? [];
      if (hit.length)
        toast({
          text: `${it.name} sold out. ${hit.map((o) => o.dayCode).join(", ")} already ${hit.length === 1 ? "has" : "have"} it – call, swap or cancel.`,
          tone: "err",
          ms: 9000,
          action: { label: "Open orders", run: () => (location.href = "/v/queue") },
        });
      else toast({ text: `${it.name} ${it.isAvailable ? "marked sold out" : "back on the menu"}`, tone: "ok" });
    } catch (e) {
      fail(e);
      void reload();
    }
  }
  async function moveIt(it: Item, move: -1 | 1) {
    try {
      await api(`/api/vendor/menu/${it.id}`, { move }, "PATCH");
      await reload();
    } catch (e) {
      fail(e);
    }
  }
  async function flag(body: { isOpen?: boolean; qrOrdersPaused?: boolean }) {
    try {
      const b = await api<PublicBusiness>("/api/vendor/business", body, "PATCH");
      setBiz({ isOpen: b.isOpen, qrOrdersPaused: b.qrOrdersPaused });
      toast({ text: "Saved", tone: "ok" });
    } catch (e) {
      fail(e);
    }
  }

  const cats = [...new Set([...CATS.filter((c) => menu.items.some((i) => i.category === c)), ...menu.items.map((i) => i.category)])];

  const shownItems = menu.items.filter(
    (i) =>
      (sec === "all" || i.category === sec) &&
      (avail === "all" || (avail === "on" ? i.isAvailable : avail === "off" ? !i.isAvailable : i.isFeatured)) &&
      matches(q, i.name, i.description, ...i.variants.map((v) => v.label)),
  );

  return (
    <>
      {owner && (
        <button className="btn btn-lime btn-block" style={{ marginBottom: 16, maxWidth: 360 }} onClick={() => setEdit("new")}>
          <Icon name="plus" /> Add a menu item
        </button>
      )}
      <div className="mlist two">
        <button className="flagrow" disabled={!owner} onClick={() => flag({ isOpen: !biz.isOpen })}>
          <span className={`switch ${biz.isOpen ? "on" : ""}`} />
          <span>
            <b>{biz.isOpen ? "Open" : "Closed"}</b>
            <small>{biz.isOpen ? "Customers can order." : "The menu says “Closed – see you tomorrow”."}</small>
          </span>
        </button>
        <button className="flagrow" disabled={!owner} onClick={() => flag({ qrOrdersPaused: !biz.qrOrdersPaused })}>
          <span className={`switch ${biz.qrOrdersPaused ? "on" : ""}`} />
          <span>
            <b>Pause QR orders</b>
            <small>{biz.qrOrdersPaused ? "Paused. Phone and walk-in still work." : "Turn on when you're too busy."}</small>
          </span>
        </button>
      </div>
      {!owner && <p className="muted small" style={{ marginTop: 8 }}>Only the owner can open, close or edit the menu. You can mark items sold out.</p>}

      <div style={{ marginTop: 24 }}>
        <FilterBar
          q={q}
          setQ={setQ}
          placeholder="Find an item"
          shown={shownItems.length}
          total={menu.items.length}
          groups={[
            { label: "Section", value: sec, set: setSec, options: [{ k: "all", label: "All sections" }, ...cats.map((c) => ({ k: c, label: c, n: menu.items.filter((i) => i.category === c).length }))] },
            {
              label: "Stock",
              value: avail,
              set: setAvail,
              options: [
                { k: "all", label: "Any stock" },
                { k: "on", label: "Available", n: menu.items.filter((i) => i.isAvailable).length },
                { k: "off", label: "Sold out", n: menu.items.filter((i) => !i.isAvailable).length },
                { k: "featured", label: "On the big cards", n: menu.items.filter((i) => i.isFeatured).length },
              ],
            },
          ]}
        />
      </div>
      {shownItems.length === 0 && <div className="empty">Nothing matches. Clear the filters to see every item.</div>}

      {cats.filter((c) => shownItems.some((i) => i.category === c)).map((c) => (
        <section key={c}>
          <div className="section-h">
            <h2>{c}</h2>
          </div>
          <div className="mlist two">
            {shownItems
              .filter((i) => i.category === c)
              .map((it) => (
                <div key={it.id} className={`adm-item ${!it.isAvailable ? "off" : ""}`}>
                  {owner && (
                    <div className="order">
                      <button onClick={() => moveIt(it, -1)} aria-label={`Move ${it.name} up`}>
                        <Icon name="up" size={16} />
                      </button>
                      <button onClick={() => moveIt(it, 1)} aria-label={`Move ${it.name} down`}>
                        <Icon name="down" size={16} />
                      </button>
                    </div>
                  )}
                  <Dish item={it} />
                  <div className="grow">
                    <b>
                      {it.name} {it.isFeatured && <Icon name="star" size={14} />}
                    </b>
                    <small>{it.variants.map((v) => `${v.label} ${cedis(v.pricePesewas)}`).join(" · ")}</small>
                    <small style={{ color: it.isAvailable ? "#7be0a3" : "#ff9a9d", fontWeight: 700 }}>{it.isAvailable ? "Available" : "Sold out"}</small>
                  </div>
                  <button className={`switch ${it.isAvailable ? "on" : ""}`} onClick={() => toggle(it)} aria-label={`${it.name}: ${it.isAvailable ? "available" : "sold out"}`} />
                  {owner && (
                    <button className="iconbtn sm" onClick={() => setEdit(it)} aria-label={`Edit ${it.name}`}>
                      <Icon name="edit" size={18} />
                    </button>
                  )}
                </div>
              ))}
          </div>
        </section>
      ))}

      {owner && (
        <>
          <div className="section-h">
            <h2>Item chips</h2>
            <button className="lk" onClick={() => setChipsOpen(true)}>
              Edit chips
            </button>
          </div>
          <div className="chips">
            {menu.modifiers.map((m) => (
              <span key={m.id} className="chip">
                {m.label}
                {m.priceDeltaPesewas > 0 && <small>+{cedis(m.priceDeltaPesewas)}</small>}
              </span>
            ))}
          </div>
        </>
      )}

      {edit && (
        <ItemEditor
          item={edit === "new" ? null : edit}
          photos={menu.photos}
          onClose={() => setEdit(null)}
          onSaved={async (msg) => {
            setEdit(null);
            await reload();
            toast({ text: msg, tone: "ok" });
          }}
        />
      )}
      {chipsOpen && (
        <ChipsEditor
          chips={menu.modifiers}
          onClose={() => setChipsOpen(false)}
          onSaved={async () => {
            setChipsOpen(false);
            await reload();
            toast({ text: "Chips saved", tone: "ok" });
          }}
        />
      )}
    </>
  );
}

/* ---------------- Add / edit item ---------------- */

/** Phone photos are often 3–8 MB: scale to 1000 px JPEG before upload (fast on weak data). */
async function shrink(f: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, 1000 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement("canvas");
    cv.width = Math.round(bmp.width * k);
    cv.height = Math.round(bmp.height * k);
    cv.getContext("2d")!.drawImage(bmp, 0, 0, cv.width, cv.height);
    const out = await new Promise<Blob | null>((r) => cv.toBlob(r, "image/jpeg", 0.82));
    return out && out.size < f.size ? new File([out], "photo.jpg", { type: "image/jpeg" }) : f;
  } catch {
    return f;
  }
}

function ItemEditor({ item, photos, onClose, onSaved }: { item: Item | null; photos: string[]; onClose: () => void; onSaved: (msg: string) => void }) {
  const [name, setName] = useState(item?.name ?? "");
  const [category, setCategory] = useState(item?.category ?? "Shawarma");
  const [desc, setDesc] = useState(item?.description ?? "");
  const [img, setImg] = useState(item?.imageUrl ?? "");
  const [tint, setTint] = useState<Tint>(item?.tint ?? "peach");
  const [featured, setFeatured] = useState(item?.isFeatured ?? false);
  const [sizes, setSizes] = useState<{ id?: string; label: string; price: string }[]>(
    item ? item.variants.map((v) => ({ id: v.id, label: v.label, price: String(v.pricePesewas / 100) })) : [{ label: "Regular", price: "" }],
  );
  const [pics, setPics] = useState(photos);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [multi, setMulti] = useState((item?.variants.length ?? 1) > 1);
  const prices = sizes.map((s) => toPesewas(s.price)).filter((p) => p > 0);
  const priceShown = prices.length ? `${prices.length > 1 ? "from " : ""}${cedis(Math.min(...prices))}` : "GH₵ –";
  const { busy, err, run } = useBusy();

  const valid = name.trim() && sizes.length && sizes.every((s) => s.label.trim() && toPesewas(s.price) > 0);

  async function upload(f: File) {
    const fd = new FormData();
    fd.append("file", await shrink(f));
    await run(async () => {
      const res = await fetch("/api/vendor/menu/upload", { method: "POST", body: fd });
      const d = await res.json();
      if (!res.ok) throw new ApiError(d.error, d.message);
      setPics((p) => [...p, d.url]);
      setImg(d.url);
    });
  }

  async function save() {
    const body = {
      name,
      category,
      description: desc,
      imageUrl: img,
      tint,
      isFeatured: featured,
      variants: sizes.map((s) => ({ id: s.id, label: s.label, pricePesewas: toPesewas(s.price) })),
    };
    const ok = await run(() => (item ? api(`/api/vendor/menu/${item.id}`, body, "PUT") : api("/api/vendor/menu", body)));
    if (ok) onSaved(item ? `${name} saved` : `${name} added to the menu`);
  }

  async function remove() {
    if (!item) return;
    const ok = await run(() => api(`/api/vendor/menu/${item.id}`, undefined, "DELETE"));
    if (ok) onSaved(`${item.name} removed from the menu`);
  }

  return (
    <VSheet
      title={item ? `Edit ${item.name}` : "Add a menu item"}
      onClose={onClose}
      wide
      foot={
        <button className="btn btn-lime btn-block btn-lg" disabled={!valid || busy} onClick={save}>
          {busy ? <span className="spin" /> : item ? "Save changes" : "Add to menu"}
        </button>
      }
    >
      <div className="stack">
        <label className={`ed-photo t-${tint} ${img ? "has" : ""}`}>
          <input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          {img ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={img} alt="" />
          ) : (
            <span className="ed-empty">
              <Icon name="camera" size={34} />
              <b>Add a photo</b>
              <small>Take one or pick from your gallery</small>
            </span>
          )}
          <span className="ed-overlay">
            <b>{name.trim() || "Item name"}</b>
            <span>{priceShown}</span>
          </span>
          {img && (
            <span className="ed-change">
              <Icon name="camera" size={16} /> Change
            </span>
          )}
          {busy && <span className="ed-busy"><span className="spin" /></span>}
        </label>
        {pics.length > 0 && (
          <div className="ed-strip" aria-label="Photos already uploaded">
            {pics.map((p) => (
              <button key={p} className={img === p ? "on" : ""} onClick={() => setImg(p)} aria-label="Use this photo">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p} alt="" loading="lazy" />
              </button>
            ))}
            {img && (
              <button className="none" onClick={() => setImg("")} aria-label="No photo">
                <Icon name="close" size={18} />
              </button>
            )}
          </div>
        )}

        <input className="field ed-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Name, e.g. Chicken Shawarma" aria-label="Name" />

        {sizes.length === 1 && !multi ? (
          <div className="ed-price">
            <span>GH₵</span>
            <input className="field" inputMode="decimal" value={sizes[0].price} onChange={(e) => setSizes([{ ...sizes[0], price: e.target.value }])} placeholder="Price" aria-label="Price in cedis" />
            <button
              className="link"
              onClick={() => {
                setMulti(true);
                setSizes((xs) => (xs.length === 1 && (xs[0].label === "Regular" || !xs[0].label) ? [{ ...xs[0], label: "Small" }, { label: "Big", price: "" }, { label: "Special", price: "" }] : xs));
              }}
            >
              + Add sizes
            </button>
          </div>
        ) : (
          <div className="stack-sm">
            {sizes.map((s, i) => (
              <div key={i} className="chiprow">
                <input className="field" value={s.label} onChange={(e) => setSizes((xs) => xs.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} placeholder="Size" maxLength={16} />
                <input className="field" inputMode="decimal" value={s.price} onChange={(e) => setSizes((xs) => xs.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} placeholder="GH₵" />
                <button className="iconbtn sm" disabled={sizes.length === 1} onClick={() => setSizes((xs) => xs.filter((_, j) => j !== i))} aria-label="Remove size">
                  <Icon name="trash" size={18} />
                </button>
              </div>
            ))}
            {sizes.length < 5 && (
              <button className="link" onClick={() => setSizes((xs) => [...xs, { label: "", price: "" }])}>
                <Icon name="plus" size={18} /> Another size
              </button>
            )}
          </div>
        )}

        <div className="chips" aria-label="Section">
          {CATS.map((x) => (
            <button key={x} className={`chip ${category === x ? "on" : ""}`} onClick={() => setCategory(x)}>
              {x}
            </button>
          ))}
        </div>

        <details className="ed-more">
          <summary>
            More options <small>description, colour, popular</small>
            <Icon name="down" size={18} />
          </summary>
          <div className="stack" style={{ marginTop: 12 }}>
            <input className="field" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={120} placeholder="Short description (optional)" aria-label="Short description" />
            <div className="row">
              {TINTS.map((t) => (
                <button key={t} className={`t-${t}`} onClick={() => setTint(t)} aria-label={t} style={{ width: 44, height: 44, borderRadius: 99, boxShadow: tint === t ? "0 0 0 3px var(--accent)" : "none" }} />
              ))}
            </div>
        <button className="flagrow" onClick={() => setFeatured((f) => !f)}>
          <span className={`switch ${featured ? "on" : ""}`} />
          <span>
            <b>Show in “Most ordered”</b>
            <small>The big swipe cards at the top of the menu.</small>
          </span>
        </button>
          </div>
        </details>

        {item &&
          (confirmRemove ? (
            <div className="card">
              <b>Remove {item.name} from the menu?</b>
              <p className="muted small">Old orders keep it. To hide it for today only, use the sold-out switch instead.</p>
              <div className="row" style={{ marginTop: 12 }}>
                <button className="btn btn-danger btn-sm" onClick={remove} disabled={busy}>
                  Remove
                </button>
                <button className="btn btn-light btn-sm" onClick={() => setConfirmRemove(false)}>
                  Keep it
                </button>
              </div>
            </div>
          ) : (
            <button className="link" style={{ color: "#ff9a9d" }} onClick={() => setConfirmRemove(true)}>
              <Icon name="trash" size={18} /> Remove from menu
            </button>
          ))}
        {err && <p className="err">{err}</p>}
      </div>
    </VSheet>
  );
}

/* ---------------- Chips ---------------- */

function ChipsEditor({ chips, onClose, onSaved }: { chips: Modifier[]; onClose: () => void; onSaved: () => void }) {
  const [rows, setRows] = useState(chips.map((c) => ({ id: c.id as string | undefined, label: c.label, price: c.priceDeltaPesewas ? String(c.priceDeltaPesewas / 100) : "", group: c.group })));
  const { busy, err, run } = useBusy();
  const save = async () => {
    const ok = await run(() => api("/api/vendor/menu/chips", { chips: rows.map((r) => ({ id: r.id, label: r.label, priceDeltaPesewas: r.price ? toPesewas(r.price) : 0, group: r.group })) }, "PUT"));
    if (ok) onSaved();
  };
  return (
    <VSheet
      title="Item chips"
      onClose={onClose}
      wide
      foot={
        <button className="btn btn-lime btn-block btn-lg" disabled={busy || rows.some((r) => !r.label.trim())} onClick={save}>
          Save chips
        </button>
      }
    >
      <p className="muted">Customers tap these instead of typing. Most used first, 8 at most. Leave price empty for free ones.</p>
      <div className="stack" style={{ marginTop: 16 }}>
        {rows.map((r, i) => (
          <div key={i} className="card" style={{ padding: 12 }}>
            <div className="chiprow">
              <input className="field" value={r.label} maxLength={24} onChange={(e) => setRows((xs) => xs.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} placeholder="e.g. No pepper" />
              <input className="field" inputMode="decimal" value={r.price} onChange={(e) => setRows((xs) => xs.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} placeholder="+ GH₵" />
              <button className="iconbtn sm" onClick={() => setRows((xs) => xs.filter((_, j) => j !== i))} aria-label="Remove chip">
                <Icon name="trash" size={18} />
              </button>
            </div>
            <div className="chips" style={{ marginTop: 8 }}>
              {GROUPS.map((g) => (
                <button key={g.k} className={`chip ${r.group === g.k ? "on" : ""}`} style={{ minHeight: 36 }} onClick={() => setRows((xs) => xs.map((x, j) => (j === i ? { ...x, group: g.k } : x)))}>
                  {g.label}
                </button>
              ))}
            </div>
          </div>
        ))}
        {rows.length < 8 && (
          <button className="link" onClick={() => setRows((xs) => [...xs, { id: undefined, label: "", price: "", group: "extra" }])}>
            <Icon name="plus" size={18} /> Add a chip
          </button>
        )}
        {err && <p className="err">{err}</p>}
      </div>
    </VSheet>
  );
}
