export const payments = `
ALTER TABLE bills ADD COLUMN payment_state TEXT NOT NULL DEFAULT 'PAID';
ALTER TABLE bills ADD COLUMN payment_reference TEXT NOT NULL DEFAULT '';
ALTER TABLE bills ADD COLUMN manual_override INTEGER NOT NULL DEFAULT 0;
ALTER TABLE bills ADD COLUMN request_id TEXT;
CREATE UNIQUE INDEX bill_request ON bills(request_id);
CREATE TABLE payment_attempts(id TEXT PRIMARY KEY,bill_id INTEGER NOT NULL REFERENCES bills(id),state TEXT NOT NULL,configuration TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE INDEX attempts_bill ON payment_attempts(bill_id);
CREATE TABLE terminal_simulator(id TEXT PRIMARY KEY,state TEXT NOT NULL,amount_paise INTEGER NOT NULL);
PRAGMA user_version=10;
`
