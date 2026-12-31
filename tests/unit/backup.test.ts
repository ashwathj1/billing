import { mkdtempSync, rmSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { it, expect, vi } from 'vitest'
import { admin, register, options, item } from './helpers'
import { routes } from '../../src/main/ipc'
import { daily, restore } from '../../src/main/services/backup'
import { settings } from '../../src/main/db'
it('locks idle sessions even on direct handler calls', () => {
  const { c } = register()
  vi.useFakeTimers()
  try {
    vi.setSystemTime(Date.now() + 590000)
    routes.touch(c, undefined)
    vi.setSystemTime(Date.now() + 601000)
    expect(() => routes.products(c, undefined)).toThrow('Access denied')
    expect(routes.start(c, undefined).user).toBeUndefined()
  } finally {
    vi.useRealTimers()
  }
})
it('seeds once, rotates daily backups, rejects invalid files and round trips the entire register', async () => {
  const root = mkdtempSync(join(tmpdir(), 'stall-')),
    folder = join(root, 'backups')
  const c = admin(join(root, 'live.sqlite'))
  try {
    c.seeding = true
    routes.seed(c, ['1234', '4567'])
    expect(routes.products(c, undefined)).toHaveLength(0)
    routes.saveProduct(c, item)
    const id = routes.staff(c, undefined)[0].id
    routes.saveSettings(c, { ...settings(c.db), folder })
    routes.logout(c, undefined)
    routes.login(c, { id, secret: '4567' })
    await routes.create(c, { items: [{ id: 1, qty: '1' }], payment: 'Cash' })
    routes.logout(c, undefined)
    routes.login(c, { secret: options.password })
    for (let i = 1; i <= 32; i++) {
      vi.useFakeTimers()
      vi.setSystemTime(Date.UTC(2025, 0, i))
      daily(c.db)
      daily(c.db)
      vi.useRealTimers()
    }
    expect(readdirSync(folder)).toHaveLength(30)
    const snapshot = () =>
      [
        'users',
        'products',
        'bills',
        'bill_items',
        'counters',
        'settings',
        'activity_log',
        'bill_revisions',
      ].map((table) => c.db.prepare('SELECT * FROM ' + table).all())
    const expected = snapshot()
    const file = routes.backup(c, undefined)
    routes.void(c, { id: 1, reason: 'Torn' })
    const bad = join(root, 'bad.sqlite')
    writeFileSync(bad, 'bad file')
    expect(() => restore(c, bad)).toThrow()
    expect(routes.bill(c, 1).status).toBe('VOIDED')
    c.choose = async () => file
    await routes.restoreBackup(c, undefined)
    expect(c.user).toBeUndefined()
    expect(snapshot()).toEqual(expected)
  } finally {
    vi.useRealTimers()
    c.db.close()
    rmSync(root, { recursive: true, force: true })
  }
})
it('does not reuse numbers after rolling back to an earlier backup', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'stall-restore-'))
  const c = admin(join(folder, 'live.sqlite'))
  try {
    c.seeding = true
    routes.seed(c, ['1234', '4567'])
    expect(routes.products(c, undefined)).toHaveLength(0)
    routes.saveProduct(c, item)
    routes.saveSettings(c, { ...settings(c.db), folder })
    const file = routes.backup(c, undefined)
    const input = { items: [{ id: 1, qty: '1' }], payment: 'UPI' as const }
    routes.logout(c, undefined)
    routes.login(c, { id: 2, secret: '1234' })
    const first = await routes.create(c, input)
    routes.logout(c, undefined)
    routes.login(c, { secret: options.password })
    restore(c, file)
    routes.login(c, { id: 2, secret: '1234' })
    const second = await routes.create(c, input)
    expect(second.bill.bill_no).not.toBe(first.bill.bill_no)
  } finally {
    c.db.close()
    rmSync(folder, { recursive: true, force: true })
  }
})

it('rejects restore while a terminal payment is unresolved',()=>{
 const {c}=register()
 c.db.prepare("INSERT INTO bills(bill_no,bill_date,created_at,biller_id,biller_name_snapshot,inclusive,subtotal_paise,cgst_paise,sgst_paise,round_off_paise,total_paise,payment_mode,amount_received_paise,payment_state) VALUES('test','2027-01-01','2027-01-01',?,'Ani',1,0,0,0,0,0,'UPI',0,'PENDING')").run(c.user!.id)
 expect(()=>restore(c,'missing.sqlite')).toThrow('Resolve pending')
})
