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
        shop: { name: 'New Sri Balaji Bhavan', address: 'Test', phone: '0' },
        password: 'LocalTestPass',
      })
      await call('login', { secret: 'LocalTestPass' })
      await call('saveSupplier',{name:'Server',pin:'4567',active:true})
      return call('saveStaff', { name: 'Counter', pin: '1234', active: true })
    })
    await p.reload()
    await p.getByRole('button', { name: 'Dining room' }).click()
    await p.getByLabel('Table No').fill('A1')
    await p.getByRole('button', { name: 'Add table' }).click()
    await p.getByText('Table No A1').waitFor()
    await p.getByLabel('Register address').selectOption('127.0.0.1')
    await p.getByRole('button', { name: 'Start sharing' }).click()
    await p.locator('canvas:visible').waitFor()
    await p.screenshot({ path: info.outputPath('setup.png') })
    const original = await p.evaluate(async () => {
      const call = window.stall.call
      const first = (await call('diningSetup')).tables[0]
      await call('saveTable', {label:'A2',active:true})
      await call('sharing','')
      await call('sharing','127.0.0.1')
      return first.path
    })
    const { url, waiter, kitchen, tables } = await p.evaluate(() => window.stall.call('diningSetup'))
    expect(tables[0].path).toBe(original)
    expect(tables[1].path).not.toBe(original)
    const tableUrl = url + tables[0].path
    expect((await fetch(url + '/waiter/orders', { method: 'POST' })).status).toBe(403)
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
    expect((await fetch(url + '/waiter/menu')).status).toBe(403)
    await staff.getByPlaceholder('PIN').fill('4567')
    await staff.getByRole('button',{name:'Sign in'}).click()
    const selector = staff.getByRole('combobox', { name: 'Table No' })
    await expect(selector).toHaveValue('')
    await selector.selectOption({ label: 'A1' })
    await p.evaluate(() => window.stall.call('saveTable', {label:'A1', active:false}))
    await expect(selector).toHaveValue('')
    await expect(selector.getByRole('option', {name:'A1'})).toHaveCount(0)
    await selector.selectOption({ label: 'A2' })
    await expect(staff.getByText('Table No A2')).toBeVisible()
    await p.evaluate(() => window.stall.call('saveTable', {label:'A1', active:true}))
    for (const page of [guest, staff]) {
      await expect(page.getByText('No dishes available right now.')).toBeVisible()
      expect(await page.evaluate(() => !!window.stall)).toBe(false)
    }
    await staff.screenshot({ path: info.outputPath('phone.png') })
    const product = await p.evaluate(() =>
      window.stall.call('saveProduct', {
        name: 'Mini Tiffin Special',
        category: 'Meals',
        price_paise: 12345,
        unit: 'plate',
        active: 1,
        available: 1,
        gst_percent: '0',
        hsn: 'test',
        kitchen_note: 'Chutney on the side',
        quick_tap: 0,
      }),
    )
    await expect(guest.getByText('Mini Tiffin Special')).toBeVisible()
    await expect(guest.getByRole('button',{name:'Add Mini Tiffin Special'})).toBeVisible()
    expect((await fetch(url+'/board')).status).toBe(403)
    expect(await (await fetch(url + '/menu')).text()).not.toContain('Chutney on the side')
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
    await p.getByRole('button', { name: 'Orders · 0' }).click()
    await staff.getByLabel('Waiter name').fill('Server')
    await expect(selector).toHaveValue(String(tables[1].id))
    expect(
      (
        await fetch(url + '/waiter/orders', {
          method: 'POST',
          headers: {
            authorization: await staff.evaluate(()=> 'Bearer '+localStorage.getItem('supplierSession')),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            tableId: 999,
            waiter: 'Server',
            requestId: crypto.randomUUID(),
            lines: [{ id: product, qty: 1 }],
          }),
        })
      ).status,
    ).toBe(400)
    await staff.getByRole('button', { name: 'Add Mini Tiffin Special' }).click()
    await staff.getByRole('button', { name: /Review order/ }).click()
    // Lose the acknowledgement after the PC committed. Reload and resend the same ID.
    await staff.route('**/waiter/orders',async route=>{
      await route.fetch()
      await route.abort('failed')
    },{times:1})
    await staff.getByRole('button', { name: 'Send to kitchen' }).click()
    await expect(staff.getByRole('button',{name:/Retry/i})).toBeVisible()
    await staff.reload()
    await staff.getByRole('button',{name:/Retry/i}).click()
    await expect(staff.getByRole('status')).toContainText('Sent to kitchen')
    await expect(p.getByRole('dialog')).toContainText('Server')
    await expect(p.getByRole('dialog')).toContainText('Table No A2')
    await expect(selector).toHaveValue('')
    await expect(staff.getByLabel('Waiter name')).toHaveValue('Server')
    await p.getByRole('button', { name: 'Print KOT' }).click()
    await p.getByRole('button', { name: 'Printed or served · 1' }).click()
    await expect(p.getByRole('dialog')).toContainText('KOT #1')
    const cook = await phone(kitchen)
    await expect(cook.getByText(/#1 .*A2/)).toBeVisible()
    await p.getByRole('button',{name:/Incoming/}).click()
    await staff.locator('summary').click()
    for (const mode of ['Dine-in','Takeaway']) {
      await guest.getByLabel('Your name').fill('Meena')
      await guest.getByLabel('Order type').selectOption(mode)
      await guest.getByRole('button',{name:'Add Mini Tiffin Special'}).click()
      await guest.getByRole('button',{name:/Review order/}).click()
      await guest.getByRole('button',{name:'Place order'}).click()
      await expect(guest.getByRole('status')).toContainText(mode)
      await expect(p.getByRole('dialog')).toContainText('Customer Meena / '+mode)
      await p.getByRole('button',{name:'Accept customer order'}).click()
      const card = cook.locator('.slip').filter({hasText:'Meena'})
      await expect(card).toContainText(mode+' / Table A1')
      await card.getByText('Start preparing').click()
      await card.getByText('Mark ready').click()
      await expect(staff.locator('.slip')).toContainText('Meena')
      await staff.getByRole('button',{name:mode==='Dine-in'?'Mark served':'Mark collected'}).click()
      await expect(staff.locator('.slip')).toHaveCount(0)
    }
    await p.evaluate(async () => {
      const call=window.stall.call
      await call('logout')
      await call('login',{secret:'LocalTestPass'})
      if(await call('vegetarian')!==163 || await call('vegetarian')!==0) throw Error('Menu import failed')
      await call('saveProduct',{...(await call('products')).find(d=>d.name==='Mini Tiffin Special')!,available:0})
    })
    await expect(guest.getByRole('article')).toHaveCount(163)
    await guest.reload()
    await expect(guest.getByRole('article')).toHaveCount(163)
    await guest.screenshot({path:info.outputPath('menu.png')})
    await guest.getByLabel('Your name').fill('Meena')
    await guest.getByRole('button',{name:'Add Masala Dosa', exact:true}).click()
    await guest.getByRole('button',{name:'Add Filter Coffee'}).click()
    await guest.getByRole('button',{name:/Review order/}).click()
    await expect(guest.locator('.phone-total')).toContainText('CGST 2.5%')
    await expect(guest.locator('.phone-total')).toContainText('SGST 2.5%')
    await expect(guest.locator('.phone-total')).toContainText('100.00')
    await guest.screenshot({path:info.outputPath('review.png')})
    await guest.getByRole('button',{name:'Place order'}).click()
    await p.evaluate(async()=>{const call=window.stall.call;await call('logout');await call('login',{id:2,secret:'1234'});for(const order of await call('inbox'))if(order.status==='PENDING')await call('acceptOrder',order.id)})
    await expect(cook.getByText('Meena',{exact:false})).toBeVisible()
    await selector.selectOption({label:'A2'})
    await staff.locator('summary').click()
    await staff.screenshot({path:info.outputPath('waiter.png')})
    await cook.screenshot({path:info.outputPath('kitchen.png')})
    const before = (await p.evaluate(()=>window.stall.call('inbox'))).length
    await staff.getByRole('button',{name:'Add Masala Dosa',exact:true}).click()
    await staff.getByRole('button',{name:/Review order/}).click()
    await staff.getByRole('button',{name:'Send to kitchen'}).click()
    await expect.poll(()=>p.evaluate(()=>window.stall.call('inbox').then(rows=>rows.length))).toBe(before+1)
    const added=(await p.evaluate(()=>window.stall.call('inbox'))).find(o=>o.lines.length===1 && o.lines[0].name==='Masala Dosa')
    expect(added?.status).toBe('ACCEPTED')
    expect(added?.lines[0].qty).toBe(1)
    await expect(cook.getByText(new RegExp('#'+added!.id+' .*A2'))).toBeVisible()
    await staff.reload()
    expect((await p.evaluate(()=>window.stall.call('inbox'))).length).toBe(before+1)

  } finally {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
