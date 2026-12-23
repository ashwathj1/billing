# Sweet Stall Billing

For first use, follow the [portable setup and activation guide](SETUP.md). Afterwards, open **Sweet Stall Billing.exe** in the application folder. Keep the app and its Data folder together.

## Biller

1. At **Who is billing?**, choose **Biller**, select your name and enter your personal PIN. Check your name and staff number in the header. Use **Switch Biller** before handing over the till.
2. Choose Restaurant or Parcel. Enter an item code or search by name. Tap a product or press Enter for an exact match. Enter the quantity and press Enter to return to search.
3. For a kg rate, enter `0.250` for 250 g. For a 100 g rate, enter `2.5` for 250 g. Pieces and plates require whole numbers. Use the bin button to remove an item.
4. Check the tax, round-off and total. Choose **Cash**, **UPI** or **Card**. Leave **Amount received** empty for exact payment or enter the amount to calculate change.
5. Press **Generate Bill** once. The app saves the bill, then sends customer, kitchen and audit copies in that order. The kitchen copy omits prices.
6. If printing fails, check the queue, paper, power and connection. Press **Retry print** while the confirmation is open. It resumes at the failed copy. Never create a second sale to replace a printout. An admin can reprint a saved bill later.
7. Use **My bills today** to review your own sales. Ask an admin to correct a saved bill.

| Key | Action |
| --- | --- |
| F2 or F5 | Start a new bill |
| F3, F9 or F12 | Save and print |
| Esc | Cancel the current bill or close a dialog |
| Delete | Remove the selected item when outside an input |

The register locks after the configured idle period. Sign back in with the same account to resume unsaved items during the same app session. Recheck prices and re-enter payment details. Five failed attempts lock an account for five minutes.

## Admin

### People and products

- Open **Billers** and choose **Add biller**. Assign a name and a four- to six-digit PIN. To reset a PIN, edit the biller. Clear **Active** to disable access. Only billers without bills can be deleted.
- In **Products**, enter the name, category, selling unit, rupee price, GST percentage and HSN. Add a kitchen note and enable **Quick tap** for frequent items. Clear **Active** to retire a product.
- Confirm GST rates and HSN codes with your accountant. Demonstration values are examples. Existing bills retain the original rates and tax.

### Correct a sale

Open **Bills**, search by bill number or biller and select the bill number.

- **Edit** lets you replace items or change quantities. Review the new total and the amount to collect or refund. Enter a reason and save. Expand **Previous versions** to see the old bill.
- **Void bill** requires a reason. Voided bills stay in the audit register and leave sales totals. Use **Restore** to return a bill to active sales.
- **Reprint** sends three copies marked **DUPLICATE COPY**. Review **Activity log** for the operator, time, reason and recorded changes.

### Review sales

**Dashboard** opens on today. Change the date to review payments, billers and products. **Monthly audit** includes every status. Filter by biller, payment or status. Generated counts include voids. Sales and GST exclude voids. Check missing numbers before closing the month. Excel and PDF exports cover the full month, including voided rows with their status and reason.

### Recover access

On the admin sign-in screen, choose **Forgot password?** Enter the recovery key and a new password twice. Store the new key immediately. The old key expires. There is no universal password. If both the key and password are lost, preserve the existing database and backups before seeking support.

See [Installation and setup](SETUP.md) for printers and backups.

## Pending print jobs

A failed print does not lose the bill. Use Retry print on the saved receipt, or Bills waiting to print on the register. Admins see the queue on Bills. The queue survives restarting the app and resumes with the first copy not yet acknowledged. After a timeout or power loss, check the physical output and Windows queue before retrying because acknowledgement may have been interrupted. Backup restoration clears old pending print jobs; use admin Reprint if a restored bill needs printing.

## New Sri Balaji Bhavan sales entry

New shops start with editable Mangadu contact details. For an existing shop, Admin can fill the restaurant details in Shop settings and save after checking the phone number and entering the correct GSTIN. Existing records stay in place. The product list starts empty. Enter your own codes, items and prices in Products.

Choose Restaurant or Parcel and enter location, table, steward, number of persons and optional kitchen order ticket (KOT). Enter a code such as G0004 and press Enter, type the quantity, then press Enter for the next item. F7 removes the selected row. F5 starts a new sale. F3, F9 and F12 each save and print the current sale. F6 and F8 open today's bills for search. F10 signs out. Admin can also search by the new G reference. The original SS identifier remains on audit records. G numbers start from this register's issued count, without importing the old machine's history.

Discounts and service charges default to zero. Admin can set percentages under Billing preferences. A diamond marks products excluded from discount. The service charge applies after discounts. Line amounts include these adjustments and GST. The restaurant receipts retain tax and settlement details. A physical printer is required to verify paper feed and cutting.
