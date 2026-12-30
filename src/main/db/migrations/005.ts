export const service = `
ALTER TABLE dining_orders ADD COLUMN customer TEXT NOT NULL DEFAULT '';
ALTER TABLE dining_orders ADD COLUMN service TEXT NOT NULL DEFAULT 'Dine-in' CHECK(service IN ('Dine-in','Takeaway'));
ALTER TABLE dining_orders ADD COLUMN stage TEXT NOT NULL DEFAULT 'New' CHECK(stage IN ('New','Preparing','Ready','Served'));
UPDATE dining_orders SET stage='Served' WHERE id IN (SELECT order_id FROM kitchen_tickets WHERE sent_at IS NOT NULL);
CREATE INDEX dining_stage ON dining_orders(stage,id);
PRAGMA user_version=5;
`
