import { splitLabel } from '../shared/pricing'
import type { Quote } from '../shared/bill'
import { Board } from './Board'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Utensils, ConciergeBell, Search } from 'lucide-react'
import { submission } from '../shared/dining'
import type {
  Menu,
  DiningTable,
  Submission,
  CustomerRequest,
} from '../shared/dining'
import { money } from '../shared/money'
import { en as t } from '../shared/en'
import './phone.css'

const pairing = location.pathname === '/waiter'
const tablePath = location.pathname === '/' ? '' : location.pathname
const kitchen = location.pathname === '/kitchen'
const tokenKey = kitchen ? 'kitchen' : 'staff'
if ((pairing || kitchen) && location.hash) {
  localStorage.setItem(tokenKey, location.hash.slice(1))
  history.replaceState(null, '', location.pathname)
}
const pairingAuthorization = 'Bearer ' + localStorage.getItem('staff')
const authorization =
  'Bearer ' + localStorage.getItem(kitchen ? 'kitchen' : 'supplierSession')

// crypto.randomUUID requires HTTPS on phones. getRandomValues also works on a private LAN.
function requestId() {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 15) | 64
  b[8] = (b[8] & 63) | 128
  return Array.from(
    b,
    (x, i) =>
      ([4, 6, 8, 10].includes(i) ? '-' : '') + x.toString(16).padStart(2, '0'),
  ).join('')
}

function useMenu() {
  const [menu, setMenu] = useState<Menu>()
  const [table, setTable] = useState<DiningTable>()
  const [tables, setTables] = useState<DiningTable[]>([])
  const [status, setStatus] = useState(t.loading)
  useEffect(() => {
    let version = 0
    let retry: number
    const stream = new EventSource('/events')
    async function load() {
      const current = ++version
      clearTimeout(retry)
      try {
        const response = await fetch(
          tablePath + '/menu',
          pairing ? { headers: { authorization } } : {},
        )
        if (response.status === 403) {
          if (pairing && sessionStorage.getItem('supplierDay')) {
            sessionStorage.removeItem('supplierDay')
            localStorage.removeItem('supplierSession')
            location.reload()
            return
          }
          if (current === version) setStatus(t.scanAgain)
          return
        }
        if (response.status === 404) {
          if (current === version) setStatus(t.tableUnavailable)
          return
        }
        if (!response.ok) throw Error()
        const data: Menu & { table?: DiningTable; tables?: DiningTable[] } =
          await response.json()
        if (current !== version) return
        setTable(data.table)
        setTables(data.tables ?? [])
        setMenu(data)
        setStatus('')
      } catch {
        if (current !== version) return
        setStatus(t.offlineMenu)
        retry = window.setTimeout(load, 3000)
      }
    }
    stream.onmessage = load
    stream.onerror = () => {
      ++version
      clearTimeout(retry)
      setStatus(t.offlineMenu)
    }
    return () => {
      ++version
      clearTimeout(retry)
      stream.close()
    }
  }, [])
  return { menu, table, tables, status }
}

