import { en as labels } from '../../shared/en'
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import Database from 'better-sqlite3'
import { DB, settings, setting, open, migrate } from '../db'
import { today, now, shop } from '../../shared/model'
import { PrintContext } from './printing'
import type { User } from '../../shared/model'

function snapshot(db: DB, dest: string) {
  const tmp = dest + '.' + randomUUID() + '.tmp'
  try {
    db.prepare('VACUUM INTO ?').run(tmp)
    renameSync(tmp, dest)
  } finally {
    rmSync(tmp, { force: true })
  }
}
export function backup(db: DB, manual = true) {
  const folder = settings(db).folder
  if (!folder) throw Error(labels.needFolder)
  mkdirSync(folder, { recursive: true })
  const stamp = manual ? now().slice(0, 23).replaceAll(':', '-') : today()
  const dest = join(folder, 'SweetStall-' + stamp + '.sqlite')
  if (!manual && existsSync(dest)) return dest
  snapshot(db, dest)
  const files = readdirSync(folder)
    .filter((f) => /^SweetStall-\d{4}-\d\d-\d\d(T\d\d-\d\d-\d\d\.\d{3})?\.sqlite$/.test(f))
    .sort()
    .reverse()
  for (const f of files.slice(30)) rmSync(join(folder, f))
  return dest
}
export function daily(db: DB) {
  if (setting(db, 'shop') && settings(db).folder) backup(db, false)
}
function validate(db: DB, source: string, tmp: string) {
  const other = new Database(source, { readonly: true, fileMustExist: true })
  try {
    const tables =
      "SELECT name,sql FROM sqlite_master WHERE type IN ('table','trigger','index') AND name NOT LIKE 'sqlite_%' ORDER BY name"
    if (
      other.pragma('integrity_check', { simple: true }) !== 'ok' ||
      ![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].includes(Number(other.pragma('user_version', { simple: true }))) ||
      (other.pragma('foreign_key_check') as unknown[]).length ||
      !other.prepare("SELECT id FROM users WHERE role='admin'").get() ||
      !setting(other, 'recovery')
    )
      throw Error(labels.badBackup)
    shop.parse(settings(other))
    snapshot(other, tmp)
    const staged = new Database(tmp)
    try {
      migrate(staged)
      const signature = (source: DB) => (source.prepare(tables).all() as {name:string;sql:string}[]).map(row => {
        if(row.name !== 'dining_orders') return row
        // The two version-five branches created these columns in different orders.
        const columns = (source.pragma('table_info(dining_orders)') as {name:string;type:string;notnull:number;pk:number}[])
          .map(({name,type,notnull,pk})=>({name,type,notnull,pk})).sort((a,b)=>a.name.localeCompare(b.name))
        return {name:row.name,sql:JSON.stringify(columns)}
      })
      if (JSON.stringify(signature(db)) !== JSON.stringify(signature(staged)))
        throw Error(labels.badBackup)
      // Restoring sales must not resurrect old physical print jobs.
      staged.prepare('DELETE FROM print_jobs').run()
    } finally {
      staged.close()
    }
  } finally {
    other.close()
  }
}
export function restore(c: PrintContext & { user?: User }, source: string) {
  const file = c.db.name
  if (c.printing || resolve(source) === resolve(file)) throw Error(labels.restoreBusy)
  if (c.db.prepare("SELECT id FROM bills WHERE payment_state='PENDING' LIMIT 1").get())
    throw Error('Resolve pending terminal payments before restoring a backup.')
  const tmp = file + '.' + randomUUID() + '.restore'
  const safety = join(dirname(file), 'Before-restore-' + randomUUID() + '.sqlite')
  try {
    validate(c.db, source, tmp)
    // A rollback must never reissue a number from the current register.
    const counters = c.db.prepare('SELECT * FROM counters').all() as {
      date: string
      last_seq: number
    }[]
    const target = new Database(tmp)
    try {
      const reserve = target.prepare(
        'INSERT INTO counters(date,last_seq) VALUES(?,?) ON CONFLICT(date) DO UPDATE SET last_seq=max(last_seq,excluded.last_seq)',
      )
      target.transaction(() => {
        for (const row of counters) reserve.run(row.date, row.last_seq)
      })()
    } finally {
      target.close()
    }
    snapshot(c.db, safety)
    c.db.pragma('wal_checkpoint(TRUNCATE)')
    c.db.close()
    try {
      renameSync(tmp, file)
    } finally {
      c.db = open(file)
    }
    delete c.user
    return safety
  } finally {
    rmSync(tmp, { force: true })
  }
}
