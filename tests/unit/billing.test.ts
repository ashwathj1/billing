import { expect, it, vi } from 'vitest'
import { item, register, options } from './helpers'
import { line, totals } from '../../src/main/services/gst'
import { routes } from '../../src/main/ipc'
import { bill } from '../../src/main/services/billing'
it('splits inclusive and exclusive GST, rounds half up, keeps odd paise', () => {
  const p = { ...item, id: 1, price_paise: 10500 }
  expect(line(p, '1', true)).toMatchObject({
    taxable_paise: 10000,
    cgst_paise: 250,
    sgst_paise: 250,
    line_total_paise: 10500,
  })
  const a = line(p, '1', false)
  expect(a).toMatchObject({
    taxable_paise: 10500,
    cgst_paise: 263,
    sgst_paise: 262,
    line_total_paise: 11025,
  })
  expect(totals([a], false).round_off_paise).toBe(-25)
  expect(
    totals([line({ ...p, price_paise: 5050, gst_percent: '0' }, '1', true)], true).total_paise,
  ).toBe(5100)
  expect(line({ ...p, unit: 'kg' }, '0.250', true).line_total_paise).toBe(2625)
  expect(() => line(p, '0.5', true)).toThrow()
  expect(() => line(p, '0', true)).toThrow()
})
it('uses transactional annual numbers, authentic identity and immutable prices', async () => {
  const { c, productId, id } = register()
  const v = { items: [{ id: productId, qty: '1' }], payment: 'Cash' as const }
  expect(() => routes.create(c, { ...v, received: 1 })).toThrow()
  expect(() => routes.quote(c, [...v.items, ...v.items])).toThrow()
  expect(() => routes.create(c, { ...v, items: [{ ...v.items[0], price: 1 } as never] })).toThrow()
  const bills = await Promise.all(Array.from({ length: 12 }, () => routes.create(c, v)))
  expect(bills[0].bill.bill_no).toMatch(/^\d{2}0001$/)
  expect(bills[1].bill.bill_no).toMatch(/0002$/)
  expect(new Set(bills.map((x) => x.bill.bill_no)).size).toBe(12)
  expect(bills[0].bill).toMatchObject({ biller_id: id, biller_name_snapshot: 'Ani' })
  expect(routes.own(c, undefined)).toHaveLength(12)
  vi.useFakeTimers()
  try {
    vi.setSystemTime(Date.now() + 86400000)
    routes.login(c, { id, secret: '4242' })
    expect(routes.own(c, undefined)).toHaveLength(0)
    const next = (await routes.create(c, v)).bill
    expect(next.bill_no.slice(2)).toBe(next.bill_date.slice(0,4) === bills[0].bill.bill_date.slice(0,4) ? '0013' : '0001')
  } finally {
    vi.useRealTimers()
  }
  routes.logout(c, undefined)
  routes.login(c, { secret: options.password })
  expect(() => routes.removeStaff(c, id)).toThrow()
  routes.saveProduct(c, { ...item, id: productId, price_paise: 999, gst_percent: '12' })
  expect(bill(c.db, 1).items[0]).toMatchObject({ rate_paise: 5000, gst_percent: '5' })
  const other = routes.saveStaff(c, { name: 'Other', active: true, pin: '0000' })
  routes.logout(c, undefined)
  routes.login(c, { id: other, secret: '0000' })
  expect(routes.own(c, undefined)).toHaveLength(0)
})

it('extracts five percent from fifty rupees and grows the annual sequence', async () => {
  expect(line({...item,id:1,price_paise:5000,gst_percent:'5'}, '1', true)).toMatchObject({taxable_paise:4762,cgst_paise:119,sgst_paise:119,line_total_paise:5000})
  vi.useFakeTimers()
  const {c, productId} = register()
  try {
    routes.logout(c,undefined)
    vi.setSystemTime(new Date('2027-01-01T10:00:00+05:30'))
    routes.login(c, {id:2,secret:'4242'})
    const input = {items:[{id:productId,qty:'1'}],payment:'Cash' as const}
    expect((await routes.create(c,input)).bill.bill_no).toBe('270001')
    c.db.prepare("UPDATE counters SET last_seq=9999 WHERE date='2027'").run()
    expect((await routes.create(c,input)).bill.bill_no).toBe('2710000')
    vi.setSystemTime(new Date('2028-01-01T10:00:00+05:30'))
    routes.login(c, {id:2,secret:'4242'})
    expect((await routes.create(c,input)).bill.bill_no).toBe('280001')
  } finally { vi.useRealTimers(); c.db.close() }
})

it('adds five percent per component to the base price without rounding away paise',()=>{
  const p = {...item,id:1,gst_percent:'10',price_paise:10000}
  expect(totals([line(p,'1',false)],false,true)).toMatchObject({
    subtotal_paise:10000,cgst_paise:500,sgst_paise:500,total_paise:11000,round_off_paise:0
  })
  expect(totals([line({...p,price_paise:1300},'1',false)],false,true)).toMatchObject({
    cgst_paise:65,sgst_paise:65,total_paise:1430
  })
})