function Phone() {
  const { menu, table: guestTable, tables, status } = useMenu()
  const staff = pairing
  const pendingKey =
    'pending-supplier-order-' + localStorage.getItem('supplierId')
  const [restored] = useState(() => {
    if (!staff) return
    try {
      const saved = submission.safeParse(
        JSON.parse(localStorage.getItem(pendingKey) ?? 'null'),
      )
      if (saved.success) return saved.data
    } catch {
      /* No recoverable submission on this device. */
    }
  })
  const [chosen, choose] = useState(restored?.tableId ?? 0)
  const current = staff ? tables.find((item) => item.id === chosen) : guestTable
  const [name, rename] = useState(restored?.waiter ?? '')
  const [service, selectService] =
    useState<CustomerRequest['service']>('Dine-in')
  const [category, filter] = useState('')
  const orderable = staff || !!guestTable
  const [cart, set] = useState<Record<number, number>>(() =>
    Object.fromEntries(
      (restored?.lines ?? []).map((line) => [line.id, line.qty]),
    ),
  )
  const [query, search] = useState('')
  const [review, show] = useState(!!restored)
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [sent, confirm] = useState(0)
  const pending = useRef<Submission | CustomerRequest | undefined>(restored)
  useEffect(() => {
    if (chosen && !current && !pending.current) {
      choose(0)
      show(false)
      fail(t.tableUnavailable)
    }
  }, [chosen, current])
  const dishes = menu?.dishes ?? []
  const selected = dishes.filter((d) => cart[d.id])
  const [quote, setQuote] = useState<Quote>()
  useEffect(() => {
    const controller = new AbortController()
    setQuote(undefined)
    if (selected.length)
      void fetch('/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          selected.map((d) => ({ id: d.id, qty: String(cart[d.id]) })),
        ),
        signal: controller.signal,
      })
        .then(async (r) => {
          if (!r.ok) throw Error('Items changed. Refresh the menu.')
          setQuote(await r.json())
        })
        .catch((e) => {
          if (!controller.signal.aborted) fail(String(e))
        })
    return () => controller.abort()
  }, [cart, menu])
  const rateLabel = splitLabel(selected)
  const stale =
    Object.values(cart).filter(Boolean).length !== selected.length ||
    (!!chosen && !current)
  const visible = review
    ? selected
    : dishes.filter(
        (d) =>
          (!category || d.category === category) &&
          d.name.toLowerCase().includes(query.trim().toLowerCase()),
      )
  const locked = busy || !!pending.current
  function reset() {
    choose(0)
    filter('')
    search('')
    set({})
    show(false)
    fail('')
    pending.current = undefined
    if (staff) localStorage.removeItem(pendingKey)
  }
  async function send() {
    if (busy || !current || (!pending.current && !quote)) return
    wait(true)
    fail('')
    pending.current ??= {
      requestId: requestId(),
      ...(staff ? { waiter: name.trim() } : { customer: name.trim(), service }),
      tableId: current.id,
      lines: selected.map((d) => ({ id: d.id, qty: cart[d.id] })),
    }
    try {
      if (staff)
        localStorage.setItem(pendingKey, JSON.stringify(pending.current))
      const res = await fetch(tablePath + '/orders', {
        method: 'POST',
        headers: {
          ...(staff ? { authorization } : {}),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(pending.current),
        signal: AbortSignal.timeout(12000),
      })
      if (res.status === 400 || res.status === 403) {
        if (res.status === 400) {
          pending.current = undefined
          if (staff) localStorage.removeItem(pendingKey)
        }
        fail(res.status === 403 ? t.scanAgain : t.staleOrder)
        return
      }
      if (res.status === 429) {
        fail('Too many requests. Wait a minute and retry.')
        return
      }
      if (!res.ok) throw Error()
      confirm((await res.json()).id)
      if (!staff) rename('')
      window.scrollTo(0, 0)
      reset()
    } catch {
      fail(t.retryOrder)
    } finally {
      wait(false)
    }
  }

  return (
    <main>
      <header>
        <div>
          <Utensils size={18} />
          {staff ? t.staffQr : t.menu}
          {!status && <span>● {t.connected}</span>}
        </div>
        <h1>{menu?.name}</h1>
        {current && (
          <strong>
            {t.table} {current.label}
          </strong>
        )}
      </header>
      {status ? (
        <p role="status">{status}</p>
      ) : (
        <>
          {!!sent && (
            <p className="success" role="status">
              {t.orderNumber}
              {sent} ·{' '}
              {staff
                ? t.sentOrder
                : service + ' sent to kitchen and cashier. Pay at the counter.'}
            </p>
          )}
          {staff && <Board kitchen={false} authorization={authorization} />}
          {guestTable && (
            <fieldset disabled={locked}>
              <label>
                Your name
                <input
                  autoComplete="given-name"
                  maxLength={30}
                  value={name}
                  placeholder="Enter name"
                  onChange={(e) => rename(e.target.value)}
                />
              </label>
              <label>
                Order type
                <select
                  value={service}
                  onChange={(e) => {
                    confirm(0)
                    selectService(e.target.value as CustomerRequest['service'])
                  }}
                >
                  <option>Dine-in</option>
                  <option>Takeaway</option>
                </select>
              </label>
            </fieldset>
          )}
          {staff && (
            <fieldset disabled={locked}>
              <label>
                {t.table}
                <select
                  value={current?.id ?? ''}
                  disabled={!tables.length || review}
                  onChange={(e) => {
                    choose(Number(e.target.value))
                    confirm(0)
                    fail('')
                  }}
                >
                  <option value="">{t.chooseTable}</option>
                  {tables.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t.waiterName}
                <input
                  maxLength={30}
                  value={name}
                  onChange={(e) => rename(e.target.value)}
                />
              </label>
            </fieldset>
          )}
          {staff && !tables.length && <p>{t.noTables}</p>}
          {!review && !!dishes.length && (
            <small className="tax-note">
              {menu?.inclusive
                ? 'Prices include GST'
                : 'Menu prices exclude GST'}
              {splitLabel(dishes) &&
                ' / CGST' + splitLabel(dishes) + ' + SGST' + splitLabel(dishes)}
            </small>
          )}
          {!review && !!dishes.length && (
            <div className="search">
              <Search size={19} />
              <input
                placeholder={t.searchDishes}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </div>
          )}
          {!review && dishes.length > 0 && (
            <nav aria-label="Menu categories">
              {['', ...new Set(dishes.map((d) => d.category))].map((c) => (
                <button
                  key={c}
                  aria-pressed={c === category}
                  onClick={() => {
                    filter(c)
                    search('')
                  }}
                >
                  {c || 'All dishes'}
                </button>
              ))}
            </nav>
          )}
          {review && (
            <h2>
              {staff ? t.review : service} / Table {current?.label}
            </h2>
          )}
          {error && !locked && <p role="alert">{error}</p>}
          {stale && <p role="alert">{t.staleOrder}</p>}
          {!dishes.length ? (
            <section className="empty">
              <ConciergeBell size={40} />
              <p>{t.noDishes}</p>
            </section>
          ) : (
            !visible.length && !review && <p>{t.noMatch}</p>
          )}
          {[...new Set(visible.map((d) => d.category))].map((category) => (
            <section key={category}>
              <h3>{category}</h3>
              {visible
                .filter((d) => d.category === category)
                .map((d) => (
                  <article key={d.id}>
                    {d.photo && (
                      <img
                        src={d.photo}
                        alt=""
                        loading="lazy"
                        style={{ width: 70, height: 70, objectFit: 'cover' }}
                      />
                    )}
                    <div>
                      <b>{d.name}</b>
                      <small>
                        {money(d.price_paise)} / {d.unit}
                      </small>
                    </div>
                    {orderable && (
                      <div className="stepper">
                        {!!cart[d.id] && (
                          <>
                            <button
                              disabled={locked}
                              aria-label={'− ' + d.name}
                              onClick={() =>
                                set({ ...cart, [d.id]: cart[d.id] - 1 })
                              }
                            >
                              −
                            </button>
                            <b>{cart[d.id]}</b>
                          </>
                        )}
                        <button
                          disabled={!current || locked || cart[d.id] >= 999}
                          aria-label={t.add + ' ' + d.name}
                          onClick={() => {
                            confirm(0)
                            set({ ...cart, [d.id]: (cart[d.id] ?? 0) + 1 })
                          }}
                        >
                          {cart[d.id] ? '+' : t.add}
                        </button>
                      </div>
                    )}
                  </article>
                ))}
            </section>
          ))}
          {orderable && (selected.length > 0 || review || stale) && (
            <footer>
              {quote ? (
                <div className="phone-total">
                  {review && (
                    <>
                      {(quote.adjustments?.discountPaise ?? 0) > 0 && (
                        <div>
                          Discount{' '}
                          <b>-{money(quote.adjustments?.discountPaise ?? 0)}</b>
                        </div>
                      )}
                      {(quote.adjustments?.servicePaise ?? 0) > 0 && (
                        <div>
                          Service charge{' '}
                          <b>{money(quote.adjustments?.servicePaise ?? 0)}</b>
                        </div>
                      )}
                      <div>
                        Taxable amount <b>{money(quote.subtotal_paise)}</b>
                      </div>
                      <div>
                        CGST{rateLabel} <b>{money(quote.cgst_paise)}</b>
                      </div>
                      <div>
                        SGST{rateLabel} <b>{money(quote.sgst_paise)}</b>
                      </div>
                      {!!quote.round_off_paise && (
                        <div>
                          Round off <b>{money(quote.round_off_paise)}</b>
                        </div>
                      )}
                    </>
                  )}
                  <div>
                    Total due <b>{money(quote.total_paise)}</b>
                  </div>
                </div>
              ) : (
                <p role="alert">
                  Check the quantities and limit the order to 100 different
                  dishes.
                </p>
              )}
              {review && !name.trim() && <p>Enter your name above to order.</p>}
              {error && locked && <p role="alert">{error}</p>}
              <div>
                {review && !locked && (
                  <button onClick={() => show(false)}>{t.backToMenu}</button>
                )}
                <button
                  disabled={locked}
                  onClick={() => {
                    if (window.confirm(t.clearConfirm)) reset()
                  }}
                >
                  {t.clearOrder}
                </button>
              </div>
              {review ? (
                <button
                  className="primary"
                  disabled={
                    busy ||
                    (!pending.current &&
                      (!quote ||
                        !current ||
                        !name.trim() ||
                        stale ||
                        !selected.length))
                  }
                  onClick={send}
                >
                  {busy
                    ? t.working
                    : pending.current
                      ? t.retrySend
                      : staff
                        ? t.sendOrder
                        : 'Place order'}
                </button>
              ) : (
                <button
                  className="primary"
                  disabled={!quote || !current || stale || !selected.length}
                  onClick={() => {
                    show(true)
                    window.scrollTo(0, 0)
                  }}
                >
                  {t.review} ·{' '}
                  {selected.reduce((sum, d) => sum + cart[d.id], 0)}
                </button>
              )}
            </footer>
          )}
        </>
      )}
    </main>
  )
}
function SupplierLogin() {
  const [rows, setRows] = useState<{ id: number; name: string }[]>([])
  const [error, fail] = useState('')
  useEffect(() => {
    fetch('/suppliers', { headers: { authorization: pairingAuthorization } })
      .then(async (r) => {
        if (!r.ok) throw Error('Scan today?s supplier QR.')
        setRows(await r.json())
      })
      .catch((e) => fail(String(e)))
  }, [])
  return (
    <main>
      <h1>Supplier login</h1>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          try {
            const r = await fetch('/supplier-login', {
              method: 'POST',
              headers: {
                authorization: pairingAuthorization,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                id: Number(data.get('id')),
                pin: data.get('pin'),
              }),
            })
            if (!r.ok) throw Error('Login failed.')
            localStorage.setItem('supplierId', String(data.get('id')))
            localStorage.setItem('supplierSession', (await r.json()).token)
            sessionStorage.setItem(
              'supplierDay',
              new Date().toLocaleDateString('en-CA', {
                timeZone: 'Asia/Kolkata',
              }),
            )
            location.reload()
          } catch (e) {
            fail(String(e))
          }
        }}
      >
        <select name="id">
          {rows.map((r) => (
            <option value={r.id} key={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <input
          name="pin"
          type="password"
          inputMode="numeric"
          placeholder="PIN"
          required
        />
        <button>Sign in</button>
        <p role="alert">{error}</p>
      </form>
    </main>
  )
}
const signedToday =
  sessionStorage.getItem('supplierDay') ===
  new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
createRoot(document.getElementById('root')!).render(
  kitchen ? (
    <Board kitchen authorization={authorization} />
  ) : pairing && !signedToday ? (
    <SupplierLogin />
  ) : (
    <Phone />
  ),
)
