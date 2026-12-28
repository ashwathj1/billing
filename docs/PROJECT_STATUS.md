# Project status

Last reviewed: 28 December 2026

This status describes the source code in branch `ff-1`. The current project is an Electron desktop register with local phone ordering features. The source builds, but the full store workflow is not complete and has not been verified on the shop's Windows PC, Wi-Fi or hardware.

## Implemented

- Electron desktop application with React, TypeScript and Vite.
- Local SQLite database, migrations, role-checked desktop IPC, admin and biller sessions.
- Product and user administration, shop settings, integer-paise billing, GST calculations and bill records.
- Existing bill printing, kitchen ticket printing, corrections, reports, backup and restore.
- Admin can publish or hide dishes. Phone menu responses include currently available dishes, and order creation checks availability again in the database.
- Fixed table QR links and local-network phone pages for guests and staff.
- Staff phone orders are marked as staff orders and start accepted.
- Customer phone orders are marked as customer orders and wait in `PENDING` until a cashier accepts them. Pending orders cannot be sent to the kitchen.
- Monthly PDF export now includes day sections with active bill count, collection, GST and sold products/quantities, followed by the existing bill-wise register.
- Customer and audit receipt items print with the item name on its own line and quantity, per-unit price and line amount below it.
- Customer and audit receipts show a faint text watermark derived from the editable shop name.
- The last source build run (`npm run build`) succeeded.

## Not complete or not verified

- No installable Android staff APK has been built. Current staff access is a phone web page served by the desktop register.
- Staff access is not restricted or authenticated by a verified store Wi-Fi identity. The current phone service is bound to a chosen local IPv4 address and uses a temporary staff session token. Network reachability is not proof that a phone is on the authorized store Wi-Fi.
- The accepted-order-to-kitchen flow exists, but order lifecycle management is incomplete: ready/served actions and a reliable status/history view need to be added.
- There is no customer live order status page or push/phone notification. The agreed current approach is for staff to tell and serve the customer at the table.
- UPI QR payment is not implemented. The merchant UPI ID is not yet known; settings and a QR containing the exact bill amount still need to be added.
- Wired card-machine integration is not implemented or tested. It requires the machine model, connection protocol/driver and access to the machine at the shop. Card can currently be selected and recorded as a payment mode.
- The requested watermark is text based. Uploading/selecting an image logo is not implemented.
- Windows installer or portable release build has not been run as part of this status review. The project decision document describes the portable package flow, which differs from the original NSIS installer requirement.
- Unit and end-to-end suites were not run during this review. Build success does not prove acceptance tests pass.
- The month PDF daily summary has not yet been visually checked on a range of real months or against shop records. GST filing should be reconciled with the shop's actual billing data and accountant's requirements.

## Work remaining, in suggested order

1. Complete order lifecycle actions and audit events: accept/reject customer order, send KOT, mark ready and served; show current status clearly in cashier view.
2. Add UPI merchant ID and display name to admin settings. Generate a payment QR for the exact amount due and include a clear paid/unpaid confirmation path.
3. Decide and implement staff APK delivery. Define how the store network authorizes devices; do not treat a private IP address alone as authorization.
4. At the shop, identify the card terminal and test its wired protocol before implementing terminal integration.
5. Add optional image logo configuration and verify watermark placement on 58 mm and 80 mm physical receipts.
6. Run unit and end-to-end suites, fix failures, verify PDF day totals and export, then test printing and backup/restore on the target Windows machine.
7. Produce and verify the agreed Windows distribution package on a clean offline Windows PC.

## Current branch and source state

The work is on branch `ff-1`. There are uncommitted changes in the working tree. Build artifacts and successful TypeScript/Vite compilation are not a substitute for committing, running tests or validating hardware.
