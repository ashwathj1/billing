import { Payments } from './Payments'
import React, { useState } from 'react'
import { Bill, Cart, RecordRow, reasons } from '../shared/bill'
import { money } from '../shared/money'
import { en as t } from '../shared/en'
import { Details, Breakdown, adjust } from './Register'
import { useLoad, call, Modal, message, Field } from './ui'
import { PrintQueue } from './PrintQueue'
const stamp = (v: string) => v.slice(0, 19).replace('T', ' ')
function Editor({ b, done, cancel }: { b: Bill; done: () => void; cancel: () => void }) {
  const [list] = useLoad(() => call('products'))
  const [items, set] = useState<Cart>(b.items.map((i) => ({ id: i.product_id, qty: i.qty })))
  const [reason, why] = useState(''),
    [busy, wait] = useState(false)
  const input = { items, id: b.id, version: b.edited_count }
  const [view] = useLoad(async () => {
    try {
      return { q: await call('preview', input), items }
    } catch (e) {
      return { error: message(e), items }
    }
  }, [items])
  const q = view?.items === items ? view.q : undefined
  return (
    <div className="stack">
      {items.map((i) => (
        <div className="row" key={i.id}>
          <b className="flex-1">
            {b.items.find((x) => x.product_id === i.id)?.name ??
              list?.find((p) => p.id === i.id)?.name}
          </b>
          <Field
            label={t.qty}
            className="w-24"
            inputMode="decimal"
            value={i.qty}
            onChange={(e) => set(items.map((x) => (x === i ? { ...x, qty: e.target.value } : x)))}
          />
          {money(q?.next.items.find((x) => x.product_id === i.id)?.line_total_paise ?? 0)}
          <button onClick={() => set(items.filter((x) => x !== i))}>{t.remove}</button>
        </div>
      ))}
      <select value="" onChange={(e) => set(adjust(items, Number(e.target.value), 1))}>
        <option value="" disabled>
          {t.chooseItem}
        </option>
        {list
          ?.filter((x) => x.active)
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} / {p.unit}
            </option>
          ))}
      </select>
      {view?.error && <p role="alert">{view.error}</p>}
      {q && (
        <>
          <Breakdown q={q.next} />
          <h2>
            {q.difference < 0 ? t.refund : t.collect} {money(Math.abs(q.difference))}
          </h2>
        </>
      )}
      <Field label={t.reason} value={reason} onChange={(e) => why(e.target.value)} />
      <div className="row">
        <button onClick={cancel}>{t.cancel}</button>
        <button
          className="primary"
          disabled={!q || !reason.trim() || busy}
          onClick={async () => {
            wait(true)
            try {
              await call('edit', { ...input, reason })
              done()
            } catch (e) {
              alert(message(e))
            } finally {
              wait(false)
            }
          }}
        >
          {t.changeBill}
        </button>
      </div>
    </div>
  )
}
function Inspect({ id, close, reload }: { id: number; close: () => void; reload: () => void }) {
  const [data, update] = useLoad(async () => ({
    b: await call('bill', id),
    history: await call('history', id),
  }))
  const [notice, notify] = useState('')
  async function printBill(action:'reprint'|'retry') {
    const result = await call(action,id)
    fail(result.failure)
    notify(result.failure ? '' : result.pdf ? t.pdfSaved + result.pdf : t.allCopiesSent)
  }
  const [edit, set] = useState(false),
    [why, reason] = useState<(typeof reasons)[number]>(),
    [failure, fail] = useState(''),
    [busy, wait] = useState(false)
  function done() {
    set(false)
    reason(undefined)
    update()
    reload()
  }
  async function run(task: () => Promise<unknown>) {
    wait(true)
    try {
      await task()
      done()
    } catch (e) {
      alert(message(e))
    } finally {
      wait(false)
    }
  }
  if (!data) return null
  const { b, history } = data
  return (
    <Modal title={edit ? t.edit : t.summary} close={close}>
      {edit ? (
        <Editor b={b} done={done} cancel={() => set(false)} />
      ) : (
        <div className="stack">
          <Details b={b} />
          <div className="flex gap-2">
            {b.status !== 'VOIDED' ? (
              <button onClick={() => set(true)}>{t.edit}</button>
            ) : (
              <button
                disabled={busy}
                onClick={() => confirm(t.confirmRestore) && run(() => call('restore', id))}
              >
                {t.restore}
              </button>
            )}
            <button
              disabled={busy}
              onClick={() => run(()=>printBill('reprint'))}
            >
              {t.reprint}
            </button>
          </div>
          {notice && <p className="notice" role="status">{notice}</p>}
          {failure && (
            <p role="alert">
              {failure}{' '}
              <button
                disabled={busy}
                onClick={() => run(()=>printBill('retry'))}
              >
                {t.retry}
              </button>
            </p>
          )}
          {b.status !== 'VOIDED' && (
            <div className="row">
              <select
                value={why ?? ''}
                onChange={(e) => reason(e.target.value as (typeof reasons)[number])}
              >
                <option value="" disabled>
                  {t.reason}
                </option>
                {reasons.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              <button
                disabled={busy || !why}
                onClick={() =>
                  why && confirm(t.confirmVoid) && run(() => call('void', { id, reason: why }))
                }
              >
                {t.void}
              </button>
            </div>
          )}
          {!!history.length && <h3>{t.history}</h3>}
          {history.map((h) => (
            <details key={h.revision_no}>
              <summary>
                #{h.revision_no} · {stamp(h.changed_at)} · {h.reason}
              </summary>
              <Details b={h.bill} />
            </details>
          ))}
        </div>
      )}
    </Modal>
  )
}
export function Rows({ rows, reload }: { rows: RecordRow[]; reload: () => void }) {
  const [id, set] = useState<number>()
  return (
    <>
      <table>
        <thead>
          <tr>
            {[t.number, t.time, t.biller, t.payment, t.total, t.status].map((v) => (
              <th key={v}>{v}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.id}>
              <td>
                <button className="link whitespace-nowrap" onClick={() => set(b.id)}>
                  {b.reference && <>{b.reference} / </>}
                  {b.bill_no}
                </button>
              </td>
              <td>{stamp(b.created_at)}</td>
              <td>{b.biller_name_snapshot}</td>
              <td>{b.payment_mode}</td>
              <td>{money(b.total_paise)}</td>
              <td>
                {b.status}
                <p>{b.void_reason}</p>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p>{t.empty}</p>}
      {id && <Inspect id={id} reload={reload} close={() => set(undefined)} />}
    </>
  )
}
export function Bills() {
  const [text, set] = useState('')
  const [rows, reload] = useLoad(() => call('find', text), [text])
  return (
    <section className="stack">
      <h1>{t.bills}</h1><Payments admin/>
      <PrintQueue />
      <input placeholder={t.find} value={text} onChange={(e) => set(e.target.value)} />
      <Rows rows={rows ?? []} reload={reload} />
    </section>
  )
}
export function Activity() {
  const [before, set] = useState(Number.MAX_SAFE_INTEGER)
  const [list] = useLoad(() => call('activity', before), [before])
  return (
    <section className="stack">
      <div className="row">
        <h1>{t.activity}</h1>
        <button onClick={() => set(Number.MAX_SAFE_INTEGER)}>{t.latest}</button>
      </div>
      {list?.map((x) => (
        <details key={x.id} className="card">
          <summary>
            {stamp(x.at)} · {x.user_name} · {x.action} · {x.entity} #{x.entity_id} {x.reason}
          </summary>
          {[x.old_json, x.new_json].map(
            (s, i) =>
              s && (
                <div key={i}>
                  <b>{i ? t.after : t.before}</b>
                  <pre className="whitespace-pre-wrap break-all">
                    {JSON.stringify(JSON.parse(s), null, 2)}
                  </pre>
                </div>
              ),
          )}
        </details>
      ))}
      {list?.length === 100 && <button onClick={() => set(list[99].id)}>{t.older}</button>}
    </section>
  )
}
