export const orderFlow = `
ALTER TABLE dining_orders ADD COLUMN source TEXT NOT NULL DEFAULT 'staff' CHECK(source IN ('customer','staff'));
ALTER TABLE dining_orders ADD COLUMN status TEXT NOT NULL DEFAULT 'ACCEPTED' CHECK(status IN ('PENDING','ACCEPTED','READY','SERVED','REJECTED'));
ALTER TABLE dining_orders ADD COLUMN handled_by INTEGER REFERENCES users(id);
ALTER TABLE dining_orders ADD COLUMN handled_at TEXT;
CREATE INDEX dining_orders_status ON dining_orders(status);
PRAGMA user_version=5;
`
