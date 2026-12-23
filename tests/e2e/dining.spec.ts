import { test, expect, _electron } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('live menu, waiter submission and cashier ticket on a disposable register', async ({}, info) => {
  const dir = mkdtempSync(join(tmpdir(), 'dining-'))
  const app = await _electron.launch({ args: ['.'], env: { ...process.env, STALL_TEST_DIR: dir } })
  try {
    const p = await app.firstWindow()
    await p.getByLabel('Shop name').waitFor()
    const id = await p.evaluate(async () => {
      const call = window.stall.call
      await call('setup', {
        shop: { name: 'Test hotel', address: 'Test', phone: '0' },
        password: 'LocalTestPass',
      })
      await call('login', { secret: 'LocalTestPass' })
      return call('saveStaff', { name: 'Counter', pin: '1234', active: true })
    })
    await p.reload()
    await p.getByRole('button', { name: 'Dining room' }).click()
    await p.getByLabel('Table No').fill('A1')
    await p.getByRole('button', { name: 'Add table' }).click()
    await p.getByText('Table No A1').waitFor()
    await p.getByLabel('Register address').selectOption('127.0.0.1')
    await p.getByRole('button', { name: 'Start sharing' }).click()
    await p.locator('canvas').waitFor()
    await p.screenshot({ path: info.outputPath('setup.png') })
    const original = await p.evaluate(async () => {
      const call = window.stall.call
      const first = (await call('diningSetup')).tables[0]
      await call('saveTable', {label:'A2',active:true})
      await call('sharing','')
      await call('sharing','127.0.0.1')
      return first.path
    })
    const { url, waiter, tables } = await p.evaluate(() => window.stall.call('diningSetup'))
    expect(tables[0].path).toBe(original)
    expect(tables[1].path).not.toBe(original)
    const tableUrl = url + tables[0].path
    expect((await fetch(tableUrl + '/orders', { method: 'POST' })).status).toBe(403)
    expect((await fetch(url + '/tables')).status).toBe(404)
    expect((await fetch(url + '/inbox')).status).toBe(404)
    expect(
      (await fetch(url + '/menu', { headers: { origin: 'http://foreign.invalid' } })).status,
    ).toBe(403)
    async function phone(link: string) {
      const next = app.waitForEvent('window')
      await app.evaluate(async ({ BrowserWindow }, link) => {
        const w = new BrowserWindow({
          show: true,
          width: 390,
          height: 844,
          useContentSize: true,
          webPreferences: {
            backgroundThrottling: false,
            sandbox: true,
            contextIsolation: true,
            nodeIntegration: false,
          },
        })
        await w.loadURL(link)
      }, link)
      return next
    }
    const guest = await phone(tableUrl)
    const staff = await phone(waiter)
    await staff.goto(tableUrl)
    await expect(staff.getByText('Table No A1')).toBeVisible()
    for (const page of [guest, staff]) {
      await expect(page.getByText('No dishes available right now.')).toBeVisible()
      expect(await page.evaluate(() => !!window.stall)).toBe(false)
    }
    await staff.screenshot({ path: info.outputPath('phone.png') })
    const product = await p.evaluate(() =>
      window.stall.call('saveProduct', {
        name: 'Test fixture',
        category: 'Meals',
        price_paise: 12345,
        unit: 'plate',
        active: 1,
        available: 1,
        gst_percent: '0',
        hsn: 'test',
        kitchen_note: 'internal',
        quick_tap: 0,
      }),
    )
    await expect(guest.getByText('Test fixture')).toBeVisible()
    await expect(guest.getByRole('button')).toHaveCount(0)
    expect(await (await fetch(url + '/menu')).text()).not.toContain('internal')
    await p.evaluate(async (product) => {
      const [v] = await window.stall.call('products')
      await window.stall.call('saveProduct', { ...v, id: product, available: 0 })
    }, product)
    await expect(guest.getByText('No dishes available right now.')).toBeVisible()
    await p.evaluate(async (id) => {
      const call = window.stall.call
      const [v] = await call('products')
      await call('saveProduct', { ...v, available: 1 })
      await call('logout')
      await call('login', { id, secret: '1234' })
    }, id)
    await p.reload()
    await p.getByRole('button', { name: 'Waiter orders · 0' }).click()
    await staff.getByLabel('Waiter name').fill('Server')
    await expect(staff.getByRole('combobox')).toHaveCount(0)
    expect(
      (
        await fetch(tableUrl + '/orders', {
          method: 'POST',
          headers: {
            authorization: 'Bearer ' + waiter.split('#')[1],
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            tableId: 2,
            waiter: 'Server',
            requestId: crypto.randomUUID(),
            lines: [{ id: product, qty: 1 }],
          }),
        })
      ).status,
    ).toBe(400)
    await staff.getByRole('button', { name: 'Add Test fixture' }).click()
    await staff.getByRole('button', { name: /Review order/ }).click()
    await staff.getByRole('button', { name: 'Send to cashier' }).click()
    await expect(staff.getByRole('status')).toContainText('Sent to cashier')
    await expect(p.getByRole('dialog')).toContainText('Server')
    await p.getByRole('button', { name: 'Print KOT' }).click()
    await p.getByRole('button', { name: 'Sent today · 1' }).click()
    await expect(p.getByRole('dialog')).toContainText('KOT #1')
  } finally {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
