# Product requirements

This file lists what the QR menu and POS system must do. Read it before you implement a feature or a fix.

The design narrative, with the order flow diagram and the reasons behind each decision, is the Notion page [QR Menu System Design Doc – Product and roadmap](https://app.notion.com/p/445ddeb6a22e81688920eb5471fa339c). When you change a requirement, change both in the same piece of work.

## How to use this file

1. Find the requirements that the change covers. Name their IDs in the commit message or the PR.
2. Check the change against the [data rules](#data-rules). A change that breaks a data rule is wrong even when its tests pass.
3. If the change needs a requirement that is missing or different, update this file first. Then update the Notion page.
4. Build only requirements for the current phase. Later phases are listed so the data model leaves room for them.

Phases, in order:

- **MVP.** Dine-in and walk-in. Table QR, counter app, and printing.
- **Before restaurant two.** Work that waits until the pilot ends.
- **Phase 2.** Takeaway, delivery, and Telegram.
- **Phase 3.** A company Telegram bot. Decide only when restaurants use phase 2.
- **Later.** No date.

## Words used here

- **Restaurant.** One tenant.
- **Bill.** One table visit, or one takeaway or delivery order. A bill holds rounds and payments.
- **Round.** One batch of items sent to the kitchen at once. A dine-in bill can have many rounds.
- **Order line.** One item in a round, with its quantity, options, and note.
- **Kitchen ticket.** The slip printed for each accepted round. It has no prices.
- **Receipt.** The slip printed for a whole bill, with prices, tax, and service charge.
- **Print job.** One slip that waits to print or has printed.
- **Void.** Cancelling an order line after its round was accepted.

## Data rules

- **DATA-1.** Every row that belongs to a restaurant has `restaurantId`, and every query filters by it. One restaurant never reads or changes another restaurant's data.
- **DATA-2.** Money is an integer number of kyat. Never use floats for money.
- **DATA-3.** An order line copies the item name, unit price, chosen options, and option prices when the round is placed. Menu edits never change an existing order line.
- **DATA-4.** The API computes prices and bill totals: subtotal, tax, service charge, and total. The API never trusts a price or total that a client sends.
- **DATA-5.** Every client that creates a round sends a `clientRequestId`, a UUID. The pair (`restaurantId`, `clientRequestId`) is unique. A repeated request returns the existing round and creates no new kitchen ticket.
- **DATA-6.** A bill has two separate statuses: fulfilment and payment. Never merge them into one enum.
- **DATA-7.** Print jobs are rows. Printing marks a job printed. A reprint creates a new job. After a reconnect, the counter app prints every waiting job once.
- **DATA-8.** Accept and reject run in a transaction that checks the round is still pending. Two accepts from different devices, or from the app and Telegram, never both succeed.
- **DATA-9.** Text from customers and staff is stored as Unicode. The API converts Zawgyi input to Unicode when it receives it. This covers notes, names, and addresses.
- **DATA-10.** Nobody deletes restaurants, bills, rounds, or order lines. A restaurant closes. An order line is voided.
- **DATA-11.** Every admin change and every void writes an audit log row with who, when, and what changed.

## Statuses

A round is `pending`, then `accepted` or `rejected`. An accepted dine-in round becomes `served`.

| Order type | Arrives by | Fulfilment | Payment |
| --- | --- | --- | --- |
| Dine-in | Table QR, or a waiter on the counter app | Each round: pending → accepted → served | unpaid → paid, which closes the bill |
| Takeaway (phase 2) | Order link | pending → accepted → ready → picked up | unpaid → paid at pickup |
| Delivery (phase 2) | Order link, or a phone order typed at the counter | pending → accepted → out for delivery → delivered | unpaid → paid when the rider hands in the cash |

The customer's status page shows `accepted` as "Preparing".

## Customer QR menu (web)

- **MENU-1 (MVP).** Scanning a table QR opens that restaurant's menu for that table.
- **MENU-2 (MVP).** The menu shows Burmese by default and has a switch to English. Every item has a name in both languages.
- **MENU-3 (MVP).** The customer browses by category. A sold-out item shows as sold out, and the customer cannot add it.
- **MENU-4 (MVP).** The customer chooses options from the item's option groups. An option can change the price. A group is required or optional, and single choice or multiple choice.
- **MENU-5 (MVP).** The customer can add a note to each order line when the restaurant allows notes.
- **MENU-6 (MVP).** Place order sends one round with a `clientRequestId` (DATA-5).
- **MENU-7 (MVP).** A round placed from a table QR joins the table's open bill. If the table has no open bill, the API opens one.
- **MENU-8 (MVP).** The status page shows each round's status over WebSocket. When staff removed lines before they accepted a round, the page lists the removed lines.
- **MENU-9 (MVP).** When a restaurant is suspended, its menu shows "not taking orders" and Place order is off.
- **MENU-10 (Later).** Online payment, call waiter, and more languages.

## Counter app (Android)

- **COUNTER-1 (MVP).** Staff sign in with their own account. Their role decides which screens they see.
- **COUNTER-2 (MVP).** A live order inbox plays a sound for each new round. A foreground service keeps the socket open, and the app polls when the socket drops.
- **COUNTER-3 (MVP).** Staff accept a round, reject it with a reason, or remove lines and accept the rest. The customer sees which lines staff removed.
- **COUNTER-4 (MVP).** Staff enter orders on a tap-to-add item grid, with a table, options, and notes. A round that staff enter is accepted when it is created.
- **COUNTER-5 (MVP).** A table view shows each table's open bill with its rounds and running total.
- **COUNTER-6 (MVP).** Staff mark a round served.
- **COUNTER-7 (MVP).** Staff tap **Print bill** to print the receipt for the whole bill.
- **COUNTER-8 (MVP).** Staff take payment and pick the method: cash, KBZPay, WavePay, or card. For cash, the app shows the change. The bill closes when it is paid in full.
- **COUNTER-9 (MVP).** Only a manager or owner can void an order line on an accepted round, and they must give a reason (DATA-11).
- **COUNTER-10 (MVP).** Without internet, staff order entry and printing keep working. The app syncs offline rounds when the connection returns, using `clientRequestId` (DATA-5). QR orders need internet.
- **COUNTER-11 (Later).** Split bills, discounts, shift close report, and a staff PIN for switching users on a shared tablet.

## Printing

- **PRINT-1 (MVP).** Each restaurant has one or two ESC/POS printers over Bluetooth, USB, or LAN, with 58 mm or 80 mm paper.
- **PRINT-2 (MVP).** A kitchen ticket prints for each accepted round. It shows the table or order type, the round number, the time, and each item with its options and note. It shows no prices.
- **PRINT-3 (MVP).** A receipt shows the restaurant header, every order line that is not voided, with options and prices, then the subtotal, tax, service charge, total, the payment method when paid, and the footer.
- **PRINT-4 (MVP).** Burmese text prints as an image.
- **PRINT-5 (MVP).** By default, the kitchen ticket prints when staff accept a round. A setting prints it when the round arrives instead.
- **PRINT-6 (MVP).** Print jobs follow DATA-7. Staff can reprint from the bill detail.
- **PRINT-7 (Later).** A kitchen display screen, and tickets for each station, such as bar and grill.

## Restaurant admin (Android app)

- **ADMIN-1 (MVP).** Owners and managers add, edit, hide, and reorder categories and items. An item has Burmese and English names, a price, a photo, a description, a sold-out switch, and a notes switch.
- **ADMIN-2 (MVP).** Owners and managers create option groups with options and price changes, and attach them to items.
- **ADMIN-3 (MVP).** Owners and managers add and rename tables, download a printable QR sheet as a PDF, and replace a table's QR token.
- **ADMIN-4 (MVP).** Owners add staff, set the role (owner, manager, or cashier), disable staff, and reset passwords.
- **ADMIN-5 (MVP).** Owners see counter devices with their last-seen time and remove a lost device.
- **ADMIN-6 (MVP).** Bill history filters by date, status, and table. The bill detail shows rounds, items, options, notes, voids, payments, and the print log.
- **ADMIN-7 (MVP).** Reports show daily sales (total, bill count, and sales by payment method), voids by staff member, best-selling items, and a date range, with CSV export.
- **ADMIN-8 (MVP).** Settings hold the name, logo, address, phone, tax and service charge, receipt header and footer, and auto-print options.
- **ADMIN-9 (Later).** Scheduled menus, bulk import, QR design with a logo, refunds, charts, and a tax report.

## Roles

| Role | Where | Can do |
| --- | --- | --- |
| Super admin | Web, `/admin` | Everything on the platform. Actions on a restaurant are audit-logged. |
| Owner | Android app | Everything in their restaurant, including staff and settings. |
| Manager | Android app | Menu, tables, orders, voids, and reports. Not staff, settings, or billing. |
| Cashier | Android app | Orders, staff order entry, printing, payment, and sold out. Cannot void an accepted line. Admin screens are hidden. |

## Platform

- **PLAT-1 (MVP).** Many restaurants run on one system (DATA-1).
- **PLAT-2 (MVP).** A seed script creates a restaurant and its owner account. Use it to onboard the pilot restaurant.
- **PLAT-3 (MVP).** A suspended restaurant can sign in and read its data but cannot change anything. Its menu follows MENU-9.
- **PLAT-4 (Before restaurant two).** The super admin dashboard at `/admin` covers restaurants, billing recorded by hand, users, support, an overview, and the audit log. The Notion page has the full table.
- **PLAT-5 (Later).** Self-service sign-up, subscription billing, and platform analytics.

## Phase 2: takeaway, delivery, and Telegram

- **TD-1.** Each restaurant has one order link, `/o/{token}`, also printed as a QR. Staff can rotate the token.
- **TD-2.** Takeaway checkout asks for a name, a phone number, and an optional pickup time. Delivery checkout asks for a name, a phone number, an address, a landmark, and an optional order note.
- **TD-3.** Payment is cash at pickup or cash on delivery.
- **TD-4.** Every takeaway and delivery round starts pending. The API rate-limits orders by phone number and by IP address.
- **TD-5.** Takeaway and delivery orders have their own inbox tab and sound. The card shows the customer, a tap-to-call phone number, the address, and the landmark.
- **TD-6.** Kitchen tickets and receipts print a DELIVERY or TAKEAWAY banner, the customer name and phone, and, for delivery, the address and landmark. The receipt adds the delivery fee.
- **TD-7.** Settings turn takeaway and delivery on or off and set a flat delivery fee, a minimum order, a delivery area note, and hours per weekday. Hours allow split shifts and closing after midnight. A button pauses delivery for 30 minutes.
- **TG-1.** An owner or manager links the restaurant's Telegram group with a one-time code that expires after about 15 minutes.
- **TG-2.** New takeaway and delivery orders post to the group with Accept and Reject buttons. A button tap runs the same accept or reject code as the app (DATA-8). Dine-in alerts are off by default.
- **TG-3.** If an order is accepted in Telegram while the counter app is closed, the app prints the waiting kitchen ticket when it reconnects (DATA-7).
- **TG-4.** A customer can opt in to Telegram status updates from the status page. The bot messages them on accept, reject, ready, out for delivery, and delivered.

## Technical decisions

- **API.** NestJS in `qr_menu_api`, with Prisma and Postgres 18. Production uses Postgres on RDS. The design no longer uses MySQL.
- **Repo layout.** No monorepo. The API publishes an OpenAPI spec. The web menu uses a generated TypeScript client, and the Android app uses a generated Kotlin client.
- **Realtime.** Socket.IO with restaurant and order rooms, plus a polling fallback. Add the Redis adapter only when a second API instance runs. The MVP has no FCM push.
- **Hosting.** The servers run in Singapore.
- **Zawgyi.** Google's open-source `myanmar-tools` is the candidate Zawgyi detector. Check its current API before you use it.

## Open questions

- Confirm that option groups belong in the MVP. Check them against the pilot restaurant's real menu.
- Decide what happens when two groups sit at one table at the same time. The MVP assumes one open bill per table.
- Decide whether prices include tax and service charge, and how totals round to whole kyat.
