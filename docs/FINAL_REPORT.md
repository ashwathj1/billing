# Release report - 1.7.0

## Built
All eight implementation stages are completed in sequence with stage commits. The existing Electron/React/TypeScript/SQLite app was extended. Merge 14482bd and both v5 schemas are supported; GST is inclusive at the default combined 5%; new numbers use annual sequences. Guest acceptance, supplier accounts, kitchen/service stages and atomic table billing are implemented. The supplier APK, daily pairing, fixed-host configuration, Wi-Fi QR and Windows auto-start are included. Payments use persistent attempts, simulator and a compiled .NET Paytm bridge with the official SDK. Image menus, configurable receipt copies, separate KOT, selected date-range reports, preview/exports, backups and documentation are included.

## Artifacts
- dist/SweetStallBilling-Setup-1.7.0.exe: standalone Windows NSIS installer with desktop shortcut configuration.
- dist/SweetStallBilling-Portable-1.7.0.zip: alternative Setup.exe/Register.zip delivery.
- dist/RestaurantSupplier.apk: development-signed Android 8+ supplier app.
- terminal-helper/bin/TerminalHelper.exe: compiled helper; also included in Windows resources.
- TILLBUILD.MD: complete proposal-to-build mapping, operational flow, modules, database changes and acceptance checklist.

## Verification performed on this Windows host
- TypeScript/Vite/main-process build passed.
- 43 Vitest unit tests passed across 16 files. Coverage includes GST rounding and the 50.00 example, annual numbering/growth, rapid saves, table double-billing prevention, both v5 upgrades AND both backup restore paths, role permissions, payment success/decline/timeout/disconnect/exception recovery, reports and backups.
- Five Electron end-to-end tests passed. After fixing draft submission-ID reset, the restaurant flow was rerun with a second successive sale and passed; both bills have distinct numbers.
- Real Electron PDF receipt files were generated. Thermal layouts were rendered at both widths. Tests simulate printer failure/restart/retry.
- Supplier APK build succeeded. Native phone behavior was not tested on a physical phone.
- .NET helper build succeeded; invalid-configuration contract check returned UNKNOWN. No real terminal transaction was attempted.
- npm run dist succeeded for the Windows installer and portable ZIP.
- npm run package:check passed: missing/bad payload rejection, extraction, file verification, packaged first-run setup/database creation and existing-folder protection. This check exercises portable delivery on the development host. It does not certify standalone installation on a clean PC.

## Assumptions and limits
Simulator remains the default and does not collect funds. Configure Paytm merchant ID/COM only after testing the actual terminal. Daily pairing uses Asia/Kolkata calendar midnight. Final bills retain nearest-rupee rounding. Voids retain table claims. Images are stored in the database. LAN ordering uses trusted private-network HTTP. APK and Windows binaries are unsigned/development-signed pending release identities. Installed data stays in Data beside the executable: use a writable folder and preserve it before updates/uninstall. Report selection/totals/template are tested at the data level; external Excel/PDF viewer compatibility has not been manually checked. The client's replacement report sample has not yet been supplied.

## Hardware acceptance still required
- Paytm terminal: driver, merchant/COM, exact amount, UPI/card approval/decline, disconnect/crash/timeout recovery, same-attempt status, settlement reference and no double charge.
- Thermal printer: physical 58/80 mm output, copies, separate KOT, cutter, paper-out/power interruption and retry.
- Android phones: install, native camera pairing, supplier PIN, midnight expiry, Wi-Fi/table QR, concurrent orders and reconnect retries.
- Clean offline Windows PC without Node.js: standalone installer, shortcut, startup after reboot, LAN restart, billing with sharing off, backups and power-loss recovery.

Software implementation and build-host checks are complete. Production hardware acceptance is not complete. See USER_GUIDE.md, SETUP.md and DECISIONS.md for operation, deployment and recorded choices.
