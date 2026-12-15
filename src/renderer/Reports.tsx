import React, { useState } from 'react'
import { today } from '../shared/model'
import { payments, statuses } from '../shared/bill'
import { money } from '../shared/money'
import { en as t } from '../shared/en'
import { call, message, useLoad } from './ui'
import { Rows } from './Bills'
function Sales({
  title,
  list,
}: {
  title: string
  list: { name: string; sales: number; count: number }[]
}) {
  return (
    <div className="card stack">
      <h2>{title}</h2>
      {list.map((v, i) => (
        <div className="row" key={i}>
          <div>
            {v.name} <small>({v.count})</small>
          </div>
          <b>{money(v.sales)}</b>
        </div>
      ))}
      {!list.length && <p>{t.noSales}</p>}
    </div>
  )
}
function Report({ monthly }: { monthly: boolean }) {
  const [period, set] = useState(today().slice(0, monthly ? 7 : 10))
  const [biller, user] = useState(''),
    [payment, pay] = useState(''),
    [status, change] = useState('')
  const [result, reload] = useLoad(
    () =>
      call('report', {
        period,
        biller: biller ? Number(biller) : undefined,
        payment: (payment as (typeof payments)[number]) || undefined,
        status: (status as (typeof statuses)[number]) || undefined,
      }),
    [period, biller, payment, status],
  )
  const totals = result?.totals
  return (
    <section className="stack">
      <div className="row">
        <h1>{monthly ? t.monthly : t.dashboard}</h1>
        <input
          className="w-auto"
          aria-label={monthly ? t.month : t.date}
          type={monthly ? 'month' : 'date'}
          value={period}
          onChange={(e) => {
            if (e.target.value) {
              set(e.target.value)
              user('')
            }
          }}
        />
      </div>
      {monthly && (
        <div className="flex gap-3">
          <select aria-label={t.biller} value={biller} onChange={(e) => user(e.target.value)}>
            <option value="">
              {t.biller} · {t.all}
            </option>
            {result?.staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} #{s.id}
              </option>
            ))}
          </select>
          <select aria-label={t.payment} value={payment} onChange={(e) => pay(e.target.value)}>
            <option value="">
              {t.payment} · {t.all}
            </option>
            {payments.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select aria-label={t.status} value={status} onChange={(e) => change(e.target.value)}>
            <option value="">
              {t.status} · {t.all}
            </option>
            {statuses.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
      )}
      {result && totals && (
        <>
          <div className="stats">
            {[
              [t.sales, money(totals.sales)],
              [t.generated, totals.count],
              [t.tax, money(totals.gst)],
              [t.voided, totals.voided],
              [t.edited, totals.edited],
            ].map(([k, v]) => (
              <div className="card" key={k}>
                <p>{k}</p>
                <h2>{v}</h2>
              </div>
            ))}
          </div>
          {!monthly && <h2>{period === today() ? t.todayTitle : t.daily}</h2>}
          <div className="fields">
            <Sales title={t.byMode} list={result.payments} />
            <Sales title={t.byBiller} list={result.staff.filter((v) => v.count)} />
          </div>
          <details className="card" open={!monthly}>
            <summary>{t.top}</summary>
            {result.products.map((p, i) => (
              <div key={i} className="row py-2">
                <span>
                  {i + 1}. {p.name}
                </span>
                {p.qty / 1000} {p.unit}
                <b>{money(p.sales)}</b>
              </div>
            ))}
          </details>
          {monthly && (
            <>
              <p role={result.gaps.length ? 'alert' : undefined}>
                {result.gaps.length ? t.gaps + ' · ' + result.gaps.join(', ') : t.complete}
              </p>
              <div className="row">
                <h2>{t.export}</h2>
                <div className="flex gap-2">
                  {(['xlsx', 'pdf'] as const).map((format) => (
                    <button
                      key={format}
                      onClick={() =>
                        call('export', { month: period, format })
                          .then((ok) => ok && alert(t.saved))
                          .catch((e) => alert(message(e)))
                      }
                    >
                      {format === 'xlsx' ? 'Excel' : 'PDF'}
                    </button>
                  ))}
                </div>
              </div>
              <Rows rows={result.rows} reload={reload} />
            </>
          )}
        </>
      )}
    </section>
  )
}
export const Dashboard = () => <Report monthly={false} />
export const Monthly = () => <Report monthly />
