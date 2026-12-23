import React, { useState, useEffect, useRef } from 'react'
import {
  History,
  Search,
  Plus,
  Minus,
  Trash2,
  Printer,
  ReceiptText,
  Star,
  Candy,
  Milk,
  Popcorn,
  Package,
} from 'lucide-react'
import { Product, categories } from '../shared/model'
import { decimal, money, paise, scaled } from '../shared/money'
import { Bill, Cart, payments, Quote } from '../shared/bill'
import { en as t } from '../shared/en'
import { call, useLoad, Modal, message, Field } from './ui'
import { PrintQueue } from './PrintQueue'
const icons = { Sweets: Candy, Drinks: Milk, Snacks: Popcorn, Other: Package }
export function adjust(cart: Cart, id: number, step: number) {
  const item = cart.find((x) => x.id === id)
  if (!item) return [...cart, { id, qty: '1' }]
  let n = 0
  try {
    n = scaled(item.qty, 3)
  } catch {}
  n += step * 1000
  if (n <= 0) return cart.filter((x) => x.id !== id)
  const s = String(n).padStart(4, '0')
  return cart.map((x) =>
    x.id !== id ? x : { id, qty: (s.slice(0, -3) + '.' + s.slice(-3)).replace(/\.?0+$/, '') },
  )
}
export function Breakdown({ q }: { q?: Quote }) {
  return (
    <div className="breakdown">
      <div className="row">
        <span>{t.taxable}</span>
        {money(q?.subtotal_paise ?? 0)}
      </div>
      <div className="row">
        <span>
          {t.cgst} + {t.sgst}
        </span>
        {money(q?.cgst_paise ?? 0)} + {money(q?.sgst_paise ?? 0)}
      </div>
      <div className="row">
        <span>{t.round}</span>
        {money(q?.round_off_paise ?? 0)}
      </div>
      <div className="row text-3xl font-bold text-wine mt-2">
        <span>{t.total}</span>
        {money(q?.total_paise ?? 0)}
      </div>
    </div>
  )
}
export function Details({ b }: { b: Bill }) {
  return (
    <div className="stack">
      <div className="row">
        <b>
          {b.bill_no} · {b.status}
        </b>
        {b.created_at.slice(0, 19).replace('T', ' ')}
      </div>
      <p>
        {b.biller_name_snapshot} · #{b.biller_id} · {b.payment_mode} {b.void_reason}
      </p>
      {b.items.map((i) => (
        <div className="row" key={i.product_id}>
          <b>{i.name}</b>
          {i.qty} {i.unit} × {money(i.rate_paise)} · {i.gst_percent}%
          <b>{money(i.line_total_paise)}</b>
        </div>
      ))}
      <Breakdown q={b} />
      <p>
        {t.received} {money(b.amount_received_paise)} · {t.change}{' '}
        {money(b.amount_received_paise - b.total_paise)}
      </p>
    </div>
  )
}
function Today({ close }: { close: () => void }) {
  const [list] = useLoad(() => call('own'))
  return (
    <Modal title={t.today} close={close}>
      {list?.length
        ? list.map((b) => (
            <details key={b.id}>
              <summary>
                {b.bill_no} · {money(b.total_paise)} · {b.status}
              </summary>
              <Details b={b} />
            </details>
          ))
        : t.empty}
    </Modal>
  )
}
const drafts = new Map<number, Cart>()
export function Register({
  user,
  dirty,
}: {
  user: number
  dirty: React.MutableRefObject<boolean>
}) {
  const [products] = useLoad(() => call('products'))
  const [query, search] = useState(''),
    [category, choose] = useState(''),
    [cart, set] = useState<Cart>(() => drafts.get(user) ?? []),
    [selected, select] = useState(0)
  const [quoted, quote] = useState<{ cart: Cart; q: Quote }>(),
    [error, fail] = useState(''),
    [payment, pay] = useState<(typeof payments)[number]>('Cash'),
    [received, amount] = useState('')
  const [history, show] = useState(false),
    [receipt, saved] = useState<{ bill: Bill; failure: string }>(),
    [busy, wait] = useState(false)
  const lock = useRef(false)
  const q = quoted?.cart === cart ? quoted.q : undefined
  dirty.current = !!cart.length
  useEffect(
    () => () => {
      if (dirty.current) drafts.set(user, cart)
      else drafts.delete(user)
    },
    [cart],
  )
  useEffect(() => {
    let live = true
    quote(undefined)
    fail('')
    if (cart.length)
      call('quote', cart)
        .then((v) => {
          if (live) quote({ cart, q: v })
        })
        .catch((e) => {
          if (live) fail(message(e))
        })
    return () => {
      live = false
    }
  }, [cart])
  function reset(force = false) {
    if (!force && cart.length && !confirm(t.discard)) return
    set([])
    pay('Cash')
    amount('')
    search('')
    choose('')
    select(0)
    fail('')
  }
  let cash = 0
  try {
    cash = received ? paise(received) : (q?.total_paise ?? 0)
  } catch {
    cash = -1
  }
  const change = cash - (q?.total_paise ?? 0)
  async function generate() {
    if (lock.current || !q || change < 0 || !cart.length) return
    lock.current = true
    wait(true)
    try {
      saved(await call('create', { items: cart, payment, received: cash }))
      drafts.delete(user)
      reset(true)
    } catch (e) {
      fail(message(e))
    } finally {
      wait(false)
      lock.current = false
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (history || receipt || busy || e.repeat) return
      if (e.key === 'F9') {
        e.preventDefault()
        void generate()
      }
      if (['F2', 'Escape'].includes(e.key)) {
        e.preventDefault()
        reset()
      }
      if (e.key === 'Delete' && selected && !(e.target instanceof HTMLInputElement)) {
        set(cart.filter((i) => i.id !== selected))
        select(0)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const found = products?.filter(
    (p) =>
      (!category || (category === 'quick' ? p.quick_tap : p.category === category)) &&
      p.name.toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <main className="register">
      <section className="catalog stack">
        <div className="row">
          <div>
            <h1>{t.register}</h1>
            <p className="page-hint">{t.catalogHint}</p>
          </div>
          <button disabled={busy} onClick={() => show(true)}>
            <History />
            {t.today}
          </button>
        </div>
        <label className="relative">
          <Search className="absolute left-4 top-5 text-stone-500" />
          <input
            className="pl-12 py-4"
            aria-label={t.search}
            placeholder={t.search}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <div className="filters">
          {['', 'quick', ...categories].map((k) => (
            <button key={k} aria-pressed={k === category} onClick={() => choose(k)}>
              {k === 'quick' ? (
                <>
                  <Star />
                  {t.quick}
                </>
              ) : (
                k || t.all
              )}
            </button>
          ))}
        </div>
        <PrintQueue revision={receipt?.bill.id} />
        <div className="tiles">
          {found?.map((p) => {
            const Icon = icons[p.category]
            return (
              <button
                key={p.id}
                disabled={busy}
                onClick={() => {
                  set((current) => adjust(current, p.id, 1))
                  select(p.id)
                }}
              >
                <div className="row w-full">
                  <span className={'symbol ' + p.category}>
                    <Icon />
                  </span>
                  {!!p.quick_tap && <Star size={16} color="#af651d" fill="#ffc357" />}
                </div>
                <strong>{p.name}</strong>
                <div>
                  {money(p.price_paise)} <small>/ {p.unit}</small>
                </div>
              </button>
            )
          })}
        </div>
        {!found?.length && (
          <div className="empty-state">
            <Package size={32} />
            <p>{products?.length ? t.noMatch : t.noProducts}</p>
          </div>
        )}
        <p className="keyboard-hints">{t.shortcuts}</p>
      </section>
      <fieldset className="basket" disabled={busy}>
        <div className="row">
          <h2>
            {t.current} ({cart.length})
          </h2>
          <button className="link" onClick={() => reset()} disabled={busy}>
            <Plus />
            {t.newBill} · F2
          </button>
        </div>
        <div className="lines">
          {!cart.length && (
            <div className="placeholder">
              <ReceiptText size={44} />
              {t.emptyCart}
            </div>
          )}
          {cart.map((i, n) => {
            const p = products?.find((p) => p.id === i.id)
            if (!p)
              return products ? (
                <button key={i.id} onClick={() => set(cart.filter((x) => x.id !== i.id))}>
                  {t.unavailable} · {t.remove}
                </button>
              ) : null
            return (
              <div
                key={i.id}
                onClick={() => select(i.id)}
                className={'line ' + (selected === i.id ? 'selected' : '')}
              >
                <div className="row">
                  <b>{p.name}</b>
                  <b>{q ? money(q.items[n]?.line_total_paise ?? 0) : '…'}</b>
                </div>
                <div className="row">
                  <small>
                    {money(p.price_paise)} / {p.unit}
                  </small>
                  <div className="flex gap-1">
                    <button aria-label="−" onClick={() => set(adjust(cart, i.id, -1))}>
                      <Minus />
                    </button>
                    <input
                      aria-label={t.qty}
                      inputMode="decimal"
                      value={i.qty}
                      onFocus={() => select(i.id)}
                      onChange={(e) =>
                        set(cart.map((x) => (x.id === i.id ? { ...x, qty: e.target.value } : x)))
                      }
                    />
                    <button aria-label="+" onClick={() => set(adjust(cart, i.id, 1))}>
                      <Plus />
                    </button>
                    <button
                      className="link"
                      aria-label={t.remove}
                      onClick={() => set(cart.filter((x) => x.id !== i.id))}
                    >
                      <Trash2 />
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
        <Breakdown q={q} />
        <div className="tabs">
          {payments.map((k) => (
            <button
              key={k}
              aria-pressed={k === payment}
              onClick={() => {
                pay(k)
                amount('')
              }}
            >
              {k}
            </button>
          ))}
        </div>
        <div className="fields items-center">
          <Field
            label={t.received}
            inputMode="decimal"
            value={received}
            placeholder={q ? decimal(q.total_paise) : t.exact}
            onChange={(e) => amount(e.target.value)}
          />
          <div className="text-right">
            {change < 0 ? t.due : t.change}
            <h2>{cash < 0 ? '—' : money(Math.abs(change))}</h2>
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        <button
          className="primary text-xl py-4"
          disabled={busy || !q || change < 0}
          onClick={generate}
        >
          <Printer />
          {busy ? t.printing : t.generate} · F9
        </button>
      </fieldset>
      {history && <Today close={() => show(false)} />}
      {receipt && (
        <Modal
          title={t.success}
          close={() => {
            if (!busy) saved(undefined)
          }}
        >
          <p className={'notice ' + (receipt.failure ? 'warning' : 'success')} role="status">
            {receipt.failure ? t.printHelp : t.allCopiesSent}
          </p>
          <Details b={receipt.bill} />
          {receipt.failure && (
            <>
              <p role="alert">{receipt.failure}</p>
              <button
                disabled={busy}
                onClick={async () => {
                  if (lock.current) return
                  lock.current = true
                  wait(true)
                  try {
                    saved(await call('retry', receipt.bill.id))
                  } catch (e) {
                    saved({ ...receipt, failure: message(e) })
                  } finally {
                    lock.current = false
                    wait(false)
                  }
                }}
              >
                {t.retry}
              </button>
            </>
          )}
          <div className="mt-4">
            <button className="primary w-full" disabled={busy} onClick={() => saved(undefined)}>
              {t.newBill}
            </button>
          </div>
        </Modal>
      )}
    </main>
  )
}
