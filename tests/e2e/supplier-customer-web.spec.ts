import { test, expect, _electron, chromium, Browser, BrowserContext, Page } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { request as httpRequest } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

async function launchHeadlessBrowser(): Promise<Browser> {
  try {
    return await chromium.launch({ headless: true })
  } catch {
    return await chromium.launch({ channel: 'chrome', headless: true })
  }
}

function sendFromIp(
  urlStr: string,
  localAddress: string,
  method: 'GET' | 'POST',
  bodyObj?: unknown,
  headers: Record<string, string> = {},
): Promise<{ status: number; body: string }> {
  const u = new URL(urlStr)
  const payload = bodyObj !== undefined ? JSON.stringify(bodyObj) : undefined
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      {
        host: u.hostname,
        port: Number(u.port),
        path: u.pathname + u.search,
        method,
        localAddress,
        headers: {
          Host: u.host,
          ...(payload
            ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
            : {}),
          ...headers,
        },
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () =>
          resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8') }),
        )
      },
    )
    req.on('error', reject)
    if (payload) req.write(payload)
    req.end()
  })
}

async function openCustomerPhone(
  browser: Browser,
  tableUrl: string,
  localIp: string,
): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  // Give each simulated customer phone its own source IP (like distinct phones on shop Wi-Fi)
  await page.route('**/t/*/orders', async (route) => {
    const req = route.request()
    const res = await sendFromIp(req.url(), localIp, 'POST', req.postDataJSON(), {
      origin: new URL(req.url()).origin,
    })
    await route.fulfill({ status: res.status, contentType: 'application/json', body: res.body })
  })
  await page.goto(tableUrl)
  await expect(page.getByText('Live')).toBeVisible()
  return { ctx, page }
}

async function orderAsCustomer(
  page: Page,
  customerName: string,
  service: 'Dine-in' | 'Takeaway',
  dishes: { name: string; qty?: number }[],
) {
  await page.getByLabel('Your name').fill(customerName)
  await page.getByLabel('Order type').selectOption(service)
  for (const dish of dishes) {
    for (let i = 0; i < (dish.qty ?? 1); i++) {
      await page.getByRole('button', { name: `Add ${dish.name}`, exact: true }).click()
    }
  }
  await page.getByRole('button', { name: /Review order/ }).click()
  await expect(page.locator('.phone-total')).toBeVisible()
  await page.getByRole('button', { name: 'Place order' }).click()
  await expect(page.getByRole('status')).toContainText(`${service} sent to kitchen and cashier`)
}

