# App flow and architecture

## What the app does

The desktop register is the local source of truth for products, table orders, bills and reports. It runs on the shop computer. When the admin starts phone sharing, phones on the reachable local network can open the guest menu or staff ordering page. The desktop can still be used as a register when phone sharing is off.

The application does not currently include an Android APK. The staff phone experience is a locally served web page. Staff use a temporary session QR to open it; customers use a separate fixed QR for each table.

## Main order flow

```mermaid
flowchart TD
  A[Admin configures tables and products] --> B[Admin marks dishes available]
  B --> C[Admin starts local phone sharing]
  C --> D{Who is ordering?}
  D -->|Customer scans table QR| E[Guest menu for that table]
  D -->|Staff opens staff page and selects table QR| F[Staff menu for that table]
  E --> G[Customer submits order]
  F --> H[Staff submits order]
  G --> I[Database saves PENDING customer order]
  H --> J[Database saves ACCEPTED staff order]
  I --> K[Cashier sees order and accepts it]
  K --> L[Cashier sends kitchen ticket]
  J --> L
  L --> M[Kitchen ticket prints]
  M --> N[Staff prepares, tells customer and serves at table]
```

### Customer QR order

1. Admin creates a table and prints its QR code from the dining screen.
2. Admin publishes dishes by marking them available.
3. Admin starts phone sharing on the shop computer and the local network address.
4. Customer scans the QR attached to their table. The page loads the current menu for that table.
5. Customer chooses items and submits the order.
6. The desktop saves the order with source `customer` and status `PENDING`.
7. The cashier inbox shows the pending order. The cashier accepts it.
8. After acceptance, the cashier can send its kitchen ticket. The ticket is a separate print action.

The current page does not show an ongoing customer status or send a ready notification. Staff tell the customer when the food is ready and bring it to the table.

### Staff phone order

1. Admin starts sharing and opens the staff session QR on the dining screen.
2. Staff scan the temporary QR, choose the table and enter their display name.
3. Staff add requested dishes and submit.
4. The order is saved with source `staff` and status `ACCEPTED`, so it does not need customer acceptance.
5. The cashier can send its kitchen ticket.

The staff phone page is not an APK and the network layer does not prove a phone is connected to an authorized Wi-Fi access point. Those requirements remain future work.

### Dish availability

The menu only returns products that are active and marked available. When an order is submitted, the main process checks availability again inside the database transaction. If an item became unavailable after the menu loaded, the order is rejected instead of saving the sold-out dish.

## Checkout flow

1. Cashier opens the desktop register and selects products and quantities.
2. The main process calculates GST and totals using integer paise and the configured GST mode.
3. Cashier chooses Cash, UPI or Card and saves the bill.
4. Current implementation records the selected payment method and amount received. UPI QR generation and card terminal communication are not implemented yet.
5. The customer and audit copies include item name, quantity, unit price and line amount. A kitchen copy excludes prices.

The monthly PDF export includes a per-day summary of active bill count, collection, GST, and product quantities/sales, then the bill-wise register. Voided bills remain visible in the register but are excluded from daily sales and GST totals.

## Architecture diagram

```mermaid
flowchart LR
  subgraph Devices
    Guest[Customer phone<br/>table QR page]
    Staff[Staff phone<br/>staff QR page]
  end
  subgraph ShopComputer[Shop computer]
    HTTP[Local phone HTTP service<br/>menu, order submission, refresh events]
    Desktop[Electron desktop app<br/>React and TypeScript UI]
    Preload[Typed preload bridge<br/>contextBridge]
    Main[Electron main process<br/>role checks and business rules]
    DB[(SQLite database<br/>products, tables, orders, bills, logs)]
    Print[Print service<br/>customer, kitchen and audit]
  end
  Guest --> HTTP
  Staff --> HTTP
  HTTP --> DB
  HTTP --> Desktop
  Desktop --> Preload --> Main
  Main --> DB
  Main --> Print
  Print --> Printer[Thermal printer]
```

## Component responsibilities

| Component | Responsibility |
| --- | --- |
| Electron renderer | Desktop screens for login, register, admin, dining inbox, reports and settings. It calls the preload API; it does not access SQLite directly. |
| Preload bridge | Exposes typed, limited IPC methods between the renderer and Electron main process. |
| Electron main process | Checks caller role, validates inputs and runs database-backed services. |
| SQLite | Stores users, products, table QR mappings, orders, kitchen tickets, bills, revisions, activity and settings locally. |
| Phone service | Serves locally bundled phone pages and menu data, checks table QR mappings, accepts orders and sends refresh events. |
| Print service | Builds customer, kitchen and audit output and sends it to the selected printer. |
| Android APK | Not present in the current implementation. The current staff phone page is served from the desktop app. |

## Data path for a phone order

```mermaid
sequenceDiagram
  participant Phone
  participant LocalService as Local phone service
  participant DB as SQLite
  participant Cashier as Desktop cashier
  participant Printer as Kitchen printer
  Phone->>LocalService: GET table menu
  LocalService->>DB: Read available dishes and table
  DB-->>LocalService: Current menu
  LocalService-->>Phone: Menu JSON and page assets
  Phone->>LocalService: POST order with table and items
  LocalService->>DB: Validate table, availability, and save order
  DB-->>LocalService: Order ID and status
  LocalService-->>Phone: Order accepted for submission
  LocalService-->>Cashier: Refresh event
  Cashier->>DB: Load inbox
  Cashier->>DB: Accept pending customer order
  Cashier->>Printer: Send kitchen ticket
```

## Local safety and limitations

- Product availability and table validity are checked by the main/local service, not only by the phone UI.
- Customer orders are pending until cashier acceptance. Staff orders are saved as accepted.
- The staff session uses a random temporary token. It is not tied to a verified Wi-Fi access point or device certificate.
- Phone sharing is limited to the selected local IPv4 interface, but a reachable device may still be on another network segment. Store network controls must be configured and tested separately.
- UPI QR and wired card terminal flows need configuration and device validation before they can be used for actual payment.
- Receipt output can be rendered in software, but paper feed, cut behavior and hardware reliability require physical printer testing.
