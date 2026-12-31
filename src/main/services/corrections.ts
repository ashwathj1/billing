import { en as labels } from '../../shared/en'
import { z } from 'zod'
import { DB, log } from '../db'
import { now, User } from '../../shared/model'
import { Activity, Bill, RecordRow, revision } from '../../shared/bill'
import { bill, quote, saveItems } from './billing'
export function find(db: DB, text: string) {
  const pattern = '%' + text + '%'
  return db
    .prepare(
      'SELECT * FROM bills WHERE bill_no LIKE ? OR biller_name_snapshot LIKE ? OR reference LIKE ? ORDER BY id DESC LIMIT 200',
    )
    .all(pattern, pattern, pattern) as RecordRow[]
}
export function preview(db: DB, v: z.infer<typeof revision>) {
  const old = bill(db, v.id)
  if (old.payment_state !== 'PAID' || old.status === 'VOIDED' || old.edited_count !== v.version) throw Error(labels.stale)
  const next = quote(db, v.items, old)
  return { old, next, difference: next.total_paise - old.total_paise }
}
export function edit(db: DB, u: User, v: z.infer<typeof revision>, reason: string) {
  return db
    .transaction(() => {
      const { old, next: q, difference } = preview(db, v)
      db.prepare(
        'INSERT INTO bill_revisions(bill_id,revision_no,snapshot_json,changed_by,changed_at,reason) VALUES(?,?,?,?,?,?)',
      ).run(v.id, v.version + 1, JSON.stringify(old), u.id, now(), reason)
      db.prepare(
        "UPDATE bills SET subtotal_paise=?,cgst_paise=?,sgst_paise=?,round_off_paise=?,total_paise=?,amount_received_paise=?,status='EDITED',edited_count=edited_count+1 WHERE id=?",
      ).run(
        q.subtotal_paise,
        q.cgst_paise,
        q.sgst_paise,
        q.round_off_paise,
        q.total_paise,
        q.total_paise,
        v.id,
      )
      db.prepare('DELETE FROM bill_items WHERE bill_id=?').run(v.id)
      db.prepare('UPDATE bills SET adjustments=? WHERE id=?').run(
        JSON.stringify(q.adjustments),
        v.id,
      )
      saveItems(db, v.id, q.items)
      const current = bill(db, v.id)
      log(db, u, 'EDIT', 'bill', v.id, old, current, reason)
      return { bill: current, difference }
    })
    .immediate()
}
export function changeStatus(db: DB, u: User, id: number, reason?: string) {
  return db
    .transaction(() => {
      const old = bill(db, id)
      if(old.payment_state==='PENDING') throw Error('Resolve the terminal payment before voiding this bill.')
      if ((old.status === 'VOIDED') === !!reason) throw Error(labels.statusError)
      db.prepare('UPDATE bills SET status=?,void_reason=?,voided_at=?,voided_by=? WHERE id=?').run(
        reason ? 'VOIDED' : 'ACTIVE',
        reason ?? null,
        reason ? now() : null,
        reason ? u.id : null,
        id,
      )
      const current = bill(db, id)
      log(db, u, reason ? 'VOID' : 'RESTORE', 'bill', id, old, current, reason)
      return current
    })
    .immediate()
}
export function history(db: DB, id: number) {
  const rows = db
    .prepare('SELECT * FROM bill_revisions WHERE bill_id=? ORDER BY revision_no DESC')
    .all(id) as { changed_at: string; reason: string; snapshot_json: string; revision_no: number }[]
  return rows.map((r) => ({ ...r, bill: JSON.parse(r.snapshot_json) as Bill }))
}
export function activity(db: DB, before: number) {
  return db
    .prepare('SELECT * FROM activity_log WHERE id<? ORDER BY id DESC LIMIT 100')
    .all(before) as Activity[]
}
