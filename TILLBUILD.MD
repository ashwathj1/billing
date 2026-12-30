# Sweet Stall Billing — what was proposed, what was built, and how it works

**Build record for 30 December 2026 · Windows x64 · package version 1.6.0**

The original proposal was an offline counter register for an Indian sweet and snacks stall. The project grew into a restaurant register for New Sri Balaji Bhavan. Its core is still a Windows desktop app. A cashier can issue a tax bill, record payment and print three copies using the shop PC alone. An optional local phone service lets guests and waiters submit table orders and lets the kitchen and waiters track preparation and service. **A table order, a kitchen order ticket (KOT) and a paid bill are three separate records. Only the paid bill enters sales reports.**

## What you can run today

| Item | Finding on 30 December |
| --- | --- |
| Existing Windows delivery | `dist/SweetStallBilling-Portable-1.6.0.zip` contains `Read me.txt`, `Setup.exe` and `Register.zip`. The last two files are also at the project root. |
| Packaged first launch | The repository’s Windows package check passed on this machine. It exercised missing and invalid payloads, extracted a valid copy into a temporary folder, checked the executable and app archive, opened the setup wizard, confirmed creation of a fresh database and checked that setup protects an existing app folder. |
| Last local commit | `feature2` at `ea565c4` contains restaurant checkout, live kitchen and waiter boards, fixed-price GST changes and removal of license activation. Inspection of the packaged main-process bundle confirms the stage-based dining schema described below. |
| Current working source | A merge with `14482bd` is in progress. Running `npm run build` stopped during TypeScript compilation with merge-conflict errors. A new release cannot be built from this checkout in its present state. |
| Scope of verification | The package check verifies startup on this Windows host. The full unit and end-to-end suites, clean-PC offline installation and physical printer tests were not run for this record. The existing ZIP predates resolution of the merge. |

For the owner’s daily workflow, start with **Opening the register**. For release or development work, see **How the two dining flows differ**, **Module map** and **Acceptance record**.

## Original proposal and resulting scope

The brief specified seven build phases, with testing and a commit after each phase. This table maps those phases to the implementation. The phase numbers describe the requested plan. Git history does not establish a separate tested commit for every phase. [Original specification](AGENTS.md)

| Phase | What you proposed | What exists |
| --- | --- | --- |
| 1. Foundation | Electron desktop app, local SQLite, forced first-run setup, two login roles and permission-checked IPC | Desktop shell, migrations, typed preload bridge, admin setup and offline recovery, biller PIN login, account lockout and main-process role checks. |
| 2. Admin data | Manage billers, four stall categories, prices, tax, HSN, printer and shop settings | Staff and catalog management plus restaurant product codes, 11 hotel menu categories, serving units, discount exemptions and separate phone-menu availability. The active catalog filters by the hotel categories. |
| 3. Billing | Touch product grid, cart, fractional weight, inclusive/exclusive GST, daily bill number and change | Searchable restaurant Sales Entry, quick buttons, category browser, keyboard item entry, service details, transactionally saved item snapshots and daily SS numbers. Restaurant sales also carry a G reference. New exclusive-price bills retain exact paise. |
| 4. Printing | Save once and silently print customer, kitchen and audit copies on 58 or 80 mm paper | Six bill templates, separate kitchen destination, durable retry queue, admin duplicate reprint, test print, receipt PDF destination and an explicit raw ESC/POS option. |
| 5. Corrections | Edit with a revision, calculate the difference, void with a reason, restore and log changes | Admin correction preview, collect/refund amount, required edit reason, revisions and logged status changes. SQLite protects bills and the activity log from deletion. |
| 6. Reports | Dashboard, daily totals, monthly register, filters, per-biller totals, top products, sequence gaps and exports | Reporting queries, desktop screens and full-month Excel/PDF register. Incoming changes add day-by-day summaries to the monthly PDF. |
| 7. Hardening and delivery | WAL, backups, idle lock, user guide and a single NSIS installer that creates a desktop shortcut | WAL with full synchronous writes, transactional saves, backup rotation and validated restore, idle lock, guides and a portable Windows distribution. Its NSIS setup extracts a companion ZIP beside itself. The named standalone installer and automatic desktop shortcut in the brief are a different delivery contract. |

## Opening the register

