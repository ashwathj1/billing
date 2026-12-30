# Hotel POS · Phase 1

## Fixed prices and receipt output

Enter a base price in Products and use the **combined** GST percentage. The sample menu uses 10% for the requested 5% CGST and 5% SGST split. Leave **Prices include GST** unchecked. A 100.00 base adds 5.00 CGST and 5.00 SGST for 110.00 due. New exclusive bills retain paise. Confirm rates, HSN and registration details before live use.

Without a connected printer, choose **Save PDF files** under **Admin > Shop settings > Receipt printer**. Choose 58 mm and press **Test Print**, then **Open receipt folder**. Save changes. Each sale generates customer, kitchen and audit copies. A separate kitchen printer receives its copy if configured. Saving a PDF does not send paper to a printer.

For thermal output, install the printer driver and print a Windows test page. Refresh the printer list, select the physical queue, test it and save changes. Retry pending paper jobs only after selecting that queue. An existing bill retains its saved tax amounts.

## Vegetarian menu and local ordering

1. On new installations, leave **Include vegetarian menu** selected. On existing registers, choose **Products** then **Add vegetarian menu** to add missing items. Review the 163 dishes across 11 categories. Prices are examples in rupees. The default combined GST is 10% and HSN is marked REVIEW. Confirm prices, tax settings and availability before taking orders.
2. In **Dining room**, add your table numbers, select the PC's private network address and choose **Start sharing**. Keep the PC awake and use a trusted local network. Traffic uses HTTP. Keep staff links private and never forward port 47820 to the internet.
3. Under **Guest menu**, select each table, choose **Save table QR** and place the sign at the matching table. Anyone with that link on the network can send an order to that table. Guests enter a name, choose dishes and quantities, select dine-in or takeaway, review the subtotal and tap **Place order**. Use the order number to identify the request.
4. Open the private **Kitchen screen** link on the kitchen device. The kitchen receives requests immediately and chooses **Start preparing**, then **Mark ready**. Give waiters the separate **Waiter access** link. Waiters can take orders by table number and open **Ready for service** to match the name, table and order number before marking served or collected. Refresh both private links after restarting sharing.
5. Sign in as a biller and open **Orders**. Printing a KOT is optional. Match the order with the live kitchen screen to avoid cooking twice. At payment, enter the items in Sales Entry and record the payment separately. A phone request never creates a paid sale.


## Architecture

```text
  Guest phone       Waiter phone
  table QR order    table, selection, review
       |                  |
       |   menu updates   |   POST /waiter/orders
       +--------+---------+
                |
   Electron main process on the register
   local HTTP + Server-Sent Events
                |
       SQLite transaction ──► typed IPC ──► cashier inbox
                |                              |
                └── ticket ◄──── Print KOT ────┘
                       |
               kitchen printer
```

One Windows register hosts the phone pages and owns all writes. The desktop still works offline with sharing disabled. Phone access requires a reachable register on the local network. The existing paid-bill workflow, GST calculations, backups and reports stay on the desktop.

| Source | Responsibility |
| --- | --- |
| `src/main/db/migrations/004.ts` | SQLite schema, applied by better-sqlite3 on startup and during backup upgrades |
| `src/main/services/dining.ts` | Menu projection, table management, order transactions and ticket state |
| `src/main/services/phones.ts` | Local Node HTTP listener, staff authorization and menu notifications |
| `src/main/ipc/index.ts`, `src/preload/index.ts` | Authenticated desktop commands and incoming order notification |
| `src/renderer/Dining.tsx`, `Admin.tsx` | React, TypeScript, Vite and Tailwind desktop screens, locally generated QR codes |
| `src/mobile/phone.tsx`, `phone.css` | React phone pages bundled locally by esbuild, no external assets |
| `src/shared/dining.ts` | Types and Zod input validation |
| `src/print/templates/ticket.ts` | 58 and 80 mm HTML and ESC/POS kitchen output |
| `tests/unit/dining.test.ts`, `tests/e2e/dining.spec.ts` | Vitest rules and Playwright device flow |

## Database

| Table | Key fields and constraints |
| --- | --- |
| `products` | Existing menu source with ID, code, name, category, unit, price in integer paise, GST, HSN and kitchen note. Both active and available must be 1 to publish. Availability defaults to 0. |
| `dining_tables` | ID, unique case-insensitive label, active flag. Disable a table to prevent new orders. |
| `dining_orders` | ID, unique request UUID, table ID, customer or waiter name, service, stage and creation time. |
| `dining_lines` | Order and product IDs form the primary key. Snapshot name, unit, whole quantity, price in paise and kitchen note. |
| `kitchen_tickets` | Ticket ID, unique order ID, cashier ID, creation and printer acknowledgement times. |
| `activity_log` | Existing append-only log for product and table changes, ticket attempts and successful sends. |

Timestamps use ISO local time in Asia/Kolkata. A new order has no ticket. An attempted ticket with an empty sent time stays in the incoming queue, including across restarts. An acknowledged ticket moves to **Printed or served**. A kitchen ticket does not record payment or change sales totals.

## Device protocol

1. Each fixed table QR opens `/t/<key>`. The register stores the random key and its table ID in SQLite settings. The private staff link or QR opens `/waiter` with a random session key in the URL fragment. The phone moves the key to local storage for the same browser, clears the fragment and sends the key as a bearer token on staff requests. The waiter name is a display label. Staff share access for the current session.
2. Both screens connect to `GET /events`. The register sends a refresh signal on connection, reconnection, product edits, shop updates and table changes. The waiter fetches active tables and available dishes from authenticated GET /waiter/menu. A guest fetches `GET /t/<key>/menu` for the assigned table and currently published dishes. A disconnected screen hides the stale menu.
3. Customers submit their name, service, table ID, request UUID and lines to POST /t/<key>/orders. The server checks the table against the QR. Separate kitchen and waiter credentials authorize GET /board and role-specific transitions via POST /stage. Staff submit a request UUID, waiter name, table ID and product ID/quantity pairs to `POST /waiter/orders`. The main process validates staff access and the selected active table, checks quantities and current availability and snapshots the lines in one transaction. The server chooses prices. Retrying the same UUID returns the existing order ID.
4. After commit, the main process signals the signed-in cashier through Electron IPC. The inbox refreshes from SQLite. Orders received during a lock or admin session appear when a cashier signs in.
5. Only a cashier may send a ticket. The register records the ticket before printing and accepts one successful send per order. Check paper and the printer queue before retrying an uncertain job.

## KOT format

```text
KITCHEN
KOT #<ticket> · Order #<order>
Table No <table>
<waiter>
<order date and time>
------------------------------
<quantity> × <dish> (<unit>)
<kitchen note if supplied>
```

The kitchen sees no prices, GST or payment details. The receipt paper width and driver mode apply to both queues. A printer acknowledgement confirms submission to the driver. Check paper feed and cutting at the venue.

## Start and verify

Run `npm install` and `npm run dev` from the project root. Follow [phone and printer setup](SETUP.md#connect-the-dining-room) and the [service flow](USER_GUIDE.md#dining-room-service). Run `npm run build`, `npm run test` and `npm run e2e` to verify the source. Tests use temporary registers and simulated printers. No test rows enter the shop database.
