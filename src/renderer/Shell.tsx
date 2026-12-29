import { Dining, Inbox } from './Dining'
import { AuditDashboard, Dashboard, Monthly } from './Reports'
import {
  QrCode,
  LayoutDashboard,
  CalendarDays,
  CalendarClock,
  ReceiptText,
  ScrollText,
  Users,
  Settings as Cog,
  Package,
  LogOut,
  HardDrive,
} from 'lucide-react'
import { Bills, Activity } from './Bills'
import { Register } from './Register'
import React, { useState } from 'react'
import { en as t } from '../shared/en'
import { User } from '../shared/model'
import { call, Logo } from './ui'
import { Billers, Products, Settings } from './Admin'
const pages = {
  dining: [QrCode, Dining],
  dashboard: [LayoutDashboard, Dashboard],
  auditDashboard: [CalendarClock, AuditDashboard],
  monthly: [CalendarDays, Monthly],
  bills: [ReceiptText, Bills],
  products: [Package, Products],
  staff: [Users, Billers],
  settings: [Cog, Settings],
  activity: [ScrollText, Activity],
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
      <header className="app-header">
        <div className="shop-heading">
          <Logo name={shop} />
        </div>
        <div className="session-controls">
          {!admin ? (
            <Inbox />
          ) : (
            <span className="offline-badge">
              <span />
              {t.offline}
            </span>
          )}
          <div className="user-label">
            <b>{user.name}</b>
            <small>
              {admin ? t.admin : t.biller} · #{user.id}
            </small>
          </div>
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
          <nav aria-label={t.manage}>
            {(
              [
                ['overview', ['dashboard', 'bills']],
                ['auditing', ['auditDashboard', 'monthly']],
                ['manage', ['dining', 'products', 'staff']],
                ['administration', ['settings', 'activity']],
              ] as const
            ).map(([title, links]) => (
              <div className="nav-group" key={title}>
                <p>{t[title]}</p>
                {links.map((k) => {
                  const Icon = pages[k][0]
                  return (
                    <button key={k} aria-pressed={page === k} onClick={() => go(k)}>
                      <Icon />
                      {t[k]}
                    </button>
                  )
                })}
              </div>
            ))}
            <div className="nav-footer">
              <HardDrive size={16} />
              <small>{t.connectionHint}</small>
            </div>
          </nav>
          <main className="panel">
            {page === 'settings' ? <Settings onSaved={refresh} /> : <PageView />}
          </main>
        </div>
      )}
    </>
  )
}
