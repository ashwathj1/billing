# AGENTS.md: Sweet Stall Billing Application

This file is the single source of truth for building this project. Read it fully before writing any code. Follow it in order. Do not skip sections. When something is ambiguous, pick the simplest option that satisfies this document, note the decision in `docs/DECISIONS.md`, and continue.

---

## 1. Project goal

Build an **installable offline desktop application** (Windows first) for billing at a sweet and snacks stall in India.

It is NOT a website and NOT a web app that needs a server or internet. The end result is a Windows installer (`.exe`) that the shop owner double-clicks, installs, and then launches from the desktop like any other application. It connects to a thermal bill printer and stores all data locally.

### Definition of done
- `npm run dist` produces `dist/SweetStallBilling-Setup-x.y.z.exe`.
- After installing on a clean Windows PC with no Node.js, the app launches from a desktop shortcut and works with no internet.
- All acceptance tests in section 14 pass.

---

## 2. Tech stack (fixed, do not substitute)

| Layer | Choice |
|---|---|
| Shell | Electron (latest stable LTS) |
| UI | React + TypeScript + Vite |
| Styling | Tailwind CSS |
| Database | SQLite via `better-sqlite3` (runs in the main process only) |
| Password hashing | `bcryptjs` |
| Printing | Electron `webContents.print` (silent) with thermal print CSS. Fallback: ESC/POS |
| Reports export | `exceljs` (Excel), `pdfkit` or print-to-PDF (PDF) |
| Packaging | `electron-builder` (NSIS installer) |
| Tests | Vitest for logic, Playwright for end-to-end |

### Architecture rules
- The React renderer NEVER touches the database directly.
- All database access lives in the Electron main process, exposed to the renderer through a typed `preload` API with `contextBridge`.
- `contextIsolation: true`, `nodeIntegration: false`.
- All money is stored as **integers in paise** (Rs 1 = 100 paise). Never use floating point for money.
- All timestamps are stored as ISO strings in local time (Asia/Kolkata).

---

## 3. Roles and login

### Startup screen
The first screen asks **"Who is billing?"** with two options:

1. **Biller login**: pick name from a list, enter personal **ID/PIN** (4 to 6 digits).
2. **Admin login**: password only.

### Rules
- The logged-in biller's name and ID are stamped on every bill they create. This cannot be changed or hidden.
- Biller session auto-locks after a configurable idle time (default 10 minutes) and has a visible **Switch Biller** button.
- Passwords and PINs are hashed with bcrypt. Never store or log plain text.
- 5 wrong attempts locks that account for 5 minutes.
- First run (no admin exists): force a **setup wizard** to create the admin password and enter shop details.
- Admin password reset: admin can reset any biller's PIN. Provide a documented offline recovery method for a forgotten admin password (for example, a recovery key shown once at setup).

---

## 4. Admin capabilities

- **Users:** add, edit, reset PIN, deactivate or reactivate billers. Do not hard-delete a user who has bills. Deactivate so old bills keep the biller's name. Only users with zero bills may be permanently deleted.
- **Products:** add, edit, deactivate.
  Fields: name, category (Sweets, Snacks, Drinks, Other), unit (kg, 100g, piece, plate), price (paise), GST %, HSN code, optional kitchen note, "quick tap" flag, active flag.
- **Rates and GST:** edit at any time. Changes apply to new bills only. Existing bills keep the rate and GST they were billed at (store a snapshot on each bill item).
- **Shop settings:** shop name, address, phone, GSTIN, FSSAI number, bill footer text, paper width (58mm or 80mm), printer selection, GST mode (prices inclusive or exclusive of GST), idle lock time, backup folder.
- **Bills:** search, view, edit, void, restore, reprint any bill.
- **Reports:** see section 9.

---

## 5. Biller capabilities (restricted)

The biller can ONLY:
- Create a new bill (search products, tap quick items, set quantity or weight, remove items).
- Choose payment mode (Cash, UPI, Card) and enter amount received to see change.
- Click **Generate Bill** to save and print.
- View their own bills for the current day (read-only).

The biller CANNOT: change prices, GST, products, users, settings, see reports, see other billers' bills, edit, or delete saved bills. Enforce this in the main process, not only by hiding UI. Every IPC handler must check the caller's role.

> Optional setting (off by default): allow a biller to void their own bill within N minutes.

---

## 6. Billing logic and GST

- Each bill item stores: product id, name, unit, quantity, rate, GST %, HSN, line taxable value, CGST, SGST, line total (all snapshotted at billing time).
- GST mode **exclusive**: tax added on top of price. **Inclusive**: tax extracted from price. Support both through the setting.
- Split every GST amount into **CGST + SGST** (half each). Show a tax summary grouped by GST % on the bill.
- Round the final total to the nearest rupee and show a **Round off** line.
- **Bill ID** format: `SS-YYYYMMDD-0001` (sequence resets daily). IDs are generated inside a database transaction. They are never reused. Voided bills keep their ID.
- Quantity supports decimals for weight units (for example 0.250 kg). Show unit price and computed amount.
- The "amount received" and "change to return" are shown on screen and on the customer copy.

