# Implementation decisions

## Fixed prices and receipt output

Enter a base price in Products and use the **combined** GST percentage. The sample menu uses 10% for the requested 5% CGST and 5% SGST split. Leave **Prices include GST** unchecked. A 100.00 base adds 5.00 CGST and 5.00 SGST for 110.00 due. New exclusive bills retain paise. Confirm rates, HSN and registration details before live use.

Without a connected printer, choose **Save PDF files** under **Admin > Shop settings > Receipt printer**. Choose 58 mm and press **Test Print**, then **Open receipt folder**. Save changes. Each sale generates customer, kitchen and audit copies. A separate kitchen printer receives its copy if configured. Saving a PDF does not send paper to a printer.

For thermal output, install the printer driver and print a Windows test page. Refresh the printer list, select the physical queue, test it and save changes. Retry pending paper jobs only after selecting that queue. An existing bill retains its saved tax amounts.

## Portable distribution

- The later request for an extract-and-run ZIP supersedes the installed desktop shortcut and installer output in AGENTS.md. Electron Builder packages the Windows x64 directory. A small NSIS setup checks the companion ZIP against a built-in SHA-256 digest, extracts to a staging folder and moves it into place. The app lives beside Setup. There is no system-wide registration, elevated setup or uninstaller.
- The packaged app stores the register in its own Data subfolder. Existing app directories are never merged or replaced. Use backup and restore to migrate sales.
- Each distributed copy opens offline on any supported Windows PC. A new register starts at shop setup and an existing register opens at staff sign-in.

## Register behavior

- One local register uses one Electron window and one main-process session. Only billers issue sales. The admin handles corrections. Optional biller voids stay disabled. Printed audit IDs are stable account numbers, never personal PINs.
- Electron is pinned to the tested desktop version. Keep the generated lockfile with a release. The development command rebuilds into local files and opens Electron without a server. The SQLite driver is pinned to better-sqlite3 13.2.0: its N-API binding replaces the v12 V8 binding that failed to compile against Electron 45.8.2.
- Currency uses integer paise. Rates and quantities are decimal strings, scaled for integer arithmetic. Quantities support three decimal places and tax rates two. Round the line amount and tax half up to paise. CGST receives any odd paise. Round the final total half up to the nearest rupee. A blank received amount means exact payment. Zero-total bills are rejected.
- Saved items retain their original price, rate, unit and GST mode during corrections. New products use current rates under the bill's original tax mode. Saving an edit assumes the displayed difference was settled. The revision preserves the previous received amount. A restore returns the status to ACTIVE and retains revision history.
- Monthly filters affect the screen totals. Gap checks and exports cover the whole month. Sales count only non-voided rows. Products rank by line sales before bill-level rounding. Spreadsheet rupee amounts use exact decimal text.
- Each copy is a separate print job. The Windows driver controls cutting for HTML jobs. Raw ESC/POS is an explicit fallback to avoid double printing after uncertain driver errors. A spooler acknowledgement cannot confirm physical output. Retry state is stored in SQLite and survives restart. Reprints require admin access.
- Backups use SQLite VACUUM INTO for a consistent snapshot, including committed WAL changes. Restore validates and stages a replacement, saves the prior register and carries forward higher daily counters to avoid reusing issued numbers. Restoring an older file may therefore leave sequence gaps.
- Sample setup requires an empty development catalog. Run `npm run seed`, complete setup if necessary, sign in as admin and choose both sample PINs. No default credentials are embedded. Clear the vegetarian menu option for this development workflow.
- The optional manual Windows build workflow supplies a native build and test path for contributors on other platforms. Playwright uses a disposable user data directory and fake printer only in unpackaged test runs.

## December 2026 usability and printing update

