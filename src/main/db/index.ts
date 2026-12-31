import { printPlan } from './migrations/012'
import { menuImages } from './migrations/011'
import { payments } from './migrations/010'
import { suppliers } from './migrations/009'
import { orderBilling } from './migrations/008'
import { inclusiveMenu } from './migrations/007'
import { service } from './migrations/005'
import { dining } from './migrations/004'
import { en as labels } from '../../shared/en'
import { salesEntry } from './migrations/003'
import Database from 'better-sqlite3'
import { schema } from './migrations/001'
import { unifyDining } from './migrations/006'
import { printJobs } from './migrations/002'
import { now, Shop, User } from '../../shared/model'
export type DB = Database.Database
export function open(file: string) {
  const db = new Database(file)
  db.pragma('foreign_keys = ON')
  db.pragma('journal_mode = WAL')
  db.pragma('synchronous = FULL')
  migrate(db)
  return db
}
export function migrate(db: DB) {
  const migrations = [schema, printJobs, salesEntry, dining, service]
  const version = Number(db.pragma('user_version', { simple: true }))
  if (version < 0 || version > 12) throw Error(labels.unsupported)
  db.transaction(() => {
    for (const sql of migrations.slice(version)) db.exec(sql)
    if (version < 6) unifyDining(db)
    if (version < 7) db.exec(inclusiveMenu)
    if (version < 8) db.exec(orderBilling)
    if (version < 9) db.exec(suppliers)
    if (version < 10) db.exec(payments)
    if (version < 11) db.exec(menuImages)
    if (version < 12) db.exec(printPlan)
  })()
}
export function setting(db: DB, key: string) {
  return (
    db.prepare('SELECT value FROM settings WHERE key=?').get(key) as { value: string } | undefined
  )?.value
}
export function set(db: DB, key: string, value: string) {
  db.prepare('INSERT OR REPLACE INTO settings VALUES (?,?)').run(key, value)
}
export function settings(db: DB): Shop {
  return JSON.parse(setting(db, 'shop')!)
}
export function log(
  db: DB,
  u: User,
  action: string,
  entity: string,
  id: number | null,
  old?: unknown,
  next?: unknown,
  reason?: string,
) {
  db.prepare(
    'INSERT INTO activity_log(at,user_id,user_name,action,entity,entity_id,old_json,new_json,reason) VALUES(?,?,?,?,?,?,?,?,?)',
  ).run(
    now(),
    u.id,
    u.name,
    action,
    entity,
    id,
    JSON.stringify(old) ?? null,
    JSON.stringify(next) ?? null,
    reason ?? null,
  )
}
