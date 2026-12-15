import { test, expect } from '@playwright/test'
import { _electron as electron } from 'playwright'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
test('offline setup, staff, checkout, role enforcement and persistence after restart', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'stall-e2e-'))
  const launch = () =>
    electron.launch({ args: ['.'], env: { ...process.env, STALL_TEST_DIR: dir } })
  let app = await launch()
  try {
    const p = await app.firstWindow()
    const button = (name: string) => p.getByRole('button', { name, exact: true })
    const fill = (field: string, value: string) => p.getByLabel(field, { exact: true }).fill(value)
    await expect(p.getByText('Set up your shop')).toBeVisible()
    await fill('Shop name', 'Test shop')
    await fill('Address', 'Test road')
    await fill('Phone', '1234567890')
    await fill('Admin password', 'LocalTestPass')
    await fill('Confirm password', 'LocalTestPass')
    await button('Create shop').click()
    await button('I saved my key').click()
    await fill('Admin password', 'LocalTestPass')
    await button('Sign in').click()
    await button('Billers').click()
    await button('Add biller').click()
    await fill('Name', 'Uma')
    await fill('Personal PIN', '1501')
    await button('Save changes').click()
    await expect(p.getByText('Uma · #2')).toBeVisible()
    await button('Products').click()
    await button('Add product').click()
    await fill('Name', 'Laddu')
    await fill('Price (₹)', '400')
    await fill('GST %', '5')
    await fill('HSN code', '2106')
    await button('Save changes').click()
    await expect(p.getByText('Laddu')).toBeVisible()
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
    await p.getByRole('button', { name: /Laddu/ }).click()
    await fill('Quantity', '0.250')
    await expect(p.getByRole('button', { name: /Generate Bill/ })).toBeEnabled()
    await p.keyboard.press('F9')
    await expect(p.getByText(/SS-\d+-0001/)).toBeVisible()
    await expect(p.getByRole('dialog').getByText(/Uma/)).toBeVisible()
    await button('New bill').click()
    await app.close()
    app = await launch()
    const again = await app.firstWindow()
    await again.getByLabel('Personal PIN').fill('1501')
    await again.getByRole('button', { name: 'Sign in' }).click()
    await again.getByText('My bills today').click()
    await expect(again.getByText(/SS-\d+-0001/)).toBeVisible()
  } finally {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
