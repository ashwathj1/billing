# Restaurant billing: proposal, implementation and complete flow

Build record: 31 December 2026. Version 1.7.0. Latest restaurant requirements override the original AGENTS.md where they conflict. This file replaces the old merge-in-progress report.

## What was proposed and built

| Stage | Requested | Implementation |
|---|---|---|
| 1 | Resolve merge 14482bd and both migration 005 schemas | Merge committed; migration 006 inspects actual columns and preserves order progress from either layout. |
| 2 | Inclusive GST and annual numbering | Main-process integer-paise GST, default combined 5%, odd tax paisa to CGST, immutable line snapshots, annual YY plus minimum four-digit sequence, no daily reset, legacy SS numbers retained. |
| 3 | Complete order lifecycle and table billing | Guests pending, cashier accepts/rejects, suppliers accepted, kitchen preparing/ready, service served, all accepted unbilled table orders claimed atomically by one bill. Availability and duplicate request checks run on host. |
| 4 | Supplier APK, daily pairing, startup | Separate supplier PIN accounts, daily India-time pairing/session expiry, Capacitor Android scanner wrapper, configured host IP, Windows login startup, combined table/Wi-Fi QR image. |
| 5 | Terminal payment and recovery | PaymentTerminal interface, persistent simulator, actual official Paytm DLLs and .NET helper, saved total sent by USB serial ECR, persisted attempt IDs, status-before-retry, admin reference override and audit flag. Physical authorization remains unverified. |
| 6 | Image menu and minimal checkout | Category rail, custom categories, photos/placeholder, +/- quantities, search/code keyboard flow, location/service/table/cashier/date header without person count. |
| 7 | Printing and reports | Default customer/shop copies with configurable counts, separate KOT, persistent copy plans, 58/80 mm, day-grouped selected-range reports, sort/filter/detail, preview/PDF/Excel, replaceable report template. |
| 8 | Packaging, backups and guides | Windows installer and portable packaging, helper resources, APK artifact, daily/manual backups, guarded restore, setup/user guides and release checks. Final verification record below is authoritative. |

## Runtime architecture

Windows Electron owns SQLite (better-sqlite3), money calculations, authentication, permissions, print jobs, terminal processes, backups and optional phone HTTP service. React renders the desktop UI through a typed preload contextBridge. Renderer has no database access; context isolation is enabled and Node integration is disabled. The phone UI submits requests to the host and receives host-computed prices/totals. Phone sharing is optional: the counter works with sharing off and no internet.

SQLite uses WAL and full synchronous writes. Bill creation, numbering, line insertion and table-order claims share a transaction. Each bill stores cashier ID/name, line names/rates/tax/HSN/quantities and totals. Edits store revisions; voids retain the number and rows. Activity history is append-only. Money is integer paise, with integer-scaled tax/quantity arithmetic. Final bill rounding retains the original nearest-rupee rule. A single 50.00 item at 5% gives taxable 47.62, CGST 1.19, SGST 1.19 and total 50.00.

## Complete operational flow

1. Install on a writable Windows folder. First run forces shop/admin setup and displays a one-time recovery key. Admin creates cashiers, suppliers, products, rates, photos, availability, tables and settings.
2. Cashier signs in using name/PIN. Their identity is stamped on every bill. Five failed attempts lock the account for five minutes. Idle sessions lock; Switch Biller changes operator.
3. For counter billing, choose service/location/table, select dishes, enter quantities and review the host quote. For table billing, load the inbox/table so accepted unbilled orders become one cart. Stale order sets or changed quantities are rejected at save.
4. Optional guests scan a fixed table QR and submit without paying. Host validates table/products/availability and request ID. Cashier accepts or rejects. Supplier scans today's pairing QR, signs in individually and submits accepted orders.
5. Accepted orders reach kitchen. Internal New stage displays the accepted work, then Preparing, Ready and Served. Rejected/pending requests cannot become kitchen tickets. KOT prints separately and has no prices.
6. Cashier chooses cash and types amount received, or chooses UPI/Card. Save allocates the bill number, snapshots lines and claims table orders. Cash must cover the total. Terminal payments persist a bill and attempt before contacting the device; only confirmed success marks paid.
7. On timeout/disconnect/process exception, keep the bill pending and query the SAME attempt ID. Retry can create another charge only after confirmed decline/not-found. Admin manual confirmation requires a reference and creates an audit/report flag. Simulator is clearly labelled and does not collect funds.
8. After payment, queue customer/shop copies. A failure leaves the bill saved. Retry resumes the first unacknowledged copy using the saved count/width plan. Reprint is marked duplicate and logged. A power interruption can lose printer acknowledgement; inspect paper output before retrying.
9. Admin reviews reports using today, N days, month or custom dates, staff/payment/status filters, sorting and item detail. Day groups and total sales use the selected list; voided/unpaid bills stay visible but are excluded from sales. Manual overrides are marked. Preview and exports share report data.
10. Closing: resolve uncertain payments, review totals, back up and check the backup file. Restore validates a trusted snapshot, creates a safety copy, retains maximum issued counters and clears obsolete print jobs. It signs the user out. Later sales are absent from the restored snapshot and must be reconciled with the safety copy.

## Roles

Admin manages staff, supplier accounts, menu/prices/GST/availability/photos, tables, settings, reports, corrections, backups and manual payment confirmation. Cashier creates bills, accepts/rejects guest requests, loads tables, handles payment/printing and sees own current-day bills. Supplier has an individual phone PIN/session for table ordering/service. Kitchen uses a private access link for preparation. Main-process IPC enforces desktop roles; phone authorization is checked by the host.

