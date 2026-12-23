# Hotel restaurant POS

Phase 1 adds local phone ordering, a live cashier inbox, kitchen tickets and a read-only QR menu to the existing Windows register. The menu starts empty. See the [architecture and schema](docs/HOTEL_POS.md), [setup](docs/SETUP.md#connect-the-dining-room) and [staff guide](docs/USER_GUIDE.md#dining-room-service).

Run `npm install` and `npm run dev` for this source version. Existing packaged releases predate these changes.

## Open or install

**Double-click `Setup.exe` in the main folder. Keep `Register.zip` beside it.** Setup extracts a `Sweet Stall Billing` folder alongside itself. Open `Sweet Stall Billing/Sweet Stall Billing.exe` for later launches. Setup leaves an existing application folder untouched.

For this workspace, the ready-to-run setup files are in **`W:\billing-software`**. A build also places `Setup.exe` and `Register.zip` in this source folder and creates `dist/SweetStallBilling-Portable-1.3.0.zip` for distribution.

The packaged release uses offline activation. Give the software owner the generated `activation-request.txt`; put the returned `SweetStall.lic` beside the application and choose **Check license**. Complete shop setup and keep the recovery key safe. The source/development app does not require activation.

## Small thermal printer (58 mm)

1. Connect the printer and install its Windows driver. Confirm that a Windows test page prints.
2. Sign in as Admin and open **Shop settings → Receipt printer**.
3. Choose the actual thermal printer by name and select **58** for the small roll. New shops default to 58 mm; 80 mm is also supported. Existing settings are preserved.
4. Press **Test Print**. This tests the settings currently shown, even before saving. Then click **Save changes**.
5. Sign in as a biller, add items, enter quantity/weight and payment, then press **Generate Bill** (F9).

Each sale is saved before printing customer, kitchen and audit copies. The kitchen copy has no prices. If printing fails, use **Retry print** or **Bills waiting to print**. Pending jobs survive a restart and resume after the last confirmed copy. Admins can retry pending jobs from **Bills**. Check the Windows queue before retrying after a timeout or power failure, since a printer may have received a job without confirming it.

Use a physical receipt printer. PDF, XPS, OneNote and Fax queues cannot silently print paper receipts. Cutting depends on the driver/printer; ESC/POS is an optional fallback for compatible printers and ASCII text.

## Daily use

- **Biller:** search by code or name above the sales grid. Payment and change appear below the items. F2 starts a new bill, F9 saves and prints, and Esc clears an unsaved bill after confirmation.
- **Admin:** manage Products and Billers; search/correct/reprint Bills; view Dashboard and Monthly audit; export Excel/PDF; configure backups in Shop settings.
- **Backups:** choose and save a backup folder, then use Backup now. Automatic daily backups retain the latest 30 files. Restore from backup keeps a safety copy and does not reuse issued bill numbers.

## Develop and verify

Windows x64, Node.js 22.12 or newer and npm are required to build from source.

```sh
npm ci
npm run test
npm run e2e
npm run dev
npm run dist
```

The dependency lockfile pins the tested versions. Electron 45.8.2 uses better-sqlite3 13.2.0. The packaging script uses installed NSIS when available or downloads the build tool's compiler into its local cache. `npm run dist` creates the protected distribution and the two setup files in this source folder.

If your terminal has `ELECTRON_RUN_AS_NODE=1`, remove that variable before launching Electron. The development app stores data separately from packaged installations.

### Verification for 1.3.0

- Unit tests cover billing/GST, role checks, backups, migrations, printing errors and durable retries.
- Electron end-to-end tests cover setup, staff/products, checkout, restart persistence and retrying a failed print after restart.
- Actual Electron PDF rendering checks all three receipt types at both 58 mm and 80 mm. Screenshots also check the billing UI at 1024 × 730.
- These checks do **not** certify physical thermal-printer output or paper cutting. Verify Test Print and a three-copy sale on your shop printer before live billing.

See [User guide](docs/USER_GUIDE.md), [Setup and activation](docs/SETUP.md), and [Implementation decisions](docs/DECISIONS.md).

## Receipt layout

The customer receipt follows the supplied thermal bill photo. It centers the shop heading and contact details, shows the payment type, bill number, date, time and biller, then lists items under ITEM, QTY, PRICE and AMOUNT. Long names wrap above the numbers. The final total appears in bold between dashed lines. The GST breakdown, payment and change reflect the saved sale. The kitchen slip omits prices. See Receipt-58mm.pdf in the delivery folder for an example with sample data.

## Add a biller

Sign in as Admin and open **Billers → Add biller**. Enter a unique name and a PIN of **4 to 6 digits**. Leading zeros count. Leave **Active** checked and choose **Save changes**. Sign out, choose the biller and enter the PIN. To change a PIN, choose **Edit** beside the biller. Leave the new PIN field blank to keep the existing PIN.

## New Sri Balaji Bhavan sales entry

New shops start with editable Mangadu contact details. For an existing shop, Admin can fill the restaurant details in Shop settings and save after checking the phone number and entering the correct GSTIN. Existing records stay in place. The product list starts empty. Enter your own codes, items and prices in Products.

Choose Restaurant or Parcel and enter location, table, steward, number of persons and optional kitchen order ticket (KOT). Enter a code such as G0004 and press Enter, type the quantity, then press Enter for the next item. F7 removes the selected row. F5 starts a new sale. F3, F9 and F12 each save and print the current sale. F6 and F8 open today's bills for search. F10 signs out. Admin can also search by the new G reference. The original SS identifier remains on audit records. G numbers start from this register's issued count, without importing the old machine's history.

Discounts and service charges default to zero. Admin can set percentages under Billing preferences. A diamond marks products excluded from discount. The service charge applies after discounts. Line amounts include these adjustments and GST. The restaurant receipts retain tax and settlement details. A physical printer is required to verify paper feed and cutting.
