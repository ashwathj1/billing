export const salesEntry = `
ALTER TABLE products ADD COLUMN exempt INTEGER NOT NULL DEFAULT 0;
ALTER TABLE bills ADD COLUMN adjustments TEXT;
ALTER TABLE products ADD COLUMN code TEXT COLLATE NOCASE;
UPDATE products SET code=printf('G%04d',id);
CREATE UNIQUE INDEX product_code ON products(code);
ALTER TABLE bills ADD COLUMN order_json TEXT;
ALTER TABLE bills ADD COLUMN reference TEXT COLLATE NOCASE;
CREATE UNIQUE INDEX sales_reference ON bills(reference);
PRAGMA user_version=3;
`
