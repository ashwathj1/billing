import { randomUUID } from 'node:crypto'
import { DB, log, settings } from '../db'
import { now, today, User, categories } from '../../shared/model'
import { DiningOrder, DiningTable, Menu, submission, customerRequest } from '../../shared/dining'
import { en as t } from '../../shared/en'
import { hotelOnly } from './catalog'
import { PrintContext } from './printing'
import { ticketCopy } from '../../print/templates/ticket'

const available = 'active=1 AND available=1 AND ' + hotelOnly

export function menu(db: DB): Menu {
  const shop = settings(db)
  const result = {
    name: shop.name, inclusive:shop.inclusive, discount:shop.discount ?? '0', serviceCharge:shop.serviceCharge ?? '0',
    dishes: db
      .prepare(
        `SELECT id,name,category,price_paise,unit,gst_percent,exempt FROM products
      WHERE ${available} ORDER BY category,name`,
      )
      .all() as Menu['dishes'],
  }
  result.dishes.sort((a,b) => categories.indexOf(a.category) - categories.indexOf(b.category))
  return result
}

export function tables(db: DB) {
  return db
    .prepare('SELECT * FROM dining_tables ORDER BY length(label),label')
    .all() as DiningTable[]
}

// Store the permanent table link in the register so printed codes survive restarts and backups.
export function tableLinks(db: DB) {
  return db.transaction(() =>
    tables(db).map((table) => {
      const value = String(table.id)
      const lookup = db.prepare("SELECT key FROM settings WHERE key GLOB 'table-qr-*' AND value=?")
      const existing = lookup.get(value) as { key: string } | undefined
      const key = existing?.key ?? 'table-qr-' + randomUUID()
      if (!existing) db.prepare('INSERT INTO settings(key,value) VALUES(?,?)').run(key, value)
      return { ...table, path: '/t/' + key.slice(9) }
    }),
  )()
}

export function saveTable(db: DB, user: User, label: string, active: boolean) {
  db.transaction(() => {
    const old = db.prepare('SELECT * FROM dining_tables WHERE label=?').get(label)
    const row = db
      .prepare(
        `INSERT INTO dining_tables(label,active) VALUES(?,?)
      ON CONFLICT(label) DO UPDATE SET active=excluded.active RETURNING id`,
      )
      .get(label, +active) as { id: number }
    log(db, user, 'TABLE', 'table', row.id, old, { label, active })
  })()
}

export function submit(db: DB, input: unknown, guest = false) {
  const v = guest ? { ...customerRequest.parse(input), waiter: '' }
    : { ...submission.parse(input), customer: '', service: 'Dine-in' }
  return db
    .transaction(() => {
      const prior = db
        .prepare('SELECT id,table_id FROM dining_orders WHERE request_id=?')
        .get(v.requestId) as { id: number; table_id: number } | undefined
      if (prior && prior.table_id !== v.tableId) throw Error(t.staleOrder)
      if (prior) return prior.id
      if (!db.prepare('SELECT id FROM dining_tables WHERE id=? AND active=1').get(v.tableId))
        throw Error(t.unavailable)
      const order = Number(
        db
          .prepare(
            `INSERT INTO dining_orders(request_id,table_id,waiter,created_at,customer,service,source,status)
      VALUES(?,?,?,?,?,?,?,?)`,
          )
          .run(v.requestId, v.tableId, v.waiter, now(), v.customer, v.service, guest ? 'customer' : 'staff', guest ? 'PENDING' : 'ACCEPTED').lastInsertRowid,
      )
      const insert =
        db.prepare(`INSERT INTO dining_lines(order_id,product_id,name,unit,qty,price_paise,kitchen_note)
      SELECT ?,id,name,unit,?,price_paise,kitchen_note FROM products WHERE id=? AND ${available}`)
      for (const line of v.lines) {
        if (!insert.run(order, line.qty, line.id).changes) throw Error(t.unavailable)
      }
      return order
    })
    .immediate()
}

const selectOrders = `SELECT o.id,t.label,o.waiter,o.customer,o.service,o.stage,o.source,o.status,o.created_at,k.id ticket,k.sent_at
  FROM dining_orders o JOIN dining_tables t ON o.table_id=t.id
  LEFT JOIN kitchen_tickets k ON k.order_id=o.id`

function withLines(db: DB, row: Omit<DiningOrder, 'lines'>): DiningOrder {
  const lines = db
    .prepare('SELECT name,qty,unit,kitchen_note FROM dining_lines WHERE order_id=? ORDER BY rowid')
    .all(row.id) as DiningOrder['lines']
  return { ...row, lines }
}
export function board(db: DB) {
  const rows = db.prepare(selectOrders + " WHERE o.stage <> 'Served' ORDER BY o.id").all() as Omit<DiningOrder, 'lines'>[]
  return rows.map(row => withLines(db, row))
}

export function advance(db: DB, id: number, stage: string, kitchen: boolean) {
  const from = kitchen ? (stage === 'Preparing' ? 'New' : stage === 'Ready' ? 'Preparing' : null)
    : stage === 'Served' ? 'Ready' : null
  if (!from || !Number.isSafeInteger(id) ||
      !db.prepare('UPDATE dining_orders SET stage=? WHERE id=? AND stage=?').run(stage,id,from).changes)
    throw Error('Refresh the order list.')
}

export function inbox(db: DB) {
  const rows = db
    .prepare(selectOrders + " WHERE (o.stage <> 'Served' AND k.sent_at IS NULL) OR k.sent_at>=? OR o.created_at>=? ORDER BY o.id")
    .all(today(),today()) as Omit<DiningOrder, 'lines'>[]
  return rows.map((row) => withLines(db, row))
}

export function accept(db: DB, user: User, id: number) {
  const result = db.prepare("UPDATE dining_orders SET status='ACCEPTED',handled_by=?,handled_at=? WHERE id=? AND status='PENDING'").run(user.id, now(), id)
  if (!result.changes) throw Error(t.noJob)
  log(db, user, 'ORDER_ACCEPTED', 'order', id, { status: 'PENDING' }, { status: 'ACCEPTED' })
}

export async function sendTicket(c: PrintContext, user: User, id: number) {
  if (c.printing) throw Error(t.busyPrinter)
  const { db } = c
  const order = db.transaction(() => {
    db.prepare(
      `INSERT INTO kitchen_tickets(order_id,cashier_id,created_at)
      SELECT id,?,? FROM dining_orders WHERE id=? ON CONFLICT(order_id) DO NOTHING`,
    ).run(user.id, now(), id)
    const row = db.prepare(selectOrders + ' WHERE o.id=? AND k.sent_at IS NULL').get(id) as
      | Omit<DiningOrder, 'lines'>
      | undefined
    if (!row) throw Error(t.noJob)
    log(db, user, 'KOT_ATTEMPT', 'order', id, undefined, { ticket: row.ticket })
    return withLines(db, row)
  })()
  const shop = settings(db)
  c.printing = true
  try {
    if (!c.printer) throw Error(t.noPrinter)
    const folder = await c.printer.send({...ticketCopy(order, shop.width),fileName:"KOT-"+order.ticket}, {
      ...shop,
      printer: shop.kitchenPrinter || shop.printer,
    })
    db.transaction(() => {
      db.prepare('UPDATE kitchen_tickets SET sent_at=? WHERE order_id=?').run(now(), id)
      log(db, user, 'KOT_SENT', 'order', id, undefined, { ticket: order.ticket, pdf:!!folder })
    })()
    return folder
  } finally {
    c.printing = false
  }
}
