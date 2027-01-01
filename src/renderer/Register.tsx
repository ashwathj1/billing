import { Payments } from './Payments'
import { splitLabel } from '../shared/pricing'
import React, { useState, useEffect, useRef } from 'react'
import { Search, Trash2 } from 'lucide-react'
import { today, categories } from '../shared/model'
import type { Order } from '../shared/bill'
import { decimal, money, paise, scaled } from '../shared/money'
import { Bill, Cart, payments, Quote } from '../shared/bill'
import { en as t } from '../shared/en'
import { call, useLoad, Modal, message, Field } from './ui'
import { PrintQueue } from './PrintQueue'
export function adjust(cart: Cart, id: number, step: number) {
  const item = cart.find((x) => x.id === id)
  if (!item) return step > 0 ? [...cart, { id, qty: '1' }] : cart
  let n = 0
  try {
    n = scaled(item.qty, 3)
  } catch {}
  n += step * 1000
  if (n <= 0) return cart.filter((x) => x.id !== id)
  const s = String(n).padStart(4, '0')
  return cart.map((x) =>
    x.id !== id
      ? x
      : { id, qty: (s.slice(0, -3) + '.' + s.slice(-3)).replace(/\.?0+$/, '') },
  )
}
export function Breakdown({
  q,
  showTax = true,
}: {
  q?: Quote
  showTax?: boolean
}) {
  return (
    <div className="breakdown">
      {q?.adjustments &&
        (q.adjustments.discountPaise > 0 || q.adjustments.servicePaise > 0) && (
          <>
            <div className="row">
              <span>Disc. ({q.adjustments.discount}%)</span>
              {money(-q.adjustments.discountPaise)}
            </div>
            <div className="row">
              <span>Serv. chg ({q.adjustments.serviceCharge}%)</span>
              {money(q.adjustments.servicePaise)}
            </div>
          </>
        )}
      <div className="row">
        <span>{t.taxable}</span>
        {money(q?.subtotal_paise ?? 0)}
      </div>
      <div className="row">
        <span>
          {t.cgst}
          {splitLabel(q?.items ?? [])}
        </span>
        {money(q?.cgst_paise ?? 0)}
      </div>
      <div className="row">
        <span>
          {t.sgst}
          {splitLabel(q?.items ?? [])}
        </span>
        {money(q?.sgst_paise ?? 0)}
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
        {b.biller_name_snapshot} · #{b.biller_id} · {b.payment_mode}{' '}
        {b.void_reason}
      </p>
      {b.order && (
        <p>
          {b.reference} / {b.order.mode} / {b.order.location} / Table{' '}
          {b.order.table} / {b.order.steward}{' '}
          {b.order.kot && ' / KOT ' + b.order.kot}
        </p>
      )}
      {b.items.map((i) => (
        <div className="row" key={i.product_id}>
          <b>{i.name}</b>
          {i.qty} {i.unit} × {money(i.rate_paise)} · {i.gst_percent}%
          <b>{money(b.inclusive ? i.line_total_paise : i.taxable_paise)}</b>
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
  const [filter, search] = useState('')

  const [list] = useLoad(() => call('own'))
  return (
    <Modal title={t.today} close={close}>
      <input
        autoFocus
        placeholder={t.billLookup}
        value={filter}
        onChange={(e) => search(e.target.value)}
      />
      {list?.length
        ? list
            .filter((b) =>
              (b.bill_no + ' ' + (b.reference || ''))
                .toUpperCase()
                .includes(filter.toUpperCase()),
            )
            .map((b) => (
              <details key={b.id}>
                <summary>
                  {b.reference}
                  {b.bill_no} · {money(b.total_paise)} · {b.status}
                </summary>
                <Details b={b} />
              </details>
            ))
        : t.empty}
    </Modal>
  )
}
const initial: Order = {
  location: 'GROUND',
  mode: 'Restaurant',
  table: '1',
  persons: 1,
  steward: '',
  kot: '',
}
const drafts = new Map<number, { cart: Cart; order: Order }>()
export function Register({
  user,
  dirty,
}: {
  user: number
  dirty: React.MutableRefObject<boolean>
}) {
  const [linked, link] = useState<{ tableId: number; orderIds: number[] }>()
  useEffect(() => {
    const load = async (event: Event) => {
      if (dirty.current && !confirm(t.discard)) return
      try {
        const loaded = await call(
          'tableCart',
          (event as CustomEvent<number>).detail,
        )
        set(loaded.items)
        link(loaded)
        update({ ...initial, table: loaded.label })
      } catch (e) {
        fail(message(e))
      }
    }
    window.addEventListener('load-table', load)
    return () => window.removeEventListener('load-table', load)
  }, [])
  const [order, update] = useState<Order>(
    () => drafts.get(user)?.order ?? initial,
  )
  const [identity] = useLoad(() => call('start'))
  const [output] = useLoad(() => call('output'))
  const [reference, refreshRef] = useLoad(() => call('nextReference'))
  const input = useRef<HTMLInputElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const [products] = useLoad(() => call('products'))
  const [query, search] = useState(''),
    [cart, set] = useState<Cart>(() => drafts.get(user)?.cart ?? []),
    [selected, select] = useState(0)
  const [quoted, quote] = useState<{ cart: Cart; q: Quote }>(),
    [error, fail] = useState(''),
    [payment, pay] = useState<(typeof payments)[number]>('Cash'),
    [received, amount] = useState('')
  const [browse, setBrowse] = useState(false)
  const [group, setGroup] = useState('')
  const [history, show] = useState(false),
    [receipt, saved] = useState<{
      bill: Bill
      failure: string
      pdf?: string
    }>(),
    [busy, wait] = useState(false)
  const requestId = useRef(crypto.randomUUID())
  const lock = useRef(false)
  const q = quoted?.cart === cart ? quoted.q : undefined
  dirty.current = !!cart.length
  useEffect(
    () => () => {
      if (dirty.current) drafts.set(user, { cart, order })
      else drafts.delete(user)
    },
    [cart, order],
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
    link(undefined)
    requestId.current = crypto.randomUUID()
    pay('Cash')
    amount('')
    search('')
    update(initial)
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
  const [paymentRevision, refreshPayments] = useState(0)
  async function generate(hold = false) {
    const key = requestId.current
    if (hold && busy) {
      try {
        await call('holdBill', key)
        if (requestId.current === key) {
          reset(true)
          saved(undefined)
          wait(false)
          lock.current = false
          refreshPayments((v) => v + 1)
          refreshRef()
        }
      } catch (e) {
        fail(message(e))
      }
      return
    }
    if (lock.current || !valid || !q || (!hold && change < 0) || !cart.length)
      return
    if (!hold && payment === 'Cash' && !received.trim()) {
      fail('Enter the cash amount received.')
      return
    }
    lock.current = true
    wait(true)
    try {
      const result = await call('create', {
        hold,
        items: cart,
        payment,
        received: hold ? q.total_paise : cash,
        order,
        tableId: linked?.tableId,
        orderIds: linked?.orderIds,
        requestId: key,
      })
      if (key !== requestId.current) {
        refreshPayments((v) => v + 1)
        return
      }
      saved(hold ? undefined : result)
      refreshPayments((v) => v + 1)
      drafts.delete(user)
      wait(false)
      lock.current = false
      reset(true)
      refreshRef()
    } catch (e) {
      fail(message(e))
    } finally {
      if (key === requestId.current) {
        wait(false)
        lock.current = false
      }
    }
  }

  useEffect(() => {
    if (!history && !receipt) input.current?.focus()
  }, [history, receipt])
  const term = query.trim().toUpperCase()
  const found = (products ?? []).filter(
    (p) => p.name.toUpperCase().includes(term) || p.code?.includes(term),
  )
  function add(id: number) {
    set((current) => adjust(current, id, 1))
    select(id)
    setBrowse(false)
    search('')
    requestAnimationFrame(() => {
      const el = grid.current?.querySelector<HTMLInputElement>(
        '[data-item="' + id + '"]',
      )
      el?.focus()
      el?.select()
    })
  }
  function remove() {
    set(cart.filter((i) => i.id !== selected))
    select(0)
    input.current?.focus()
  }
  const valid =
    !!order.location.trim() &&
    !!order.table.trim() &&
    Number.isInteger(order.persons) &&
    order.persons >= 1 &&
    order.persons <= 999
  const ready = !busy && !!q && change >= 0 && valid
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (document.querySelector('dialog[open]')) return
      if (e.key === 'F5' || e.key === 'F12') e.preventDefault()
      if (history || receipt || busy || e.repeat) return
      const actions: Record<string, () => void> = {
        F12: () => {
          if (ready) void generate()
        },
        F9: () => {
          if (ready) void generate()
        },
        F3: () => {
          if (ready) void generate()
        },
        F2: () => reset(),
        F5: () => reset(),
        Escape: () => reset(),
        F7: remove,
        F8: () => show(true),
        F6: () => show(true),
      }
      if (e.key === 'Delete' && !(e.target instanceof HTMLInputElement))
        remove()
      if (actions[e.key]) {
        e.preventDefault()
        actions[e.key]()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const units = new Set(
    cart.map((i) => products?.find((p) => p.id === i.id)?.unit),
  )
  const quantity =
    q && units.size === 1
      ? q.items.reduce((sum, i) => sum + scaled(i.qty, 3), 0) / 1000
      : null
  return (
    <main className="sales">
      <section className="catalog-pane">
        {' '}
        <div className="entry-search">
          <Search size={18} />
          <input
            ref={input}
            autoFocus
            aria-label={t.search}
            placeholder={t.lookup}
            value={query}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && query) {
                e.stopPropagation()
                search('')
              }
              if (e.key === 'Enter') {
                const match =
                  found.find(
                    (p) => p.code === term || p.name.toUpperCase() === term,
                  ) ?? (found.length === 1 ? found[0] : null)
                if (match) add(match.id)
              }
            }}
          />
          <button
            className="browse"
            onClick={() => {
              setGroup('')
              setBrowse(true)
            }}
          >
            Menu ({found.length})
          </button>
          <div className="quick-items">
            {products && !found.length && (
              <p>{products.length ? t.noMatch : t.noProducts}</p>
            )}
          </div>
        </div>
        <div className="catalog-browser">
          <nav className="category-rail" aria-label="Menu categories">
            <button aria-pressed={!group} onClick={() => setGroup('')}>
              All
            </button>
            {[
              ...new Set([
                ...categories,
                ...(products ?? []).map((p) => p.category),
              ]),
            ].map((category) => (
              <button
                key={category}
                aria-pressed={group === category}
                onClick={() => setGroup(category)}
              >
                {category}
              </button>
            ))}
          </nav>
          <div className="dish-grid">
            {found
              .filter((p) => !group || p.category === group)
              .map((p) => (
                <article className="dish-tile" key={p.id}>
                  <button
                    className="dish-select"
                    disabled={busy || !!linked}
                    onClick={() => add(p.id)}
                    aria-label={'Add ' + p.name}
                  >
                    {p.photo ? (
                      <img src={p.photo} alt={p.name} loading="lazy" />
                    ) : null}
                    <strong>{p.name}</strong>
                    <small>
                      {p.code} &#183; {money(p.price_paise)}
                    </small>
                  </button>
                  <div className="tile-quantity">
                    <button
                      disabled={busy || !!linked}
                      aria-label={'Decrease ' + p.name}
                      onClick={() => set(adjust(cart, p.id, -1))}
                    >
                      &#8722;
                    </button>
                    <span>{cart.find((i) => i.id === p.id)?.qty ?? '0'}</span>
                    <button
                      disabled={busy || !!linked}
                      aria-label={'Increase ' + p.name}
                      onClick={() => set(adjust(cart, p.id, 1))}
                    >
                      +
                    </button>
                  </div>
                </article>
              ))}
          </div>
        </div>
      </section>
      <div className="sales-body">
        <fieldset disabled={busy} className="checkout-fields">
          <div className="sale-title">
            <h1>{t.salesEntry}</h1>
            <span>
              {t.number} <b>{reference}</b>
            </span>
            <span>{identity?.user?.name}</span>
            <time>{today().split('-').reverse().join('.')}</time>
          </div>
          <div className="order-fields">
            <Field
              label={t.location}
              maxLength={20}
              value={order.location}
              onChange={(e) => update({ ...order, location: e.target.value })}
            />
            <label>
              {t.service}
              <select
                value={order.mode}
                onChange={(e) =>
                  update({ ...order, mode: e.target.value as Order['mode'] })
                }
              >
                <option value="Restaurant">Dine-in</option>
                <option>Parcel</option>
              </select>
            </label>
            <Field
              label={t.table}
              maxLength={10}
              value={order.table}
              onChange={(e) => update({ ...order, table: e.target.value })}
            />
            <Field
              label={t.steward}
              maxLength={30}
              placeholder={order.mode === 'Parcel' ? 'Parcel' : t.biller}
              value={order.steward}
              onChange={(e) => update({ ...order, steward: e.target.value })}
            />
          </div>
          {output?.terminal === 'simulator' && payment !== 'Cash' && (
            <p role="status">Simulator payment. No funds are collected.</p>
          )}
          <Payments revision={paymentRevision} />
          <PrintQueue revision={receipt?.bill.id} />
          <div className="sale-grid" ref={grid}>
            <table>
              <thead>
                <tr>
                  {[
                    '#',
                    t.code,
                    t.description,
                    'Qty',
                    t.price,
                    'Tax %',
                    t.amount,
                    '',
                  ].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cart.map((i, n) => {
                  const p = products?.find((x) => x.id === i.id)
                  return (
                    <tr
                      key={i.id}
                      aria-selected={selected === i.id}
                      onClick={() => select(i.id)}
                    >
                      <td>{n + 1}</td>
                      <td>{p?.code}</td>
                      <td>
                        {p?.exempt === 1 && (
                          <span title={t.exempt} className="exempt">
                            &#9670;{' '}
                          </span>
                        )}
                        {p?.name ?? t.unavailable} <small>{p?.unit}</small>
                      </td>
                      <td>
                        <input
                          data-item={i.id}
                          aria-label={t.qty}
                          inputMode="decimal"
                          value={i.qty}
                          onFocus={() => select(i.id)}
                          onChange={(e) =>
                            set(
                              cart.map((x) =>
                                x === i ? { ...i, qty: e.target.value } : x,
                              ),
                            )
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') input.current?.focus()
                          }}
                        />
                      </td>
                      <td>{p && decimal(p.price_paise)}</td>
                      <td>{p?.gst_percent}</td>
                      <td>
                        {q
                          ? decimal(
                              q.inclusive
                                ? q.items[n].line_total_paise
                                : q.items[n].taxable_paise,
                            )
                          : '...'}
                      </td>
                      <td>
                        <button
                          aria-label={t.remove}
                          onClick={(e) => {
                            e.stopPropagation()
                            set(cart.filter((x) => x !== i))
                            select(0)
                          }}
                        >
                          <Trash2 />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {!cart.length && <p className="empty-sale">{t.emptyCart}</p>}
          </div>
          {(!valid || error) && (
            <p role="alert">{!valid ? t.invalid : error}</p>
          )}
          <div className="settle">
            <section>
              <small>
                {cart.length} {cart.length === 1 ? 'item' : 'items'}
                {quantity !== null && ' / Qty ' + quantity}
              </small>
              <h2>{t.net}</h2>
              <strong>{money(q?.total_paise ?? 0)}</strong>
            </section>
            <section>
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
              <div className="fields">
                <Field
                  label={t.received}
                  inputMode="decimal"
                  value={received}
                  placeholder={q ? decimal(q.total_paise) : t.exact}
                  onChange={(e) => amount(e.target.value)}
                />
                <label>
                  {change < 0 ? t.due : t.change}
                  <b>{cash < 0 ? '-' : money(Math.abs(change))}</b>
                </label>
              </div>
            </section>
            <button
              className="primary"
              disabled={!ready}
              onClick={() => generate()}
            >
              Print bill
            </button>
            <Breakdown q={q} showTax={false} />
          </div>
        </fieldset>
        <div className="checkout-actions">
          <button
            disabled={!cart.length || (!q && !busy)}
            onClick={() => generate(true)}
          >
            Hold Bill
          </button>
          <button disabled={busy} onClick={() => reset()}>
            New bill
          </button>
          <button disabled={busy} onClick={() => show(true)}>
            {t.today}
          </button>
        </div>
      </div>

      {browse && (
        <Modal title="Choose an item" close={() => setBrowse(false)}>
          <div className="pick-fields">
            <input
              aria-label="Filter menu"
              placeholder="Name or code"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <select
              aria-label="Filter category"
              value={group}
              onChange={(e) => setGroup(e.target.value)}
            >
              <option value="">All categories</option>
              {[...new Set(products?.map((p) => p.category))].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="menu-picker">
            {found
              .filter((p) => !group || p.category === group)
              .map((p) => (
                <button key={p.id} onClick={() => add(p.id)}>
                  <small>{p.code}</small>
                  <span>{p.name}</span>
                  <b>{money(p.price_paise)}</b>
                </button>
              ))}
            {!found.some((p) => !group || p.category === group) && (
              <p>{t.noMatch}</p>
            )}
          </div>
        </Modal>
      )}
      {history && <Today close={() => show(false)} />}
      {receipt && (
        <Modal
          title={t.success}
          close={() => {
            if (!busy) saved(undefined)
          }}
        >
          <p
            className={'notice ' + (receipt.failure ? 'warning' : 'success')}
            role="status"
          >
            {receipt.failure
              ? receipt.bill.payment_state === 'PAID'
                ? t.printHelp
                : 'Bill saved. Payment awaits confirmation.'
              : receipt.pdf
                ? t.pdfSaved + receipt.pdf
                : t.allCopiesSent}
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
                    saved(
                      receipt.bill.payment_state === 'PAID'
                        ? await call('retry', receipt.bill.id)
                        : await call('paymentStatus', receipt.bill.id),
                    )
                  } catch (e) {
                    saved({ ...receipt, failure: message(e) })
                  } finally {
                    lock.current = false
                    wait(false)
                  }
                }}
              >
                {receipt.bill.payment_state === 'PAID'
                  ? t.retry
                  : 'Check payment status'}
              </button>
            </>
          )}
          <div className="mt-4">
            <button
              className="primary w-full"
              disabled={busy}
              onClick={async () => {
                if (receipt.bill.payment_state !== 'PAID') {
                  try {
                    await call(
                      'holdBill',
                      (receipt.bill as Bill & { request_id: string })
                        .request_id,
                    )
                    refreshPayments((v) => v + 1)
                  } catch (e) {
                    fail(message(e))
                    return
                  }
                }
                saved(undefined)
              }}
            >
              {receipt.bill.payment_state === 'PAID' ? t.newBill : 'Hold Bill'}
            </button>
          </div>
        </Modal>
      )}
    </main>
  )
}