1. **Set up the PC.** Extract the distribution ZIP to a writable local folder. Keep `Setup.exe` beside `Register.zip`, then run Setup. It creates a `Sweet Stall Billing` folder. For subsequent launches, open `Sweet Stall Billing/Sweet Stall Billing.exe`. The packaged app includes Electron and its dependencies. Building from source has separate requirements below.
2. **Set up the shop.** A fresh register opens the setup wizard. Enter the shop name, address, phone and an admin password of at least eight characters. The setup form offers the vegetarian menu. Save the one-time recovery key somewhere accessible to the owner. Using it to reset a forgotten password issues a replacement key.
3. **Prepare for the first sale.** Sign in as Admin, add a biller with a personal 4–6 digit PIN, review the products and enter the shop’s actual rates, HSN codes and registration details. In Shop settings, choose the output destination, paper width and backup folder. Run **Test Print**, then save the settings.
4. **Start a shift.** At **Who is billing?**, the biller selects their name and enters their PIN. Admin uses the password option. Five failed attempts lock that account for five minutes. Biller inactivity locks the session after the configured interval, ten minutes by default. **Switch Biller** returns the register to sign-in.

### Who can do what

| Person | Access and actions |
| --- | --- |
| Owner / admin | Manages billers, PIN resets, products, tables, sharing and settings. Searches all bills, previews and saves corrections, voids/restores, reprints, reads activity, runs reports, exports and restores backups. Sales are issued through a biller session. |
| Biller / cashier | Creates and settles counter bills, sees their own bills for the current Indian business date, retries their own pending print jobs, views incoming orders and sends a kitchen ticket. The saved bill carries the signed-in account ID and name. Prices and taxes come from the main process. Void/edit actions require admin. |
| Guest | Scans a permanent table QR, views available dishes and submits an order for that table through the local browser page. |
| Waiter | Uses a private staff link, enters a display name, chooses an active table and submits items. In the stage-based version, the waiter also sees ready orders and records service or collection. The display name is separate from a desktop biller account. |
| Kitchen | Uses the private kitchen screen in the stage-based version to see items, quantities and notes, start preparation and mark dishes ready. A dedicated physical kitchen printer is optional. |

## A counter sale, from item entry to receipt

1. In **Sales Entry**, select **Restaurant** or **Parcel** and enter the applicable location, table, steward, covers and KOT reference. Search by product name or code, tap a quick item, or browse the menu. A product code such as `G0004` identifies an item. A restaurant bill reference such as `G000001` identifies a sale.
2. Add items and enter quantities. Weight units accept up to three decimal places, such as 0.250 kg. Piece, plate and serving units require whole quantities. The cashier can change quantities or remove a line before saving. The quick buttons favour flagged products. The desktop layout uses a sales-entry grid and settlement controls.
3. The main process looks up eligible products and quotes the cart. It multiplies quantity by rate using scaled integer arithmetic, applies any eligible discount, applies the service charge to the discounted amount, then computes GST. Inclusive prices have the tax extracted. Exclusive prices have the tax added. Any odd tax paise goes to CGST, with the remainder going to SGST.
4. Select **Cash**, **UPI** or **Card**. Blank amount received means exact payment. An amount below the total is rejected. The screen and customer receipt show change. UPI and Card record the cashier’s payment selection. Collecting funds on a payment provider or terminal is a separate action.
5. Choose **Save & print** or **Save PDF**, according to the destination. In one database transaction the app advances the daily counter, saves the bill and item snapshots, and queues the print job. The first two sales on 30 December 2026 would be `SS-20261230-0001` and `SS-20261230-0002`. The daily sequence starts over on the next Indian business date. Restaurant receipts may show the G reference prominently, with the SS number retained for audit.
6. The printer processes the three copies in order. The sale is already in the register if paper runs out or the printer goes offline. The cashier can find it under their own bills for the day.

**Worked example.** With a sample combined tax rate of 10%, one item at ₹13.00 exclusive gives ₹0.65 CGST and ₹0.65 SGST. The current restaurant checkout collects ₹14.30, records zero round-off and returns ₹5.70 when the customer gives ₹20.00. The original brief called for nearest-rupee rounding on every bill. The implemented rule keeps paise on new exclusive sales and rounds inclusive sales to the nearest rupee. The rate in this example is illustrative. [Pricing logic](src/shared/pricing.ts) · [Checkout rules](src/main/services/billing.ts)

