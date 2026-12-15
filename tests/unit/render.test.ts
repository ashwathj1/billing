import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { it, expect, vi } from 'vitest'
it('renders distinct main views without exposing admin controls to the biller', async () => {
  vi.stubGlobal('window', { stall: { call: vi.fn() } })
  try {
    const { Shell } = await import('../../src/renderer/Shell')
    const render = (role: 'admin' | 'biller') =>
      renderToStaticMarkup(
        createElement(Shell, {
          shop: 'Shop',
          user: { id: 1, name: 'Test', role },
          refresh: () => {},
        }),
      )
    const biller = render('biller')
    expect(biller).toContain('Generate Bill')
    expect(biller).toContain('Switch Biller')
    expect(biller).not.toContain('Shop settings')
    const admin = render('admin')
    expect(admin).toContain('Monthly audit')
    expect(admin).not.toContain('Generate Bill')
  } finally {
    vi.unstubAllGlobals()
  }
})
