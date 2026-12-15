# Sharwa Girls – shawarma stand ordering system spec

Dec 14, 2026 · @Osmond Woriwi Abdul karim · MiStarStudio · v1 for the 1-month free trial

## 1. What we're building

An installable web app (PWA) for a street shawarma stand. It digitizes the workflow the stand already uses and adds nothing it doesn't need.

- **Customers** scan a QR code at the stand, order in under 3 seconds, pay however they like, and get a receipt with a pickup code and a scannable QR.
- **The vendor** sees every order in one live queue (QR, phone and walk-in), confirms payments, marks orders ready, and verifies each pickup with one scan.
- **The owner** sees today's sales, split by cash, MoMo and online, and closes the day.

Design rules: as few taps as possible, works on a cheap Android phone on weak data, and every handoff of food or money can be verified.

## 2. Order channels

All three channels create the same `Order` record. Only `source` differs.

| Channel | Who enters it | Identity used at pickup | Typical payment |
| --- | --- | --- | --- |
| QR self-order (`qr`) | Customer, on their phone | Receipt QR, or code + name | Online, MoMo at counter, or cash |
| Phone call (`phone`) | Vendor, using Quick Add | Code + last 4 digits of caller's number | Cash or MoMo on pickup, or MoMo sent ahead |
| Walk-in, no phone (`walk_in`) | Vendor, using Quick Add | Code said out loud and written on a paper slip | Cash or MoMo at counter |

## 3. Payments: every method, one model

Payment is a **status on the order**, not a separate system. Each method is a plug that can move the order to `paid`.

| Method | How the customer pays | How it becomes `paid` | When she gets the money |
| --- | --- | --- | --- |
| Cash (`cash`) | Hands cash at the counter | Vendor taps **Paid – Cash** | Immediately |
| MoMo at counter (`momo_manual`) | Pays her MoMoPay merchant ID (or MoMo number) with the pickup code as reference, e.g. `A042` | Vendor sees the real MobileMoney SMS, matches code and amount, enters the last 4 digits of the transaction ID, taps **Paid – MoMo** | Immediately |
| Online (`online`) | Taps **Pay now** at checkout, picks network, enters number, approves the prompt on their phone (Moolre MoMo prompt) | Moolre webhook, verified on the server, sets `paid` automatically. No vendor action needed. | Lands in her Moolre wallet; she sends it to her MoMo any time |

Checkout gives QR customers a simple choice: **Pay now (online)** or **Pay at counter (cash or MoMo)**. Online payments are switched on per business (`online_payments_enabled`), so the stand can start with only cash and MoMo and add online later without any code changes.

**Ordering from anywhere.** The menu is a website, so customers can order from a lecture hall or hostel, not just at the stand. No location check is needed: pay-at-counter orders only reserve a code and are never cooked until paid, so they expire harmlessly if nobody comes. Online-paid orders are cooked right away. The menu says: "Want it ready when you arrive? Pay online." Checkout offers a pickup time (Now, In 15 min, In 30 min), and the queue sorts by it.

**Online charge.** Students pay +50p charges on online orders, the same as they already add when paying by MoMo. It is a per-business setting, charged per order, not per item. Cash and MoMo at the counter stay free in the app.

For MoMo at the counter, test before launch: (1) that a Telecel Cash wallet can pay her merchant ID, (2) whether an AirtelTigo wallet can, and (3) that her SMS shows the reference. If AT can't pay the merchant ID, show her normal MoMo number as a fallback for AT users.

### Matching a MoMo payment to an order

Real SMS samples show that a cross-network payment replaces the sender's reference with their name, number and network ("ADAMS HARRIET ABIBA, 233505201685, MTN … from VODAFONE"), so the pickup code cannot be relied on. The match key is **payer number + exact amount + time after the order**, with the reference as a bonus when it survives.

