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
- Staff app: `/v` (dev PINs: owner Ama `1234`, staff Kojo `5678`)

To test on a phone on the same Wi-Fi, open `http://<your-PC-IP>:3000/`.

## Screens

**Customers (no login)**

| Path | What |
| --- | --- |
| `/` | Menu: big product cards, sections, editable cart, one-screen checkout |
| `/r/{id}?t=…` | Receipt: pickup code, live status, QR, reference number |
| `/how-it-works` | Practice order you learn by doing (XP and a badge at the end) |
| `/paying` | Cash, MoMo and online, with the +50p rule |
| `/visit` | Map, hours, call / WhatsApp |

**Staff (PIN)**

| Path | What | Who |
| --- | --- | --- |
| `/v` | Dashboard: Live queue, Record an order, Scan & hand over | all |
| `/v/queue` | Awaiting payment / Queued / Preparing / Ready, Start all, undo | all |
| `/v/new` | Record a walk-in or phone order (paid cash, MoMo, on pickup, short / credit) | all |
| `/v/scan` | Scan the receipt QR, or code + last 4 / name | all |
| `/v/menu` | Sold-out switches, open / pause QR. Add, edit, reorder and remove items, photos, chips | sold-out: all; editing: owner |
| `/v/today` | Totals by method, waived, credit, Close day | close: owner |
| `/v/customers` | Customers on credit: balances, repayments, WhatsApp reminder | limits: owner |

## Where things are

| Path | What |
| --- | --- |
| `src/lib/orders/machine.ts` | Order state machine (spec §4) and daily code rules |
| `src/lib/store/` | Local data store (JSON in `.data/`). Each function becomes a Supabase RPC later |
| `src/app/api` | Route handlers the screens call |
| `src/components/Logo.tsx` | Shawarma Girls logo (SVG) |
| `src/components/NetLogos.tsx` | MTN / Telecel / AT marks (simple SVG badges, not the official logo files) |

Delete `.data/dev-store.json` to reset the demo data. Uploaded menu photos go to `.data/uploads`.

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
