import { z } from 'zod'
import { DB } from '../db'
import { id } from '../../shared/model'
import { payments, statuses, RecordRow } from '../../shared/bill'
import { scaled, decimal } from '../../shared/money'
import { en as t } from '../../shared/en'
export const period = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])(-([012]\d|3[01]))?$/)
export const filters = z.object({
  period,
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  sort: z.enum(["number","amount","cashier"]).optional(),
  details: z.boolean().optional(),
  biller: id.optional(),
  payment: z.enum(payments).optional(),
  status: z.enum(statuses).optional(),
})
type Filter = z.infer<typeof filters>
function sum(rows: RecordRow[]) {
  const valid = rows.filter((r) => r.status !== 'VOIDED' && (!r.payment_state || r.payment_state==='PAID'))
  return {
    count: rows.length,
    cgst: valid.reduce((n,r)=>n+r.cgst_paise,0),
    sgst: valid.reduce((n,r)=>n+r.sgst_paise,0),
    manual: valid.filter(r=>r.manual_override).length,
    voided: rows.filter(r=>r.status==='VOIDED').length,
    edited: rows.filter((r) => r.status === 'EDITED').length,
    sales: valid.reduce((n, r) => n + r.total_paise, 0),
    gst: valid.reduce((n, r) => n + r.cgst_paise + r.sgst_paise, 0),
  }
}
function gaps(db: DB, prefix: string, rows: RecordRow[]) {
  const counters = db.prepare('SELECT * FROM counters WHERE date LIKE ? OR date=?').all(prefix, prefix.slice(0,4)) as {
    date: string
    last_seq: number
  }[]
  const ids = new Set((db.prepare('SELECT bill_no FROM bills').all() as {bill_no:string}[]).map(r=>r.bill_no))
  const missing: string[] = []
  for (const { date, last_seq } of counters) {
    for (let n = 1; n <= last_seq; n++) {
      const key = date.length === 4 ? date.slice(2) + String(n).padStart(4,'0') : 'SS-' + date.replaceAll('-', '') + '-' + String(n).padStart(4, '0')
      if (!ids.has(key)) missing.push(key)
    }
  }
  return missing
}
function topProducts(db: DB, prefix: string, valid: Set<number>) {
  const items = db
    .prepare(
      'SELECT bill_id,product_id,name,unit,qty,line_total_paise FROM bill_items JOIN bills ON bills.id=bill_id WHERE bill_date LIKE ?',
    )
    .all(prefix) as {
    bill_id: number
    product_id: number
    name: string
    unit: string
    qty: string
    line_total_paise: number
  }[]
  const groups = new Map<string, { name: string; unit: string; qty: number; sales: number }>()
  for (const i of items) {
    if (!valid.has(i.bill_id)) continue
    const k = i.product_id + '-' + i.unit
    const row = groups.get(k) ?? { name: i.name, unit: i.unit, qty: 0, sales: 0 }
    row.sales += i.line_total_paise
    row.qty += scaled(i.qty, 3)
    groups.set(k, row)
  }
  return [...groups.values()].sort((a, b) => b.sales - a.sales)
}
export function report(db: DB, f: Filter) {
  const prefix = f.period + '%'
  const all = db
    .prepare("SELECT * FROM bills WHERE payment_state='PAID' AND bill_date BETWEEN ? AND ? ORDER BY id DESC")
    .all(f.from ?? f.period, f.to ?? f.period+'~') as RecordRow[]
  const rows = all.filter(
    (r) =>
      (!f.biller || r.biller_id === f.biller) &&
      (!f.payment || r.payment_mode === f.payment) &&
      (!f.status || r.status === f.status),
  )
  rows.sort((a,b)=> a.bill_date.localeCompare(b.bill_date) || (f.sort==='amount' ? a.total_paise-b.total_paise : f.sort==='cashier' ? a.biller_name_snapshot.localeCompare(b.biller_name_snapshot) : a.bill_no.localeCompare(b.bill_no,undefined,{numeric:true})))
  const staff = new Map<number, string>()
  for (const r of all) if (!staff.has(r.biller_id)) staff.set(r.biller_id, r.biller_name_snapshot)
  const valid = rows.filter((x) => x.status !== 'VOIDED' && (!x.payment_state || x.payment_state==='PAID'))
  return {
    rows,
    days: [...new Set(rows.map(r=>r.bill_date))].map(date=>({date,rows:rows.filter(r=>r.bill_date===date),totals:sum(rows.filter(r=>r.bill_date===date))})),
    items: f.details ? rows.flatMap(r=>(db.prepare("SELECT bill_id,name,qty,line_total_paise FROM bill_items WHERE bill_id=?").all(r.id) as {bill_id:number;name:string;qty:string;line_total_paise:number}[])) : [],
    service: ["Restaurant","Parcel"].map(name=>({name,...sum(valid.filter(r=>{const raw=(r as RecordRow & {order_json?:string}).order_json;return (raw ? JSON.parse(raw).mode : "Restaurant")===name}))})),
    totals: sum(rows),
    gaps: gaps(db, prefix, all),
    staff: [...staff].map(([id, name]) => ({
      id,
      name,
      ...sum(valid.filter((r) => r.biller_id === id)),
    })),
    payments: payments.map((name) => ({
      name,
      ...sum(valid.filter((r) => r.payment_mode === name)),
    })),
    products: topProducts(db, "%", new Set(valid.map((r) => r.id))),
  }
}
export function registerRows(db: DB, month: string) {
  const { rows } = report(db, { period: month })
  return [
    [
      t.number,
      t.time,
      t.biller,
      'ID',
      t.payment,
      t.status,
      t.taxable,
      t.cgst,
      t.sgst,
      t.round,
      t.total,
      t.reason,
    ],
    ...rows.map((r) => [
      r.bill_no,
      r.created_at.slice(0, 19).replace('T', ' '),
      r.biller_name_snapshot,
      String(r.biller_id),
      r.payment_mode,
      r.status,
      ...[r.subtotal_paise, r.cgst_paise, r.sgst_paise, r.round_off_paise, r.total_paise].map(
        decimal,
      ),
      r.void_reason ?? '',
    ]),
  ]
}

