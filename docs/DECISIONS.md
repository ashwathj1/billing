# Implementation decisions

## Portable distribution

- The later request for an extract-and-run ZIP supersedes the installed desktop shortcut and installer output in AGENTS.md. Electron Builder packages the Windows x64 directory. A small NSIS setup checks the companion ZIP against a built-in SHA-256 digest, extracts to a staging folder and moves it into place. The app lives beside Setup. There is no system-wide registration, elevated setup or uninstaller.
- The packaged app stores the register in its own Data subfolder. Existing app directories are never merged or replaced. Use backup and restore to migrate sales.
- A release requires offline approval for one Windows installation, computer UUID and canonical application folder. The activation request contains a hash of these values and the publisher's public key. Only the publisher holds the Ed25519 signing key. The bundled main process verifies the signature before database access. The software owner controls how many requests are approved.
- This discourages ordinary copying. It cannot prevent copying files, reading a copied SQLite database, modifying the client or cloning a machine identity. It cannot deactivate a previous offline copy remotely. No online licensing service is used.

## Register behavior

- One local register uses one Electron window and one main-process session. Only billers issue sales. The admin handles corrections. Optional biller voids stay disabled. Printed audit IDs are stable account numbers, never personal PINs.
- The npm stable Electron tag selects the desktop version during installation. Keep the generated lockfile with a release. The development command rebuilds into local files and opens Electron without a server. Node.js and Electron use separate native SQLite builds.
- Currency uses integer paise. Rates and quantities are decimal strings, scaled for integer arithmetic. Quantities support three decimal places and tax rates two. Round the line amount and tax half up to paise. CGST receives any odd paise. Round the final total half up to the nearest rupee. A blank received amount means exact payment. Zero-total bills are rejected.
- Saved items retain their original price, rate, unit and GST mode during corrections. New products use current rates under the bill's original tax mode. Saving an edit assumes the displayed difference was settled. The revision preserves the previous received amount. A restore returns the status to ACTIVE and retains revision history.
- Monthly filters affect the screen totals. Gap checks and exports cover the whole month. Sales count only non-voided rows. Products rank by line sales before bill-level rounding. Spreadsheet rupee amounts use exact decimal text.
- Each copy is a separate print job. The Windows driver controls cutting for HTML jobs. Raw ESC/POS is an explicit fallback to avoid double printing after uncertain driver errors. A spooler acknowledgement cannot confirm physical output. Retry state is temporary. Reprints require admin access.
- Backups use SQLite VACUUM INTO for a consistent snapshot, including committed WAL changes. Restore validates and stages a replacement, saves the prior register and carries forward higher daily counters to avoid reusing issued numbers. Restoring an older file may therefore leave sequence gaps.
- Sample setup requires an empty development catalog. Run `npm run seed`, complete setup if necessary, sign in as admin and choose both sample PINs. No default credentials are embedded. All 15 sample products use illustrative GST and HSN values.
- The optional manual Windows build workflow supplies a native build and test path for contributors on other platforms. Playwright uses a disposable user data directory and fake printer only in unpackaged test runs.
