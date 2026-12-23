# Hotel POS · Phase 1

The register starts with an empty dining menu. Only owner-supplied batches belong in this catalog. No batch has been loaded. The supported categories are **Main dishes**, **Meals** and **Beverages**.

## Architecture

```text
  Guest phone       Waiter phone
  read-only         table, selection, review
       |                  |
       |   menu updates   |   POST /t/<key>/orders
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
| `dining_orders` | ID, unique request UUID, table ID, waiter display name and creation time. |
| `dining_lines` | Order and product IDs form the primary key. Snapshot name, unit, whole quantity, price in paise and kitchen note. |
| `kitchen_tickets` | Ticket ID, unique order ID, cashier ID, creation and printer acknowledgement times. |
| `activity_log` | Existing append-only log for product and table changes, ticket attempts and successful sends. |

Timestamps use ISO local time in Asia/Kolkata. A new order has no ticket. An attempted ticket with an empty sent time stays in the incoming queue, including across restarts. An acknowledged ticket moves to **Sent today**. A kitchen ticket does not record payment or change sales totals.

## Device protocol

1. Each fixed table QR opens `/t/<key>`. The register stores the random key and its table ID in SQLite settings. The private QR opens `/waiter` with a random session key in the URL fragment. The phone moves the key to local storage for the same browser, clears the fragment and sends the key as a bearer token on staff requests. The waiter name is a display label. Staff share access for the current session.
2. Both screens connect to `GET /events`. The register sends a refresh signal on connection, reconnection, product edits, shop updates and table changes. The phone fetches `GET /t/<key>/menu` for the assigned table and currently published dishes. A disconnected screen hides the stale menu.
3. Staff submit a request UUID, waiter name, table ID and product ID/quantity pairs to `POST /t/<key>/orders`. The main process resolves the active table from the scanned key, verifies the submitted table matches, checks quantities and current availability and snapshots the lines in one transaction. The server chooses prices. Retrying the same UUID returns the existing order ID.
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
