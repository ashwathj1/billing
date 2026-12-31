# Restaurant billing user guide - 1.7.0

## Opening and closing
Windows is the host. Billing works offline with phone sharing stopped. Complete first-run shop details and admin password, store the recovery key separately, then add cashier and supplier accounts. Switch Biller when handing over the till. Five wrong attempts lock an account for five minutes; idle cashier sessions lock automatically.

## Admin
Manage cashiers under Billers and suppliers under Dining room. Set each PIN privately. Add dishes with a code, category (including your own names), unit, inclusive price, combined GST percentage, HSN, availability and optional PNG/JPEG/WebP photo up to 2 MB. Missing photos have a placeholder. GST defaults to 5% combined: 2.5% CGST and 2.5% SGST. A 50.00 item has taxable 47.62 and tax 1.19 each. Changes affect new bills; saved bill lines retain snapshots.

Configure shop, receipt printer, 58/80 mm width, customer and shop copy counts, separate KOT printer, backup folder, Windows startup and terminal settings. Use Test Print before trading. PDF receipt output saves files instead of paper. Customer and shop copies default to one each; KOT is separate.

## Cashier
Choose dine-in (Restaurant) or Parcel, location and table. Search by code/name or choose a category and tap image tiles. Use +/- or quantity fields; weight units accept decimals. F2 starts a bill, F9 saves/prints, Esc cancels and Delete removes the selected row. Confirm discarding unsaved work.

Guest orders appear pending in the inbox. Accept or reject them. Load a table to combine all accepted unbilled orders. If the table changes, reload before saving; the host rejects stale or repeated settlement. Supplier orders are accepted immediately.

For cash, enter the amount received and check change. Short payment is rejected. For UPI/Card, the saved total is sent to the configured terminal; do not type an amount on the device. The default SIMULATOR is for testing and does not collect money. Configure Paytm with merchant ID and COM port before live use.

A pending payment is not a sale in totals. Use Check status after interruption. Retry first queries the same attempt ID and permits another charge only after confirmed decline/not-found. An admin may confirm manually with a reference; this is logged and marked in reports. Do not create another bill for an uncertain charge.

A saved bill gets its annual number (for example 270001). Numbering continues through the year, grows past 9999 and starts a new series each year. Legacy SS numbers remain unchanged. Printer errors do not undo a sale. Retry print resumes the saved copy plan; inspect physical output after power failure to avoid an extra paper copy.

## Suppliers, guests and kitchen
Connect phones to the shop Wi-Fi. Admin starts sharing on the fixed private host IP and displays the daily supplier pairing QR. Install RestaurantSupplier.apk on Android 8 or later, scan pairing, then sign in with your own name/PIN. Pairing and sessions expire at India-local midnight; restart also requires supplier sign-in. The APK is development-signed pending the shop's release signing identity.

Print/save a fixed QR for each table with the adjacent Wi-Fi join QR. Guests browse available dishes and submit without payment. Kitchen staff use the private kitchen screen to move accepted orders through Preparing and Ready. Service staff mark Served. Billing claims the orders so they cannot be billed twice.

## Corrections and reports
Admin can edit with a reason (previous revision retained and collect/refund difference shown), void with a reason, restore or reprint with DUPLICATE COPY. Bills and activity logs are never deleted. A voided bill keeps its linked table orders claimed.

Reports offer today, last N days, month/selected date and custom range. Filter staff/payment/status, sort by number/amount/cashier and optionally show item details. Rows group by day. Sales exclude voided and unpaid bills. CGST, SGST, cash/UPI/card, dine-in/parcel and per-cashier totals are shown. Preview, PDF and Excel use the selected data. Manual confirmations are identified. Sequence gaps include reserved numbers after restoration.

## Backup and recovery
Choose a backup folder on another drive. Automatic daily and manual snapshots retain the newest 30 matching files. Use Backup now after closing sales. Restore checks integrity, creates a safety copy and logs you out; resolve pending terminal payments first. Later sales are absent after restoration, while already issued number counters remain reserved. Restore clears old print jobs. Keep the safety copy for reconciliation. Use the setup recovery key for forgotten admin password; admin resets staff PINs.
