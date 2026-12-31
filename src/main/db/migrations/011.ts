export const menuImages = `
ALTER TABLE products ADD COLUMN photo TEXT NOT NULL DEFAULT '';
PRAGMA user_version=11;
`
