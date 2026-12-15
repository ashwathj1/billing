import { expect, it } from 'vitest'
import { admin, register, item, options } from './helpers'
import { dispatch, routes } from '../../src/main/ipc'
import { now } from '../../src/shared/model'
import { decimal, paise } from '../../src/shared/money'
import { copies } from '../../src/main/services/printing'
import { settings } from '../../src/main/db'

it('converts decimal rupees and local dates without depending on the workstation timezone', () => {
  expect(now(Date.parse('2026-01-01T18:30:00Z'))).toBe('2026-01-02T00:00:00.000+05:30')
  expect(paise('0.05')).toBe(5)
  expect(paise('410.1')).toBe(41010)
  expect(decimal(-1)).toBe('-0.01')
  for (const value of ['1.123', '1e3', '-10', 'NaN', '']) expect(() => paise(value)).toThrow()
})
it('prevents unauthorized sales, invalid staff, and retains only accounts that have bills', () => {
  const c = admin()
  expect(() => dispatch(c, 'create', { items: [{ id: 1, qty: '1' }], payment: 'Card' })).toThrow(
    /denied/,
  )
  for (const pin of ['123', '1234567', 'a123'])
    expect(() => routes.saveStaff(c, { name: 'ABC', active: true, pin })).toThrow()
  const id = routes.saveStaff(c, { name: 'Test', active: false, pin: '1234' })
  expect(routes.start(c, undefined).billers).toEqual([])
  routes.saveStaff(c, { name: 'Test', id, active: true })
  expect(routes.start(c, undefined).billers[0].id).toBe(id)
  routes.removeStaff(c, id)
  expect(routes.staff(c, undefined)).toHaveLength(0)
})
it('rejects inactive products, forged prices and invalid payments without advancing the counter', async () => {
  const { c, id, productId } = register()
  const items = [{ id: productId, qty: '2' }]
  for (const payload of [
    { items, payment: 'Wire' },
    { items, payment: 'Cash', received: 123.4 },
    { items, payment: 'UPI', biller_id: 7 },
    { items: [], payment: 'Cash' },
  ]) {
    expect(() => dispatch(c, 'create', payload)).toThrow()
  }
  routes.logout(c, undefined)
  routes.login(c, { secret: options.password })
  routes.saveProduct(c, { ...item, id: productId, active: 0 })
  routes.logout(c, undefined)
  routes.login(c, { id, secret: '4242' })
  expect(() => routes.create(c, { items, payment: 'Cash' })).toThrow()
  expect(c.db.prepare('SELECT * FROM counters').all()).toHaveLength(0)
})
it('respects GST mode and snapshots after later changes, groups tax and escapes receipt text', async () => {
  const c = admin()
  const id = routes.saveStaff(c, { name: 'B', active: true, pin: '1234' })
  const one = routes.saveProduct(c, { ...item, name: '<b>Laddu</b>' })
  const two = routes.saveProduct(c, { ...item, name: 'Jalebi', gst_percent: '5.00' })
  routes.saveSettings(c, { ...settings(c.db), inclusive: false })
  routes.logout(c, undefined)
  routes.login(c, { id, secret: '1234' })
  const items = [
    { id: one, qty: '1' },
    { id: two, qty: '1' },
  ]
  const { bill } = await routes.create(c, { items, payment: 'Cash', received: 11000 })
  expect(bill).toMatchObject({
    total_paise: 10500,
    cgst_paise: 250,
    sgst_paise: 250,
    amount_received_paise: 11000,
  })
  const [customer] = copies(bill, settings(c.db))
  expect(customer.html).toContain('&lt;b&gt;Laddu')
  expect(customer.html).toContain('Change 5.00')
  expect(customer.rows.filter((r) => r.startsWith('CGST'))).toEqual(['CGST 2.50   SGST 2.50'])
  routes.logout(c, undefined)
  routes.login(c, { secret: options.password })
  routes.saveSettings(c, { ...settings(c.db), inclusive: true })
  routes.saveProduct(c, { ...item, id: one, price_paise: 10000, active: 0 })
  expect(routes.preview(c, { items, id: bill.id, version: 0 }).difference).toBe(0)
})
it('rolls back the bill and sequence on a failed item insert', () => {
  const { c, productId } = register()
  c.db.exec(
    "CREATE TRIGGER fail_item BEFORE INSERT ON bill_items BEGIN SELECT RAISE(ABORT, 'failure'); END",
  )
  expect(() => routes.create(c, { items: [{ id: productId, qty: '1' }], payment: 'Cash' })).toThrow(
    /failure/,
  )
  for (const table of ['bills', 'bill_items', 'counters'])
    expect(c.db.prepare('SELECT * FROM ' + table).all()).toHaveLength(0)
})