1. At checkout, a customer choosing MoMo enters the number they will pay from. It is saved as `momo_payer_number`, normalised to `233XXXXXXXXX`.
2. The vendor's confirm screen shows the expected amount, payer number and payer name side by side.
3. She checks her own received-payment SMS: amount matches exactly, the number matches, it arrived after the order was placed, and the SMS sender is the network's MoMo service (not a normal phone number) with a balance that matches her wallet.
4. She enters the last 4 digits of the Transaction ID (e.g. `6147` from `81638476147`) and taps **Paid – MoMo**.
5. A screenshot of the customer's own "sent" SMS is never accepted as proof.

Phase 2 idea: a small Android SMS-forwarder on her phone could post received-payment SMS to the server and auto-match them. A PWA cannot read SMS.

### Short payments and waivers

Customers are sometimes a few cedis short, and she still sells. The app records this instead of hiding it.

1. The confirm-payment screen has an **Amount received** field, prefilled with the total.
2. If she enters less, she picks one: **Waive the difference** (a discount, with a quick reason: short, regular, staff meal, other) or **Customer owes it** (saved against the customer's name and phone number).
3. She can also waive the +50p online charge or a whole order (e.g. a free meal for a regular), with a reason.
4. Online payments are always for the full amount. Waivers apply only to cash and MoMo at the counter.
5. Limits: staff can waive up to a set amount per order (e.g. GHS 5). More than that needs the owner's PIN.
6. Owed list: shows who owes what and since when. When they pay later, she taps **Settle** and records cash or MoMo.
7. Close day shows totals waived and owed, so the owner sees exactly where money went and expected cash still balances.

Every waiver and debt writes an `order_events` row with who did it and why.

### Customers on credit

She can sell a whole order on credit ("I'll pay tomorrow") as well as record a part-payment, and the app keeps one running balance per customer.

1. **Customer book:** each credit customer is saved once, by name and phone number. Phone and QR orders link to them automatically by phone number.
2. **Buy on credit:** on the confirm-payment screen she taps **On credit**, picks or adds the customer, and the order is handed over as normal. The full amount goes on their balance.
3. **Credit limit:** each customer has a limit (default e.g. GHS 50, owner can change it). Over the limit, the app warns her and only the owner's PIN can allow more.
4. **Customer page:** balance owed, oldest unpaid date, every credit sale and repayment, and what they usually order.
5. **Repayment:** **Record payment** takes any amount (cash or MoMo, same checks as orders) and reduces the balance. Part repayments are fine.
6. **Reminder:** **Remind** opens WhatsApp to their number with a polite pre-filled message: "Hi Ama, your shawarma balance is GHS 35. Thank you!" She sends it herself, so it costs nothing.
7. **Owed list:** everyone with a balance, sorted by oldest debt, with a total at the top. Close day shows credit given and repaid that day.

Every credit sale and repayment is a ledger row, never an edited number, so the balance can always be traced.

### Online payments through Moolre

Moolre is the online provider. It covers MTN, Telecel and AT, and paid money sits in her Moolre wallet, which she can send to her MoMo or bank at any time. Paystack is dropped because it pays out the next working day. Before go-live, get these in writing from Moolre: payout timing and fee, collection fee, approval to skip the payer OTP step, and whether a sole trader can verify.

1. Customer taps **Pay now**, picks a network and enters their number.
2. Server creates a `payment_attempts` row with a new unique `externalref`, then calls `POST /open/transact/payment` (type 1, channel, currency GHS, payer, amount, externalref, accountnumber) with `Idempotency-Key` = externalref.
3. Code `TR099`: show "Approve the prompt on your phone". Code `TP14`: show an OTP box, then resend the same request with `otpcode`.
4. Webhook `P01` (`txstatus` 1): verify `X-Moolre-Signature` (HMAC-SHA256 over the raw body), ignore repeated `event_id`s, match `externalref`, check the amount, then mark the attempt succeeded and the order `paid`. Return 2xx fast.
5. Webhook `P02` (`txstatus` 2): mark the attempt failed. The customer can retry or switch to pay at counter. Never mark the order paid.
6. No webhook after 60 seconds: poll `POST /open/transact/status` with idtype 1 and the externalref. `txstatus` 0 = keep waiting, 1 = paid, 2 = failed.
7. Unpaid orders still expire after 10 minutes.

One order can have several attempts, for example a failed prompt followed by a retry. The order is paid when any attempt succeeds. Payment provider code sits behind one small interface (`initiate`, `checkStatus`, `handleWebhook`), so Hubtel or another gateway can replace Moolre without touching orders.

## 4. Order lifecycle

Two fields on the order: `status` (the food) and `payment_status` (the money).

**status:** `awaiting_payment` → `queued` → `preparing` → `ready` → `collected`. Side exits: `cancelled` (with a reason) and `expired`.

**payment\_status:** `unpaid` → `pending` (online prompt sent, or customer says "I've sent it") → `paid`. Side exit: `refunded`.

| Transition | Triggered by | Rule |
| --- | --- | --- |
| new order → `awaiting_payment` | Customer (QR) | Default for QR orders that aren't paid yet |
| new order → `queued` | Vendor (Quick Add) | Phone or walk-in orders can be queued as **pay on pickup** |
| `awaiting_payment` → `queued` | System (webhook) or vendor (confirms cash or MoMo) | Only when `payment_status = paid` |
| `queued` → `preparing` | Vendor | One tap |
| `preparing` → `ready` | Vendor | Customer's receipt page updates live |
| `ready` → `collected` | Vendor, by scanning the receipt or entering code + last 4 | Only once. Pay-on-pickup orders must be marked paid first. |
| `awaiting_payment` → `expired` | System | After 10 minutes with no payment |
| any → `cancelled` | Vendor | Reason required. Paid orders need a refund record. |

Nothing is ever deleted. Every transition writes a row to `order_events`.

## 5. Receipts and verification

- **Pickup code:** short and human, like `A042`. Resets every day and is unique per business per day. The letter changes each day so yesterday's codes can't be confused with today's.
- **Receipt page:** `/r/{order_id}?t={receipt_token}`, where the token is random (at least 128 bits). It shows the code, items, total, payment status and live order status, and works as a screenshot.
- **Receipt QR:** encodes that same URL. When the vendor scans it, the server checks the token, shows the order and a **Hand over** button, and sets `collected`. A second scan shows "Already collected at 18:42".
- **Without a receipt:** the vendor searches by code and must also enter the last 4 phone digits for phone orders, or the name for walk-ins.
- **No smartphone:** the vendor says the code out loud and writes it on a paper slip. A thermal printer is phase 2.

### Receipt

Every order gets a receipt, whatever the channel. The digital receipt is a page at its unguessable link; phone and walk-in customers get the same page by WhatsApp or the code on a paper slip.

Two numbers on every receipt:

- **Pickup code** `A042`: short, said out loud, resets daily.
- **Reference number** `SHW-261214-A042-7KQ`: stand prefix, date, pickup code and 3 random check characters. It is unique forever, so a customer and the stand can cross-check any order later, even after codes reset. The vendor can search by either number.

What the receipt shows, top to bottom:

1. Stand name and merchant ID (customers can check they paid the right stand).
2. Pickup code in very large text.
3. Status, updating live: Awaiting payment / Paid, being prepared / Ready, show this QR / Collected at 18:42.
4. Items with size, modifiers and notes, price per line.
5. Subtotal, +50p charges (online only), total.
6. Payment: method, payment status, time paid, and for MoMo the last 4 digits of the transaction ID.
7. QR code holding the receipt link and token, for the vendor to scan.
8. Reference number, date and time ordered, pickup time if set.
9. Unpaid orders only: how to pay (cash, or MoMo to the merchant ID with the pickup code as reference) and when the order expires.
10. Footer: "Problem with your order? Show this receipt at the stand" and the stand's phone number.

**Validation:** the vendor's scan checks the token on the server and shows the full order, so a doctored screenshot fails (wrong token, wrong amount, or already collected). A collected receipt is stamped "Collected" with the time, both on the customer's page and in the vendor's history.

**By channel:**

- **QR or online:** the customer lands on the receipt page after checkout, with Save (screenshot hint) and Share to WhatsApp buttons.
- **Phone order:** vendor taps **Send receipt** and the app opens WhatsApp with the link pre-filled to the caller's number (free, no SMS cost). If they have no WhatsApp, she reads out the code.
- **Walk-in:** vendor writes the pickup code on a paper slip. Phase 2: a small Bluetooth thermal printer prints a slip with the code, items, total and reference number.

**Data:** add `reference` (unique) to orders. The receipt page reads only that one order through its token and never exposes other orders or customer numbers.

## 6. Data model

Money is stored as whole pesewas (integers). Prices are copied onto order items at order time, so later menu price changes don't alter old orders.

- `businesses`: id, slug (used in the QR URL `/s/{slug}`), name, momo\_merchant\_id, momo\_number, momo\_account\_name, online\_payments\_enabled, is\_open, qr\_orders\_paused, moolre\_account\_number, online\_fee\_pesewas (default 50), billing\_plan (trial / flat / per\_order), per\_order\_fee\_pesewas
- `staff`: id, business\_id, name, role (owner / staff), pin\_hash
- `menu_items`: id, business\_id, name, category, is\_available, sort\_order
- `item_variants`: id, menu\_item\_id, label (Small / Big / Special), price\_pesewas
- `modifiers`: id, business\_id, label (No pepper, Extra cheese), price\_delta\_pesewas
- `orders`: id (uuid), business\_id, service\_date, day\_code, source, customer\_name, customer\_phone, phone\_last4, status, payment\_method, payment\_status, total\_pesewas, receipt\_token, momo\_payer\_number, momo\_txn\_last4, online\_fee\_pesewas, pickup\_at, reference, amount\_received\_pesewas, waived\_pesewas, waive\_reason, owed\_pesewas, customer\_id, note, created\_by, created\_at, paid\_at, ready\_at, collected\_at, cancel\_reason
- `customers`: id, business\_id, name, phone (233 format, unique per business), credit\_limit\_pesewas, note, created\_at. Balance is the sum of their ledger rows, not a stored number.
- `credit_entries`: id, business\_id, customer\_id, order\_id (null for repayments), type (credit\_sale / short\_payment / repayment / write\_off), amount\_pesewas (+ owed, − repaid), method (cash / momo, repayments only), momo\_txn\_last4, staff\_id, note, created\_at
- `payment_attempts`: id, order\_id, provider (moolre), externalref (unique), channel (MTN / TELECEL / AT), payer\_number, amount\_pesewas, status (initiated / otp\_required / pending / succeeded / failed), provider\_txn\_id, last\_code, created\_at, updated\_at
- `webhook_events`: event\_id (unique), provider, received\_at, payload (json)
- `order_items`: id, order\_id, variant\_id, qty, unit\_price\_pesewas, modifiers (json), note
- `order_events`: id, order\_id, actor (customer / staff\_id / system), from\_status, to\_status, at, meta (json)
- `day_closes`: business\_id, service\_date, expected\_cash, counted\_cash, expected\_momo, expected\_online, total\_waived, total\_owed, note, closed\_by

Key constraints: unique (business\_id, service\_date, day\_code); unique payment\_attempts.externalref and webhook\_events.event\_id; `business_id` on every table, with row-level security so each stand only sees its own data.

## 7. Screens

**Customer (no login):**

1. Menu, cached on the phone so it loads instantly. Shows closed / paused / sold-out states.
2. Item sheet: pick size, tap modifiers, add a short note.
3. Checkout: name (optional), phone (required for online payment), then Pay now or Pay at counter.
4. Receipt: code in big text, QR, payment instructions if unpaid, live status.

The device remembers the customer's last order, so returning customers get a one-tap **Same as last time**.

**Notes and preferences: tap first, type only if needed.**

- **Item chips:** under each item, one row of tap chips set by the owner, e.g. No pepper · Extra pepper · No mayo · Extra cheese · Well toasted · Cut in two. Paid extras show their price on the chip ("Extra cheese +GHS 3"). At most 6–8 chips, most-used first.
- **Free note:** a small "+ Add note" link opens a one-line box (max 80 characters) for anything the chips miss. Hidden until tapped, so it never slows anyone down.
- **Order details at checkout:** "Name for pickup" and a short reference ("Room 12, Hall 3" or "For Kofi"), both optional and prefilled from last time on this phone.
- **Remembered choices:** the phone remembers each customer's last chips, so "Same as last time" includes "No pepper" automatically.
- **Vendor side:** chips show as bold tags on the order card in a fixed order (pepper first, then sauces, then extras), and free notes in a highlighted line, so she reads every order the same way at a glance.

**Low-friction rules for every customer screen:**

1. Nothing required except what the order truly needs (phone only for online or MoMo payment).
2. Every choice is a tap: big buttons, no dropdowns, no typing unless the customer chooses to.
3. One screen for checkout, no steps or pages.
4. Remember everything on the phone: name, number, network, last order.
5. A regular orders in 3 taps: open link → Same as last time → Pay.

### 7b. Design rules

Every screen does one job, has one primary button, and leaves out everything else.

| Screen | Its one job | Primary action | Kept off this screen |
| --- | --- | --- | --- |
| Menu | Pick food | Add / Same as last time | Payment details, account, promos |
| Item sheet | Customise one item | Add to order | Other items, checkout fields |
| Checkout | Confirm and choose how to pay | Pay now / Pay at counter | Menu browsing, marketing |
| Receipt | Show status and prove the order | Show QR (when ready) | Anything not about this order |
| Vendor queue | See what to make next | Start / Ready on each card | Reports, settings, credit list |
| Quick Add | Log a phone or walk-in order fast | Save order | Customer history, reports |
| Scan / verify | Check one pickup | Hand over | The rest of the queue |
| Confirm payment | Match money to an order | Paid | Unrelated orders |
| Today / Close day | Balance the day | Close day | Live queue |
| Customers on credit | See and chase balances | Record payment / Remind | Menu, queue |

**Layout and hierarchy**

1. One primary button per screen, same colour, always in the same place: full width at the bottom, inside thumb reach.
2. Biggest thing on the screen = most important thing: the pickup code on receipts, the item name on menu cards, the code and items on vendor cards.
3. Spacing on an 8 px grid (8, 16, 24, 32). Related things sit close; separate groups get more space instead of more lines and boxes.
4. A short type scale only: 14 (small print), 16 (body), 20 (titles), 28 (totals), 48+ (pickup code).
5. Secondary actions are plain text links, never a second big button.

**Touch and readability**

1. Every tappable thing is at least 48 × 48 px with about 8 px between targets.
2. Text contrast at least 4.5:1 against its background (3:1 for large text). Check outdoors in sunlight, where the stand is.
3. Status is shown by colour and a word or icon, never colour alone: grey Awaiting payment, blue Queued, amber Preparing, green Ready, dark Collected, red Expired or Cancelled.
4. Vendor screens are readable at arm's length on a cheap Android: large codes, bold chips, no small grey text.

**Behaviour (from Nielsen's usability heuristics)**

1. Always show what is happening: every tap responds immediately (pressed state, spinner, or toast). Payment waiting shows "Approve on your phone" with a timer.
2. Speak the customer's language: "+50p charges", "Pay at counter", "Ready – show this QR". No words like "transaction initiated".
3. Prevent mistakes instead of explaining them: disable Hand over until paid, confirm before Cancel, prefill everything known.
4. Easy undo: status changes show "Undo" for 5 seconds; nothing is ever deleted.
5. Recognition, not memory: show the last order, the expected amount, the payer's number; never make anyone remember a code they were told earlier.
6. Consistent everywhere: same button styles, same status colours, same words on customer and vendor screens.

Every screen designs four states: **loading** (skeletons, not blank), **empty** ("No orders yet – they'll appear here"), **error** (what went wrong + one button to fix it), and **offline** ("No data – orders will sync").

**Speed budget:** the menu page loads in under 2 seconds on slow mobile data, with compressed small images and no heavy libraries on customer pages.

Sources: Nielsen's 10 usability heuristics · Google: touch target size · web.dev: accessible tap targets · W3C: contrast minimum

**Vendor (PIN login):**

1. Live queue: columns for Awaiting payment / Queued / Preparing / Ready, with big tap targets and a sound on new orders.
2. Quick Add: menu grid, then phone or walk-in, then last 4 digits (for phone), then pay now or on pickup. About 5 taps.
3. Scan / verify.
4. Menu: sold-out toggles, open/closed switch, pause QR orders.
5. Today: totals by method, then Close day (counted cash vs expected).

## 7a. User journeys

Each journey below is one path through the system, step by step, with who acts. Build and test them in this order: A, B, D, E, F, G, then C and the exceptions.

### A. QR customer pays online

1. Customer scans the QR code on the stand. The menu opens with no login.
2. Taps an item, picks a size and modifiers (No pepper, Extra cheese), adds it to the cart.
3. Checkout: enters name (optional) and phone number, taps **Pay now**, picks a network.
4. System creates the order (`awaiting_payment`, `unpaid`), assigns code `A042`, sends the Moolre prompt.
5. Customer approves the prompt (and enters the SMS code if Moolre asks).
6. Webhook confirms payment. Order moves to `paid` + `queued`. Receipt page shows "Paid – we're on it".
7. Vendor's queue beeps. She taps **Start** → `preparing`, then **Ready** → `ready`. Customer's receipt page changes to "Ready – show this QR".
8. Customer shows the receipt QR. Vendor scans it, sees the order, taps **Hand over** → `collected`.

### B. QR customer pays at the counter (cash or MoMo)

1. Steps 1–2 as in A.
2. Checkout: taps **Pay at counter**. Order is created as `awaiting_payment`. Receipt shows the code and "Pay at the counter: cash, or MoMo to merchant ID 123456 with reference A042".
3. Cash: customer hands over cash and says the code. Vendor finds `A042` in Awaiting payment, taps **Paid – Cash**.
4. MoMo: customer pays with `A042` as reference. Vendor checks her real MobileMoney SMS, taps **Paid – MoMo**, enters the last 4 digits of the transaction ID.
5. Order moves to `queued`. Steps 7–8 as in A.
6. Not paid within 10 minutes: order expires and disappears from the queue.

### C. Several orders at once (rush hour or group orders)

1. **One person buying for friends:** one order, several items. One code, one payment, one pickup.
2. **Friends paying separately:** each scans and orders on their own phone. Each gets their own code and receipt.
3. **Rush:** the queue lists orders by the time they were paid, oldest first. A summary bar at the top of Preparing shows what to make in total, e.g. "4 Big, 2 Small, 1 Special".
4. Vendor can select several queued orders and tap **Start all**, so a batch of 6 shawarmas moves to `preparing` in one tap.
5. Each order is still marked **Ready** and handed over on its own, so every handoff is verified.
6. Too busy: owner taps **Pause QR orders**. The menu shows "Busy right now, please order at the counter". Phone and walk-in orders still work.

### D. Phone order

1. Customer calls: "Two big shawarmas, pepper, I'll come in 20 minutes."
2. Vendor opens **Quick Add**, taps the items and modifiers, picks **Phone**.
3. Enters the last 4 digits of the caller's number (full number optional, needed only if she'll call back).
4. Picks **Pay on pickup**, or **Paid** if the caller sent MoMo now (same SMS check as B).
5. System assigns a code. Vendor reads it out on the call: "Your code is A057".
6. Order goes straight to `queued`, so she can start it when it suits the pickup time.
7. At pickup: customer gives the code and last 4 digits. Vendor searches the code, checks the digits, takes payment if unpaid, taps **Hand over**.

### E. Walk-in, no smartphone

1. Customer asks for a shawarma at the counter.
2. Vendor uses **Quick Add**, picks **Walk-in**, types the customer's name (optional).
3. Takes cash or checks the MoMo SMS, taps **Paid**. Order goes to `queued`.
4. Vendor says the code out loud and writes it on a paper slip.
5. When ready she calls the code. Customer says the code or shows the slip. Vendor searches the code, checks the name, taps **Hand over**.

### F. Pickup checks (vendor)

1. **Receipt QR scanned:** server checks the token and shows the order. One tap hands it over.
2. **Same QR scanned again:** "Already collected at 18:42". Nothing is handed over.
3. **Code only (phone or walk-in):** search the code, then the system asks for the last 4 digits or the name before allowing handover.
4. **Unpaid pay-on-pickup order:** **Hand over** is locked until it's marked paid.
5. **Lost receipt:** customer gives the code and phone number. Same as step 3.

### G. Owner's day

1. Morning: logs in with PIN, taps **Open**, turns off anything sold out.
2. During the day: watches the queue, toggles items as they run out, pauses QR orders if overwhelmed.
3. Evening: taps **Close day**. The app shows expected cash, MoMo and online totals. She enters the cash she counted. Any difference is saved with a note.
4. Taps **Closed**. The QR menu shows "Closed – see you tomorrow".

### Exceptions

1. **Online payment fails or the prompt times out:** receipt shows "Payment didn't go through" with **Try again** and **Pay at counter**.
2. **Customer says "I've sent it" but no SMS came:** order stays `awaiting_payment`. Vendor asks them to show the transaction ID and waits for her own SMS. No SMS, no food.
3. **Item sells out after it was ordered:** vendor opens the order, taps **Can't make** → picks swap or cancel. Paid orders get a refund record.
4. **Customer never collects:** after 45 minutes the order is flagged. Vendor follows the agreed policy (hold until close, or refund).
5. **Wrong MoMo amount:** order stays `pending` with a note. Vendor collects the difference in cash and records both.
6. **No internet at the stand:** Quick Add still works. Orders get offline codes like `Z-007` and sync when data returns. QR and online payments pause until then.

## 8. Fraud and security controls

| Risk | Control | Enforced by |
| --- | --- | --- |
| Fake payment SMS or screenshot | Confirm MoMo only from her own MobileMoney SMS or balance, never from the customer's screen | Vendor training, plus `momo_txn_last4` required to mark paid |
| MoMo reversal after pickup | Transaction ID last 4 stored on the order as evidence | `momo_txn_last4` field |
| Fake or forged online payment | Trust only the Moolre webhook: check X-Moolre-Signature and the source IP, confirm with the status API, check the amount matches, ignore repeated event\_ids | Server route, unique `event_id` |
| Screenshot reused for a second pickup | `collected` can be set only once | State machine |
| Guessing someone's code | Code alone never releases food. Needs the receipt token, or code + last 4 / name. | Verify endpoint |
| Spam QR orders | Nothing cooks until paid or accepted. Unpaid orders expire after 10 minutes. At most 5 unpaid orders waiting per phone/device (paid orders are never limited). Rate limit per IP. | Status rules, scheduled job, API limits |
| QR sticker swapped for a scammer's | Laminated sticker checked daily. The menu page shows the business name and merchant ID, which also appear on a printed sign at the stand. | Physical check, UI |
| Staff not recording cash orders, or deleting them | No hard deletes, cancel needs a reason, full audit log, daily cash close | `order_events`, `day_closes` |
| Lost or stolen vendor phone | PIN on the app, short sessions, owner can sign out all devices | Auth |
| Customer data leaks | Receipt links are unguessable; no public order lists; store only name and phone; never show one customer's number to another | Row-level security, API design |

## 9. Edge cases

- **Sold out mid-rush:** toggling an item off hides it immediately. Already-placed orders get a "call customer / cancel and refund" prompt.
- **Bad network:** Quick Add works offline. Orders queue on the device and sync later. Offline codes use a different letter (e.g. `Z-007`) so they never clash with online ones.
- **Wrong MoMo amount:** a partial payment stays `pending` with a note. The vendor collects the difference in cash and records both.
- **Uncollected paid orders:** flagged after 45 minutes. The refund or hold policy is agreed with the owner before the trial.
- **Cancelling a paid order:** creates a refund record (method, amount, who). Online refunds go out as a Moolre transfer to the payer's number.
- **Phone orders, ready:** the vendor taps call on the order. SMS alerts are phase 2.

## 10. Tech stack

Next.js PWA, Supabase (Postgres, auth, row-level security, realtime for the queue and receipts), and a Moolre webhook route plus a status-poll job. IndexedDB stores the offline queue. Hosted on Vercel.

## 11. Out of scope for the trial (phase 2)

- **Recipe insights:** recipes made of ingredient lines; sales × recipe = estimated usage. Not real inventory.
- **Multi-stand:** already supported by `business_id` and slugs. Needs onboarding and billing.
- SMS "ready" alerts, thermal receipt printer, loyalty.

## 12. Trial plan

- **Week 0:** record a baseline for a few days: orders per day, phone orders per day, wrong handoffs, payment disputes.
- **Weeks 1–4:** run the system and check in weekly.
- **End:** compare against the baseline, then talk price.

### 12a. Pricing

Students pay 50p on online orders; MiStarStudio earns from the stand, never from a cut of the student fee.

| Who | Pays | Goes to |
| --- | --- | --- |
| Student, online order | 50p flat per order | Moolre fees |
| Stand | Rest of Moolre's fee, about 40p–GHS 1 per online order (1.95% to collect, 1% to withdraw, capped at GHS 10) | Moolre |
| Stand, after trial | Flat plan GHS 100–150 a month, or 20p per online order invoiced monthly. One plan, never both. | MiStarStudio |
| New stands | One-off setup GHS 100–200 (QR stickers, sign, menu setup, training) | MiStarStudio |

The trial month is free for the stand. Its data (online share, orders a day, disputes avoided) decides which plan is cheaper for her, and that is the plan offered. The owner withdraws Moolre money once a day to keep the payout fee low.

### 12b. Customer types

| Type | Behaviour | Design response |
| --- | --- | --- |
| Budget student | Pays cash, counts pesewas | "Pay at counter" always visible and free |
| Student between lectures | Hates queues | Order from anywhere, pay online, set a pickup time |
| Group buyer | Orders for 3–4 friends | Several items in one order, 50p charged once |
| Regular | Same order most days | One-tap "Same as last time"; loyalty later |
| Cautious payer | Has lost MoMo before | Clear receipt, visible refund rule, counter option |
| Data finished or low battery | Common at month end | Light menu page; walk-in Quick Add |
| Late-night or hostel caller | Phones in | Phone order with last-4 check |
| Non-student (workers, drivers) | Cash, no apps | Quick Add as fast as the notebook |

Expect more cash at month end, peaks at lunch and after evening lectures, and quiet holidays. Run the trial in a normal teaching month.

## 13. The pattern behind this

*Channels → one queue → one ID → one state machine → verify once.* Payment is a state, and each provider is a plug that flips it. Trust only signals the vendor controls, make tokens single-use, never hard-delete, and let anything unconfirmed expire.
