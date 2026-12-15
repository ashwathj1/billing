import { en as labels } from '../../shared/en'
import { z } from 'zod'
import { DB, settings } from '../db'
import { User, Product, now, today } from '../../shared/model'
import { Cart, checkout, Line, Bill, RecordRow } from '../../shared/bill'
import { line, totals } from './gst'
export function quote(db: DB, cart: Cart, old?: Bill) {
  if (new Set(cart.map((i) => i.id)).size !== cart.length) throw Error(labels.duplicateProduct)
  const inclusive = old ? !!old.inclusive : settings(db).inclusive
  const lookup = db.prepare('SELECT * FROM products WHERE active=1 AND id=?')
  const lines = cart.map((i) => {
    const saved = old?.items.find((x) => x.product_id === i.id)
    if (saved) return line({ ...saved, id: i.id, price_paise: saved.rate_paise }, i.qty, inclusive)
    const product = lookup.get(i.id) as Product | undefined
    if (!product) throw Error(labels.unavailable)
    return line(product, i.qty, inclusive)
  })
  return totals(lines, inclusive)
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
    items: db.prepare('SELECT * FROM bill_items WHERE bill_id=? ORDER BY id').all(id) as Line[],
  }
}
export function create(db: DB, user: User, v: z.infer<typeof checkout>) {
  return db
    .transaction(() => {
      const at = now(),
        date = at.slice(0, 10)
      const q = quote(db, v.items)
      const received = v.received ?? q.total_paise
      if (received < q.total_paise) throw Error(labels.insufficient)
      const counter = db
        .prepare(
          'INSERT INTO counters VALUES(?,1) ON CONFLICT(date) DO UPDATE SET last_seq=last_seq+1 RETURNING last_seq',
        )
        .get(date) as { last_seq: number }
      const no = 'SS-' + date.replaceAll('-', '') + '-' + String(counter.last_seq).padStart(4, '0')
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
      saveItems(db, Number(key.lastInsertRowid), q.items)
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
