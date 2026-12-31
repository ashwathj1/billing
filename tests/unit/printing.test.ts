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
  const r = await routes.create(c, {
    items: [{ id: productId, qty: '2' }],
    payment: 'UPI',
  })
  expect(r.failure).toContain('offline')
  expect((await routes.retry(c, r.bill.id)).failure).toBe('')
  expect(pages).toEqual(['CUSTOMER COPY', 'SHOP COPY'])
  expect(() => routes.retry(c, r.bill.id)).toThrow()
  for (const width of [58, 80] as const) {
    const [customer, kitchen, audit] = copies(r.bill, {
      ...settings(c.db),
      width,
    }, false, {width, kinds:['customer','kitchen','shop']})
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

it('retains multiple failed jobs across restart and only lets their biller or admin retry', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { open } = await import('../../src/main/db')
  const { admin, item } = await import('./helpers')
  const root = mkdtempSync(join(tmpdir(), 'stall-print-test-'))
  const file = join(root, 'register.sqlite')
  const c = admin(file)
  try {
    const id = routes.saveStaff(c, {
      name: 'First',
      active: true,
      pin: '1234',
    })
    const other = routes.saveStaff(c, {
      name: 'Other',
      active: true,
      pin: '5678',
    })
    const product = routes.saveProduct(c, item)
    routes.logout(c, undefined)
    routes.login(c, { id, secret: '1234' })
    let sent = 0
    c.printer = {
      list: async () => [],
      send: async () => {
        if (++sent !== 1) throw Error('Offline')
      },
    }
    const first = await routes.create(c, {
      items: [{ id: product, qty: '1' }],
      payment: 'Cash',
    })
    const second = await routes.create(c, {
      items: [{ id: product, qty: '1' }],
      payment: 'UPI',
    })
    expect(first.failure).toContain('Offline')
    expect(second.failure).toContain('Offline')
    expect(routes.pendingPrints(c, undefined)).toHaveLength(2)
    c.db.close()
    c.db = open(file)
    delete c.user
    routes.login(c, { id: other, secret: '5678' })
    expect(routes.pendingPrints(c, undefined)).toHaveLength(0)
    expect(() => routes.retry(c, first.bill.id)).toThrow('No pending')
    routes.logout(c, undefined)
    routes.login(c, { id, secret: '1234' })
    const titles: string[] = []
    c.printer.send = async (copy) => {
      titles.push(copy.title)
    }
    await routes.retry(c, first.bill.id)
    expect(titles).toEqual(['SHOP COPY'])
    expect(routes.pendingPrints(c, undefined)).toHaveLength(1)
    routes.logout(c, undefined)
    routes.login(c, { secret: options.password })
    await routes.retry(c, second.bill.id)
    expect(routes.pendingPrints(c, undefined)).toHaveLength(0)
    expect(c.db.prepare('SELECT * FROM bills').all()).toHaveLength(2)
  } finally {
    c.db.close()
    rmSync(root, { recursive: true, force: true })
  }
})

it('tests the currently selected settings and serializes test prints with checkout', async () => {
  const { admin } = await import('./helpers')
  const c = admin()
  const saved = settings(c.db)
  let finish!: () => void
  const sent = new Promise<void>((resolve) => {
    finish = resolve
  })
  c.printer = {
    list: async () => [],
    send: async (copy, s) => {
      expect(s.printer).toBe('Thermal 58')
      expect(s.width).toBe(58)
      expect(copy.html).toContain('width:48mm')
      await sent
    },
  }
  const test = routes.testPrint(c, {
    ...saved,
    printer: 'Thermal 58',
    width: 58,
  })
  expect(c.printing).toBe(true)
  await expect(routes.testPrint(c, undefined)).rejects.toThrow('Printer busy')
  finish()
  await test
  expect(c.printing).toBe(false)
  expect(settings(c.db)).toEqual(saved)
})
