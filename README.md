# Shawarma Girls – shawarma stand ordering (trial build)

Spec: `Shawarma stand ordering system spec.md`.

## Run it

```
npm install
npm run dev          # http://localhost:3000
npm test             # state machine + daily-code tests
npm run test:sql     # runs the Supabase migration in PGlite and checks the rules
```

- Customer menu: `/` (same as `/s/demo`)
- Staff app: `/v` (demo PINs: owner Ama `0000`, staff Kojo `5678`)

To test on a phone on the same Wi-Fi, open `http://<your-PC-IP>:3000/`.

## Screens

**Customers (no login)**

| Path | What |
| --- | --- |
| `/` | Menu: search, saved favourites (heart), product cards with one-tap Add, editable cart, one-screen checkout |
| `/r/{id}?t=…` | Receipt: pickup code, live status, how to pay + "I've sent the MoMo", QR, folded order details |
| `/how-it-works` | Practice order you learn by doing (XP and a badge at the end) |
| `/paying` | Cash, MoMo and online, with the +50p rule |
| `/visit` | Map, hours, call / WhatsApp |

**Staff (PIN)**

| Path | What | Who |
| --- | --- | --- |
| `/v` | Home: open switch, Orders / Record / Hand over, today's money, best sellers | all |
| `/v/queue` | Three columns: Awaiting payment → Making → Ready. One tap Ready (logs preparing + ready), undo, can't make (swap / cancel), **Take payments** (all MoMo + cash waiting, one list) | all |
| `/v/new` | Record a walk-in or phone order; "Paid and handed over now"; works offline (Z codes) | all |
| `/v/scan` | Scan the receipt QR, or code + last 4 / name | all |
| `/v/menu` | Sold-out switches, open / pause QR. Add, edit, reorder and remove items, photos, chips | sold-out: all; editing: owner |
| `/v/today` | Totals by method, waived, credit, Close day | close: owner |
| `/v/insights` | **Do this next**: actions ranked by impact with a rough weekly GH₵ value (lost orders, add-ons, Small→Big, money owed, waivers, peak prep, pickup wait, quiet day, slow sellers, QR use) and a **prep forecast** for the next open day. Then the last 7 / 30 completed days: sales vs before, busiest hours, best day, top sellers, how people pay, channels, making time, returning customers, lost (expired) orders | owner |
| `/v/customers` | Customers on credit: balances, repayments, WhatsApp reminder | limits: owner |
| `/v/qr` | The stand's ordering QR: print a poster, download, share the link | all |

## Where things are

| Path | What |
| --- | --- |
| `src/lib/orders/machine.ts` | Order state machine (spec §4) and daily code rules |
| `src/lib/store/` | Local data store (JSON in `.data/`). Each function becomes a Supabase RPC later |
| `src/app/api` | Route handlers the screens call |
| `src/components/Logo.tsx` | Shawarma Girls logo (SVG) |
| `src/components/NetLogos.tsx` | MTN / Telecel / AT marks (simple SVG badges, not the official logo files) |

Delete `.data/dev-store.json` to reset the demo data. A fresh store comes with 4 weeks of made-up past orders (demo only, `src/lib/store/history.ts`) so Insights has something to show; today starts empty. Uploaded menu photos go to `.data/uploads`. Food cut-outs (backgrounds removed) are in `public/images/cut`.

## Photos

Demo menu photos in `public/images/menu` are free stock photos from Pexels (free for commercial
use, no attribution required). Replace them with the stand's own photos before launch: the owner
can upload a photo per item in `/v/menu`.

## Database (Supabase)

`supabase/migrations/0001_init.sql` is the schema for when we connect Supabase:
- all the spec section 6 tables;
- row-level security per stand;
- the daily-code counter;
- the state machine as `transition_order()`, plus `mark_paid()`, `expire_unpaid()` and `get_receipt()`.

`npm run test:sql` checks it against real Postgres (PGlite), with no account needed.

## Offline

With no data, Record order saves orders on the phone with Z codes (Z001…). They sync on their own when data returns. A re-sent order is never saved twice, and a Z code already used by another phone moves to the next free one.

## Next

Connect Supabase (swap `src/lib/store` for calls to the functions above, realtime for the queue) → Moolre online payments.
