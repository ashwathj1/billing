import { it, expect, vi } from 'vitest'
import { admin, item, register } from './helpers'
import { dispatch, routes } from '../../src/main/ipc'
it('denies all admin handlers directly', () => {
  const { c } = register()
  expect(Object.keys(routes.output(c,undefined)).sort()).toEqual(['pdf','printer','terminal','width'])
  for (const k of Object.keys(routes)) {
    if (
      ![
        'start',
        'products',
        'logout',
        'create',
        'own',
        'inbox', 'holdBill','resumePayment','pendingPayments', 'paymentStatus', 'retryPayment', 'acceptOrder', 'rejectOrder', 'tableCart',
        'sendTicket',
        'quote',
        'retry',
        'touch',
        'nextReference',
        'pendingPrints',
        'output',
        'sharingStatus',
      ].includes(k)
    )
      expect(() => dispatch(c, k), k).toThrow('Access denied')
  }
  expect(() => dispatch(c, 'products', { role: 'admin' })).toThrow()
})
it('manages staff and products, locks on attempt five and resets PIN', () => {
  const c = admin()
  const id = routes.saveStaff(c, { name: 'Ani', pin: '4242', active: true })
  routes.saveStaff(c, { id, name: 'Ann', pin: '0011', active: true })
  routes.saveProduct(c, { ...item, active: 0 })
  routes.logout(c, undefined)
  for (let n = 1; n <= 5; n++)
    expect(() => routes.login(c, { id, secret: '1111' })).toThrow(n === 5 ? /locked/ : /failed/)
  expect(() => routes.login(c, { id, secret: '0011' })).toThrow(/locked/)
  vi.useFakeTimers()
  try {
    vi.setSystemTime(Date.now() + 301000)
    expect(routes.login(c, { id, secret: '0011' }).name).toBe('Ann')
  } finally {
    vi.useRealTimers()
  }
  expect(routes.products(c, undefined)).toHaveLength(0)
  expect(JSON.stringify(c.db.prepare('SELECT * FROM activity_log').all())).not.toMatch(
    /0011|4242|1111|hash/,
  )
})

