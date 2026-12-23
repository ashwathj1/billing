import { test, expect, _electron as electron } from '@playwright/test'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { copies } from '../../src/main/services/printing'
import { shop } from '../../src/shared/model'

test('failed printing survives restart and all six receipt layouts render at their actual paper widths', async ({}, info) => {
  const dir = mkdtempSync(join(tmpdir(), 'stall-print-e2e-'))
  const launch = (failure: boolean) =>
    electron.launch({
      args: ['.'],
      env: {
        ...process.env,
        STALL_TEST_DIR: dir,
        STALL_TEST_PRINT_FAILURE: failure ? '1' : '0',
      },
    })
  let app = await launch(true)
  try {
    let p = await app.firstWindow()
    const result = await p.evaluate(async () => {
      await window.stall.call('setup', {
        shop: {
          name: 'Sweet Stall',
          address: 'Market Road',
          phone: '1234567890',
        },
        password: 'TestOnly123',
      })
      await window.stall.call('login', { secret: 'TestOnly123' })
      const id = await window.stall.call('saveStaff', {
        name: 'Uma',
        pin: '1234',
        active: true,
      })
      const product = await window.stall.call('saveProduct', {
        name: 'Test fixture with a long name for print wrapping',
        category: 'Main dishes',
        unit: 'kg',
        price_paise: 48000,
        gst_percent: '5',
        hsn: '2106',
        kitchen_note: 'Pack separately',
        quick_tap: 1,
        active: 1,
      })
      await window.stall.call('logout')
      await window.stall.call('login', { id, secret: '1234' })
      return window.stall.call('create', {
        items: [{ id: product, qty: '0.250' }],
        payment: 'Cash',
        received: 20000,
      })
    })
    expect(result.failure).toContain('Test printer offline')
    await app.close()
    app = await launch(false)
    p = await app.firstWindow()
    await p.getByLabel('Personal PIN', { exact: true }).fill('1234')
    await p.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(p.locator('summary').filter({ hasText: 'Bills waiting to print' })).toBeVisible()
    await p.getByRole('button', { name: 'Retry print', exact: true }).click()
    await expect(p.getByText('Customer, kitchen and audit copies sent to printer.')).toBeVisible()
    expect(await p.evaluate(() => window.stall.call('pendingPrints'))).toEqual([])
    expect(await p.evaluate(() => window.stall.call('own').then((b) => b.length))).toBe(1)
    for (const width of [58, 80] as const) {
      const settings = shop.parse({
        name: 'NEW SRI BALAJI BHAVAN',
        address: 'NO.68, MAIN ROAD, MANGADU, CHENNAI-600 122',
        phone: '9150047779',
        width,
      })
      const parcel = {
        ...result.bill,
        reference: 'G071922',
        order: {
          location: 'GROUND',
          table: '1',
          mode: 'Parcel' as const,
          steward: 'Parcel',
          persons: 1,
          kot: '',
        },
        items: [
          {
            ...result.bill.items[0],
            unit: 'piece' as const,
            name: 'MEALS PARCEL',
            qty: '30',
            rate_paise: 13000,
            taxable_paise: 371429,
            cgst_paise: 9286,
            sgst_paise: 9285,
            line_total_paise: 390000,
          },
        ],
        total_paise: 390000,
        amount_received_paise: 390000,
        subtotal_paise: 371429,
        cgst_paise: 9286,
        sgst_paise: 9285,
      }
      for (const [i, copy] of [
        ...copies(result.bill, settings),
        copies(parcel, settings)[0],
      ].entries()) {
        const rendered = await app.evaluate(
          async ({ BrowserWindow }, { html, width }) => {
            const w = new BrowserWindow({
              show: false,
              useContentSize: true,
              width: Math.ceil((width * 96) / 25.4),
              height: 900,
              webPreferences: {
                sandbox: true,
                contextIsolation: true,
                nodeIntegration: false,
              },
            })
            try {
              await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
              await w.webContents.executeJavaScript('document.fonts.ready.then(() => true)')
              const bounds = await w.webContents.executeJavaScript(
                '({ width: document.body.getBoundingClientRect().right, height: document.body.getBoundingClientRect().height, text: document.body.innerText, overflow: document.body.scrollWidth > document.body.clientWidth })',
              )
              const pdf = await w.webContents.printToPDF({
                pageSize: {
                  width: width / 25.4,
                  height: (bounds.height + 40) / 96,
                },
                margins: { top: 0, bottom: 0, left: 0, right: 0 },
                printBackground: true,
              })
              const png = await w.webContents.capturePage()
              return {
                ...bounds,
                pdf: pdf.toString('base64'),
                png: png.toPNG().toString('base64'),
              }
            } finally {
              w.destroy()
            }
          },
          { html: copy.html, width },
        )
        expect(rendered.overflow).toBe(false)
        expect(rendered.width).toBeLessThanOrEqual((width * 96) / 25.4 + 1)
        if (i === 1) {
          expect(rendered.text).not.toContain('120.00')
          expect(rendered.text).not.toContain('GST')
          expect(rendered.text).toContain('Pack separately')
        }
        if (i === 3) {
          expect(rendered.text).toContain('3900.00')
          expect(rendered.text).toContain('PARCEL')
          expect(rendered.text).toContain('G071922')
        }
        const pdf = Buffer.from(rendered.pdf, 'base64')
        expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
        writeFileSync(info.outputPath('receipt-' + width + '-' + i + '.pdf'), pdf)
        writeFileSync(
          info.outputPath('receipt-' + width + '-' + i + '.png'),
          Buffer.from(rendered.png, 'base64'),
        )
      }
    }
  } finally {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
