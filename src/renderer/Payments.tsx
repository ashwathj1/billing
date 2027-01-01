import { useState } from 'react'
import { call, message, useLoad } from './ui'
import { money, paise } from '../shared/money'
import { payments } from '../shared/bill'

export function Payments({
  admin = false,
  revision,
}: {
  admin?: boolean
  revision?: number
}) {
  const [rows, reload] = useLoad(() => call('pendingPayments'), [revision])
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [opened, open] = useState(0)
  const [mode, setMode] = useState<(typeof payments)[number]>('Cash')
  const [cash, setCash] = useState('')
  async function act(id: number, action: 'status' | 'collect' | 'override') {
    setBusy(true)
    try {
      let result
      if (action === 'override') {
        const reference = prompt('Verified payment reference')
        if (!reference) return
        result = await call('overridePayment', { id, reference })
      } else if (action === 'status') result = await call('paymentStatus', id)
      else
        result = await call('resumePayment', {
          id,
          mode,
          received: mode === 'Cash' ? paise(cash) : undefined,
        })
      setStatus(result.failure || 'Payment confirmed.')
      reload()
    } catch (error) {
      setStatus(message(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      {!!rows?.length && (
        <section className="card stack">
          <h2>Held Bills</h2>
          {rows.map((row) => (
            <div key={row.id}>
              <button
                onClick={() => {
                  open(opened === row.id ? 0 : row.id)
                  setMode(row.payment_mode)
                  setCash('')
                }}
              >
                {row.bill_no} ·{' '}
                {row.order?.mode === 'Parcel'
                  ? 'Parcel'
                  : 'Table ' + (row.order?.table ?? '—')}{' '}
                · {money(row.total_paise)} ·{' '}
                {row.held_at.slice(0, 19).replace('T', ' ')} ·{' '}
                {row.payment_state === 'DECLINED' ? 'Failed' : 'Pending'}
              </button>
              {opened === row.id && (
                <div className="stack">
                  {row.items.map((item) => (
                    <div key={item.product_id}>
                      {item.name} × {item.qty} · {money(item.line_total_paise)}
                    </div>
                  ))}
                  <label>
                    Payment method
                    <select
                      aria-label="Payment method"
                      value={mode}
                      onChange={(e) => setMode(e.target.value as typeof mode)}
                    >
                      {payments.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  {mode === 'Cash' && (
                    <label>
                      Cash received
                      <input
                        inputMode="decimal"
                        value={cash}
                        onChange={(e) => setCash(e.target.value)}
                      />
                    </label>
                  )}
                  <button disabled={busy} onClick={() => act(row.id, 'status')}>
                    Check and confirm payment
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => act(row.id, 'collect')}
                  >
                    {mode === 'Cash'
                      ? 'Confirm cash received'
                      : 'Retry payment'}
                  </button>
                  {admin && (
                    <button
                      disabled={busy}
                      onClick={() => act(row.id, 'override')}
                    >
                      Manual confirmation
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </section>
      )}
      {status && <p role="status">{status}</p>}
    </>
  )
}
