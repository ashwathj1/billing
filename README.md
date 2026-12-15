# Sweet Stall Billing

An offline Windows x64 register for a sweet and snack shop. Electron hosts the React interface. The main process owns activation, authentication, SQLite, sales, reports and thermal printing.

## Run the shop release

Extract **SweetStallBilling-Portable-1.1.0.zip** into a permanent, writable local folder. Run **Setup.exe** with **Register.zip** beside it. Setup verifies and unpacks the application. Select Finish to open it. The software owner approves the PC and folder once using an offline license.

For later launches, open **Sweet Stall Billing/Sweet Stall Billing.exe**. Keep the **Data** folder and **SweetStall.lic** beside it. A copy at another location requires separate approval.

- [Setup, activation, backups and Windows build instructions](docs/SETUP.md)
- [Biller and admin guide](docs/USER_GUIDE.md)
- [Implementation decisions and limitations](docs/DECISIONS.md)

## Develop on Windows x64

```sh
npm install
npm run test
npm run dev
```

Use `npm run seed` for a guided sample register. Verify every sample GST rate and HSN before any real sale. Close the app before running `npm run e2e` or `npm run dist`. Development runs skip activation. Distribute only the protected release ZIP from `dist`. Keep the source and issuer key private.
