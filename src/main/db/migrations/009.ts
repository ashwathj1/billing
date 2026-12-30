export const suppliers = `
CREATE TABLE suppliers(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE COLLATE NOCASE,hash TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,failures INTEGER NOT NULL DEFAULT 0,locked_until TEXT);
ALTER TABLE dining_orders ADD COLUMN supplier_id INTEGER REFERENCES suppliers(id);
PRAGMA user_version=9;
`
