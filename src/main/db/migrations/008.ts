export const orderBilling = `
ALTER TABLE dining_orders ADD COLUMN bill_id INTEGER REFERENCES bills(id);
CREATE INDEX dining_unbilled ON dining_orders(table_id,bill_id,status);
PRAGMA user_version=8;
`