| Keyboard action | Keys |
| --- | --- |
| Start a new sale / clear the current cart | F2 or F5. Esc also clears the cart in the register context. Discarding unsaved items requires confirmation. |
| Find item and enter quantity | Enter on a matching code/name, then enter the quantity. |
| Remove the selected line | F7, or Delete outside a text input. |
| Save the sale and produce its copies | F3, F9 or F12. |
| Look up own bills for today | F6 or F8. |
| Sign out | F10 or Switch Biller. |

## Table orders, preparation and payment

Admin creates active tables, marks dishes available for phone ordering and starts sharing on the shop PC’s private IPv4 address. Guests scan the fixed QR for their table. Waiters and kitchen staff use separate private links in the stage-based build. Phones use the bundled browser pages over local HTTP on port 47820. The desktop remains the host and the data stays in its database. A loopback preview works on the PC itself. Printed table QRs depend on the host remaining reachable at their printed address.

### How the two dining flows differ

| Step | Stage-based flow in local commit `ea565c4` | Cashier-acceptance flow in incoming commit `14482bd` |
| --- | --- | --- |
| Submit | Guest enters a name, chooses dine-in or takeaway and reviews items. Waiter can submit against a selected table. The saved order starts at `New`. | The order records its source. Guest submissions start `PENDING`. Staff submissions start `ACCEPTED`. |
| Kitchen handoff | The kitchen board can see the new request immediately. Kitchen staff move it through `Preparing` and `Ready`. The cashier can optionally print a KOT. | Cashier accepts a pending guest order before sending its KOT. Staff orders already qualify. The incoming schema defines additional statuses, but the complete ready/served/reject workflow is unfinished on that side. |
| Service | The waiter’s ready list identifies the order, customer or waiter, and table. Marking it served or collected moves it to `Served`. | The incoming notes describe staff notifying and serving the customer in person. |
| Restart | The committed stage-based version stores staff/kitchen sharing credentials on the Windows account and attempts to reconnect on the saved host and network profile. Admin can stop sharing. | The incoming notes describe temporary staff access. The merged phone service, credentials and startup behaviour still need reconciliation. |

In both designs, the server checks the active table and dish availability again at submission. It saves the lines together and uses a request ID to recognise a retried submission. A KOT records its order and issuing cashier. **At payment, the biller enters the items in Sales Entry and saves the paid bill separately.** A kitchen slip printed during checkout is one of that bill’s three copies. An earlier KOT belongs to the preparation order, so staff should match the table/order before acting on another slip.

The branches both assign different schemas to SQLite version 5. One adds customer, service type and kitchen stage. The other adds order source, acceptance status and who handled it. A merged release needs an upgrade path for databases already marked version 5 under either layout, as well as one agreed path from guest submission to kitchen service. The older status guide describes the incoming branch alone. [Competing migration](src/main/db/migrations/005.ts) · [Incoming project status](docs/PROJECT_STATUS.md)

## Printing and recovery from a printer failure

| Output | What appears |
| --- | --- |
| 1. Customer copy | Shop/contact details, configured GSTIN/FSSAI, bill reference, time, biller, quantities, rates and amounts, tax breakdown by rate, round-off, total, payment mode, amount received, change and footer. |
| 2. Kitchen copy | Large preparation slip with reference, time, item names, quantities and kitchen notes. Restaurant orders can also carry table/service details. Prices are omitted. |
| 3. Audit copy | Customer financial detail plus the audit label, biller identity, status and underlying SS number when using a restaurant reference. |

Select the actual Windows printer queue and **58 mm** or **80 mm** in Shop settings. New registers default to 58 mm. The kitchen can use a second printer. HTML jobs print silently through Electron and use the Windows driver’s cutting behaviour. Compatible printers can use the explicit raw ESC/POS mode. **Save PDF files** writes receipts under `Data/Receipts` in the portable app.

**Retry print** resumes a pending job at the first copy lacking acknowledgement, including after restart. For example, if customer output succeeds and the kitchen printer fails, retry starts with the kitchen copy and then sends the audit copy. Check the Windows queue after an interruption because a job may have reached the printer before acknowledgement. **Reprint** is an admin action on a saved bill, stamps the output **DUPLICATE COPY** and records who requested it and when. [Print queue](src/main/services/printing.ts) · [Windows and PDF output](src/main/printer.ts)

## Corrections, reports and backups

