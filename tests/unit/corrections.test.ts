import { it, expect } from 'vitest'
import { item, register, options } from './helpers'
import { routes } from '../../src/main/ipc'
it('revises the bill without renumbering, protects snapshots and records void/restore', async () => {
  const { c, productId } = register()
  const { bill: b } = await routes.create(c, {
    items: [{ id: productId, qty: '1' }],
    payment: 'Card',
  })
  routes.logout(c, undefined)
  routes.login(c, { secret: options.password })
  const next = routes.saveProduct(c, { ...item, name: 'Tea', price_paise: 2000 })
  const v = { id: b.id, items: [{ id: next, qty: '1' }], version: 0, reason: 'Exchange' }
  expect(routes.preview(c, v).difference).toBe(-3000)
  expect(routes.edit(c, v).bill).toMatchObject({
    bill_no: b.bill_no,
    status: 'EDITED',
    total_paise: 2000,
  })
  expect(() => routes.edit(c, v)).toThrow()
  expect(routes.history(c, b.id)[0].bill).toEqual(b)
  expect(routes.preview(c, { ...v, version: 1, items: [{ id: next, qty: '4' }] }).difference).toBe(
    6000,
  )
  expect(() => routes.void(c, { id: b.id, reason: '' as never })).toThrow()
  expect(routes.void(c, { id: b.id, reason: 'Torn' }).status).toBe('VOIDED')
  expect(() => routes.edit(c, { ...v, version: 1 })).toThrow()
  expect(routes.restore(c, b.id).status).toBe('ACTIVE')
  expect(
    routes
      .activity(c, 1000)
      .slice(0, 3)
      .map((x) => x.action),
  ).toEqual(['RESTORE', 'VOID', 'EDIT'])
  for (const sql of [
    'DELETE FROM bills',
    'DELETE FROM activity_log',
    'UPDATE activity_log SET action=NULL',
  ])
    expect(() => c.db.exec(sql)).toThrow()
})
