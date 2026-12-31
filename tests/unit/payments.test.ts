import { expect,it,vi } from 'vitest'
import { register,options } from './helpers'
import { routes } from '../../src/main/ipc'
import { settings } from '../../src/main/db'
import { today } from '../../src/shared/model'
import { PaymentTerminal } from '../../src/main/services/terminal'

it.each(['success','decline','timeout','disconnect'] as const)('handles terminal %s and excludes unpaid sales',async outcome=>{
  const {c,productId,id}=register()
  try {
    routes.logout(c,undefined);routes.login(c,{secret:options.password})
    routes.saveSettings(c,{...settings(c.db),simulatorOutcome:outcome})
    routes.logout(c,undefined);routes.login(c,{id,secret:'4242'})
    const result=await routes.create(c,{items:[{id:productId,qty:'1'}],payment:'UPI'})
    expect(result.bill.payment_state).toBe(outcome==='success'?'PAID':outcome==='decline'?'DECLINED':'PENDING')
    if(outcome==='timeout') expect((await routes.paymentStatus(c,result.bill.id)).bill.payment_state).toBe('PAID')
    if(outcome==='disconnect') {
      await routes.retryPayment(c,result.bill.id)
      expect(c.db.prepare('SELECT count(*) n FROM payment_attempts').get()).toEqual({n:1})
    }
    routes.logout(c,undefined);routes.login(c,{secret:options.password})
    expect(routes.report(c,{period:today()}).totals.sales).toBe(['success','timeout'].includes(outcome)?5000:0)
    if(outcome==='decline') {
      await routes.overridePayment(c,{id:result.bill.id,reference:'verified-123'})
      expect(routes.bill(c,result.bill.id)).toMatchObject({manual_override:1,payment_reference:'verified-123',payment_state:'PAID'})
      expect(routes.report(c,{period:today()}).totals.sales).toBe(5000)
    }
  } finally {c.db.close()}
})

it('recovers after a terminal exception by querying the original attempt without repeating sale',async()=>{
  const {c,productId}=register()
  const ids:string[]=[]
  const terminal:PaymentTerminal={sale:vi.fn(async request=>{ids.push(request.attemptId);throw Error('Disconnected after approval')}),status:vi.fn(async request=>{expect(request.attemptId).toBe(ids[0]);expect(request.amountPaise).toBe(5000);return {state:'SUCCESS' as const,reference:'bank-reference'}})}
  c.terminal=terminal
  try {
    const result=await routes.create(c,{items:[{id:productId,qty:'1'}],payment:'Card'})
    expect(result.bill.payment_state).toBe('PENDING')
    const restarted={db:c.db,user:c.user,lastActive:Date.now(),terminal}
    expect((await routes.retryPayment(restarted,result.bill.id)).bill.payment_state).toBe('PAID')
    expect(terminal.sale).toHaveBeenCalledTimes(1)
    expect(terminal.status).toHaveBeenCalledTimes(1)
    expect(c.db.prepare('SELECT count(*) n FROM bills').get()).toEqual({n:1})
  } finally {c.db.close()}
})