| Task | Operator flow and effect on records |
| --- | --- |
| Change a price or GST | Admin edits the product. Future bills use the new terms. Each saved line keeps its product ID, name, unit, quantity, rate, GST rate, HSN, taxable amount, CGST, SGST, total and kitchen note. |
| Correct a saved bill | Admin finds the bill by SS number, G reference or biller, adds/removes lines or changes quantity, previews the difference and supplies a reason. A change from ₹50 to ₹65 shows ₹15 to collect. Saving assumes settlement, preserves the former bill in revisions, keeps its ID and marks it EDITED. Retained items use their saved rates. New items use current rates under the bill’s original tax mode. A stale edit is rejected. |
| Void / restore | Admin chooses Torn, Wrong entry, Customer cancelled or Other. The VOIDED bill remains searchable with its reason and leaves sales/GST totals. Restore returns it to ACTIVE and logs the action. A void never releases its number. |
| Audit an action | Admin can inspect activity and previous bill versions. Log rows record actor, time, action, entity and applicable old/new values and reason. SQLite triggers reject updates and deletes on the log. User handling retains accounts with bills or kitchen ticket history through deactivation. |
| Close the day | Dashboard/daily reports show generated bill count, sales, GST, voids and payment splits. Only ACTIVE and EDITED bills contribute money. The per-biller view attributes sales to the saved biller ID. Top products groups quantities by item and unit. |
| Review a month | Choose month, biller, payment mode and status. Screen totals follow the filters. Gap checking compares the full period’s SS numbers to the daily counters. Excel/PDF exports contain the full month’s bill-wise register, taxable amount, CGST, SGST, round-off, total, status and void reason. Incoming PDF changes add a section per day with sales, GST and products sold. |
| Back up | Admin chooses and saves a backup folder. While the app runs, it checks for the day’s backup. **Backup now** also creates a consistent SQLite snapshot. Rotation retains the latest 30 matching backup files across manual and daily backups. |
| Restore | Admin selects a backup. The app validates integrity, foreign keys and schema, stages the replacement and saves a safety copy of the previous register. It preserves higher already-issued counters, clears old pending print jobs and signs the user out. Restoring an older sales snapshot can therefore leave an intentional gap. |

## Module map

The desktop data path is **React screen → typed preload call → Electron main-process IPC → service → SQLite or printer**. The phone path is **local browser → local HTTP service → dining service → the same SQLite database**. Phone requests do not use the desktop login bridge. The main process verifies the calling desktop frame, validates inputs and enforces route roles. The renderer uses context isolation and sandboxing with Node integration disabled.

| Module | Main files | Responsibility |
| --- | --- | --- |
| Desktop startup and navigation | `src/main/index.ts`, `src/renderer/main.tsx`, `Shell.tsx` | Single application instance, local data location, window, setup/login, role-specific navigation, idle and backup timers. |
| Desktop API | `src/preload/index.ts`, `src/main/ipc/index.ts` | Typed bridge, event notifications, input validation, session and role checks for each operation. |
| Identity and session | `src/main/services/auth.ts`, `session.ts` | bcrypt password/PIN hashes, recovery key rotation, account lockout and biller inactivity expiry. |
| Users, products and preferences | `src/renderer/Admin.tsx`, `src/main/services/catalog.ts`, `vegetarian.ts`, `seed/index.ts` | Biller lifecycle, product codes, categories, availability, pricing, menu import, shop configuration and sample staff. |
| Checkout and pricing | `src/renderer/Register.tsx`, `src/main/services/billing.ts`, `gst.ts`, `src/shared/pricing.ts`, `money.ts`, `bill.ts` | Cart and quantity entry, integer-paise quotes, adjustments, settlement, numbering, bill snapshots and own-day history. |
| Dining and local phones | `src/renderer/Dining.tsx`, `src/mobile/phone.tsx`, `Board.tsx`, `src/main/services/dining.ts`, `phones.ts`, `sharing.ts` | Table QR mapping, publication of available dishes, HTTP submissions, refresh events, cashier inbox, kitchen tickets, service board and connection settings. Branch differences are described above. |
| Print pipeline | `src/renderer/PrintQueue.tsx`, `src/main/services/printing.ts`, `src/main/printer.ts`, `src/print/templates/` | Saved output jobs, three copy types at two widths, KOT layout, silent driver printing, raw output, PDF files and retries. |
| Corrections and history | `src/renderer/Bills.tsx`, `src/main/services/corrections.ts` | Bill search, difference preview, edit/void/restore, prior revisions and activity history. |
| Reports and export | `src/renderer/Reports.tsx`, `src/main/services/reports.ts`, `src/main/export.ts` | Dashboard, monthly register, grouped sales and sequence gaps. Excel uses ExcelJS. PDF uses Electron print-to-PDF. |
| Storage and recovery | `src/main/db/index.ts`, `src/main/db/migrations/`, `src/main/services/backup.ts` | better-sqlite3 connection, schema upgrades, foreign keys, WAL, consistent snapshots and guarded restore. |
| Shared UI and models | `src/shared/model.ts`, `dining.ts`, `en.ts`, `src/renderer/ui.tsx`, `style.css` | Shared TypeScript models, Zod validation, India-local times, common controls, English strings and Tailwind/CSS. Some restaurant screens and print templates still contain inline English. |
| Build, distribution and tests | `package.json`, `vite.config.ts`, `scripts/`, `electron-builder.yml`, `packaging/`, `tests/`, `.github/workflows/windows.yml` | Renderer and Electron bundling, native SQLite dependency, portable distribution, versioned archive, Vitest, Playwright and Windows package smoke check. |

