export const schema = `
CREATE TABLE users(
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL COLLATE NOCASE UNIQUE, role TEXT NOT NULL CHECK(role in ('admin','biller')),
 pin_or_password_hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, failed_attempts INTEGER NOT NULL DEFAULT 0,
 locked_until TEXT, created_at TEXT NOT NULL);
CREATE UNIQUE INDEX one_admin ON users(role) WHERE role='admin';
CREATE TABLE products(
 id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE, category TEXT NOT NULL, unit TEXT NOT NULL,
 price_paise INTEGER NOT NULL CHECK(price_paise>=0), gst_percent TEXT NOT NULL, hsn TEXT NOT NULL, kitchen_note TEXT NOT NULL,
 quick_tap INTEGER NOT NULL, active INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE bills(
 id INTEGER PRIMARY KEY, bill_no TEXT UNIQUE NOT NULL,bill_date TEXT NOT NULL,created_at TEXT NOT NULL,
 biller_id INTEGER NOT NULL REFERENCES users(id),biller_name_snapshot TEXT NOT NULL, inclusive INTEGER NOT NULL,
 subtotal_paise INTEGER NOT NULL,cgst_paise INTEGER NOT NULL,sgst_paise INTEGER NOT NULL,round_off_paise INTEGER NOT NULL,total_paise INTEGER NOT NULL,
 payment_mode TEXT NOT NULL CHECK(payment_mode IN ('Cash','UPI','Card')),amount_received_paise INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','EDITED','VOIDED')),void_reason TEXT,voided_by INTEGER REFERENCES users(id),
 voided_at TEXT,edited_count INTEGER NOT NULL DEFAULT 0);
CREATE INDEX bill_date ON bills(bill_date);
CREATE INDEX bill_user ON bills(biller_id);
CREATE INDEX bill_status ON bills(status);
CREATE TABLE bill_items(
 id INTEGER PRIMARY KEY, bill_id INTEGER NOT NULL REFERENCES bills(id),product_id INTEGER NOT NULL REFERENCES products(id),
 name TEXT NOT NULL, unit TEXT NOT NULL,qty TEXT NOT NULL, rate_paise INTEGER NOT NULL,gst_percent TEXT NOT NULL,hsn TEXT NOT NULL,
 taxable_paise INTEGER NOT NULL,cgst_paise INTEGER NOT NULL,sgst_paise INTEGER NOT NULL,line_total_paise INTEGER NOT NULL,kitchen_note TEXT NOT NULL);
CREATE INDEX item_bill ON bill_items(bill_id);
CREATE TABLE bill_revisions(
 id INTEGER PRIMARY KEY,bill_id INTEGER NOT NULL REFERENCES bills(id),revision_no INTEGER NOT NULL,snapshot_json TEXT NOT NULL,
 changed_by INTEGER NOT NULL REFERENCES users(id), changed_at TEXT NOT NULL,reason TEXT NOT NULL, UNIQUE(bill_id,revision_no));
CREATE TABLE activity_log(
 id INTEGER PRIMARY KEY,at TEXT NOT NULL,user_id INTEGER,user_name TEXT NOT NULL,action TEXT NOT NULL,entity TEXT NOT NULL,entity_id INTEGER,
 old_json TEXT,new_json TEXT,reason TEXT);
CREATE TRIGGER immutable_log BEFORE UPDATE ON activity_log BEGIN SELECT RAISE(ABORT,'Immutable log'); END;
CREATE TRIGGER retain_log BEFORE DELETE ON activity_log BEGIN SELECT RAISE(ABORT,'Immutable log'); END;
CREATE TRIGGER retain_bills BEFORE DELETE ON bills BEGIN SELECT RAISE(ABORT,'Retain bills'); END;
CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE counters(date TEXT PRIMARY KEY,last_seq INTEGER NOT NULL);
PRAGMA user_version=1;
`
