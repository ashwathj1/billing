# Windows setup - 1.7.0

## Install
Use Windows x64. Run dist/SweetStallBilling-Setup-1.7.0.exe and choose a writable per-user folder. It includes Electron, SQLite and the Paytm helper; Node.js is not required on the shop PC. Use the desktop shortcut. The alternative portable ZIP retains Setup.exe plus Register.zip; extract both together before running Setup. Portable setup refuses to overwrite an existing folder.

The database is Data/register.sqlite beside the application executable. Keep this directory when moving or updating the application. Back up before installing updates, uninstalling or moving folders. Do not place the register in Program Files, cloud-synced storage or a shared network drive. Runtime billing requires no internet. Unsigned Windows builds may display a reputation prompt; verify the source of the package.

## First run
Create the admin password and shop details. Save the recovery key separately. Add cashiers, suppliers, products and tables. Enter inclusive menu prices and combined GST (default 5%). Existing bills preserve their tax snapshots and legacy numbers. Review your own rates and HSN values.

## Printer
Install the manufacturer's Windows driver and print its test page. In Shop settings select the queue and 58 or 80 mm width, matching driver settings. Set customer/shop counts (defaults 1/1) and the separate KOT destination. Test Print uses the displayed settings; save afterwards. With no printer, select Save PDF files and open the receipt folder. Raw ESC/POS requires a compatible printer; use driver printing for non-ASCII text. Retry resumes a saved job; check output after power interruption.

## Phone ordering
Reserve a fixed private IPv4 address for the PC on the router. Choose it under Dining room and start sharing. Permit TCP 47820 on the venue's private network. Keep the PC awake and the app open. Billing still works when sharing is stopped. Windows login auto-start defaults on after shop setup; configure sharing once so it resumes on the saved address.

Enter Wi-Fi SSID/password in settings. Save the combined table/Wi-Fi QR image and print it for each table. Guest QR links remain fixed while IP and table stay the same. Suppliers use the daily pairing QR plus individual PIN; sessions expire at India-local midnight. Install dist/RestaurantSupplier.apk on Android 8+. This build is development-signed. The kitchen uses its private browser link. LAN HTTP is intended for a managed shop network; do not expose its port to the internet.

## Paytm terminal
Simulator is the default and never collects money. Select Paytm only after connecting the supported terminal, installing its USB serial driver and entering merchant ID/COM port. The .NET Framework helper uses the official Paytm wired ECR SDK included under terminal-helper/vendor. No merchant credentials are embedded. Perform the hardware checklist in TILLBUILD.MD before production. Resolve uncertain attempts using Check status; do not repeat the sale manually.

## Backups and restore
Choose a second-drive backup folder, save, and use Backup now. Automatic snapshots run daily; 30 matching snapshots are retained. Restore checks SQLite integrity/schema and creates Before-restore safety data. Pending terminal payments block restore. Old print jobs are cleared, credentials come from the backup and already-issued number counters stay reserved. Log in and reconcile totals after restoring. Restore replaces the working dataset, so retain the safety file.

## Build and verification
Use Windows x64, Node/npm and installed build dependencies. npm ci installs locked packages. npm run build compiles; npm test runs unit tests; npm run e2e rebuilds SQLite for Electron and exercises temporary registers. npm run dist builds the .NET helper, Windows installer and portable ZIP. npm run package:check tests portable extraction and packaged startup on this host. npm run apk needs Android Studio JBR, Android SDK 36 and build tools; it builds the supplier APK. No test proves compatibility with a physical device or a clean offline PC unless explicitly recorded.

The PDF report template is src/print/templates/report.ts. Replace that file when the client supplies a sample and rebuild.
