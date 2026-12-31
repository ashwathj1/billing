import { hotelOnly } from './catalog'
import { tableCart } from './dining'
import { en as labels } from '../../shared/en'
import { z } from 'zod'
import { DB, settings } from '../db'
import { User, Product, now, today } from '../../shared/model'
import { Cart, checkout, Line, Bill, RecordRow } from '../../shared/bill'
import { line, totals } from './gst'
export function quote(db: DB, cart: Cart, old?: Bill) {
  if (new Set(cart.map((i) => i.id)).size !== cart.length) throw Error(labels.duplicateProduct)
  const inclusive = old ? !!old.inclusive : true
  const lookup = db.prepare('SELECT * FROM products WHERE active=1 AND id=? AND ' + hotelOnly)
  const config = settings(db)
  const rates = {
    exactPaise: old ? !!old.adjustments?.exactPaise : !inclusive,
    discount: old ? (old.adjustments?.discount ?? '0') : (config.discount ?? '0'),
    serviceCharge: old ? (old.adjustments?.serviceCharge ?? '0') : (config.serviceCharge ?? '0'),
    discountPaise: 0,
    servicePaise: 0,
    exempt: [...(old?.adjustments?.exempt ?? [])],
  }
  const lines = cart.map((i) => {
    const saved = old?.items.find((x) => x.product_id === i.id)
    if (saved)
      return line({ ...saved, id: i.id, price_paise: saved.rate_paise }, i.qty, inclusive, rates)
    const product = lookup.get(i.id) as Product | undefined
    if (!product) throw Error(labels.unavailable)
    if (product.exempt && !rates.exempt.includes(i.id)) rates.exempt.push(i.id)
    return line(product, i.qty, inclusive, rates)
  })
  return { ...totals(lines, inclusive, rates.exactPaise), adjustments: rates }
}
export function saveItems(db: DB, key: number, items: Line[]) {
  const insert = db.prepare(
    'INSERT INTO bill_items(bill_id,product_id,name,unit,qty,rate_paise,gst_percent,hsn,taxable_paise,cgst_paise,sgst_paise,line_total_paise,kitchen_note) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
  )
  for (const i of items)
    insert.run(
      key,
      i.product_id,
      i.name,
      i.unit,
      i.qty,
      i.rate_paise,
      i.gst_percent,
      i.hsn,
      i.taxable_paise,
      i.cgst_paise,
      i.sgst_paise,
      i.line_total_paise,
      i.kitchen_note,
    )
}
export function bill(db: DB, id: number): Bill {
  const row = db.prepare('SELECT * FROM bills WHERE id=?').get(id) as RecordRow
  if (!row) throw Error(labels.unknownBill)
  return {
    ...row,
    adjustments: JSON.parse(String(row.adjustments || 'null')) ?? undefined,
    order:
      JSON.parse((row as RecordRow & { order_json?: string }).order_json || 'null') ?? undefined,
    items: db.prepare('SELECT * FROM bill_items WHERE bill_id=? ORDER BY id').all(id) as Line[],
  }
}
export function create(db: DB, user: User, v: z.infer<typeof checkout>) {
  return db
    .transaction(() => {
      const at = now(),
        date = at.slice(0, 10)
      const loaded = v.tableId ? tableCart(db,v.tableId) : undefined
      if (loaded && JSON.stringify(loaded.orderIds) !== JSON.stringify(v.orderIds)) throw Error('Table orders changed. Load the table again.')
      if (loaded) {
        const sorted = [...v.items].sort((a,b)=>a.id-b.id)
        if (JSON.stringify(sorted) !== JSON.stringify(loaded.items)) throw Error('Table quantities changed. Load the table again.')
      }
      const q = quote(db, loaded?.items ?? v.items)
      const received = v.received ?? q.total_paise
      if (received < q.total_paise) throw Error(labels.insufficient)
      const counter = db
        .prepare(
          'INSERT INTO counters VALUES(?,1) ON CONFLICT(date) DO UPDATE SET last_seq=last_seq+1 RETURNING last_seq',
        )
        .get(date.slice(0, 4)) as { last_seq: number }
      const no = date.slice(2, 4) + String(counter.last_seq).padStart(4, '0')
      const key = db
        .prepare(
          'INSERT INTO bills(bill_no,bill_date,created_at,biller_id,biller_name_snapshot,inclusive,subtotal_paise,cgst_paise,sgst_paise,round_off_paise,total_paise,payment_mode,amount_received_paise) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
        )
        .run(
          no,
          date,
          at,
          user.id,
          user.name,
          q.inclusive,
          q.subtotal_paise,
          q.cgst_paise,
          q.sgst_paise,
          q.round_off_paise,
          q.total_paise,
          v.payment,
          received,
        )
      db.prepare('UPDATE bills SET adjustments=? WHERE id=?').run(
        JSON.stringify(q.adjustments),
        key.lastInsertRowid,
      )
      if (v.order) {
        const reference = no
        db.prepare('UPDATE bills SET order_json=?,reference=? WHERE id=?').run(
          JSON.stringify(v.order),
          reference,
          key.lastInsertRowid,
        )
      }
      saveItems(db, Number(key.lastInsertRowid), q.items)
      if (loaded) {
        const claim = db.prepare('UPDATE dining_orders SET bill_id=? WHERE id=? AND bill_id IS NULL')
        for (const id of loaded.orderIds) {
          if (claim.run(key.lastInsertRowid,id).changes !== 1) throw Error('Order already billed.')
        }
      }
      return bill(db, Number(key.lastInsertRowid))
    })
    .immediate()
}
export function own(db: DB, u: User) {
  return (
    db
      .prepare('SELECT id FROM bills WHERE bill_date=? AND biller_id=? ORDER BY id DESC')
      .all(today(), u.id) as { id: number }[]
  ).map((x) => bill(db, x.id))
}

export function nextReference(db: DB, offset = 1) {
  const year = today().slice(0, 4)
  const row = db.prepare('SELECT last_seq FROM counters WHERE date=?').get(year) as {last_seq:number} | undefined
  return year.slice(2) + String((row?.last_seq ?? 0) + offset).padStart(4, '0')
}
