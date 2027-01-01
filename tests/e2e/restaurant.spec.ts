import { test, expect, _electron } from '@playwright/test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
test('restaurant keyboard sale, code lookup, KOT and bill search', async ({}, info) => {
  const dir = mkdtempSync(join(tmpdir(), 'restaurant-test-'))
  const app = await _electron.launch({ args: ['.'], env: { ...process.env, STALL_TEST_DIR: dir } })
  try {
    const p = await app.firstWindow()
    await p.getByLabel('Shop name').waitFor()
    await p.evaluate(async () => {
      const call = window.stall.call
      await call('setup', {
        shop: { name: 'NEW SRI BALAJI BHAVAN', address: 'MANGADU', phone: '9150047779' },
        password: 'LocalTestPass',
      })
      await call('login', { secret: 'LocalTestPass' })
      await call('saveSettings',{...await call('settings'),simulatorOutcome:'decline'})
      const id = await call('saveStaff', { name: 'Counter', pin: '0424', active: true })
      await call('logout')
      await call('login', { id, secret: '0424' })
    })
    await p.reload()
    await expect(p.locator('.quick-items p')).toContainText('No products yet')
    await p.screenshot({ path: info.outputPath('empty.png') })
    await p.evaluate(async () => {
      const call = window.stall.call
      await call('logout')
      await call('login', { secret: 'LocalTestPass' })
      const id = (await call('staff'))[0].id
      if ((await call('products')).length) throw Error('Expected empty catalog')
      for (const [code, name, rate] of [
        ['G0004', 'Fixture 7', 13],
        ['G0005', 'Fixture 8', 15],
        ['G0006', 'Fixture 9', 50],
        ['G0101', 'Fixture 10', 60],
      ] as const)
        await call('saveProduct', {
          code,
          name,
          category: 'Main dishes',
          unit: 'piece',
          gst_percent: '0',
          price_paise: rate * 100,
          active: 1,
          quick_tap: 1,
          hsn: 'sample',
          kitchen_note: '',
        })
      await call('logout')
      await call('login', { id, secret: '0424' })
    })
    await p.reload()
    await expect(p.locator('.sale-grid tbody tr')).toHaveCount(0)

    await p.getByLabel('Steward').fill('P')
    for (const [code, qty] of [
      ['g0004', '140'],
      ['G0005', '70'],
      ['G0006', '70'],
      ['G0101', '35'],
    ]) {
      const input = p.getByLabel('Search products')
      await input.fill(code)
      await input.press('Enter')
      const cell = p.getByRole('row').filter({ hasText: code.toUpperCase() }).getByLabel('Quantity')
      await cell.fill(qty)
      await cell.press('Enter')
    }
    await expect(p.locator('.settle strong')).toHaveText('₹8470.00')
    await p.screenshot({ path: info.outputPath('restaurant.png') })
    await p.getByLabel('Amount received', {exact:true}).fill('8500')
    await p.keyboard.press('F12')
    const number=(await p.evaluate(()=>window.stall.call('own')))[0].bill_no
    await expect(p.getByRole('dialog')).toContainText(number)
    await p.getByRole('dialog').getByRole('button', { name: 'New bill' }).click()
    await p.keyboard.press('F6')
    await p.getByPlaceholder('Search bill number').fill(number)
    await expect(p.locator('summary')).toContainText('8470.00')
    const bills = await p.evaluate(() => window.stall.call('own'))
    expect(bills).toHaveLength(1)
    expect(bills[0].order).toMatchObject({ steward: 'P', mode: 'Restaurant' })
    await p.keyboard.press('Escape')
    await p.getByLabel('Search products').fill('G0004')
    await p.getByLabel('Search products').press('Enter')
    await p.getByLabel('Amount received',{exact:true}).fill('20')
    await p.keyboard.press('F9')
    await expect(p.getByRole('dialog')).toContainText('0002')
    expect(await p.evaluate(()=>window.stall.call('own').then(rows=>rows.length))).toBe(2)
    await p.getByRole('dialog').getByRole('button',{name:'New bill'}).click()
    await p.getByRole('button',{name:'Add Fixture 7',exact:true}).click()
    await p.getByRole('button',{name:'UPI',exact:true}).click()
    await p.getByRole('button',{name:'Print bill'}).click()
    await p.getByRole('dialog').getByRole('button',{name:'Hold Bill'}).click()
    await p.getByRole('button',{name:'Add Fixture 8',exact:true}).click()
    await p.getByLabel('Amount received',{exact:true}).fill('20')
    await p.getByRole('button',{name:'Print bill'}).click()
    await p.getByRole('dialog').getByRole('button',{name:'New bill'}).click()
    await p.reload()
    await p.getByRole('button',{name:/0003.*Failed/}).click()
    await p.getByLabel('Payment method',{exact:true}).selectOption('Cash')
    await p.getByLabel('Cash received').fill('20')
    await p.getByRole('button',{name:'Confirm cash received'}).click()
    await expect(p.getByText('Payment confirmed.',{exact:true})).toBeVisible()
    const final=await p.evaluate(()=>window.stall.call('own'))
    expect(final).toHaveLength(4)
    expect(final.every(b=>b.payment_state==='PAID')).toBe(true)
  } finally {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