> Note for the owner: GST rates per product vary. Admin must enter the correct rate and HSN per product. Confirm with a CA. Do not hard-code rates.

---

## 7. Printing: one click prints 3 copies

On **Generate Bill**, save the bill first (transaction), then print three copies in order. Each copy is sized to the configured paper width (58mm or 80mm) with no cut-off text, followed by a paper-cut command where the printer supports it.

1. **Customer copy:** shop name, address, GSTIN, FSSAI, bill ID, date and time, biller name, items (qty, rate, amount), GST summary, round off, grand total, payment mode, amount received and change, footer text.
2. **Chef/Kitchen copy:** bill ID, time, items and quantities ONLY in large bold text. **No prices.** Include kitchen notes. Header "KITCHEN".
3. **Audit copy:** everything on the customer copy plus biller ID, payment mode, status, and a clear **"AUDIT COPY"** label.

### Printing rules
- Print templates are HTML + CSS in `src/print/templates/`, one per copy, per paper width.
- Silent printing to the selected printer, no dialog on each bill.
- If printing fails, the bill remains saved. Show a clear error and a **Retry print** button. Never lose a bill because of a printer error.
- **Reprint** is available (see section 8). Reprints are stamped **"DUPLICATE COPY"** and logged.
- Provide a **Test Print** button in settings.

---

## 8. Bill corrections

Mistakes happen: wrong item, torn bill, customer changes mind. All of this is handled with an audit trail, never by silently deleting data.

### Edit a bill (admin)
Open any bill, then add, remove or change quantity of items. Totals recompute automatically.
Example: customer paid for a Rs 50 item and wants a different item. Admin opens the bill, removes the old item, adds the new one, and the app shows **amount to collect or refund**.
- The bill keeps its original Bill ID and is marked **EDITED**.
- Store the previous version of the bill in `bill_revisions` so the history is viewable.

### Void/Delete a bill (admin)
- Mandatory reason (Torn, Wrong entry, Customer cancelled, Other).
- Status becomes **VOIDED**. It is excluded from sales totals but remains in the database and in the audit list. The "delete" requirement is satisfied by removing it from totals and active lists.
- Never hard-delete bills. This keeps bill number sequences and GST records clean.

### Restore (admin)
Bring a voided bill back to **ACTIVE**. Logged.

### Reprint
Any bill can be reprinted. Marked "DUPLICATE COPY". Logged with who and when.

### Activity log
Every edit, void, restore, reprint, price change, user change and login failure is written to `activity_log`: who, when, action, entity, old value, new value, reason. The log is append-only. No screen or API may edit or delete rows.

---

## 9. Auditing and reports (admin only)

- **Dashboard:** today's total bills, sales, GST, voided count.
- **Daily summary:** bills count, total sales, GST collected, split by payment mode.
- **Monthly audit screen:** choose a month and see every bill (ID, date and time, biller, amount, payment mode, status Active/Edited/Voided) with filters by biller, payment mode and status. Totals at the top: total bills generated, total sales, GST, voided and edited counts.
- **Per-biller report:** bills and sales per biller.
- **Top products** report.
- **Sequence gap check:** flags any missing bill numbers.
- **Exports:** Excel and PDF of the monthly sales register (bill-wise, with GST breakup).

---

## 10. Database schema (SQLite)

```
users(id, name, role['admin'|'biller'], pin_or_password_hash, active, failed_attempts, locked_until, created_at)
products(id, name, category, unit, price_paise, gst_percent, hsn, kitchen_note, quick_tap, active, created_at, updated_at)
bills(id, bill_no UNIQUE, bill_date, created_at, biller_id, biller_name_snapshot,
      subtotal_paise, cgst_paise, sgst_paise, round_off_paise, total_paise,
      payment_mode, amount_received_paise, status['ACTIVE'|'EDITED'|'VOIDED'],
      void_reason, voided_by, voided_at, edited_count)
bill_items(id, bill_id, product_id, name, unit, qty, rate_paise, gst_percent, hsn,
           taxable_paise, cgst_paise, sgst_paise, line_total_paise, kitchen_note)
bill_revisions(id, bill_id, revision_no, snapshot_json, changed_by, changed_at, reason)
activity_log(id, at, user_id, user_name, action, entity, entity_id, old_json, new_json, reason)
settings(key, value)
counters(date, last_seq)
```

