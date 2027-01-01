import { randomUUID } from 'node:crypto'
import { expect, it, vi } from 'vitest'
import { admin, item } from './helpers'
import { routes, dispatch } from '../../src/main/ipc'
import { menu, submit, advance, board } from '../../src/main/services/dining'
import { settings } from '../../src/main/db'
import { ticketCopy } from '../../src/print/templates/ticket'

it('starts empty and supports admin-defined categories with availability checks', () => {
  const c = admin()
  expect(menu(c.db).dishes).toEqual([])
  expect(()=>dispatch(c,'saveProduct',{...item,category:''})).toThrow()
  const id = routes.saveProduct(c, item)
  expect(menu(c.db).dishes).toEqual([])
  routes.saveProduct(c, { ...item, id, active: 0, available: 1 })
  expect(menu(c.db).dishes).toEqual([])
  c.db.exec("UPDATE products SET active=1,category='Snacks'")
  expect(menu(c.db).dishes[0].category).toBe('Snacks')
  expect(routes.products(c, undefined)).toHaveLength(1)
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

it('keeps edited prices and availability on repeat vegetarian imports', () => {
  const c = admin()
  expect(routes.vegetarian(c,undefined)).toBe(163)
  const dish = routes.products(c,undefined)[0]
  routes.saveProduct(c,{...dish,price_paise:11700,available:0})
  expect(routes.vegetarian(c,undefined)).toBe(0)
  expect(menu(c.db).dishes).toHaveLength(162)
  expect(routes.products(c,undefined)[0].price_paise).toBe(11700)
  c.db.close()
})

it('validates customer requests, preserves a retry and separates kitchen and waiter actions', () => {
  const c=admin()
  const id=routes.saveProduct(c,{...item,available:1})
  routes.saveTable(c,{label:'B3',active:true})
  const req={requestId:randomUUID(),customer:'Devi',tableId:1,service:'Takeaway',lines:[{id,qty:2}]}
  for(const bad of [{customer:' '},{waiter:'Staff'},{service:'Delivery'},{stage:'Served'},{lines:[{id,qty:1,price:0}]}])
    expect(()=>submit(c.db,{...req,...bad},true)).toThrow()
  const order=submit(c.db,req,true)
  expect(submit(c.db,req,true)).toBe(order)
  expect(board(c.db)).toHaveLength(0)
  const cashier=routes.saveStaff(c,{name:'Accepting cashier',pin:'1234',active:true})
  routes.logout(c,undefined)
  routes.login(c,{id:cashier,secret:'1234'})
  routes.acceptOrder(c,order)
  expect(board(c.db)).toHaveLength(1)
  const first=board(c.db)[0]
  expect(first).toMatchObject({customer:'Devi',service:'Takeaway',stage:'New',label:'B3'})
  expect(ticketCopy({...first,ticket:1},58).html).toContain('Takeaway / Devi')
  expect(()=>advance(c.db,order,'Ready',true)).toThrow()
  expect(()=>advance(c.db,order,'Preparing',false)).toThrow()
  advance(c.db,order,'Preparing',true)
  advance(c.db,order,'Ready',true)
  expect(()=>advance(c.db,order,'Served',true)).toThrow()
  advance(c.db,order,'Served',false)
  expect(board(c.db)).toEqual([])
  expect(c.db.prepare('SELECT * FROM bills').all()).toEqual([])
  c.db.close()
})

it('delivers each supplier add-on as its own accepted kitchen order once',()=>{
 const c=admin()
 routes.saveTable(c,{label:'1',active:true})
 const id=routes.saveProduct(c,{...item,available:1})
 for(const qty of [2,1]){
   const request={requestId:randomUUID(),tableId:1,waiter:'Server',lines:[{id,qty}]}
   expect(submit(c.db,request)).toBe(submit(c.db,request))
 }
 expect(board(c.db).map(o=>[o.status,o.lines.length,o.lines[0].qty])).toEqual([['ACCEPTED',1,2],['ACCEPTED',1,1]])
 c.db.close()
})