## Module map

| Area | Files | Responsibility |
|---|---|---|
| Startup | src/main/index.ts | Electron window, data path, startup, service initialization, timers |
| Database | src/main/db/index.ts and migrations/001..012 | schema, upgrades, settings, audit writes |
| IPC | src/main/ipc/index.ts; src/preload | typed commands and role checks |
| Login | services/auth.ts, session.ts, suppliers.ts | password/PIN hashes, lockout, recovery, sessions |
| Catalog | services/catalog.ts, vegetarian.ts; renderer/Admin.tsx | menu, prices, photos, staff/settings |
| Bill engine | services/billing.ts, gst.ts; shared/bill.ts, money.ts | integer quotes, save, snapshots and numbering |
| Orders | services/dining.ts, phones.ts; renderer/Dining.tsx; src/phone | guest/supplier submission, board, acceptance, table settlement |
| Android | supplier-app | Capacitor wrapper, native QR scanner, build script |
| Payments | services/payments.ts, terminal.ts; renderer/Payments.tsx | attempts, simulator, recovery and override |
| Paytm bridge | terminal-helper/Program.cs, vendor, build.ps1 | hidden .NET process, JSON contract and wired ECR SDK |
| Checkout | renderer/Register.tsx | category/image menu and bill screen |
| Printing | services/printing.ts; main/printer.ts; print/templates | durable jobs, driver/raw/PDF output, receipt layouts |
| Corrections | services/corrections.ts; renderer/Bills.tsx | revisions, void/restore/reprint, history |
| Reports | services/reports.ts; main/export.ts; renderer/Reports.tsx | selected data, reconciliation, Excel/PDF |
| PDF layout | src/print/templates/report.ts | one replaceable report template for client sample |
| Backups | services/backup.ts | consistent snapshots, rotation and guarded restore |
| Delivery | electron-builder.yml; scripts/package.mjs; packaging | installer, portable packaging and Windows checks |

## Database additions

Core users/products/bills/bill_items/bill_revisions/activity_log/settings/counters remain. Dining adds tables, orders, lines and kitchen tickets. Orders include source, acceptance status, preparation stage, supplier ID and bill claim. Suppliers have separate hashed PINs and lockout fields. Bills add payment state/reference/manual override/request ID. payment_attempts persist terminal configuration and attempt outcome; terminal_simulator supports deterministic recovery tests. print_jobs snapshots the bill plus copy plan and progress. Product photo data lives in SQLite and is included in backups.

Migration 006 unifies the conflicting v5 layouts; 007 updates the marked 10% samples to 5%; 008 adds order billing claims; 009 adds suppliers; 010 adds payment persistence; 011 adds photos; 012 adds print plans. Historical unfinished jobs retain the legacy three-copy plan, while new jobs default to customer/shop only.

## Decisions and operational limits

- Keep the existing application and extend its modules. No rewrite.
- Default simulator until merchant ID/COM and a supported physical terminal are configured. Paytm SDK was obtained from the official Paytm_EDC repository; see terminal-helper/README.md.
- Calendar midnight in Asia/Kolkata is the business-day boundary. Fixed IP is configured using the router reservation and the app's private IPv4 selector.
- Supplier APK is development-signed. Windows binaries are unsigned. Release signing identities are not supplied.
- LAN service uses HTTP on port 47820 and requires a trusted venue network. PC must stay awake and app open. No internet dependency for billing or LAN orders.
- Restore reserves numbers but intentionally replaces sales with the selected snapshot. Keep the generated safety copy.
- A void does not unclaim table orders. This avoids accidental duplicate sale/payment.
- Legacy exclusive tax snapshots remain readable; new menu prices are inclusive. Existing discount/service-charge features remain configurable from the original app.
- Physical payment refunds are not performed by bill corrections; collect/refund differences are displayed for operator reconciliation.

## Verification record

Final verification: build passed, 43 unit tests passed, five Electron end-to-end tests passed at Stage 7. Windows package check passed; full results are recorded in docs/FINAL_REPORT.md. Tests cover inclusive/rounding arithmetic, annual uniqueness/growth, table double-billing, both v5 upgrades, role boundaries, payment success/decline/timeout/disconnect/exception recovery, reports, printing restart/retry, backups and migration. APK and helper build results are recorded separately. A build-host package check is not a clean offline-PC certification.

## Hardware acceptance checklist (not yet performed)

- Paytm: correct USB driver/COM/merchant, exact saved amount, UPI and card approvals/declines, cancel, unplug, timeout, app/helper crash and status recovery without a second charge; compare terminal settlement reference.
- Printer: physical 58/80 mm layout, customer/shop count, separate KOT, cutting, paper-out, power loss, retry and duplicate reprint.
- Phones: install APK, camera scan and PIN login, daily expiry, multiple supplier accounts, guest Wi-Fi/table QR, simultaneous orders, availability changes, reconnect/retry, kitchen/service transitions.
- Clean Windows PC: no Node.js, internet disconnected, install and desktop shortcut, first setup, reboot auto-start, LAN service restoration, billing with phones off, backup/restore and power-loss recovery.

See docs/USER_GUIDE.md for daily operation, docs/SETUP.md for deployment, docs/DECISIONS.md for recorded choices, and docs/FINAL_REPORT.md for final run results.

## January counter update

Hold Bill, persistent Held Bills, status-checked payment changes, compact four-column menus, signed-out-only Close and supplier acknowledgement recovery are implemented. See docs/COUNTER_UPDATE_REPORT.md for changed files, verification and limitations, and docs/DISH_PHOTOS.md for all 163 dishes awaiting authorised photos.