test('supplier and customer web pages end-to-end flow across 12 tables and realtime scenarios', async () => {
  test.setTimeout(180000)
  const dir = mkdtempSync(join(tmpdir(), 'supplier-customer-e2e-'))
  const app = await _electron.launch({
    args: ['.'],
    env: { ...process.env, STALL_TEST_DIR: dir },
  })
  const browser = await launchHeadlessBrowser()

  try {
    const desktop = await app.firstWindow()
    // Keep desktop register hidden so tests never steal mouse/keyboard focus
    await (await app.browserWindow(desktop)).evaluate((w) => w.hide())
    await desktop.getByLabel('Shop name').waitFor()

    // 1. Setup shop, vegetarian menu (163 dishes), 2 billers, 2 suppliers, 12 tables, and start sharing
    const tableLabels = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12']
    const setupInfo = await desktop.evaluate(async (labels) => {
      const call = window.stall.call
      await call('setup', {
        shop: { name: 'New Sri Balaji Bhavan', address: 'Mangadu', phone: '9150047779' },
        password: 'LocalTestPass',
        vegetarian: true,
      })
      await call('login', { secret: 'LocalTestPass' })
      await call('saveSupplier', { name: 'Arjun', pin: '4567', active: true })
      await call('saveSupplier', { name: 'Karthik', pin: '8901', active: true })
      const cashierId = await call('saveStaff', { name: 'Counter', pin: '1234', active: true })
      for (const label of labels) {
        await call('saveTable', { label, active: true })
      }
      await call('sharing', '127.0.0.1')
      const dining = await call('diningSetup')
      const products = await call('products')
      return { cashierId, dining, productCount: products.length }
    }, tableLabels)

    expect(setupInfo.productCount).toBe(163)
    expect(setupInfo.dining.tables).toHaveLength(12)
    const { url, waiter, kitchen, tables } = setupInfo.dining

    // Security checks on unauthenticated / cross-origin requests
    expect((await fetch(url + '/waiter/menu')).status).toBe(403)
    expect((await fetch(url + '/board')).status).toBe(403)
    expect((await fetch(url + '/waiter/orders', { method: 'POST' })).status).toBe(403)
    expect((await fetch(url + '/menu', { headers: { origin: 'http://foreign.invalid' } })).status).toBe(403)

    // 2. Open Kitchen board and Supplier (Waiter) web page in headless Chromium
    const kitchenCtx = await browser.newContext({ viewport: { width: 1024, height: 768 } })
    const kitchenPage = await kitchenCtx.newPage()
    await kitchenPage.goto(kitchen)
    await expect(kitchenPage.getByText('Waiting for orders')).toBeVisible()

    const supplierCtx = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const supplierPage = await supplierCtx.newPage()
    await supplierPage.goto(waiter)
    await supplierPage.locator('select[name="id"]').selectOption({ label: 'Arjun' })
    await supplierPage.getByPlaceholder('PIN').fill('4567')
    await supplierPage.getByRole('button', { name: 'Sign in' }).click()
    await expect(supplierPage.getByText('Waiter access')).toBeVisible()
    await expect(supplierPage.getByText('Live')).toBeVisible()
    await supplierPage.getByLabel('Waiter name').fill('Arjun')

    const tableSelect = supplierPage.getByRole('combobox', { name: 'Table No' })
    await expect(tableSelect.locator('option')).toHaveCount(13) // placeholder + T1..T12

    // 3. Test live table disable/enable reflection on Supplier web page via SSE
    await tableSelect.selectOption({ label: 'T1' })
    await desktop.evaluate(() => window.stall.call('saveTable', { label: 'T1', active: false }))
    await expect(tableSelect).toHaveValue('')
    await expect(tableSelect.getByRole('option', { name: 'T1', exact: true })).toHaveCount(0)
    await desktop.evaluate(() => window.stall.call('saveTable', { label: 'T1', active: true }))
    await expect(tableSelect.getByRole('option', { name: 'T1', exact: true })).toHaveCount(1)

    // 4. Open 12 Customer QR web pages (T1..T12) and verify catalog, search, category filter & live quote
    const customerPhones: { label: string; id: number; url: string; ip: string; ctx: BrowserContext; page: Page }[] = []
    for (let i = 0; i < 12; i++) {
      const tbl = tables[i]
      const ip = `127.0.0.${11 + i}`
      const { ctx, page } = await openCustomerPhone(browser, url + tbl.path, ip)
      await expect(page.getByRole('article')).toHaveCount(163)
      customerPhones.push({ label: tbl.label, id: tbl.id, url: url + tbl.path, ip, ctx, page })
    }

    // Customer T1 tests search, category filter, +/- stepper, and GST quote breakdown before ordering
    const p1 = customerPhones[0].page
    await p1.getByRole('button', { name: 'Dosa & uthappam' }).click()
    await p1.getByPlaceholder('Search dishes').fill('Masala Dosa')
    await expect(p1.getByRole('button', { name: 'Add Masala Dosa', exact: true })).toBeVisible()
    await p1.getByRole('button', { name: 'Add Masala Dosa', exact: true }).click()
    await p1.getByRole('button', { name: 'Add Masala Dosa', exact: true }).click()
    await p1.getByRole('button', { name: '− Masala Dosa', exact: true }).click()
    await p1.getByRole('button', { name: 'All dishes' }).click()
    await p1.getByPlaceholder('Search dishes').fill('')
    await p1.getByLabel('Your name').fill('Aarav')
    await p1.getByLabel('Order type').selectOption('Dine-in')
    await p1.getByRole('button', { name: 'Add Filter Coffee', exact: true }).click()
    await p1.getByRole('button', { name: /Review order · 2/ }).click()
    await expect(p1.locator('.phone-total')).toContainText('CGST 2.5%')
    await expect(p1.locator('.phone-total')).toContainText('SGST 2.5%')
    await expect(p1.locator('.phone-total')).toContainText('100.00')
    await p1.getByRole('button', { name: 'Place order' }).click()
    await expect(p1.getByRole('status')).toContainText('Dine-in sent to kitchen and cashier')

    // Customers 2..12 place orders across Tables T2..T12 (mix of Dine-in & Takeaway)
    const remainingCustomers: { idx: number; name: string; service: 'Dine-in' | 'Takeaway'; items: { name: string; qty?: number }[] }[] = [
      { idx: 1, name: 'Bhavna', service: 'Takeaway', items: [{ name: 'Idli (2)', qty: 2 }, { name: 'Medu Vadai', qty: 2 }] },
      { idx: 2, name: 'Charan', service: 'Dine-in', items: [{ name: 'Ghee Roast', qty: 1 }] },
      { idx: 3, name: 'Divya', service: 'Dine-in', items: [{ name: 'South Indian Meals', qty: 2 }] },
      { idx: 4, name: 'Eswar', service: 'Dine-in', items: [{ name: 'Paneer Dosa', qty: 1 }] }, // Will be rejected by cashier
      { idx: 5, name: 'Farah', service: 'Dine-in', items: [{ name: 'Ven Pongal', qty: 2 }] },
      { idx: 6, name: 'Ganesh', service: 'Dine-in', items: [{ name: 'Rava Masala Dosa', qty: 1 }] },
      { idx: 7, name: 'Harini', service: 'Dine-in', items: [{ name: 'Mini Meals', qty: 2 }] },
      { idx: 8, name: 'Imran', service: 'Dine-in', items: [{ name: 'Special Meals', qty: 1 }] },
      { idx: 9, name: 'Janaki', service: 'Dine-in', items: [{ name: 'Chilli Parotta', qty: 1 }] },
      { idx: 10, name: 'Karthik-G', service: 'Dine-in', items: [{ name: 'Onion Rava Dosa', qty: 1 }] },
      { idx: 11, name: 'Lakshmi', service: 'Takeaway', items: [{ name: 'Paper Roast', qty: 1 }] },
    ]
    for (const c of remainingCustomers) {
      await orderAsCustomer(customerPhones[c.idx].page, c.name, c.service, c.items)
    }

    // 5. Switch Desktop session to Cashier, accept 11 orders, reject Eswar (order #5)
    await desktop.evaluate(async (id) => {
      const call = window.stall.call
      await call('logout')
      await call('login', { id, secret: '1234' })
      const inbox = await call('inbox')
      for (const order of inbox) {
        if (order.customer === 'Eswar') {
          await call('rejectOrder', { id: order.id, reason: 'Paneer out of stock' })
        } else if (order.status === 'PENDING') {
          await call('acceptOrder', order.id)
        }
      }
    }, setupInfo.cashierId)

    // Rejected order must NOT appear on Kitchen screen
    await expect(kitchenPage.locator('.slip').filter({ hasText: 'Eswar' })).toHaveCount(0)

    // 6. Supplier (Waiter) web page submits an order WITH simulated network drop + reload + Retry recovery
    await supplierPage.getByRole('button', { name: 'Dosa & uthappam' }).click()
    await tableSelect.selectOption({ label: 'T1' })
    await supplierPage.getByRole('button', { name: 'Add Plain Dosa', exact: true }).click()
    await supplierPage.getByRole('button', { name: /Review order/ }).click()
    await supplierPage.route(
      '**/waiter/orders',
      async (route) => {
        await route.fetch()
        await route.abort('failed')
      },
      { times: 1 },
    )
    await supplierPage.getByRole('button', { name: 'Send to kitchen' }).click()
    await expect(supplierPage.getByRole('button', { name: /Retry order/i })).toBeVisible()
    await supplierPage.reload()
    await supplierPage.getByRole('button', { name: /Retry order/i }).click()
    await expect(supplierPage.getByRole('status')).toContainText('Sent to kitchen')
    // Table selector resets while waiter name persists
    await expect(tableSelect).toHaveValue('')
    await expect(supplierPage.getByLabel('Waiter name')).toHaveValue('Arjun')

    // 7. Live dish availability toggle on Customer & Supplier pages
    await desktop.evaluate(async (cashierId) => {
      const call = window.stall.call
      await call('logout')
      await call('login', { secret: 'LocalTestPass' })
      const ravaIdli = (await call('products')).find((d) => d.name === 'Rava Idli')!
      await call('saveProduct', { ...ravaIdli, available: 0 })
      await call('logout')
      await call('login', { id: cashierId, secret: '1234' })
    }, setupInfo.cashierId)
    await expect(customerPhones[0].page.getByRole('button', { name: 'Add Rava Idli', exact: true })).toHaveCount(0)
    await expect(supplierPage.getByRole('button', { name: 'Add Rava Idli', exact: true })).toHaveCount(0)

    // 8. Kitchen prepares & marks ready -> Supplier marks Served / Collected on Ready board
    const activeOrders = await desktop.evaluate(() => window.stall.call('inbox'))
    const accepted = activeOrders.filter((o) => o.status === 'ACCEPTED')
    expect(accepted.length).toBe(12) // 11 customer accepted + 1 waiter order

    for (const o of accepted) {
      const slip = kitchenPage.locator('.slip').filter({ hasText: `#${o.id} /` })
      await expect(slip).toBeVisible()
      await slip.getByRole('button', { name: 'Start preparing' }).click()
      await slip.getByRole('button', { name: 'Mark ready' }).click()
      await expect(slip).toHaveCount(0)
    }

    await supplierPage.locator('details.ready summary').click()
    for (const o of accepted) {
      const readySlip = supplierPage.locator('.slip').filter({ hasText: `#${o.id} /` })
      await expect(readySlip).toBeVisible()
      await readySlip
        .getByRole('button', { name: o.service === 'Takeaway' ? 'Mark collected' : 'Mark served' })
        .click()
      await expect(readySlip).toHaveCount(0)
    }

    // 9. Cashier settles Table T1 (combines Customer Aarav + Waiter Arjun's add-on) and Table T2
    const settlement = await desktop.evaluate(async (tbls) => {
      const call = window.stall.call
      const t1Cart = await call('tableCart', tbls[0].id)
      const b1 = await call('create', {
        items: t1Cart.items,
        tableId: tbls[0].id,
        orderIds: t1Cart.orderIds,
        payment: 'Cash',
        requestId: crypto.randomUUID(),
      })
      const t2Cart = await call('tableCart', tbls[1].id)
      const b2 = await call('create', {
        items: t2Cart.items,
        tableId: tbls[1].id,
        orderIds: t2Cart.orderIds,
        payment: 'UPI',
        requestId: crypto.randomUUID(),
      })
      return { t1Orders: t1Cart.orderIds.length, b1: b1.bill, b2: b2.bill }
    }, tables)

    expect(settlement.t1Orders).toBe(2)
    expect(settlement.b1.payment_state).toBe('PAID')
    expect(settlement.b2.payment_state).toBe('PAID')

    // 10. Rate limiter check on Customer QR endpoint (11th rapid POST from same IP -> 429)
    const testIp = '127.0.0.99'
    const firstDishId = await desktop.evaluate(async () => (await window.stall.call('products'))[0].id)
    for (let i = 0; i < 10; i++) {
      const ok = await sendFromIp(
        customerPhones[0].url + '/orders',
        testIp,
        'POST',
        {
          requestId: crypto.randomUUID(),
          customer: `Burst-${i}`,
          service: 'Dine-in',
          tableId: tables[0].id,
          lines: [{ id: firstDishId, qty: 1 }],
        },
        { origin: url },
      )
      expect(ok.status).toBe(200)
    }
    const rateLimited = await sendFromIp(
      customerPhones[0].url + '/orders',
      testIp,
      'POST',
      {
        requestId: crypto.randomUUID(),
        customer: 'Burst-11',
        service: 'Dine-in',
        tableId: tables[0].id,
        lines: [{ id: firstDishId, qty: 1 }],
      },
      { origin: url },
    )
    expect(rateLimited.status).toBe(429)

    for (const cp of customerPhones) await cp.ctx.close()
    await supplierCtx.close()
    await kitchenCtx.close()
  } finally {
    await browser.close()
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
