import { customer58 } from '../../print/templates/customer58'
import { customer80 } from '../../print/templates/customer80'
import { kitchen58 } from '../../print/templates/kitchen58'
import { kitchen80 } from '../../print/templates/kitchen80'
import { auditCopy58 } from '../../print/templates/auditCopy58'
import { auditCopy80 } from '../../print/templates/auditCopy80'
import { Copy, escapeHtml } from '../../print/templates/layout'
import { DB, log, settings } from '../db'
import { Bill } from '../../shared/bill'
import { Shop, User } from '../../shared/model'
import { bill } from './billing'
import { en as t } from '../../shared/en'
export type Printer = {
  list: () => Promise<string[]>
  send: (copy: Copy, s: Shop) => Promise<void | string>
}
type Pending = {
  bill_id: number
  owner: number
  snapshot_json: string
  duplicate: number
  next_copy: number
  plan_json: string | null
}
export type PrintContext = { db: DB; printer?: Printer; printing?: boolean }
type Plan = { width: 58 | 80; kinds: ('customer' | 'kitchen' | 'shop')[] }
function plan(s: Shop): Plan {
  return { width: s.width, kinds: [...Array(s.customerCopies ?? 1).fill('customer'), ...Array(s.shopCopies ?? 1).fill('shop')] }
}
export function copies(b: Bill, s: Shop, duplicate = false, p = plan(s)) {
  const templates = p.width === 58 ? {customer:customer58,kitchen:kitchen58,shop:auditCopy58} : {customer:customer80,kitchen:kitchen80,shop:auditCopy80}
  return p.kinds.map(kind => templates[kind](b, {...s,width:p.width}, duplicate))
}
export function enqueue(c: PrintContext, u: User, b: Bill, duplicate = false) {
  c.db
    .prepare(
      'INSERT OR REPLACE INTO print_jobs(bill_id,owner,snapshot_json,duplicate,next_copy,plan_json) VALUES(?,?,?,?,0,?)',
    )
    .run(b.id, u.id, JSON.stringify(b), +duplicate, JSON.stringify(plan(settings(c.db))))
}
export function pending(c: PrintContext, u: User) {
  const rows = c.db
    .prepare(
      'SELECT * FROM print_jobs ' +
        (u.role === 'admin' ? '' : 'WHERE owner=? ') +
        'ORDER BY bill_id DESC',
    )
    .all(...(u.role === 'admin' ? [] : [u.id])) as Pending[]
  return rows.map((r) => ({
    id: r.bill_id,
    bill_no: (JSON.parse(r.snapshot_json) as Bill).bill_no,
    next: r.next_copy,
  }))
}
export async function print(c: PrintContext, u: User, b: Bill, duplicate = false, retry = false) {
  if (c.printing) throw Error(t.busyPrinter)
  if (!retry) enqueue(c, u, b, duplicate)
  const job = c.db.prepare('SELECT * FROM print_jobs WHERE bill_id=?').get(b.id) as
    | Pending
    | undefined
  if (!job || (job.owner !== u.id && u.role !== 'admin')) throw Error(t.noJob)
  c.printing = true
  try {
    const shop = settings(c.db)
    const savedPlan: Plan = job.plan_json ? JSON.parse(job.plan_json) : {width:shop.width,kinds:['customer','kitchen','shop']}
    const pages = copies(JSON.parse(job.snapshot_json), shop, !!job.duplicate, savedPlan)
    let pdf = ''
    if (!c.printer) throw Error(t.printFail)
    for (; job.next_copy < pages.length; job.next_copy++) {
      const page = pages[job.next_copy]
      page.fileName = (b.reference || b.bill_no) + '-' + page.title + '-' + (job.next_copy+1)
      const target = {...shop,width:savedPlan.width,printer:savedPlan.kinds[job.next_copy] === 'kitchen' && shop.kitchenPrinter ? shop.kitchenPrinter : shop.printer}
      const folder = await c.printer.send(page, target)
      if(folder) pdf = folder
      c.db.prepare('UPDATE print_jobs SET next_copy=? WHERE bill_id=?').run(job.next_copy + 1, b.id)
    }
    c.db.prepare('DELETE FROM print_jobs WHERE bill_id=?').run(b.id)
    return { bill: b, failure: '', pdf }
  } catch (e) {
    return {
      bill: b,
      failure: t.printFail + ' · ' + (e instanceof Error ? e.message : ''),
    }
  } finally {
    c.printing = false
  }
}
export function reprint(c: PrintContext, u: User, id: number) {
  if (c.printing) throw Error(t.busyPrinter)
  const b = bill(c.db, id)
  if(b.payment_state!=='PAID') throw Error('Payment must be confirmed first.')
  c.db.transaction(() => {
    log(c.db, u, 'REPRINT', 'bill', id, undefined, { bill_no: b.bill_no }, t.duplicate)
    enqueue(c, u, b, true)
  })()
  return print(c, u, b, true, true)
}
export function retry(c: PrintContext, u: User, id: number) {
  const job = c.db.prepare('SELECT * FROM print_jobs WHERE bill_id=?').get(id) as
    | Pending
    | undefined
  if (!job || (job.owner !== u.id && u.role !== 'admin')) throw Error(t.noJob)
  return print(c, u, JSON.parse(job.snapshot_json), !!job.duplicate, true)
}
export async function testPrint(c: PrintContext, override?: Shop) {
  if (c.printing) throw Error(t.busyPrinter)
  const s = override ?? settings(c.db)
  if (!c.printer) throw Error(t.printFail)
  c.printing = true
  try {
    return await c.printer.send(
      {
        title: t.test,
        html:
          '<!doctype html><meta charset="utf-8"><style>@page{margin:0}*{box-sizing:border-box}body{width:' +
          (s.width === 58 ? 48 : 72) +
          'mm;margin:2mm ' +
          (s.width === 58 ? 5 : 4) +
          'mm;font:12pt/1.4 monospace;overflow-wrap:anywhere;text-align:center}</style><b>' +
          escapeHtml(s.name) +
          '</b><p>' +
          t.test +
          '</p><p>' +
          s.width +
          ' mm</p><hr><p>0123456789<br>ABCDEFGHIJKLMNOPQRSTUVWXYZ</p>',
        raw: Buffer.from('\x1b@' + t.test + ' ' + s.width + ' mm\n0123456789\n\n\n\n\x1dV\x00'),
        rows: [t.test],
      },
      s,
    )
  } finally {
    c.printing = false
  }
}
