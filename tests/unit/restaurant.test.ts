import { expect, it } from 'vitest'
import { admin, item, options } from './helpers'
import { routes } from '../../src/main/ipc'
import { settings } from '../../src/main/db'
it('applies shop percentages only to eligible prices, snapshots them and protects product codes', async () => {
  const c = admin()
  const id = routes.saveStaff(c, { name: 'Cashier', pin: '1234', active: true })
  const a = routes.saveProduct(c, { ...item, code: 'G0004' })
  expect(() => routes.saveProduct(c, { ...item, name: 'Another', code: 'g0004' })).toThrow(/code/)
  const b = routes.saveProduct(c, { ...item, name: 'Vadai', exempt: 1 })
  routes.saveSettings(c, { ...settings(c.db), discount: '10', serviceCharge: '5' })
  routes.logout(c, undefined)
  routes.login(c, { id, secret: '1234' })
  const items = [
    { id: a, qty: '2' },
    { id: b, qty: '1' },
  ]
  const order = {
    mode: 'Parcel' as const,
    location: 'GROUND',
    persons: 1,
    table: '1',
    steward: 'P',
    kot: '24',
  }
  expect(() =>
    routes.create(c, { order: { ...order, persons: 0 }, items, payment: 'Cash' }),
  ).toThrow()
  const { bill } = await routes.create(c, { order, items, payment: 'Cash' })
  expect(bill.total_paise).toBe(14700)
  expect(bill.adjustments).toMatchObject({ discountPaise: 1000, servicePaise: 700 })
  routes.logout(c, undefined)
  routes.login(c, { secret: options.password })
  routes.saveSettings(c, { ...settings(c.db), discount: '0', serviceCharge: '0' })
  expect(routes.preview(c, { id: bill.id, version: 0, items }).difference).toBe(0)
  expect(routes.find(c, bill.bill_no)).toHaveLength(1)
  c.db.close()
})
