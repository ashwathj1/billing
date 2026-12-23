import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Utensils, ConciergeBell, Search } from 'lucide-react'
import type { Menu, DiningTable, Submission } from '../shared/dining'
import { money } from '../shared/money'
import { en as t } from '../shared/en'
import './phone.css'

const staff = location.pathname === '/waiter'
if (staff && location.hash) {
  sessionStorage.setItem('staff', location.hash.slice(1))
  history.replaceState(null, '', location.pathname)
}
const authorization = 'Bearer ' + sessionStorage.getItem('staff')

// crypto.randomUUID requires HTTPS on phones. getRandomValues also works on a private LAN.
function requestId() {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 15) | 64
  b[8] = (b[8] & 63) | 128
  return Array.from(
    b,
    (x, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + x.toString(16).padStart(2, '0'),
  ).join('')
}

function useMenu() {
  const [menu, setMenu] = useState<Menu>()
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
        const response = await fetch('/menu')
        if (!response.ok) throw Error()
        const data: Menu = await response.json()
        let rows: DiningTable[] = []
        if (staff) {
          const res = await fetch('/tables', { headers: { authorization } })
          if (res.status === 403) {
            if (current === version) setStatus(t.scanAgain)
            return
          }
          if (!res.ok) throw Error()
          rows = await res.json()
        }
        if (current !== version) return
        setTables(rows)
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
  return { menu, tables, status }
}

function Phone() {
  const { menu, tables, status } = useMenu()
  const [name, rename] = useState('')
  const [table, choose] = useState(0)
  const [cart, set] = useState<Record<number, number>>({})
  const [query, search] = useState('')
  const [review, show] = useState(false)
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [sent, confirm] = useState(0)
  const pending = useRef<Submission>()
  const dishes = menu?.dishes ?? []
  const selected = dishes.filter((d) => cart[d.id])
  const current = tables.find((x) => x.id === table)
  const stale =
    Object.values(cart).filter(Boolean).length !== selected.length || (!!table && !current)
  const visible = review
    ? selected
    : dishes.filter((d) => d.name.toLowerCase().includes(query.trim().toLowerCase()))
  const locked = busy || !!pending.current
  function reset() {
    choose(0)
    search('')
    set({})
    show(false)
    fail('')
    pending.current = undefined
  }
  async function send() {
    if (busy) return
    wait(true)
    fail('')
    pending.current ??= {
      requestId: requestId(),
      waiter: name.trim(),
      tableId: table,
      lines: selected.map((d) => ({ id: d.id, qty: cart[d.id] })),
    }
    try {
      const res = await fetch('/orders', {
        method: 'POST',
        headers: { authorization, 'Content-Type': 'application/json' },
        body: JSON.stringify(pending.current),
        signal: AbortSignal.timeout(12000),
      })
      if (res.status === 400 || res.status === 403) {
        pending.current = undefined
        fail(res.status === 403 ? t.scanAgain : t.staleOrder)
        return
      }
      if (!res.ok) throw Error()
      confirm((await res.json()).id)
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
      </header>
      {status ? (
        <p role="status">{status}</p>
      ) : (
        <>
          {!!sent && (
            <p className="success" role="status">
              {t.orderNumber}
              {sent} · {t.sentOrder}
            </p>
          )}
          {staff && (
            <fieldset disabled={locked}>
              <label>
                {t.waiterName}
                <input maxLength={30} value={name} onChange={(e) => rename(e.target.value)} />
              </label>
              <label>
                {t.table}
                <select value={current?.id ?? 0} onChange={(e) => choose(Number(e.target.value))}>
                  <option value="0">{t.chooseTable}</option>
                  {tables.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </label>
            </fieldset>
          )}
          {staff && !tables.length && <p>{t.noTables}</p>}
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
          {review && <h2>{t.review}</h2>}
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
                    <div>
                      <b>{d.name}</b>
                      <small>
                        {money(d.price_paise)} / {d.unit}
                      </small>
                    </div>
                    {staff && (
                      <div className="stepper">
                        {!!cart[d.id] && (
                          <>
                            <button
                              disabled={locked}
                              aria-label={'− ' + d.name}
                              onClick={() => set({ ...cart, [d.id]: cart[d.id] - 1 })}
                            >
                              −
                            </button>
                            <b>{cart[d.id]}</b>
                          </>
                        )}
                        <button
                          disabled={locked || cart[d.id] >= 999}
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
          {staff && (selected.length > 0 || review || stale) && (
            <footer>
              {error && <p role="alert">{error}</p>}
              <div>
                {review && !locked && <button onClick={() => show(false)}>{t.backToMenu}</button>}
                <button
                  disabled={busy}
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
                    (!pending.current && (!current || !name.trim() || stale || !selected.length))
                  }
                  onClick={send}
                >
                  {busy ? t.working : pending.current ? t.retrySend : t.sendOrder}
                </button>
              ) : (
                <button
                  className="primary"
                  disabled={stale || !selected.length}
                  onClick={() => {
                    show(true)
                    window.scrollTo(0, 0)
                  }}
                >
                  {t.review} · {selected.reduce((sum, d) => sum + cart[d.id], 0)}
                </button>
              )}
            </footer>
          )}
        </>
      )}
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<Phone />)
