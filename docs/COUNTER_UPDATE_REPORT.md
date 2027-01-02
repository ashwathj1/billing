# Counter and held-bill update

## Changes

- src/main/services/payments.ts and src/main/ipc/index.ts add persistent holding, original-bill reopening, status checks and payment-method changes. Items, table claims and bill numbers remain attached to the saved bill. The activity log records holding time. Cash requires sufficient received amount. An uncertain terminal attempt prevents a replacement charge or cash settlement. Terminal-confirmed success marks paid. Manual reference overrides remain restricted to admin under the existing permission model.
- src/shared/bill.ts permits saving a draft as held before charging.
- src/main/services/reports.ts excludes unpaid held bills from report rows and totals.
- src/renderer/Register.tsx and Payments.tsx add Hold Bill and Held Bills with number, table/parcel, amount, held time, status and expandable saved items. A cashier can continue cash checkout while a previous terminal call is outstanding. The single terminal remains serialised. Print bill now sits beside checkout totals. The screenshot's side action rail and editable KOT field were removed. New bill and own-bill history remain at the bottom.
- src/renderer/style.css makes compact four-column cards on wide desktop screens, three below 1450 pixels and two below 1150 pixels. Layout stacks below 800 pixels. The Electron window retains its existing minimum dimensions.
- src/main/index.ts hides the native title bar. src/renderer/main.tsx provides Close on the signed-out login screen. Register no longer exposes Close/F10. Dialog dismissal remains available.
- src/shared/en.ts describes supplier submission as Send to kitchen. Existing supplier submissions are immediately accepted by the host and visible in the kitchen and cashier inbox. Guest approval remains separate.
- src/mobile/phone.tsx persists an unacknowledged supplier request by supplier ID. Refresh and retry reuse that request ID. This prevents duplicate kitchen delivery after a saved order loses its acknowledgement. Each additional table submission contains only newly selected items.
- src/renderer/Admin.tsx retains upload, replace, preview and remove controls and clarifies that the uploaded image must be authorised. Register removes initial-letter image placeholders and renders uploaded dish photos with dish-name alt text.
- Tests cover the new flows and update selectors for the changed counter controls. One annual-numbering test now explicitly logs out before changing the test clock, avoiding dependence on the current date.

## Verification

Build passed. All 46 unit tests passed across 16 files. All five Electron end-to-end tests passed.

The application was run in disposable Electron registers. Tests exercised a declined UPI bill, Hold Bill, another customer's cash bill, refresh, reopening and cash settlement of the original number. Unit checks verified re-login persistence, one terminal charge attempt, no duplicate bill, report exclusion before payment, and safe refusal to switch methods while terminal status remains unknown. A delayed terminal test verified another cash bill can proceed.

The supplier test committed an order on the PC, deliberately dropped its acknowledgement, refreshed the phone screen and retried. It reached the kitchen once. An additional same-table item was checked for immediate acceptance, kitchen visibility, quantity one and no new record on refresh.

Desktop layout assertions verified four columns at 1800 pixels and two at 1024 pixels, with readable checkout and no horizontal page overflow. The 1024-pixel screenshot was visually reviewed. Close was absent while signed in and visible on the login screen. Existing PDF receipt, restart/retry and role-permission tests passed.

## Photo audit and limitations

A read-only check of the existing local catalog found 163 products and zero uploaded photos. No verified client or licensed dish-photo files were supplied. All 163 dishes remain image-free. The complete dish-name list is in DISH_PHOTOS.md. Accurate photo matching and upload of actual client photos require those assets.

Physical Paytm payments, thermal printer output, phone hardware and real power/router interruptions were unavailable for verification. Tests use simulated terminal outcomes, disposable databases and browser phone screens. The existing installer and packaged application still represent the previous build. This update was built and run from source.

## Operating choices

Cashiers confirm terminal payments through status queries and confirm cash by entering the received amount. Admin retains manual reference overrides. Failed and pending saved payments appear in Held Bills even if the cashier refreshes before explicitly pressing Hold. Holding time falls back to save time when no Hold event was recorded. New sales use their original saved amount and item snapshots when reopened.
