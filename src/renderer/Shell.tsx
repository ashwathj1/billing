import { Dashboard, Monthly } from './Reports'
import { LayoutDashboard, CalendarDays } from 'lucide-react'
import { Bills, Activity } from './Bills'
import { ReceiptText, ScrollText } from 'lucide-react'
import { Register } from './Register'
import React, { useState } from 'react'
import { Users, Settings as Cog, Package, LogOut } from 'lucide-react'
import { en as t } from '../shared/en'
import { User } from '../shared/model'
import { call, Logo } from './ui'
import { Billers, Products, Settings } from './Admin'
const pages = {
  dashboard: [LayoutDashboard, Dashboard],
  monthly: [CalendarDays, Monthly],
  bills: [ReceiptText, Bills],
  activity: [ScrollText, Activity],
  products: [Package, Products],
  staff: [Users, Billers],
  settings: [Cog, Settings],
} as const
type Page = keyof typeof pages
export function Shell({ user, shop, refresh }: { user: User; shop: string; refresh: () => void }) {
  const dirty = React.useRef(false)
  const admin = user.role === 'admin'
  const [page, go] = useState<Page>('dashboard')
  React.useEffect(() => {
    if (admin) return
    let last = 0
    const touch = () => {
      if (Date.now() - last < 1000) return
      last = Date.now()
      call('touch').catch(refresh)
    }
    const close = (event: BeforeUnloadEvent) => {
      if (dirty.current) {
        event.preventDefault()
        event.returnValue = true
      }
    }
    window.addEventListener('beforeunload', close)
    const events = ['pointerdown', 'keydown', 'wheel', 'input']
    events.forEach((k) => window.addEventListener(k, touch))
    return () => {
      events.forEach((k) => window.removeEventListener(k, touch))
      window.removeEventListener('beforeunload', close)
    }
  }, [admin])
  const PageView = pages[page][1]
  return (
    <>
      <header>
        <Logo />
        <strong className="truncate">{shop}</strong>
        <div className="flex gap-4 items-center">
          <b>
            {user.name} · #{user.id}
          </b>
          <button
            onClick={() => {
              if (!dirty.current || confirm(t.discard)) {
                dirty.current = false
                call('logout').finally(refresh)
              }
            }}
          >
            <LogOut />
            {admin ? t.logout : t.switch}
          </button>
        </div>
      </header>
      {!admin ? (
        <Register user={user.id} dirty={dirty} />
      ) : (
        <div className="workspace">
          <nav>
            {(Object.keys(pages) as Page[]).map((k) => {
              const Icon = pages[k][0]
              return (
                <button key={k} aria-pressed={page === k} onClick={() => go(k)}>
                  <Icon />
                  {t[k]}
                </button>
              )
            })}
          </nav>
          <main className="panel">
            {page === 'settings' ? <Settings onSaved={refresh} /> : <PageView />}
          </main>
        </div>
      )}
    </>
  )
}
