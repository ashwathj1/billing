# Hotel restaurant POS

## Fixed prices and receipt output

Enter a base price in Products and use the **combined** GST percentage. The sample menu uses 10% for the requested 5% CGST and 5% SGST split. Leave **Prices include GST** unchecked. A 100.00 base adds 5.00 CGST and 5.00 SGST for 110.00 due. New exclusive bills retain paise. Confirm rates, HSN and registration details before live use.

Without a connected printer, choose **Save PDF files** under **Admin > Shop settings > Receipt printer**. Choose 58 mm and press **Test Print**, then **Open receipt folder**. Save changes. Each sale generates customer, kitchen and audit copies. A separate kitchen printer receives its copy if configured. Saving a PDF does not send paper to a printer.

For thermal output, install the printer driver and print a Windows test page. Refresh the printer list, select the physical queue, test it and save changes. Retry pending paper jobs only after selecting that queue. An existing bill retains its saved tax amounts.

## Vegetarian menu and local ordering

1. On new installations, leave **Include vegetarian menu** selected. On existing registers, choose **Products** then **Add vegetarian menu** to add missing items. Review the 163 dishes across 11 categories. Prices are examples in rupees. The default combined GST is 10% and HSN is marked REVIEW. Confirm prices, tax settings and availability before taking orders.
2. In **Dining room**, add your table numbers, select the PC's private network address and choose **Start sharing**. Keep the PC awake and use a trusted local network. Traffic uses HTTP. Keep staff links private and never forward port 47820 to the internet.
3. Under **Guest menu**, select each table, choose **Save table QR** and place the sign at the matching table. Anyone with that link on the network can send an order to that table. Guests enter a name, choose dishes and quantities, select dine-in or takeaway, review the subtotal and tap **Place order**. Use the order number to identify the request.
4. Open the private **Kitchen screen** link on the kitchen device. The kitchen receives requests immediately and chooses **Start preparing**, then **Mark ready**. Give waiters the separate **Waiter access** link. Waiters can take orders by table number and open **Ready for service** to match the name, table and order number before marking served or collected. Refresh both private links after restarting sharing.
5. Sign in as a biller and open **Orders**. Printing a KOT is optional. Match the order with the live kitchen screen to avoid cooking twice. At payment, enter the items in Sales Entry and record the payment separately. A phone request never creates a paid sale.


## Open or install

**Double-click `Setup.exe` in the main folder. Keep `Register.zip` beside it.** Setup extracts a `Sweet Stall Billing` folder alongside itself. Open `Sweet Stall Billing/Sweet Stall Billing.exe` for later launches. Setup leaves an existing application folder untouched.

For this workspace, the ready-to-run setup files are in **`W:\billing-software`**. A build also places `Setup.exe` and `Register.zip` in this source folder and creates `dist/SweetStallBilling-Portable-1.6.0.zip` for distribution.

Open the register to complete shop setup and store the admin recovery key safely.

## Small thermal printer (58 mm)

1. Connect the printer and install its Windows driver. Confirm that a Windows test page prints.
2. Sign in as Admin and open **Shop settings → Receipt printer**.
3. Choose the actual thermal printer by name and select **58** for the small roll. New shops default to 58 mm; 80 mm is also supported. Existing settings are preserved.
4. Press **Test Print**. This tests the settings currently shown, even before saving. Then click **Save changes**.
5. Sign in as a biller, add items, enter quantity/weight and payment, then press **Save PDF** or **Save & print** (F9).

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

### Verification for 1.6.0

- Unit tests cover billing/GST, role checks, backups, migrations, printing errors and durable retries.
- Electron end-to-end tests cover setup, staff/products, checkout, restart persistence and retrying a failed print after restart.
- Actual Electron PDF rendering checks all three receipt types at both 58 mm and 80 mm. Screenshots also check the billing UI at 1024 × 730.
- These checks do **not** certify physical thermal-printer output or paper cutting. Verify Test Print and a three-copy sale on your shop printer before live billing.

See [User guide](docs/USER_GUIDE.md), [Portable setup](docs/SETUP.md), and [Implementation decisions](docs/DECISIONS.md).

## Receipt layout

The customer receipt follows the supplied thermal bill photo. It centers the shop heading and contact details, shows the payment type, bill number, date, time and biller, then lists items under ITEM, QTY, PRICE and AMOUNT. Long names wrap above the numbers. The final total appears in bold between dashed lines. The GST breakdown, payment and change reflect the saved sale. The kitchen slip omits prices. See Receipt-58mm.pdf in the delivery folder for an example with sample data.

## Add a biller

Sign in as Admin and open **Billers → Add biller**. Enter a unique name and a PIN of **4 to 6 digits**. Leading zeros count. Leave **Active** checked and choose **Save changes**. Sign out, choose the biller and enter the PIN. To change a PIN, choose **Edit** beside the biller. Leave the new PIN field blank to keep the existing PIN.

## New Sri Balaji Bhavan sales entry

New shops start with editable Mangadu contact details. For an existing shop, Admin can fill the restaurant details in Shop settings and save after checking the phone number and entering the correct GSTIN. Existing records stay in place. Review the editable vegetarian menu in Products.

Choose Restaurant or Parcel and enter location, table, steward, number of persons and optional kitchen order ticket (KOT). Enter a code such as G0004 and press Enter, type the quantity, then press Enter for the next item. F7 removes the selected row. F5 starts a new sale. F3, F9 and F12 each save and print the current sale. F6 and F8 open today's bills for search. F10 signs out. Admin can also search by the new G reference. The original SS identifier remains on audit records. G numbers start from this register's issued count, without importing the old machine's history.

Discounts and service charges default to zero. Admin can set percentages under Billing preferences. A diamond marks products excluded from discount. The service charge applies after discounts. The default line amounts reflect adjustments before GST. The restaurant receipts retain tax and settlement details. A physical printer is required to verify paper feed and cutting.
