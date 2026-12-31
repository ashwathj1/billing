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
  showAmounts = true,
}: {
  title: string
  list: { name: string; sales: number; count: number }[]
  showAmounts?: boolean
}) {
  return (
    <div className="card stack">
      <h2>{title}</h2>
      {list.map((v, i) => (
        <div className="row" key={i}>
          <div>
            {v.name} <small>({v.count})</small>
          </div>
          {showAmounts && <b>{money(v.sales)}</b>}
        </div>
      ))}
      {!list.length && <p>{t.noSales}</p>}
    </div>
  )
}
function Report({ monthly, overview = false }: { monthly: boolean; overview?: boolean }) {
  const [range, setRange] = useState(monthly ? 'month' : 'today')
  const [days,setDays] = useState(7), [from,setFrom] = useState(today()), [to,setTo] = useState(today())
  const [sort,setSort] = useState<'number'|'amount'|'cashier'>('number'), [details,setDetails] = useState(false), [preview,setPreview] = useState('')
  const [period, set] = useState(today().slice(0, monthly ? 7 : 10))
  const [biller, user] = useState(''),
    [payment, pay] = useState(''),
    [status, change] = useState('')
  const selected = {period, sort, details, from:range==='custom'?from:range==='today'?today():range==='last'?new Date(new Date(today()+'T00:00:00Z').getTime()-(days-1)*86400000).toISOString().slice(0,10):undefined,to:range==='custom'?to:range==='today'||range==='last'?today():undefined,biller:biller?Number(biller):undefined,payment:(payment as (typeof payments)[number])||undefined,status:(status as (typeof statuses)[number])||undefined}
  const [result, reload] = useLoad(
    () =>
      call('report', selected),
    [period,biller,payment,status,range,days,from,to,sort,details],
  )
  const totals = result?.totals
  return (
    <section className="stack">
      <div className="row">
        <div>
          <h1>{monthly ? t.monthly : t.dashboard}</h1>
          {!monthly && <p className="page-hint">Select any date to calculate that day’s sales, GST and payment totals.</p>}
        </div>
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
      <div className="fields"><label>Range<select value={range} onChange={e=>setRange(e.target.value)}><option value="today">Today</option><option value="last">Last N days</option><option value="month">Month / selected date</option><option value="custom">Custom range</option></select></label>{range==='last'&&<label>Days<input type="number" min="1" max="3660" value={days} onChange={e=>setDays(Math.max(1,Math.min(3660,Number(e.target.value))))}/></label>}{range==='custom'&&<><label>From<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>To<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></>}<label>Sort<select value={sort} onChange={e=>setSort(e.target.value as typeof sort)}><option value="number">Number</option><option value="amount">Amount</option><option value="cashier">Cashier</option></select></label><label><input type="checkbox" checked={details} onChange={e=>setDetails(e.target.checked)}/> Item-wise detail</label></div>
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
            {(overview
              ? [['Customers / bills', totals.count], [t.generated, totals.count], [t.voided, totals.voided], [t.edited, totals.edited], ['Payment activity', result.payments.filter((p) => p.count).length]]
              : [[t.sales, money(totals.sales)], [t.generated, totals.count], [t.tax, money(totals.gst)], [t.voided, totals.voided], [t.edited, totals.edited]]
            ).map(([k, v]) => (
              <div className="card" key={k}>
                <p>{k}</p>
                <h2>{v}</h2>
              </div>
            ))}
          </div>
          {!monthly && !overview && <h2>{period === today() ? t.todayTitle : t.daily}</h2>}
          {!monthly && !overview && <div className="notice success daily-summary-note">Daily total for <b>{period}</b> · GST is included in the customer total and shown here for accounting.</div>}
          <div className="fields">
            <Sales title={t.byMode} list={result.payments} showAmounts={!overview} />
            <Sales title={t.byBiller} list={result.staff.filter((v) => v.count)} showAmounts={!overview} />
          </div>
          <details className="card" open={!monthly}>
            <summary>{t.top}</summary>
            {result.products.map((p, i) => (
              <div key={i} className="row py-2">
                <span>
                  {i + 1}. {p.name}
                </span>
                {p.qty / 1000} {p.unit}
                {!overview && <b>{money(p.sales)}</b>}
              </div>
            ))}
          </details>
          {true && (
            <>
              <p role={result.gaps.length ? 'alert' : undefined}>
                {result.gaps.length ? t.gaps + ' · ' + result.gaps.join(', ') : t.complete}
              </p>
              <div className="row">
                <h2>Export selected report</h2><button onClick={()=>call("reportPreview",selected).then(setPreview).catch(e=>alert(message(e)))}>Preview</button>
                <div className="flex gap-2">
                  {(['xlsx', 'pdf'] as const).map((format) => (
                    <button
                      key={format}
                      onClick={() =>
                        call('exportReport', { filters:selected, format })
                          .then((ok) => ok && alert(t.saved))
                          .catch((e) => alert(message(e)))
                      }
                    >
                      {format === 'xlsx' ? 'Excel' : 'PDF'}
                    </button>
                  ))}
                </div>
              </div>
              <p>CGST {money(totals.cgst)} / SGST {money(totals.sgst)} / Manual confirmations: {totals.manual}</p><Sales title="Dine-in / parcel" list={result.service}/>
              {result.days.map(day=><div key={day.date}><h2>{day.date} - {money(day.totals.sales)}</h2><Rows rows={day.rows} reload={reload}/>{details&&result.items.filter(i=>day.rows.some(b=>b.id===i.bill_id)).map((i,n)=><p key={n}>{result.rows.find(b=>b.id===i.bill_id)?.bill_no}: {i.name} x {i.qty} - {money(i.line_total_paise)}</p>)}</div>)}
              {preview&&<><button onClick={()=>setPreview('')}>Close preview</button><iframe title="Report preview" sandbox="" srcDoc={preview} style={{width:'100%',height:600,background:'white'}}/></>}
            </>
          )}
        </>
      )}
    </section>
  )
}
export const Dashboard = () => <Report monthly={false} overview />
export const AuditDashboard = () => <Report monthly={false} />
export const Monthly = () => <Report monthly />
