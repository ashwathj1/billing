import { randomUUID } from 'node:crypto'
import { expect, it, vi } from 'vitest'
import { admin, item } from './helpers'
import { routes, dispatch } from '../../src/main/ipc'
import { menu, submit } from '../../src/main/services/dining'
import { settings } from '../../src/main/db'
import { ticketCopy } from '../../src/print/templates/ticket'

it('starts empty, rejects excluded categories and never publishes legacy or inactive rows', () => {
  const c = admin()
  expect(menu(c.db).dishes).toEqual([])
  for (const category of ['Sweets', 'Snacks', 'Chat', 'Chaat', 'Other'])
    expect(() => dispatch(c, 'saveProduct', { ...item, category })).toThrow()
  const id = routes.saveProduct(c, item)
  expect(menu(c.db).dishes).toEqual([])
  routes.saveProduct(c, { ...item, id, active: 0, available: 1 })
  expect(menu(c.db).dishes).toEqual([])
  c.db.exec("UPDATE products SET active=1,category='Snacks'")
  expect(menu(c.db).dishes).toEqual([])
  expect(routes.products(c, undefined)).toEqual([])
  c.db.close()
})

it('checks tables, availability and quantities atomically, deduplicates retries and preserves KOTs', async () => {
  const c = admin()
  const cashier = routes.saveStaff(c, { name: 'Counter', active: true, pin: '4321' })
  const id = routes.saveProduct(c, { ...item, name: '<test>', available: 1 })
  const req = { requestId: randomUUID(), tableId: 1, waiter: 'Server', lines: [{ id, qty: 2 }] }
  expect(() => submit(c.db, req)).toThrow()
  routes.saveTable(c, { label: 'A1', active: true })
  for (const lines of [
    [],
    [{ id, qty: 0 }],
    [{ id, qty: 1.2 }],
    [{ id, qty: 1, price: 1 }],
    [...req.lines, ...req.lines],
    [...req.lines, { id: 2, qty: 1 }],
  ])
    expect(() => submit(c.db, { ...req, lines })).toThrow()
  expect(c.db.prepare('SELECT * FROM dining_orders').all()).toEqual([])
  const key = submit(c.db, req)
  routes.saveProduct(c, { ...item, id, available: 0 })
  expect(() => submit(c.db, { ...req, requestId: randomUUID() })).toThrow()
  expect(submit(c.db, req)).toBe(key)
  routes.saveSettings(c, { ...settings(c.db), kitchenPrinter: 'Pass' })
  expect(() => routes.sendTicket(c, key)).toThrow('Access denied')
  routes.logout(c, undefined)
  expect(() => routes.inbox(c, undefined)).toThrow('Access denied')
  routes.login(c, { id: cashier, secret: '4321' })
  const send = vi.fn().mockRejectedValueOnce(Error('offline')).mockResolvedValue(undefined)
  c.printer = { send, list: async () => [] }
  await expect(routes.sendTicket(c, key)).rejects.toThrow('offline')
  const [order] = routes.inbox(c, undefined)
  expect(order).toMatchObject({ ticket: 1, sent_at: null, label: 'A1', waiter: 'Server' })
  expect(order.lines[0]).toMatchObject({ qty: 2, name: '<test>' })
  for (const width of [58, 80] as const) {
    const copy = ticketCopy(order, width)
    expect(copy.html).toContain('&lt;test&gt;')
    expect(copy.html).toContain(item.kitchen_note)
    expect(copy.html + copy.raw).not.toMatch(/50\.00|5000|₹|GST/)
  }
  await routes.sendTicket(c, key)
  expect(send.mock.calls[1][1].printer).toBe('Pass')
  expect(routes.inbox(c, undefined)[0]).toMatchObject({ ticket: 1, sent_at: expect.any(String) })
  await expect(routes.sendTicket(c, key)).rejects.toThrow()
  expect(send).toHaveBeenCalledTimes(2)
  expect(routes.own(c, undefined)).toEqual([])
  c.db.close()
})
