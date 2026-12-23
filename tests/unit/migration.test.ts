import { it, expect } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import Database from 'better-sqlite3'
import { schema } from '../../src/main/db/migrations/001'
import { open } from '../../src/main/db'
it('upgrades an existing v1 register without losing its counters', () => {
  const root = mkdtempSync(join(tmpdir(), 'stall-migration-'))
  const file = join(root, 'old.sqlite')
  const old = new Database(file)
  old.exec(schema)
  old.prepare('INSERT INTO counters VALUES(?,?)').run('2026-12-22', 15)
  old.close()
  const db = open(file)
  try {
    expect(db.pragma('user_version', { simple: true })).toBe(4)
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
      'DROP TABLE kitchen_tickets; DROP TABLE dining_lines; DROP TABLE dining_orders; DROP TABLE dining_tables; ALTER TABLE products DROP COLUMN available; ALTER TABLE products DROP COLUMN exempt; ALTER TABLE bills DROP COLUMN adjustments; DROP INDEX product_code; DROP INDEX sales_reference; ALTER TABLE products DROP COLUMN code; ALTER TABLE bills DROP COLUMN order_json; ALTER TABLE bills DROP COLUMN reference; DROP TABLE print_jobs; PRAGMA user_version=1;',
    )
    old.close()
    restore(c, legacy)
    expect(c.db.pragma('user_version', { simple: true })).toBe(4)
    expect(routes.start(c, undefined).setup).toBe(false)
    expect(c.db.prepare('SELECT * FROM print_jobs').all()).toEqual([])
  } finally {
    c.db.close()
    rmSync(root, { recursive: true, force: true })
  }
})
