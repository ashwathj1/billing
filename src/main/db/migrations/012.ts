export const printPlan = `
ALTER TABLE print_jobs ADD COLUMN plan_json TEXT;
PRAGMA user_version=12;
`
