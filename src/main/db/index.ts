import { en as labels } from '../../shared/en'
import Database from 'better-sqlite3'
import { schema } from './migrations/001'
import { printJobs } from './migrations/002'
import { now, Shop, User } from '../../shared/model'
export type DB = Database.Database
export function open(file: string) {
  const db = new Database(file)
  db.pragma('foreign_keys = ON')
  db.pragma('journal_mode = WAL')
  db.pragma('synchronous = FULL')
  const version = db.pragma('user_version', { simple: true })
  if (!version) db.transaction(() => db.exec(schema))()
  else if (version !== 1 && version !== 2) throw Error(labels.unsupported)
  if (version !== 2) db.transaction(() => db.exec(printJobs))()
  return db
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