### What is stored locally

Packaged registers store the main database at `Sweet Stall Billing/Data/register.sqlite`. Timestamps use ISO strings with India’s `+05:30` offset. Bill totals are integer paise. Independent installations have their own database and number sequences.

| Records | Purpose |
| --- | --- |
| `users`, `settings`, `products` | Account identity and lockout, shop configuration and hashed recovery key, permanent table QR mappings, product master and publication flags. |
| `bills`, `bill_items`, `counters` | Sale header, biller identity snapshot, payment, status, restaurant metadata, immutable-at-sale line values and last issued daily sequence. Bills are indexed by bill date, biller and status. |
| `bill_revisions`, `activity_log` | Previous bill snapshots and append-only action history. |
| `print_jobs` | Saved output snapshot, owner, duplicate flag and next copy awaiting acknowledgement. |
| `dining_tables`, `dining_orders`, `dining_lines`, `kitchen_tickets` | Table and request identity, order lifecycle, ordered portions and kitchen instructions, ticket number, cashier and send time. |

Migrations 001–004 introduce the base register, durable print queue, restaurant references/adjustments and dining records respectively. Migration 005 is the unresolved branch difference described above. In the stage-based implementation, Windows-account-protected sharing credentials live separately in `sharing.bin`. A database backup carries table QR mappings, while those private device credentials stay with the host account.

## Catalog, development and packaging

The proposal asked for Sweets, Snacks, Drinks and Other, plus about 15 seeded stall items. The current setup instead offers **163 vegetarian dishes across 11 restaurant categories**, or the owner can begin with an empty menu. The import skips names already present and preserves their edited prices and availability. Imported prices and the combined 10% GST are samples. HSN starts as `REVIEW`. The owner must enter the appropriate rates and HSN before live billing.

`npm run seed` starts a development-only setup path. An admin chooses PINs for the two sample billers, Meena and Arun, in an empty staff list and catalog. The admin password comes from first-run setup. The seed function itself adds only those two billers. To use this path on a fresh development register, clear the vegetarian-menu checkbox during setup. [Seed function](seed/index.ts) · [Menu import](src/main/services/vegetarian.ts)

The project pins Electron 45.8.2, React 18, TypeScript 5.9, Vite 5, Tailwind 3, better-sqlite3 13.2.0 and electron-builder 26.18.0. The documented developer environment is Windows x64 with Node 22.12+ and npm. These commands describe the intended workflow once the source compiles. [Package scripts](package.json) · [Distribution decisions](docs/DECISIONS.md)

| Command | Purpose |
| --- | --- |
| `npm install` or `npm ci` | Install dependencies. Use `npm ci` to reproduce the lockfile versions. |
| `npm run dev` | Prepare native dependencies, compile the project and launch Electron from local files. |
| `npm run build` | Type-check and bundle the application. This is the step currently blocked by conflict markers. |
| `npm run test` | Rebuild the SQLite dependency for Node and run unit tests with Vitest. |
| `npm run e2e` | Prepare the desktop app and run Playwright Electron workflows on disposable registers. |
| `npm run seed` | Launch the development-only sample staff workflow. |
| `npm run dist` | Bundle the app, create the Windows x64 directory, then produce the portable ZIP and companion setup files. |
| `./packaging/check.ps1` | Exercise an existing distribution in a disposable Windows folder and verify first launch and extraction safeguards. |

