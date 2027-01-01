import { Shell } from './Shell'
import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, UserRound, ShieldCheck, HardDrive } from 'lucide-react'
import { en as t } from '../shared/en'
import { Field, call, data, message, Logo, Form } from './ui'
import './style.css'
const boot = () => call('start')
type State = Awaited<ReturnType<typeof boot>>
function Login({ state, refresh }: { state: State; refresh: () => void }) {
  const [mode, change] = useState<'admin' | 'biller' | 'recover' | 'setup'>(
    state.setup ? 'setup' : state.billers.length ? 'biller' : 'admin',
  )
  const [key, setKey] = useState(''),
    [error, fail] = useState(''),
    [busy, wait] = useState(false)
  const setup = mode === 'setup',
    recover = mode === 'recover',
    staff = mode === 'biller'
  function select(m: typeof mode) {
    change(m)
    fail('')
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const { name, address, phone, secret, confirm, id, key, vegetarian } = data(e.currentTarget)
    wait(true)
    fail('')
    try {
      if (setup || recover) {
        if (secret !== confirm) throw Error(t.mismatch)
        setKey(
          setup
            ? await call('setup', { shop: { name, address, phone }, vegetarian: !!vegetarian, password: secret })
            : await call('recover', { password: secret, key }),
        )
      } else {
        await call('login', { secret, id: staff ? Number(id) : undefined })
        refresh()
      }
    } catch (err) {
      fail(message(err))
    } finally {
      wait(false)
    }
  }
  return (
    <main className="welcome">
      <section className="card login">
        {!setup && <button onClick={()=>window.close()}>Close</button>}
        <Logo name={state.shop || t.restaurantName} />
        <hr />
        {key ? (
          <>
            <h1>{t.key}</h1>
            <p>{t.keyHint}</p>
            <code>{key}</code>
            <button
              className="primary"
              onClick={() => {
                setKey('')
                select('admin')
                refresh()
              }}
            >
              {t.savedKey}
            </button>
          </>
        ) : (
          <form key={mode} onSubmit={submit} className="stack">
            <h1>{setup ? t.setup : recover ? t.recover : t.who}</h1>
            {setup ? (
              <>
                <p>{t.setupHint}</p>
                <label><input type="checkbox" name="vegetarian" defaultChecked /> Include vegetarian menu with sample prices. Review GST and HSN before sales.</label>
                <Field
                  name="name"
                  defaultValue={t.restaurantName}
                  label={t.name}
                  maxLength={80}
                  required
                />
                <Field
                  name="address"
                  defaultValue={t.restaurantAddress}
                  label={t.address}
                  required
                  maxLength={250}
                />
                <Field
                  label={t.phone}
                  name="phone"
                  defaultValue={t.restaurantPhone}
                  type="tel"
                  required
                  maxLength={25}
                />
              </>
            ) : recover ? (
              <Field name="key" label={t.key} required />
            ) : (
              <div className="tabs">
                {(['biller', 'admin'] as const).map((m, i) => (
                  <button key={m} type="button" aria-pressed={m === mode} onClick={() => select(m)}>
                    {i ? <ShieldCheck /> : <UserRound />}
                    {t[m]}
                  </button>
                ))}
              </div>
            )}
            {staff &&
              (state.billers.length ? (
                <label>
                  {t.choose}
                  <select name="id">
                    {state.billers.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <p>{t.noStaff}</p>
              ))}
            <Field
              label={staff ? t.pin : t.password}
              name="secret"
              required
              type="password"
              inputMode={staff ? 'numeric' : undefined}
              pattern={staff ? '[0-9]{4,6}' : undefined}
              minLength={staff ? 4 : 8}
              maxLength={staff ? 6 : 72}
              autoComplete="off"
              placeholder={staff ? '••••' : t.passwordHint}
            />
            {(setup || recover) && (
              <Field label={t.confirm} type="password" name="confirm" required />
            )}
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy || (staff && !state.billers.length)}>
              {setup ? t.saveSetup : recover ? t.recover : t.sign}
              <ArrowRight />
            </button>
            {(mode === 'admin' || recover) && (
              <button
                type="button"
                className="link"
                onClick={() => select(recover ? 'admin' : 'recover')}
              >
                {recover ? t.back : t.forgot}
              </button>
            )}
          </form>
        )}
      </section>
      <p className="flex gap-2 text-sm items-center">
        <HardDrive size={16} />
        {t.offline}
      </p>
    </main>
  )
}
function App() {
  const [state, set] = useState<State>()
  const [openingError, fail] = useState('')
  const refresh = () => {
    void boot()
      .then(set)
      .catch((e) => fail(message(e)))
  }
  useEffect(() => {
    refresh()
    window.stall.onLock(refresh)
  }, [])
  if (openingError)
    return (
      <main className="welcome">
        <p role="alert">{openingError}</p>
      </main>
    )
  if (!state) return <p>{t.loading}</p>
  if (!state.user) return <Login state={state} refresh={refresh} />
  if (state.seeding)
    return (
      <main className="welcome">
        <section className="card login stack">
          <h1>{t.sample}</h1>
          <p>{t.sampleHint}</p>
          <Form
            save={async (v) => {
              await call('seed', [v.first, v.second])
              refresh()
            }}
          >
            <Field label="Meena" type="password" name="first" pattern="[0-9]{4,6}" required />
            <Field label="Arun" type="password" name="second" pattern="[0-9]{4,6}" required />
          </Form>
          <button onClick={() => set({ ...state, seeding: false })}>{t.cancel}</button>
        </section>
      </main>
    )
  return <Shell user={state.user} shop={state.shop} refresh={refresh} />
}
createRoot(document.getElementById('root')!).render(<App />)
