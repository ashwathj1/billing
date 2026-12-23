export const printJobs = `
CREATE TABLE print_jobs(
 bill_id INTEGER PRIMARY KEY REFERENCES bills(id), owner INTEGER NOT NULL REFERENCES users(id),
 snapshot_json TEXT NOT NULL, duplicate INTEGER NOT NULL DEFAULT 0,
 next_copy INTEGER NOT NULL DEFAULT 0 CHECK(next_copy BETWEEN 0 AND 3));
PRAGMA user_version=2;
`