## Acceptance record

The original brief has 14 acceptance criteria. The table identifies the executable checks available and any material difference from the proposal. Test filenames below are relative to [the test directory](tests/). A listed test is evidence of coverage. This review ran the source build and the existing package smoke check only.

| # | Original acceptance criterion | Evidence and qualification |
| --- | --- | --- |
| 1 | Setup before billing | `unit/auth.test.ts` and `e2e/register.spec.ts` cover setup and access. Packaged first launch to setup passed in this review. |
| 2 | Biller attribution and five-failure lockout | `unit/billing.test.ts` checks identity from the session. `unit/catalog.test.ts` exercises the fifth failed PIN and reset. |
| 3 | Biller denied admin screens and IPC | `unit/catalog.test.ts` calls protected routes directly. `unit/render.test.ts` checks distinct views and `e2e/register.spec.ts` exercises role enforcement. |
| 4 | Unique daily sequence, including rapid calls | `unit/billing.test.ts` checks repeated calls, first/second numbers and next-day reset. `unit/rules.test.ts` checks rollback on a failed insert. |
| 5 | Inclusive/exclusive GST, paise and round-off | `unit/billing.test.ts` and `unit/rules.test.ts` cover line calculations, odd paise and snapshots. New exclusive sales retain exact paise, a deliberate change from the original rounding requirement. |
| 6 | Three copies in order, with a price-free kitchen copy | `unit/printing.test.ts`, `unit/printer-driver.test.ts` and `e2e/printing.spec.ts` cover ordering, driver parameters and six layouts. Physical paper fit and cutting remain shop checks. |
| 7 | Old bills survive price changes | `unit/billing.test.ts` and `unit/rules.test.ts` compare saved rates/taxes after catalog changes. |
| 8 | Edits show collect/refund and preserve a revision | `unit/corrections.test.ts` exercises editing and revision snapshots. The admin UI uses the service’s signed difference. |
| 9 | Void excluded from sales and restorable | `unit/corrections.test.ts` and `unit/reports.test.ts` cover status, history and totals. |
| 10 | Reprint labelled and logged | `unit/printing.test.ts` checks duplicate copies and audit events. |
| 11 | Monthly reconciliation and gap detection | `unit/reports.test.ts` covers edits, voids, filters and omitted numbers. The incoming per-day PDF layout still needs reconciliation and visual review. |
| 12 | A failed print preserves the saved bill and can be retried | `unit/printing.test.ts` and `e2e/printing.spec.ts` exercise failure, restart and resumption. |
| 13 | Backup and restore round-trip | `unit/backup.test.ts` and `unit/migration.test.ts` cover retained business data, older backups and sequence protection. Restore deliberately clears pending prints and may reserve higher counters. Version-5 interoperability is open. |
| 14 | Offline install on a clean Windows PC | Existing portable package smoke check passed here. A clean Windows PC with no Node.js and internet disconnected remains unverified. The delivered package and launch path differ from the original installer/shortcut requirement. |

## What remains open

- **One integrated release.** Resolve conflicts in startup, migrations, dining services, mobile and checkout screens, and operator guides. Exercise upgrades and restores from both v5 database shapes. Then run the build, unit and end-to-end suites and package checks against the same revision.
- **Dining handoff.** Agree when guest orders first become visible to the kitchen and who can reject, prepare, complete or collect them. Verify the whole path on the shop LAN, including reconnects and a KOT retry. Order-to-bill item entry remains manual.
- **Later feature requests.** The incoming project notes list an Android staff APK, verified store-network/device access, exact-amount UPI payment QR, wired card-terminal integration and image-logo upload. The current phone UI runs in a browser. Guest live status and push notifications are also absent. The incoming receipt change uses a shop-name text watermark.
- **Shop acceptance.** Check clean offline Windows startup, the actual printer and cutter at the selected width, customer/kitchen/audit routing, and backup/restore using a disposable copy of shop data. Reconcile a representative monthly export against the shop’s bills.

For additional context, see the [original brief](AGENTS.md), [recorded implementation decisions](docs/DECISIONS.md), [portable package instructions](packaging/Read%20me.txt), [unit tests](tests/unit/) and [end-to-end tests](tests/e2e/). The [incoming architecture guide](docs/APP_FLOW_AND_ARCHITECTURE.md) documents the cashier-acceptance design.
