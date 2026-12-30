# Portable setup

## Fixed prices and receipt output

Enter a base price in Products and use the **combined** GST percentage. The sample menu uses 10% for the requested 5% CGST and 5% SGST split. Leave **Prices include GST** unchecked. A 100.00 base adds 5.00 CGST and 5.00 SGST for 110.00 due. New exclusive bills retain paise. Confirm rates, HSN and registration details before live use.

Without a connected printer, choose **Save PDF files** under **Admin > Shop settings > Receipt printer**. Choose 58 mm and press **Test Print**, then **Open receipt folder**. Save changes. Each sale generates customer, kitchen and audit copies. A separate kitchen printer receives its copy if configured. Saving a PDF does not send paper to a printer.

For thermal output, install the printer driver and print a Windows test page. Refresh the printer list, select the physical queue, test it and save changes. Retry pending paper jobs only after selecting that queue. An existing bill retains its saved tax amounts.

## Start on the shop computer

1. Use Windows 10 or 11 x64. Check the clock and install the printer driver. Print a Windows test page.
2. Choose a permanent writable local folder, for example `C:\Users\Shop\Billing`. Avoid temporary folders, shared drives and cloud sync. Right-click **SweetStallBilling-Portable-1.6.0.zip** and choose **Extract All**.
3. Open the extracted folder. Keep **Setup.exe** and **Register.zip** together. Leave the inner ZIP compressed. Double-click **Setup.exe** and choose **Install**. It checks the archive, creates a **Sweet Stall Billing** subfolder and unpacks the app there. Leave **Open Sweet Stall Billing** checked and choose **Finish**.
4. On first launch, enter the shop name, address and phone number. Set and confirm an admin password of at least eight characters, up to 72 UTF-8 bytes. Store the one-time recovery key separately and sign in as **Admin**.
5. For daily use, double-click **Sweet Stall Billing.exe** or create a desktop shortcut to it. The computer needs neither Node.js nor internet access. Setup leaves any existing application folder alone.

If setup reports a mismatch, extract both files again from the same trusted download.

## Set up receipts

Open **Shop settings**. Complete the GSTIN, FSSAI number and footer. Choose **58** for the small receipt roll or **80** for a wider roll, matching the driver settings. Select the actual installed thermal printer, then press **Test Print**. Test Print uses the values currently shown. Save changes after testing. The built-in PDF destination saves local files. XPS, OneNote and Fax queues are unsupported. Enable end-of-document cutting in the printer driver if supported.

If the driver cannot render receipts correctly, select an explicit Windows printer that supports ESC/POS, enable **ESC/POS**, save and test again. This mode uses raw printer commands, including cut. It supports ASCII text only. Use driver printing for other characters.

Set **Prices include GST** to match the rates you will enter. Configure the biller idle timeout. Add billers and products following the [user guide](USER_GUIDE.md).

## Protect and restore data

The live database is `Sweet Stall Billing\Data\register.sqlite` under the extracted folder. Do not delete this folder or copy a running database. To move from a previous version, make a manual backup in the old register, set up the new app, then restore through **Shop settings**. Setup never imports a database from AppData automatically.

1. In **Shop settings**, use **Browse** to choose a writable backup folder, preferably on a second drive. Save changes. Keep the drive connected. The app checks for a daily backup on startup and every minute while running. It keeps the newest 30 matching daily and manual files.
2. Use **Backup now** after closing sales each day. Check that the reported file exists. Restrict access to the folder. The files contain business records and hashed credentials.
3. To restore, first preserve a current backup. Choose **Restore from backup**, confirm replacement and select a trusted `SweetStall-*.sqlite` file. The app checks the schema and database integrity and makes a safety copy beside the live database.
4. Sign back in with the credentials from that backup. Verify the shop, printer, backup location and monthly totals. Sales made after the snapshot are absent. The register reserves previously issued numbers on the same machine. Reconcile any sequence gaps against the safety copy before continuing.

## Build from source

Use Windows x64 with Node.js 22.12 or newer, npm and internet access for dependencies and build tools. The build uses NSIS in its standard installation folder when present, otherwise it downloads a local compiler through electron-builder; administrator rights are not needed. Windows PowerShell and .NET Framework provide the ZIP functions. If the native driver needs compilation, install Python and Visual Studio Build Tools with Desktop development with C++. Close the app before switching between test and desktop commands.

| Command | Purpose |
| --- | --- |
| `npm install` | Install packages and generate a lockfile. Keep it with the release. |
| `npm run test` | Rebuild SQLite for Node.js and run Vitest. |
| `npm run dev` | Prepare Electron dependencies, build and open the local app. |
| `npm run seed` | Open a development register for guided sample setup. |
| `npm run e2e` | Run Playwright against Electron with temporary data and simulated printing. |
| `npm run dist` | Create `dist/SweetStallBilling-Portable-1.6.0.zip` with Setup.exe, Register.zip and instructions. |

Run the **Windows portable ZIP** workflow to build in GitHub Actions. The workflow runs the native tests, builds the ZIP and runs `packaging/check.ps1` to verify extraction and refusal of bad or repeated setup attempts.

No Windows signing certificate is included. Before distribution, verify the release on a clean offline machine without Node.js. Check shop setup, startup after a reboot, both paper widths, three copies, cutting, failed print recovery, exports and backup restoration.

## Main-folder setup files

The delivery places `Setup.exe` and `Register.zip` directly in `W:\billing-software`. Keep them together. The source build also writes the pair beside package.json. Setup extracts a sibling `Sweet Stall Billing` folder and never overwrites an existing installation.

## Pending print jobs

A failed print does not lose the bill. Use Retry print on the saved receipt, or Bills waiting to print on the register. Admins see the queue on Bills. The queue survives restarting the app and resumes with the first copy not yet acknowledged. After a timeout or power loss, check the physical output and Windows queue before retrying because acknowledgement may have been interrupted. Backup restoration clears old pending print jobs; use admin Reprint if a restored bill needs printing.

## Connect the dining room

1. Back up an existing register before upgrading. Launch version 1.6.0 and complete admin setup. In **Billers**, create a cashier account if needed.
2. Under **Shop settings → Receipt printer**, select the receipt printer, paper width and **Kitchen printer for KOTs**. Save. Leaving the kitchen choice at its default sends KOTs to the receipt printer.
3. Under **Dining room**, enter each table label and press **Add table**. Review prices, availability, GST and HSN in Products before taking orders.
4. Choose the register's private IPv4 address for the hotel network and press **Start sharing**. The preview address 127.0.0.1 works only on this computer. The desktop must stay open and awake. Phones must be able to reach TCP port 47820 on that address.
5. Use only a trusted, managed network. The local connection uses unencrypted HTTP. Keep access limited to the venue and never forward the port to the internet. For untrusted guest networks, arrange encrypted, isolated access before deployment.
6. Open **Waiter access** and privately share the link with staff. Anyone with the link can submit orders. Waiters choose an active table number in their browser. Open the private Kitchen screen on the kitchen device. For customer orders, choose **Guest menu** and save a QR per table. Sign out of Admin and sign in as a biller for the cashier inbox.
7. **Stop sharing**, closing the register or starting a backup restore invalidates staff access. Restart sharing and open the new private link for a new session. The guest QR stays valid if the address stays the same. Reserve that address on the router for printed codes.

If a phone cannot connect, check the selected address, Wi-Fi client isolation and private network firewall rules. If the register changes networks, stop sharing and choose its new address.
