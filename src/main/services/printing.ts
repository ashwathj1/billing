import { customer58 } from '../../print/templates/customer58'
import { customer80 } from '../../print/templates/customer80'
import { kitchen58 } from '../../print/templates/kitchen58'
import { kitchen80 } from '../../print/templates/kitchen80'
import { auditCopy58 } from '../../print/templates/auditCopy58'
import { auditCopy80 } from '../../print/templates/auditCopy80'
import { Copy } from '../../print/templates/layout'
import { DB, log, settings } from '../db'
import { Bill } from '../../shared/bill'
import { Shop, User } from '../../shared/model'
import { bill } from './billing'
import { en as t } from '../../shared/en'
export type Printer = {
  list: () => Promise<string[]>
  send: (copy: Copy, s: Shop) => Promise<void>
}
type Pending = { bill: Bill; duplicate: boolean; next: number; owner: number }
export type PrintContext = {
  db: DB
  printer?: Printer
  pending?: Map<number, Pending>
  printing?: boolean
}
export function copies(b: Bill, s: Shop, duplicate = false) {
  return (
    s.width === 58 ? [customer58, kitchen58, auditCopy58] : [customer80, kitchen80, auditCopy80]
  ).map((f) => f(b, s, duplicate))
}
export async function print(c: PrintContext, u: User, b: Bill, duplicate = false, retry = false) {
  if (c.printing) throw Error(t.busyPrinter)
  const jobs = (c.pending ??= new Map())
  const job = retry ? jobs.get(b.id) : { bill: b, duplicate, next: 0, owner: u.id }
  if (!job || job.owner !== u.id) throw Error(t.noJob)
  c.printing = true
  try {
    const s = settings(c.db),
      pages = copies(job.bill, s, job.duplicate)
    if (!c.printer) throw Error(t.printFail)
    for (; job.next < pages.length; job.next++) await c.printer.send(pages[job.next], s)
    jobs.delete(b.id)
    return { bill: b, failure: '' }
  } catch (e) {
    jobs.clear()
    jobs.set(b.id, job)
    return { bill: b, failure: t.printFail + ' · ' + (e instanceof Error ? e.message : '') }
  } finally {
    c.printing = false
  }
}
export function reprint(c: PrintContext, u: User, id: number) {
  const b = bill(c.db, id)
  if (c.printing) throw Error(t.busyPrinter)
  log(c.db, u, 'REPRINT', 'bill', id, undefined, { bill_no: b.bill_no }, t.duplicate)
  return print(c, u, b, true)
}
export function retry(c: PrintContext, u: User, id: number) {
  const job = c.pending?.get(id)
  if (!job || job.owner !== u.id) throw Error(t.noJob)
  return print(c, u, job.bill, job.duplicate, true)
}
export async function testPrint(c: PrintContext) {
  const s = settings(c.db)
  if (!c.printer) throw Error(t.printFail)
  await c.printer.send(
    {
      title: t.test,
      html:
        '<style>@page{margin:0}body{font:bold 12pt monospace;text-align:center}</style>' +
        t.test +
        '<br>' +
        s.width +
        ' mm',
      raw: Buffer.from('\x1b@' + t.test + ' ' + s.width + ' mm\n\n\n\n\x1dV\x00'),
      rows: [t.test],
    },
    s,
  )
}