Create migrations in `src/main/db/migrations/`. Use foreign keys, indexes on `bills(bill_date)`, `bills(biller_id)`, `bills(status)`.

---

## 11. Backups and safety

- Automatic daily backup of the SQLite file to the admin-chosen folder (keep the last 30).
- Manual **Backup now** and **Restore from backup** in admin settings.
- Run SQLite in WAL mode. All bill creation and edits are transactions.
- On crash or power loss, the app must reopen with no corrupted bill.

---

## 12. UI requirements

- Large, touch-friendly buttons, high contrast, readable in a busy stall.
- Billing screen layout: product grid and search on the left, current bill on the right, big total and a big **Generate Bill** button.
- Keyboard shortcuts: `F2` new bill, `F9` generate and print, `Esc` cancel, `Delete` remove selected item.
- Confirm before discarding an unsaved bill.
- Language: English UI. Keep strings in one file so Tamil/Hindi can be added later.
- Biller screens must look simple. Admin screens can be denser.

---

## 13. Project structure

```
/
  AGENTS.md
  package.json
  electron-builder.yml
  docs/            (DECISIONS.md, USER_GUIDE.md, SETUP.md)
  src/
    main/          (Electron main: app, ipc handlers, db, services, printing)
      db/          (connection, migrations, repositories)
      services/    (auth, billing, gst, reports, backup)
      ipc/         (handlers with role checks)
    preload/       (typed contextBridge API)
    renderer/      (React app: pages, components, hooks, store)
    print/templates/ (customer, kitchen, audit for 58mm and 80mm)
    shared/        (types, money and gst helpers)
  tests/           (unit and e2e)
  seed/            (seed script)
```

---

## 14. Build order and acceptance tests

Work in these phases. Finish and test each phase before the next. Commit after each phase.

**Phase 1: Foundation.** Project scaffold, DB and migrations, setup wizard, login (admin + biller), role-checked IPC.
**Phase 2: Admin data.** Users and products CRUD, shop settings.
**Phase 3: Billing.** Billing screen, GST engine, bill ID generation, save bill.
**Phase 4: Printing.** Three print templates, silent printing, test print, retry, reprint.
**Phase 5: Corrections.** Edit, void, restore, revisions, activity log.
**Phase 6: Audit and reports.** Dashboard, monthly audit, exports, gap check.
**Phase 7: Hardening and packaging.** Backups, idle lock, installer, user guide.

### Acceptance tests (all must pass)
1. First run forces admin setup. Cannot reach billing before it.
2. Biller logs in with name + PIN. Bills show that biller's name. Wrong PIN 5 times locks the account.
3. Biller cannot reach admin screens or call admin IPC (verified by test calling the handler directly).
4. Creating a bill produces ID `SS-YYYYMMDD-0001`, then `0002` for the next. IDs are unique under rapid repeated clicks.
5. GST math: inclusive and exclusive both give correct CGST/SGST. Totals are integers in paise and round-off is shown.
6. Generate Bill prints exactly three copies: customer, kitchen (no prices), audit.
7. Changing a product price does not change any existing bill.
8. Admin edits a bill (remove item, add item): total updates, refund/collect amount shown, status EDITED, revision stored.
9. Admin voids a bill: removed from sales totals, still visible in audit as VOIDED with reason. Restore works.
10. Reprint is stamped DUPLICATE COPY and logged.
11. Monthly audit totals equal the sum of ACTIVE and EDITED bills for that month. The gap check flags a missing number.
12. Printer failure does not lose the bill. Retry works.
13. Backup and restore round-trip returns identical data.
14. The installer works on a clean Windows machine, offline.

---

## 15. Seed data

Provide `npm run seed` that creates: 1 admin (password set in the setup wizard, not hard-coded), 2 sample billers, and about 15 sample products across sweets and snacks (for example laddu, jalebi, mysore pa, murukku, samosa) with example prices and GST %. Mark clearly that GST values are samples to be corrected by the owner.

---

## 16. Commands

```
npm install        install dependencies
npm run dev        run the app in development
npm run test       unit tests
npm run e2e        end-to-end tests
npm run seed       load sample data
npm run dist       build the Windows installer into /dist
```

---

## 17. Working rules for the agent

- Do not add features beyond this document without noting it in `docs/DECISIONS.md`.
- Never use floating point for money.
- Never hard-delete bills, users with bills, or activity log rows.
- Never put business logic only in the UI. Enforce it in the main process.
- Never log PINs, passwords or hashes.
- Keep functions small and typed. Write a test for every GST, billing and permission rule.
- After each phase: run tests, summarize what was built, list anything unfinished.
- At the end, write `docs/USER_GUIDE.md` (admin and biller, with simple steps) and `docs/SETUP.md` (how to install, choose a printer, set paper width, and restore backups).
