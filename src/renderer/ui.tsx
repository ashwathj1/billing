import React from 'react'
import type { Call } from '../main/ipc'
import { en as t } from '../shared/en'
declare global {
  interface Window {
    stall: {
      call: Call
      onIncoming: (callback: () => void) => () => void
      onLock: (callback: () => void) => void
    }
  }
}
export const call = window.stall.call
export function Field({
  label,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label>
      {label}
      <input {...props} />
    </label>
  )
}
export function Logo({ name = t.restaurantName }: { name?: string }) {
  return (
    <div className="flex gap-3 items-center">
      <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden>
        <rect width="48" height="48" rx="12" fill="#1d1d1f" />
        <path d="M10 30a14 14 0 0 1 28 0z" fill="#e8e8e9" />
        <path d="M8 34h32M21 12h6m-3 0v4" stroke="white" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <strong className="text-xl">
        {name}
        <span className="brand-subtitle">{t.billing}</span>
      </strong>
    </div>
  )
}
export function data(form: HTMLFormElement) {
  return Object.fromEntries(new FormData(form)) as Record<string, string>
}
export function message(err: unknown) {
  return err instanceof Error ? err.message : String(err)
}
export function useLoad<T>(load: () => Promise<T>, deps: React.DependencyList = []) {
  const [value, set] = React.useState<T>()
  const [count, reload] = React.useReducer((x) => x + 1, 0)
  React.useEffect(() => {
    let live = true
    load()
      .then((v) => {
        if (live) set(v)
      })
      .catch((e) => {
        if (live) alert(message(e))
      })
    return () => {
      live = false
    }
  }, [...deps, count])
  return [value, reload] as const
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: React.ReactNode
}) {
  const ref = React.useRef<HTMLDialogElement>(null)
  React.useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      className="card"
    >
      <div className="row mb-5">
        <h2>{title}</h2>
        <button aria-label="Dismiss dialog" onClick={close}>
          ×
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function Form({
  save,
  children,
}: {
  save: (v: Record<string, string>) => Promise<void>
  children: React.ReactNode
}) {
  const [error, set] = React.useState(''),
    [busy, wait] = React.useState(false)
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy) return
        const values = data(e.currentTarget)
        wait(true)
        set('')
        try {
          await save(values)
        } catch (err) {
          set(message(err))
        } finally {
          wait(false)
        }
      }}
    >
      <fieldset disabled={busy} className="stack form-fields">
        {children}
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? t.working : t.save}
        </button>
      </fieldset>
    </form>
  )
}
export function Choice({
  label,
  name,
  values,
  value,
}: {
  label: string
  name: string
  values: readonly string[]
  value?: string
}) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={value}>
        {values.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  )
}