- The single desktop app now has a compact register, grouped admin navigation, and separate settings sections for shop details, printing, billing and backups. The minimum desktop window keeps checkout visible.
- New shops default to 58 mm for the requested small thermal printer. Existing shop settings are not overwritten.
- Select a thermal printer or use the built-in PDF destination. Test Print uses the current form settings.
- Schema v2 adds durable print jobs. Bill creation and its print job commit together. Each acknowledged copy advances the job; failed jobs are retained independently and can be retried after restart by their owner or an admin. A crash between physical printing and acknowledgement can still cause a duplicate on retry. Restoring a backup deliberately clears old print jobs; admin reprint remains available.
- Version 1 databases migrate in place and version 1 backups are upgraded in a staging copy before restore. Back up before changing versions.
- The build pins Electron 45.8.2 and electron-builder 26.18.0 alongside the lockfile. It can use electron-builder's cached NSIS compiler without an administrator install. It writes Setup.exe and Register.zip into the source root, in addition to the distribution ZIP. For this delivery both files are copied to W:\billing-software as requested.
- Receipt rendering is checked with Electron printToPDF at both paper widths; real paper output and cutting require the shop's physical printer.

## Receipt layout

The customer receipt follows the supplied thermal bill photo. It centers the shop heading and contact details, shows the payment type, bill number, date, time and biller, then lists items under ITEM, QTY, PRICE and AMOUNT. Long names wrap above the numbers. The final total appears in bold between dashed lines. The GST breakdown, payment and change reflect the saved sale. The kitchen slip omits prices. See Receipt-58mm.pdf in the delivery folder for an example with sample data.

## New Sri Balaji Bhavan sales entry

New shops start with editable Mangadu contact details. For an existing shop, Admin can fill the restaurant details in Shop settings and save after checking the phone number and entering the correct GSTIN. Existing records stay in place. Review the editable vegetarian menu in Products.

Choose Restaurant or Parcel and enter location, table, steward, number of persons and optional kitchen order ticket (KOT). Enter a code such as G0004 and press Enter, type the quantity, then press Enter for the next item. F7 removes the selected row. F5 starts a new sale. F3, F9 and F12 each save and print the current sale. F6 and F8 open today's bills for search. F10 signs out. Admin can also search by the new G reference. The original SS identifier remains on audit records. G numbers start from this register's issued count, without importing the old machine's history.

Discounts and service charges default to zero. Admin can set percentages under Billing preferences. A diamond marks products excluded from discount. The service charge applies after discounts. The default line amounts reflect adjustments before GST. The restaurant receipts retain tax and settlement details. A physical printer is required to verify paper feed and cutting.

## Hotel POS phase 1

- Setup offers 163 vegetarian dishes. Re-importing preserves existing products and availability.
- Keep the existing desktop identity, data location and packaging. Use the register as one local host, with a browser-based phone client. No cloud account, mobile package or separately installed server is required. Admin starts sharing explicitly for each session. HTTP is limited to a selected private IPv4 address or loopback. Use trusted networks only.
- The guest QR accepts orders for one active table. Staff use a separate, revocable shared session QR and enter their display name. The phone client has no desktop login or IPC access. Use POST for submissions, Server-Sent Events for phone refreshes and IPC for incoming orders. See [the protocol and schema](HOTEL_POS.md).
- Cashier is the existing biller role with two extra operations, viewing the kitchen inbox and sending a KOT. A KOT keeps its original cashier reference. Deactivate accounts with ticket history. Phone orders use whole portions, one ticket per submission, with a separate optional kitchen printer. Paid checkout stays independent in this setup phase.

Each table has a permanent QR stored with the register backup. Guests can browse and order for dine-in or takeaway. Staff choose an active table number in the private waiter page. The cashier receives the assigned table and controls KOT printing.

## Unified dining upgrade
Schema 6 inspects the actual version-5 columns and adds the missing fields from either branch. Existing stage-only orders retain their preparation progress and acceptance is inferred for historical orders. New guest submissions are pending and their source is derived on the host. Incoming report and receipt changes are retained. Deployment HTML/PDF use the existing local edition pending the final guide update.

## Annual numbering and inclusive GST
New sales always extract GST from the menu price. The default sample rate is 5 percent. Migration 7 updates only 10-percent products still marked HSN REVIEW and enables inclusive shop pricing. Saved bill snapshots retain their original tax mode. Annual counters use a four-digit year key alongside legacy daily counter keys, so backup counter protection applies to both. Numbers use the last two year digits followed by a minimum four-digit sequence, growing beyond 9999. Inclusive final rounding retains the existing nearest-rupee rule.

