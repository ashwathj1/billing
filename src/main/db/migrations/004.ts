export const dining = `
ALTER TABLE products ADD COLUMN available INTEGER NOT NULL DEFAULT 0 CHECK(available IN (0,1));
CREATE TABLE dining_tables(
 id INTEGER PRIMARY KEY, label TEXT NOT NULL COLLATE NOCASE UNIQUE, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)));
CREATE TABLE dining_orders(
 id INTEGER PRIMARY KEY, request_id TEXT NOT NULL UNIQUE, table_id INTEGER NOT NULL REFERENCES dining_tables(id),
 waiter TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE dining_lines(
 order_id INTEGER NOT NULL REFERENCES dining_orders(id), product_id INTEGER NOT NULL REFERENCES products(id),
 name TEXT NOT NULL, unit TEXT NOT NULL, qty INTEGER NOT NULL CHECK(qty BETWEEN 1 AND 999),
 price_paise INTEGER NOT NULL CHECK(price_paise>0), kitchen_note TEXT NOT NULL,
 PRIMARY KEY(order_id,product_id));
CREATE TABLE kitchen_tickets(
 id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL UNIQUE REFERENCES dining_orders(id),
 cashier_id INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL, sent_at TEXT);
PRAGMA user_version=4;
`
