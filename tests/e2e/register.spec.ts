import { test, expect } from '@playwright/test'
import { _electron as electron } from 'playwright'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
test('offline setup, staff, checkout, role enforcement and persistence after restart', async ({}, testInfo) => {
  const dir = mkdtempSync(join(tmpdir(), 'stall-e2e-'))
  const launch = () =>
    electron.launch({
      args: ['.'],
      env: { ...process.env, STALL_TEST_DIR: dir },
    })
  let app = await launch()
  try {
    const p = await app.firstWindow()
    const button = (name: string) => p.getByRole('button', { name, exact: true })
    const fill = (field: string, value: string) => p.getByLabel(field, { exact: true }).fill(value)
    await expect(p.getByText('Set up your shop')).toBeVisible()
    await p.screenshot({ path: testInfo.outputPath('setup.png') })
    await fill('Shop name', 'Test shop')
    await fill('Address', 'Test road')
    await fill('Phone', '1234567890')
    await fill('Admin password', 'LocalTestPass')
    await fill('Confirm password', 'LocalTestPass')
    await p.getByLabel(/Include vegetarian/).uncheck()
    await button('Create shop').click()
    await button('I saved my key').click()
    await fill('Admin password', 'LocalTestPass')
    await button('Sign in').click()
    await p.screenshot({ path: testInfo.outputPath('dashboard.png') })
    await button('Billers').click()
    await button('Add biller').click()
    await button('Save changes').click()
    await expect(p.getByRole('alert')).toContainText('biller name')
    await fill('Name', 'Admin')
    for (const invalid of ['', '123', '1234567', 'abc1']) {
      await fill('Personal PIN', invalid)
      await button('Save changes').click()
      await expect(p.getByRole('alert')).toContainText('4 to 6 digits')
    }
    await fill('Personal PIN', '001234')
    await button('Save changes').click()
    await expect(p.getByRole('alert')).toContainText('already taken')
    await fill('Name', 'Uma')
    await button('Save changes').click()
    await expect(p.getByText('Uma · #2')).toBeVisible()
    await expect(p.getByRole('status')).toContainText('Saved')
    await button('Edit').click()
    await fill('New PIN (leave blank to keep current PIN)', '1501')
    await button('Save changes').click()
    await expect(p.getByRole('dialog')).toHaveCount(0)
    await button('Products').click()
    await button('Add product').click()
    await fill('Name', 'Fixture 0')
    await fill('Price (₹)', '400')
    await fill('GST %', '5')
    await fill('HSN code', '2106')
    await button('Save changes').click()
    await expect(p.getByText('Fixture 0')).toBeVisible()
    await p.evaluate(async () => {
      for (const [name, category, price] of [
        ['Fixture 1', 'Main dishes', 36000],
        ['Fixture 2', 'Main dishes', 48000],
        ['Fixture 3', 'Meals', 28000],
        ['Fixture 4', 'Meals', 1500],
        ['Fixture 5', 'Beverages', 1200],
        ['Fixture 6', 'Beverages', 4000],
      ] as const)
        await window.stall.call('saveProduct', {
          name,
          category,
          price_paise: price,
          unit: category === 'Main dishes' ? 'kg' : 'piece',
          gst_percent: '5',
          hsn: '2106',
          kitchen_note: '',
          quick_tap: 0,
          active: 1,
        })
    })
    await button('Shop settings').click()
    await expect(p.getByLabel('Paper width (mm)')).toHaveValue('58')
    await p.screenshot({ path: testInfo.outputPath('settings.png') })
    await button('Sign out').click()
    await fill('Personal PIN', '1501')
    await button('Sign in').click()
    await expect(button('Shop settings')).toHaveCount(0)
    expect(
      await p.evaluate(() =>
        window.stall.call('settings').then(
          () => false,
          () => true,
        ),
      ),
    ).toBe(true)
    await p.getByRole('button', { name: 'Add Fixture 0' }).click()
    await fill('Quantity', '0.250')
    await expect(p.getByRole('button', { name: /Print bill/i })).toBeEnabled()
    await p.screenshot({ path: testInfo.outputPath('billing.png') })
    const windowHandle = await app.browserWindow(p)
    await windowHandle.evaluate(w=>w.setSize(1800,900))
    const columns=()=>p.locator('.dish-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length)
    await expect.poll(columns).toBe(4)
    await expect(p.getByRole('button',{name:'Close',exact:true})).toHaveCount(0)
    await windowHandle.evaluate((w) => w.setSize(1024, 730))
    await expect.poll(columns).toBe(2)
    await expect(p.getByRole('button', { name: /Print bill/i })).toBeInViewport()
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
      true,
    )
    await p.screenshot({ path: testInfo.outputPath('billing-small.png') })
    await fill('Amount received', '200')
      await p.keyboard.press('F9')
    await expect(p.getByRole('dialog').getByText(/\d{2}0001.*ACTIVE/)).toBeVisible()
    await expect(p.getByRole('dialog').getByText(/Uma/)).toBeVisible()
    await p.getByRole('dialog').getByRole('button',{name:'New bill'}).click()
    await app.close()
    app = await launch()
    const again = await app.firstWindow()
    await expect(again.getByRole('button',{name:'Close',exact:true})).toBeVisible()
    await again.getByLabel('Personal PIN').fill('1501')
    await again.getByRole('button', { name: 'Sign in' }).click()
    await again.getByText('My bills today').click()
    await expect(again.locator('summary').filter({ hasText: /\d{2}0001/ })).toBeVisible()
  } finally {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