export function monthlyDaily(db: DB, month: string) {
  const bills = db.prepare("SELECT * FROM bills WHERE payment_state='PAID' AND bill_date LIKE ? ORDER BY bill_date,id").all(month + '%') as RecordRow[]
  const active = bills.filter((b) => b.status !== 'VOIDED' && (!b.payment_state || b.payment_state==='PAID'))
  const days = [...new Set(bills.map((b) => b.bill_date))].map((date) => {
    const list = active.filter((b) => b.bill_date === date)
    const ids = list.map((b) => b.id)
    const products = ids.length ? db.prepare(`SELECT name,unit,SUM(CAST(ROUND(CAST(qty AS REAL)*1000) AS INTEGER)) qty_milli, SUM(line_total_paise) sales FROM bill_items WHERE bill_id IN (${ids.map(() => '?').join(',')}) GROUP BY product_id,name,unit ORDER BY name`).all(...ids) as {name:string;unit:string;qty_milli:number;sales:number}[] : []
    return { date, bills: list.length, sales: list.reduce((s,b)=>s+b.total_paise,0), gst: list.reduce((s,b)=>s+b.cgst_paise+b.sgst_paise,0), products }
  })
  return days
}

export function selectedRows(db: DB, f: Filter) {
 const r=report(db,f)
 const rows=[['Date / number','Cashier / item','Payment','Status','Taxable','CGST','SGST','Total','Reference / override']]
 rows.push(['TOTAL','','','Paid non-void sales','',decimal(r.totals.cgst),decimal(r.totals.sgst),decimal(r.totals.sales),String(r.totals.manual)+' manual'])
 for(const day of r.days) {
  rows.push([day.date,'Day total','','','','','',decimal(day.totals.sales),''])
  for(const b of day.rows) {
   rows.push([b.bill_no,b.biller_name_snapshot,b.payment_mode,b.status+' / '+b.payment_state,decimal(b.subtotal_paise),decimal(b.cgst_paise),decimal(b.sgst_paise),decimal(b.total_paise),(b.manual_override?'MANUAL: ':'')+(b.payment_reference??'')])
   for(const i of r.items.filter(i=>i.bill_id===b.id)) rows.push(['',i.name+' x '+i.qty,'','','','','',decimal(i.line_total_paise),''])
  }
 }
 return rows
}
