import { useState } from 'react'
import { call, message, useLoad } from './ui'
import { money } from '../shared/money'

export function Payments({admin=false,revision}:{admin?:boolean;revision?:number}) {
  const [rows,reload]=useLoad(()=>call('pendingPayments'),[revision])
  const [busy,setBusy]=useState(false),[status,setStatus]=useState('')
  async function act(id:number,action:'paymentStatus'|'retryPayment'|'overridePayment') {
    const reference=action==='overridePayment'?prompt('Verified payment reference'):undefined
    if(action==='overridePayment' && !reference) return
    setBusy(true)
    try {
      const result=action==='overridePayment'?await call(action,{id,reference:reference!}):await call(action,id)
      setStatus(result.failure || 'Payment confirmed.');reload()
    } catch(e){setStatus(message(e))} finally {setBusy(false)}
  }
  return <>{!!rows?.length && <section className="card stack"><h2>Payments awaiting confirmation</h2>{rows.map(row=><div key={row.id} className="row"><span>{row.bill_no} · {money(row.total_paise)} · {row.payment_mode} · {row.payment_state}</span><button disabled={busy} onClick={()=>act(row.id,'paymentStatus')}>Check status</button><button disabled={busy} onClick={()=>act(row.id,'retryPayment')}>Retry payment</button>{admin && <button disabled={busy} onClick={()=>act(row.id,'overridePayment')}>Manual confirmation</button>}</div>)}</section>}{status && <p role="status">{status}</p>}</>
}
