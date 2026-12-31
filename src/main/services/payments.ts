import { randomUUID } from 'node:crypto'
import { DB, settings, log } from '../db'
import { now, User } from '../../shared/model'
import { Bill } from '../../shared/bill'
import { bill } from './billing'
import { enqueue, PrintContext, print } from './printing'
import { PaymentTerminal, PaytmTerminal, Simulator, TerminalConfig, TerminalRequest } from './terminal'

export type PaymentContext=PrintContext & {terminalPath?:string;terminal?:PaymentTerminal;paying?:boolean}
type Attempt={id:string;bill_id:number;state:string;configuration:string}
export function prepare(db:DB,b:Bill) {
  if(b.payment_mode==='Cash') return
  return db.transaction(()=>{
  const s=settings(db)
  const config:TerminalConfig={terminal:s.terminal??'simulator',merchantId:s.merchantId??'',comPort:s.comPort??'',simulatorOutcome:s.simulatorOutcome??'success'}
  db.prepare("UPDATE bills SET payment_state='PENDING' WHERE id=?").run(b.id)
  db.prepare("INSERT INTO payment_attempts VALUES(?,?,'NEW',?,?)").run(randomUUID(),b.id,JSON.stringify(config),now())
  })()
}
export function pending(c:PaymentContext,u:User) {
  return c.db.prepare("SELECT id,bill_no,total_paise,payment_mode,payment_state FROM bills WHERE payment_state<>'PAID' AND status<>'VOIDED'"+(u.role==='admin'?'':' AND biller_id=?')).all(...(u.role==='admin'?[]:[u.id])) as Pick<Bill,'id'|'bill_no'|'total_paise'|'payment_mode'|'payment_state'>[]
}
export async function settle(c:PaymentContext,u:User,id:number,initial=false) {
  if(c.paying || c.printing) throw Error('Terminal or printer is busy.')
  const b=bill(c.db,id)
  if(u.role!=='admin' && b.biller_id!==u.id) throw Error('Access denied')
  if(b.status==='VOIDED') throw Error('Bill is voided.')
  if(b.payment_state==='PAID') return {bill:b,failure:''}
  const attempt=c.db.prepare('SELECT * FROM payment_attempts WHERE bill_id=? ORDER BY rowid DESC LIMIT 1').get(id) as Attempt
  const config=JSON.parse(attempt.configuration) as TerminalConfig
  const terminal=c.terminal ?? (config.terminal==='paytm' ? new PaytmTerminal(c.terminalPath ?? '',config) : new Simulator(c.db,config.simulatorOutcome))
  const request:TerminalRequest={attemptId:attempt.id,amountPaise:b.total_paise,mode:b.payment_mode as 'UPI'|'Card'}
  c.paying=true
  try {
    // Persist uncertainty before calling a device. Recovery always queries this same ID.
    c.db.prepare("UPDATE payment_attempts SET state='UNKNOWN' WHERE id=?").run(attempt.id)
    let result
    try {result=await (initial && attempt.state==='NEW' ? terminal.sale(request) : terminal.status(request))}
    catch {result={state:'UNKNOWN' as const}}
    c.db.transaction(()=>{
      c.db.prepare('UPDATE payment_attempts SET state=? WHERE id=?').run(result.state,attempt.id)
      if(result.state==='SUCCESS') {
        c.db.prepare("UPDATE bills SET payment_state='PAID',payment_reference=? WHERE id=?").run(result.reference??attempt.id,id)
        enqueue(c,u,bill(c.db,id))
      } else c.db.prepare('UPDATE bills SET payment_state=? WHERE id=?').run(result.state==='DECLINED'?'DECLINED':'PENDING',id)
      log(c.db,u,'PAYMENT_STATUS','bill',id,undefined,{attemptId:attempt.id,state:result.state,simulator:config.terminal==='simulator'})
    })()
    if(result.state==='SUCCESS') return print(c,u,bill(c.db,id),false,true)
    return {bill:bill(c.db,id),failure:'Payment '+result.state+'. Check payment status before retrying.'}
  } finally {c.paying=false}
}
export async function retryPayment(c:PaymentContext,u:User,id:number) {
  const checked=await settle(c,u,id)
  if(checked.bill.payment_state==='PAID') return checked
  const previous=c.db.prepare('SELECT * FROM payment_attempts WHERE bill_id=? ORDER BY rowid DESC LIMIT 1').get(id) as Attempt
  if(!['DECLINED','NOT_FOUND'].includes(previous.state)) return checked
  prepare(c.db,checked.bill)
  return settle(c,u,id,true)
}
export function override(c:PaymentContext,u:User,id:number,reference:string) {
  if(c.paying || c.printing) throw Error('Terminal or printer is busy.')
  const b=bill(c.db,id)
  if(b.payment_state==='PAID' || b.status==='VOIDED') throw Error('Bill cannot be overridden.')
  c.db.transaction(()=>{
    c.db.prepare("UPDATE bills SET payment_state='PAID',manual_override=1,payment_reference=? WHERE id=?").run(reference,id)
    log(c.db,u,'PAYMENT_OVERRIDE','bill',id,{state:b.payment_state},{reference},'Manual confirmation')
    enqueue(c,u,bill(c.db,id))
  })()
  return print(c,u,bill(c.db,id),false,true)
}
