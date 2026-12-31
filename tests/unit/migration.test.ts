import {admin as adminForRestore} from './helpers'
import {restore as restoreV5} from '../../src/main/services/backup'
﻿import { it, expect } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import Database from 'better-sqlite3'
import { schema } from '../../src/main/db/migrations/001'
import { open } from '../../src/main/db'
import { migrate } from '../../src/main/db'
import { printJobs } from '../../src/main/db/migrations/002'
import { salesEntry } from '../../src/main/db/migrations/003'
import { dining } from '../../src/main/db/migrations/004'
import { service } from '../../src/main/db/migrations/005'

it.each(['stage', 'acceptance'])('upgrades the %s version-5 layout without losing orders', (layout) => {
  const db = new Database(':memory:')
  try {
    db.exec(schema + printJobs + salesEntry + dining)
    if (layout === 'stage') db.exec(service)
    else db.exec("ALTER TABLE dining_orders ADD COLUMN source TEXT NOT NULL DEFAULT 'staff'; ALTER TABLE dining_orders ADD COLUMN status TEXT NOT NULL DEFAULT 'ACCEPTED'; ALTER TABLE dining_orders ADD COLUMN handled_by INTEGER REFERENCES users(id); ALTER TABLE dining_orders ADD COLUMN handled_at TEXT; PRAGMA user_version=5;")
    db.exec("INSERT INTO dining_tables(label) VALUES('1'); INSERT INTO dining_orders(request_id,table_id,waiter,created_at) VALUES('retained',1,'Server','2026-12-30T10:00:00+05:30');")
    if (layout === 'stage') db.exec("UPDATE dining_orders SET stage='Ready',customer='Guest'")
    else db.exec("UPDATE dining_orders SET status='READY',source='customer'")
    migrate(db)
    expect(db.pragma('user_version', { simple: true })).toBe(12)
    expect(db.prepare('SELECT request_id,stage,status,source FROM dining_orders').get()).toEqual({request_id:'retained',stage:'Ready',status:'READY',source:'customer'})
    migrate(db)
    expect(db.prepare('SELECT COUNT(*) n FROM dining_orders').get()).toEqual({n:1})
  } finally { db.close() }
})
it('upgrades an existing v1 register without losing its counters', () => {
  const root = mkdtempSync(join(tmpdir(), 'stall-migration-'))
  const file = join(root, 'old.sqlite')
  const old = new Database(file)
  old.exec(schema)
  old.prepare('INSERT INTO counters VALUES(?,?)').run('2026-12-22', 15)
  old.close()
  const db = open(file)
  try {
    expect(db.pragma('user_version', { simple: true })).toBe(12)
    expect(db.prepare('SELECT last_seq FROM counters').get()).toEqual({
      last_seq: 15,
    })
    expect(db.prepare('SELECT * FROM print_jobs').all()).toEqual([])
  } finally {
    db.close()
    rmSync(root, { recursive: true, force: true })
  }
})

it('restores a v1 backup through the v2 migration and clears old pending print jobs', async () => {
  const { admin } = await import('./helpers')
  const { routes } = await import('../../src/main/ipc')
  const { restore } = await import('../../src/main/services/backup')
  const root = mkdtempSync(join(tmpdir(), 'stall-old-backup-'))
  const c = admin(join(root, 'live.sqlite'))
  const legacy = join(root, 'legacy.sqlite')
  try {
    c.db.prepare('VACUUM INTO ?').run(legacy)
    const old = new Database(legacy)
    old.exec(
      'ALTER TABLE products DROP COLUMN photo; DROP TABLE terminal_simulator; DROP TABLE payment_attempts; DROP INDEX bill_request; ALTER TABLE bills DROP COLUMN payment_state; ALTER TABLE bills DROP COLUMN payment_reference; ALTER TABLE bills DROP COLUMN manual_override; ALTER TABLE bills DROP COLUMN request_id; DROP TABLE suppliers; DROP TABLE kitchen_tickets; DROP TABLE dining_lines; DROP TABLE dining_orders; DROP TABLE dining_tables; ALTER TABLE products DROP COLUMN available; ALTER TABLE products DROP COLUMN exempt; ALTER TABLE bills DROP COLUMN adjustments; DROP INDEX product_code; DROP INDEX sales_reference; ALTER TABLE products DROP COLUMN code; ALTER TABLE bills DROP COLUMN order_json; ALTER TABLE bills DROP COLUMN reference; DROP TABLE print_jobs; PRAGMA user_version=1;',
    )
    old.close()
    restore(c, legacy)
    expect(c.db.pragma('user_version', { simple: true })).toBe(12)
    expect(routes.start(c, undefined).setup).toBe(false)
    expect(c.db.prepare('SELECT * FROM print_jobs').all()).toEqual([])
  } finally {
    c.db.close()
    rmSync(root, { recursive: true, force: true })
  }
})

it.each(['stage','acceptance'])('restores a backup from the %s v5 schema',(layout)=>{
 const root=mkdtempSync(join(tmpdir(),'restore-v5-'))
 const c=adminForRestore(join(root,'live.sqlite'))
 const source=join(root,'backup.sqlite'), old=new Database(source)
 try {
  old.exec(schema+printJobs+salesEntry+dining)
  if(layout==='stage') old.exec(service)
  else old.exec("ALTER TABLE dining_orders ADD COLUMN source TEXT NOT NULL DEFAULT 'staff'; ALTER TABLE dining_orders ADD COLUMN status TEXT NOT NULL DEFAULT 'ACCEPTED'; ALTER TABLE dining_orders ADD COLUMN handled_by INTEGER REFERENCES users(id); ALTER TABLE dining_orders ADD COLUMN handled_at TEXT; PRAGMA user_version=5;")
  for(const table of ['users','settings']) for(const row of c.db.prepare('SELECT * FROM '+table).all() as Record<string,unknown>[]) old.prepare('INSERT INTO '+table+' VALUES('+Object.keys(row).map(()=>'?').join(',')+')').run(...Object.values(row))
  old.close()
  restoreV5(c,source)
  expect(c.db.pragma('user_version',{simple:true})).toBe(12)
 } finally {if(old.open)old.close();c.db.close();rmSync(root,{recursive:true,force:true})}
})
