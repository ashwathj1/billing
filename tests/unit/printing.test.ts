import { it, expect } from 'vitest'
import { routes } from '../../src/main/ipc'
import { options, register } from './helpers'
import { copies } from '../../src/main/services/printing'
import { settings } from '../../src/main/db'
it('commits before print, resumes failed copy, isolates kitchen and logs duplicates', async () => {
  const { c, productId } = register()
  const pages: string[] = []
  let fail = true
  c.printer = {
    list: async () => [],
    send: async (copy) => {
      expect(c.db.prepare('SELECT * FROM bills').all()).toHaveLength(1)
      if (fail && pages.length === 1) {
        fail = false
        throw Error('offline')
      }
      pages.push(copy.title)
    },
  }
  const r = await routes.create(c, { items: [{ id: productId, qty: '2' }], payment: 'UPI' })
  expect(r.failure).toContain('offline')
  expect((await routes.retry(c, r.bill.id)).failure).toBe('')
  expect(pages).toEqual(['CUSTOMER COPY', 'KITCHEN', 'AUDIT COPY'])
  expect(() => routes.retry(c, r.bill.id)).toThrow()
  for (const width of [58, 80] as const) {
    const [customer, kitchen, audit] = copies(r.bill, { ...settings(c.db), width })
    expect(kitchen.html).toContain('Fresh')
    expect(kitchen.html).not.toMatch(/50.00|100.00|GST|UPI/)
    expect(customer.html).toContain('CGST')
    expect(audit.html).toContain('Ani #')
    expect(audit.raw.subarray(-3)).toEqual(Buffer.from([29, 86, 0]))
  }
  routes.logout(c, undefined)
  routes.login(c, { secret: options.password })
  c.printer.send = async (copy) => {
    expect(copy.html).toContain('DUPLICATE COPY')
  }
  await routes.reprint(c, r.bill.id)
  expect(c.db.prepare("SELECT * FROM activity_log WHERE action='REPRINT'").all()).toHaveLength(1)
})
