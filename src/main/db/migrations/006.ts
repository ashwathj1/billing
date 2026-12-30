import type { DB } from '..'

// Both released version-5 layouts are upgraded by inspecting their actual columns.
export function unifyDining(db: DB) {
  const columns = new Set((db.pragma('table_info(dining_orders)') as { name: string }[]).map(c => c.name))
  const definitions: Record<string, string> = {
    customer: "TEXT NOT NULL DEFAULT ''",
    service: "TEXT NOT NULL DEFAULT 'Dine-in' CHECK(service IN ('Dine-in','Takeaway'))",
    stage: "TEXT NOT NULL DEFAULT 'New' CHECK(stage IN ('New','Preparing','Ready','Served'))",
    source: "TEXT NOT NULL DEFAULT 'staff' CHECK(source IN ('customer','staff'))",
    status: "TEXT NOT NULL DEFAULT 'ACCEPTED' CHECK(status IN ('PENDING','ACCEPTED','READY','SERVED','REJECTED'))",
    handled_by: 'INTEGER REFERENCES users(id)',
    handled_at: 'TEXT',
  }
  for (const [name, definition] of Object.entries(definitions)) {
    if (!columns.has(name)) db.exec(`ALTER TABLE dining_orders ADD COLUMN ${name} ${definition}`)
  }
  if (!columns.has('status')) {
    db.exec("UPDATE dining_orders SET source=CASE WHEN customer<>'' THEN 'customer' ELSE 'staff' END, status=CASE stage WHEN 'Ready' THEN 'READY' WHEN 'Served' THEN 'SERVED' ELSE 'ACCEPTED' END")
  }
  if (!columns.has('stage')) {
    db.exec("UPDATE dining_orders SET stage=CASE status WHEN 'READY' THEN 'Ready' WHEN 'SERVED' THEN 'Served' ELSE 'New' END")
  }
  db.exec('CREATE INDEX IF NOT EXISTS dining_stage ON dining_orders(stage,id); CREATE INDEX IF NOT EXISTS dining_orders_status ON dining_orders(status); PRAGMA user_version=6;')
}