## Table settlement
Guest acceptance and rejection are cashier actions. Pending and rejected requests cannot enter the kitchen board or print KOTs. Preparation stages are audited. Table checkout loads every accepted unbilled order and requires the same order IDs and quantities when saving. A changed table must be reloaded. Claims and bill insertion share one transaction. Voiding a bill keeps the orders claimed, preventing accidental duplicate payment.

## Supplier access and Windows startup
Suppliers have separate named PIN accounts administered under Dining room. The daily pairing QR grants access to login, and each authenticated session expires at India-local midnight or host restart. Deactivation takes effect on the next request. The configured host address and network are reused after restart. Windows auto-start defaults on for packaged builds and can be disabled in settings. Shop Wi-Fi credentials generate a join QR alongside the table QR. The Android wrapper uses Capacitor 8 and a native QR scanner, then loads the existing phone interface from the selected private host. The APK uses a development signing key until the owner supplies a release signing identity.

The native barcode dependency requires Android 8 (API 26) or newer. The supplier browser end-to-end test passed, including individual login, table ordering, cashier guest acceptance and kitchen/service actions. Capacitor references are https://capacitorjs.com/docs/v8/android and https://capacitorjs.com/docs/v8/getting-started/environment-setup .

## Terminal payments
Bills and attempt IDs are committed before contacting a terminal. Unpaid bills keep their issued number and stay outside sales totals. Print jobs are created only after confirmed success. Recovery and retries query the saved attempt ID first. An uncertain result prevents another charge. A confirmed decline or not-found permits a fresh attempt. Simulator is the configurable default with success, decline, timeout-after-approval and disconnected cases. Manual confirmation is admin-only, requires a reference and is logged. Outstanding payments remain visible after restart. The downloaded Paytm DLL and dependencies are from its official Paytm_EDC repository. Actual USB authorization and bank settlement remain hardware checks.

## Menu screen and photos
The cashier screen now has a left category rail and dish tiles alongside checkout. Tiffin, Breakfast and Lunch are defaults, and the admin can enter category names directly. Legacy category rows stay accessible. Admin uploads PNG, JPEG or WebP images up to 2 MB, stored in SQLite so backups include them. Missing photos show an initial placeholder. The header keeps location, service type, table, cashier and date and removes person count from the screen and receipt.

## Printing and selected reports
New checkouts print one customer and one shop copy by default; counts are configurable. KOT is separate. Migration 12 preserves the old three-copy plan for pre-existing unfinished jobs. New jobs snapshot paper width and copy sequence. Reports group by day and share selected dates, filters, sorting and optional item details with preview/PDF/Excel. Manual confirmations are marked. The replaceable PDF HTML template is src/print/templates/report.ts.

## Final release and restore
Version 1.7.0 adds a standalone per-user NSIS installer with desktop shortcut, retaining portable delivery. The database remains beside the executable in Data; use a writable installation directory and preserve/back up Data before updates or uninstall. Paytm helper is built as part of dist. Restore compares the unified dining column structure rather than historical column order; all other schema SQL is still checked. Pending payments prevent restore. Cash checkout requires entering the received amount in the cashier screen. Physical devices and a clean offline PC remain acceptance checks outside this build host.

## Held bills and kitchen orders

Cashiers can hold a draft before payment or release the checkout while a terminal attempt is outstanding. SQLite retains the original bill number, line snapshots and table claims. The hold timestamp is recorded in the activity log. Unpaid bills stay out of sales report lists and totals. Reopening a held bill can query the saved terminal attempt. Collection with another method requires a definitive decline, an attempt the provider reports as absent, or a bill for which no charge was sent. An unknown result leaves the bill pending. Cash settlement requires sufficient cash received. Manual reference overrides remain admin-only.

Suppliers submit accepted tickets directly to the kitchen board. An additional submission contains only the newly selected lines. The phone retains an unacknowledged supplier submission by supplier ID so a retry after a refresh uses the same request ID. See DISH_PHOTOS.md for the names awaiting authorised photos.
