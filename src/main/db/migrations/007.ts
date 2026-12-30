export const inclusiveMenu = `
UPDATE products SET gst_percent='5' WHERE gst_percent='10' AND hsn='REVIEW';
UPDATE settings SET value=json_set(value,'$.inclusive',json('true')) WHERE key='shop';
PRAGMA user_version=7;
`
