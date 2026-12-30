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

const selectOrders = `SELECT o.id,o.table_id,o.bill_id,t.label,o.waiter,o.customer,o.service,o.stage,o.source,o.status,o.created_at,k.id ticket,k.sent_at
  FROM dining_orders o JOIN dining_tables t ON o.table_id=t.id
  LEFT JOIN kitchen_tickets k ON k.order_id=o.id`

function withLines(db: DB, row: Omit<DiningOrder, 'lines'>): DiningOrder {
  const lines = db
    .prepare('SELECT name,qty,unit,kitchen_note FROM dining_lines WHERE order_id=? ORDER BY rowid')
    .all(row.id) as DiningOrder['lines']
  return { ...row, lines }
}
export function board(db: DB) {
  const rows = db.prepare(selectOrders + " WHERE o.stage <> 'Served' AND o.status NOT IN ('PENDING','REJECTED') ORDER BY o.id").all() as Omit<DiningOrder, 'lines'>[]
  return rows.map(row => withLines(db, row))
}

export function advance(db: DB, id: number, stage: string, kitchen: boolean) {
  return db.transaction(() => {
  const from = kitchen ? (stage === 'Preparing' ? 'New' : stage === 'Ready' ? 'Preparing' : null)
    : stage === 'Served' ? 'Ready' : null
  if (!from || !Number.isSafeInteger(id) ||
      !db.prepare("UPDATE dining_orders SET stage=? WHERE id=? AND stage=? AND status NOT IN ('PENDING','REJECTED')").run(stage,id,from).changes)
    throw Error('Refresh the order list.')
  if(stage==='Ready' || stage==='Served') db.prepare('UPDATE dining_orders SET status=? WHERE id=?').run(stage.toUpperCase(),id)
  db.prepare('INSERT INTO activity_log(at,user_name,action,entity,entity_id,new_json) VALUES(?,?,?,?,?,?)').run(now(),kitchen ? 'Kitchen' : 'Service','ORDER_STAGE','order',id,JSON.stringify({stage}))
  })()
}

export function inbox(db: DB) {
  const rows = db
    .prepare(selectOrders + " WHERE (o.stage <> 'Served' AND k.sent_at IS NULL) OR k.sent_at>=? OR o.created_at>=? ORDER BY o.id")
    .all(today(),today()) as Omit<DiningOrder, 'lines'>[]
  return rows.map((row) => withLines(db, row))
}

export function accept(db: DB, user: User, id: number) {
  return db.transaction(() => {
  const result = db.prepare("UPDATE dining_orders SET status='ACCEPTED',handled_by=?,handled_at=? WHERE id=? AND status='PENDING'").run(user.id, now(), id)
  if (!result.changes) throw Error(t.noJob)
  log(db, user, 'ORDER_ACCEPTED', 'order', id, { status: 'PENDING' }, { status: 'ACCEPTED' })
  })()
}

export function reject(db: DB, user: User, id: number, reason: string) {
  db.transaction(() => {
    const result = db.prepare("UPDATE dining_orders SET status='REJECTED',handled_by=?,handled_at=? WHERE id=? AND status='PENDING'").run(user.id, now(), id)
    if (!result.changes) throw Error(t.noJob)
    log(db,user,'ORDER_REJECTED','order',id,{status:'PENDING'},{status:'REJECTED'},reason)
  })()
}

export function tableCart(db: DB, tableId: number) {
  const orders = db.prepare("SELECT id FROM dining_orders WHERE table_id=? AND bill_id IS NULL AND status NOT IN ('PENDING','REJECTED') ORDER BY id").all(tableId) as {id:number}[]
  if (!orders.length) throw Error('No accepted unbilled orders for this table.')
  const table = db.prepare('SELECT label FROM dining_tables WHERE id=?').get(tableId) as {label:string}
  const items = db.prepare("SELECT l.product_id id, CAST(SUM(l.qty) AS TEXT) qty FROM dining_lines l JOIN dining_orders o ON o.id=l.order_id WHERE o.table_id=? AND o.bill_id IS NULL AND o.status NOT IN ('PENDING','REJECTED') GROUP BY l.product_id ORDER BY l.product_id").all(tableId) as {id:number;qty:string}[]
  return {tableId,label:table.label,orderIds:orders.map(o=>o.id),items}
}

export async function sendTicket(c: PrintContext, user: User, id: number) {
  if (c.printing) throw Error(t.busyPrinter)
  const { db } = c
  const order = db.transaction(() => {
    db.prepare(
      `INSERT INTO kitchen_tickets(order_id,cashier_id,created_at)
      SELECT id,?,? FROM dining_orders WHERE id=? AND status NOT IN ('PENDING','REJECTED') ON CONFLICT(order_id) DO NOTHING`,
    ).run(user.id, now(), id)
    const row = db.prepare(selectOrders + " WHERE o.id=? AND k.sent_at IS NULL AND o.status NOT IN ('PENDING','REJECTED')").get(id) as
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
