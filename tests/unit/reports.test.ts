import { it, expect } from 'vitest'
import { register, options } from './helpers'
import { routes } from '../../src/main/ipc'
import { today } from '../../src/shared/model'
import { registerRows } from '../../src/main/services/reports'
it('reconciles the monthly register including edits, voids, filters, daily splits and gaps', async () => {
  const { c, id, productId } = register()
  const items = [{ id: productId, qty: '1' }]
  for (const payment of ['UPI', 'Cash', 'Card'] as const) await routes.create(c, { items, payment })
  routes.logout(c, undefined)
  routes.login(c, { secret: options.password })
  routes.void(c, { id: 2, reason: 'Torn' })
  routes.edit(c, { id: 3, items: [{ id: productId, qty: '2' }], version: 0, reason: 'Extra' })
  const period = today().slice(0, 7)
  const result = routes.report(c, { period })
  expect(result.totals).toMatchObject({ count: 3, sales: 15000, gst: 714, voided: 1, edited: 1 })
  expect(result.products[0]).toMatchObject({ sales: 15000, qty: 3000 })
  expect(result.staff[0]).toMatchObject({ sales: 15000, count: 2 })
  expect(result.gaps).toEqual([])
  expect(
    routes.report(c, { period, biller: id, payment: 'Cash', status: 'VOIDED' }).rows[0].void_reason,
  ).toBe('Torn')
  expect(routes.report(c, { period: today() }).payments.map((x) => x.sales)).toEqual([
    0, 5000, 10000,
  ])
  expect(registerRows(c.db, period)).toHaveLength(4)
  routes.restore(c, 2)
  expect(routes.report(c, { period }).totals.sales).toBe(20000)
  c.db.prepare('UPDATE counters SET last_seq=4').run()
  expect(routes.report(c, { period }).gaps[0]).toMatch(/0004$/)
})

it('uses one date selection for totals, item details and exports', async()=>{
 const {c,productId}=register()
 await routes.create(c,{items:[{id:productId,qty:'1'}],payment:'Cash'})
 await routes.create(c,{items:[{id:productId,qty:'2'}],payment:'Cash'})
 c.db.prepare("UPDATE bills SET bill_date='2027-01-01' WHERE id=1").run()
 c.db.prepare("UPDATE bills SET bill_date='2027-01-02',manual_override=1,payment_reference='REF' WHERE id=2").run()
 routes.logout(c,undefined);routes.login(c,{secret:options.password})
 const f={period:'2027-01',from:'2027-01-02',to:'2027-01-02',details:true,sort:'amount' as const}
 const r=routes.report(c,f)
 expect(r.rows).toHaveLength(1);expect(r.items).toHaveLength(1)
 expect(r.totals.sales).toBe(r.rows.reduce((n,b)=>n+b.total_paise,0))
 expect(r.totals.manual).toBe(1)
 const html=routes.reportPreview(c,f);expect(html).toContain('MANUAL: REF');expect(html).toContain('100.00')
})
