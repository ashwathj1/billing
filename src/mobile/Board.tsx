import { useEffect, useState } from 'react'
import type { DiningOrder } from '../shared/dining'

export function Board({ kitchen, authorization }: { kitchen: boolean; authorization: string }) {
  const [orders, update] = useState<DiningOrder[]>([])
  const [status, report] = useState('Connecting...')
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  useEffect(() => {
    const events = new EventSource('/events')
    let version = 0
    async function load() {
      const current = ++version
      try {
        const res = await fetch('/board', { headers: { authorization }, signal: AbortSignal.timeout(8000) })
        if (res.status === 403) {
          if (current === version) report('Open the current private link from the admin PC.')
          return
        }
        if (!res.ok) throw Error()
        const data = await res.json()
        if (current === version) {
          update(data)
          report('')
        }
      } catch {
        if (current === version) report('Connection lost. Reconnecting...')
      }
    }
    events.addEventListener('orders', load)
    events.onmessage = load
    events.onerror = () => { ++version; report('Connection lost. Reconnecting...') }
    const timer = window.setInterval(load,15000)
    return () => { ++version; events.close(); clearInterval(timer) }
  }, [authorization])
  async function move(id: number, stage: string) {
    wait(true)
    fail('')
    try {
      const res = await fetch('/stage', { method:'POST', headers:{ authorization, 'Content-Type':'application/json' },
        body: JSON.stringify({id,stage}), signal:AbortSignal.timeout(8000) })
      if (!res.ok) throw Error()
    } catch { fail('Could not confirm this change. Check the order before retrying.') }
    finally { wait(false) }
  }
  const visible = kitchen ? orders.filter(o=>o.stage !== 'Ready') : orders.filter(o=>o.stage === 'Ready')
  const content = <>
    {status ? <p>{status}</p> : <>
      {error && <p role="alert">{error}</p>}
      {!visible.length && <p>{kitchen ? 'Waiting for orders' : 'No orders ready yet'}</p>}
      <div className="tickets">{visible.map(o => {
        const next = !kitchen ? 'Served' : o.stage === 'New' ? 'Preparing' : 'Ready'
        return <section className="slip" key={o.id}>
          <strong>#{o.id} / {o.service} / Table {o.label}</strong>
          <p>{o.customer || 'Waiter ' + o.waiter} / {o.created_at.slice(11,16)}</p>
          {o.lines.map((l,i)=><p key={i}><b>{l.qty} x {l.name}</b>{l.kitchen_note && <small>{l.kitchen_note}</small>}</p>)}
          <button className="primary" disabled={busy} onClick={()=>move(o.id,next)}>
            {next === 'Preparing' ? 'Start preparing' : next === 'Ready' ? 'Mark ready' : o.service === 'Takeaway' ? 'Mark collected' : 'Mark served'}
          </button>
        </section>
      })}</div>
    </>}
  </>
  return kitchen ? <main className="kitchen"><header><h1>Kitchen / {visible.length} active</h1></header>{content}</main>
    : <details className="ready"><summary>Ready for service / {visible.length}</summary>{content}</details>
}
