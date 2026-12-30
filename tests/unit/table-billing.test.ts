import { expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { admin, item } from './helpers'
import { routes } from '../../src/main/ipc'
import { submit, board, advance } from '../../src/main/services/dining'

it('gates guest orders, combines a table and prevents a second settlement', async () => {
  const c=admin()
  try {
    const product=routes.saveProduct(c,{...item,available:1})
    routes.saveTable(c,{label:'1',active:true})
    const cashier=routes.saveStaff(c,{name:'Cashier',pin:'1234',active:true})
    const request={requestId:randomUUID(),customer:'Guest',service:'Dine-in',tableId:1,lines:[{id:product,qty:1}]}
    const first=submit(c.db,request,true)
    expect(submit(c.db,request,true)).toBe(first)
    expect(board(c.db)).toEqual([])
    expect(()=>advance(c.db,first,'Preparing',true)).toThrow()
    routes.logout(c,undefined)
    routes.login(c,{id:cashier,secret:'1234'})
    await expect(routes.sendTicket(c,first)).rejects.toThrow()
    routes.acceptOrder(c,first)
    submit(c.db,{requestId:randomUUID(),waiter:'Server',tableId:1,lines:[{id:product,qty:2}]})
    const loaded=routes.tableCart(c,1)
    expect(loaded.items).toEqual([{id:product,qty:'3'}])
    const sale={items:loaded.items,tableId:1,orderIds:loaded.orderIds,payment:'Cash' as const}
    const bill=await routes.create(c,sale)
    expect(bill.bill.total_paise).toBe(15000)
    expect(()=>routes.create(c,sale)).toThrow()
    expect(c.db.prepare('SELECT count(*) n FROM bills').get()).toEqual({n:1})
    const rejected=submit(c.db,{...request,requestId:randomUUID()},true)
    routes.rejectOrder(c,{id:rejected,reason:'Sold out'})
    expect(()=>routes.acceptOrder(c,rejected)).toThrow()
    expect(()=>routes.tableCart(c,1)).toThrow()
  } finally {c.db.close()}
})
