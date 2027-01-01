import { DishPhoto } from '../shared/DishPhoto'
import React, { useState } from 'react'
import { Plus, Printer, RefreshCw, Store, SlidersHorizontal, HardDrive } from 'lucide-react'
import { categories, units, Product, Staff, Shop } from '../shared/model'
import { decimal, paise, money } from '../shared/money'
import { en as t } from '../shared/en'
import { call, Field, Choice, Form, useLoad, Modal, message, data } from './ui'
function Active({ v }: { v?: number }) {
  return (
    <label>
      <input name="active" type="checkbox" defaultChecked={v !== 0} />
      {t.active}
    </label>
  )
}
export function Billers() {
  const [list, reload] = useLoad(() => call('staff'))
  const [edit, set] = useState<Partial<Staff>>()
  const [notice, notify] = useState('')
  return (
    <section className="stack">
      <div className="row">
        <div>
          <h1>{t.staff}</h1>
          <p className="page-hint">{t.staffHint}</p>
        </div>
        <button className="primary" onClick={() => set({})}>
          <Plus />
          {t.newUser}
        </button>
      </div>
      {notice && (
        <p className="notice success" role="status">
          {notice}
        </p>
      )}
      <table>
        <thead>
          <tr>
            <th>{t.user}</th>
            <th>{t.status}</th>
            <th>{t.count}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {list?.map((v) => (
            <tr key={v.id}>
              <td>
                {v.name} · #{v.id}
              </td>
              <td>{v.active ? t.active : t.inactive}</td>
              <td>{v.bills}</td>
              <td className="text-right">
                <button onClick={() => set(v)}>{t.edit}</button>{' '}
                {!v.bills && !v.issuedTicket && (
                  <button
                    onClick={async () => {
                      if (confirm(t.removeUser))
                        try {
                          await call('removeStaff', v.id)
                          reload()
                        } catch (e) {
                          alert(message(e))
                        }
                    }}
                  >
                    {t.remove}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {edit && (
        <Modal title={edit.id ? t.edit : t.newUser} close={() => set(undefined)}>
          <Form
            save={async (v) => {
              notify('')
              const name = v.name.trim()
              if (!name || name.length > 80) throw Error(t.billerNameError)
              if ((!edit.id || v.pin) && !/^[0-9]{4,6}$/.test(v.pin)) throw Error(t.billerPinError)
              try {
                await call('saveStaff', {
                  name,
                  pin: v.pin || undefined,
                  active: !!v.active,
                  id: edit.id,
                })
              } catch (e) {
                if (message(e) === t.duplicateName) throw Error(t.billerNameTaken)
                throw e
              }
              notify(name + ' — ' + (v.active ? t.billerSaved : t.billerInactive))
              set(undefined)
              reload()
            }}
          >
            <Field
              label={t.user}
              name="name"
              autoFocus
              autoComplete="off"
              defaultValue={edit.name}
            />
            <Field
              label={edit.id ? t.reset : t.pin}
              type="password"
              name="pin"
              inputMode="numeric"
              autoComplete="new-password"
              aria-describedby="biller-pin-hint"
            />
            <p id="biller-pin-hint">{t.billerPinHint}</p>
            <Active v={edit.active} />
          </Form>
        </Modal>
      )}
    </section>
  )
}
export function Products() {
  const [list, reload] = useLoad(() => call('products'))
  const [notice, notify] = useState('')
  const [edit, set] = useState<Partial<Product>>(),
    [q, search] = useState('')
  return (
    <section className="stack">
      <div className="row">
        <div>
          <h1>{t.products}</h1>
          <p className="page-hint">{t.productHint}</p>
          <button onClick={async () => {
            if (!confirm('Add missing vegetarian dishes to the live menu with sample inclusive prices and 5% combined GST? Existing dishes stay unchanged.')) return
            try { notify((await call('vegetarian')) + ' dishes added.'); reload() }
            catch (e) { notify(message(e)) }
          }}>Add vegetarian menu</button>
          {notice && <p role="status">{notice}</p>}
          {list?.some(p=>p.hsn==='REVIEW') && <p className="notice">Sample menu - Review prices, GST and HSN before billing. The GST field is the combined rate. Enter 5 for 2.5% CGST and 2.5% SGST.</p>}
        </div>
        <button className="primary" onClick={() => set({})}>
          <Plus />
          {t.newItem}
        </button>
      </div>
      <input placeholder={t.search} value={q} onChange={(e) => search(e.target.value)} />
      <table>
        <thead>
          <tr>
            {[t.code, t.user, t.category, t.rate, t.gst, t.status, ''].map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {list
            ?.filter((v) => v.name.toLowerCase().includes(q.toLowerCase()))
            .map((v) => (
              <tr key={v.id}>
                <td>{v.code}</td>
                <td>
                  {v.name} {v.quick_tap ? '★' : ''}
                </td>
                <td>{v.category}</td>
                <td>
                  {money(v.price_paise)} / {v.unit}
                </td>
                <td>{v.gst_percent}%</td>
                <td>{v.active ? (v.available ? t.listed : t.hiddenDish) : t.inactive}</td>
                <td>
                  <button onClick={() => set(v)}>{t.edit}</button>
                </td>
              </tr>
            ))}
        </tbody>
      </table>
      {list?.length === 0 && <p className="notice">{t.noDishes}</p>}
      {edit && (
        <Modal title={edit.id ? t.edit : t.newItem} close={() => set(undefined)}>
          <Form
            save={async (v) => {
              await call('saveProduct', {
                code: v.code.trim() || undefined,
                id: edit.id,
                name: v.name,
                category: v.category as Product['category'],
                unit: v.unit as Product['unit'],
                gst_percent: v.gst,
                price_paise: paise(v.price),
                hsn: v.hsn,
                kitchen_note: v.note,
                photo: edit.photo ?? '',
                exempt: v.exempt ? 1 : 0,
                available: v.available ? 1 : 0,
                quick_tap: v.quick ? 1 : 0,
                active: v.active ? 1 : 0,
              })
              set(undefined)
              reload()
            }}
          >
            <Field label={t.user} name="name" required defaultValue={edit.name} />
            <label>Dish photo (use an authorised photo of this dish)<input type="file" accept="image/png,image/jpeg,image/webp" onChange={async e=>{
              const file=e.target.files?.[0];if(!file)return
              if(file.size>2000000){notify('Choose an image smaller than 2 MB.');return}
              const reader=new FileReader();reader.onload=()=>set({...edit,photo:String(reader.result)});reader.readAsDataURL(file)
            }}/></label>
            <DishPhoto dish={{name:edit.name ?? '',photo:edit.photo}} style={{width:120,height:90,objectFit:'cover'}} />
            <div className="row"><button type="button" onClick={()=>set({...edit,photo:'none'})}>Remove photo</button><button type="button" onClick={()=>set({...edit,photo:''})}>Use menu photo</button></div>
            <div className="fields">
              <Field name="code" label={t.code} defaultValue={edit.code} maxLength={16} />
              <label>Category<input name="category" list="menu-categories" required defaultValue={edit.category || 'Tiffin'}/><datalist id="menu-categories">{[...new Set([...categories,...(list??[]).map(p=>p.category)])].map(c=><option key={c} value={c}/>)}</datalist></label>
              <Choice name="unit" label={t.unit} values={units} value={edit.unit} />
              <Field
                label={t.rate}
                name="price"
                inputMode="decimal"
                required
                defaultValue={edit.price_paise && decimal(edit.price_paise)}
              />
              <Field
                label={t.gst}
                name="gst"
                required
                inputMode="decimal"
                defaultValue={edit.gst_percent ?? '5'}
              />
              <Field label={t.hsn} name="hsn" required defaultValue={edit.hsn} />
              <Field label={t.note} name="note" defaultValue={edit.kitchen_note} />
              <label>
                <input name="quick" type="checkbox" defaultChecked={!!edit.quick_tap} />
                {t.quick}
              </label>
              <label>
                <input type="checkbox" name="exempt" defaultChecked={!!edit.exempt} />
                {t.exempt}
              </label>
              <label>
                <input name="available" type="checkbox" defaultChecked={!!edit.available} />
                {t.available}
              </label>
              <Active v={edit.active} />
            </div>
            <p>{t.verify}</p>
          </Form>
        </Modal>
      )}
    </section>
  )
}

function readSettings(v: Record<string, string>): Shop {
  return {
    autoStart: !!v.autoStart,
    terminal: v.terminal === 'paytm' ? 'paytm' : 'simulator',
    merchantId: v.merchantId || '',
    comPort: v.comPort || '',
    simulatorOutcome: (v.simulatorOutcome || 'success') as Shop['simulatorOutcome'],
    wifiSsid: v.wifiSsid || '',
    wifiPassword: v.wifiPassword || '',
    name: v.name,
    address: v.address,
    phone: v.phone,
    gstin: v.gstin,
    fssai: v.fssai,
    footer: v.footer,
    width: v.width === '58' ? 58 : 80,
    customerCopies: Number(v.customerCopies), shopCopies: Number(v.shopCopies),
    printer: v.printer,
    kitchenPrinter: v.kitchenPrinter,
    raw: !!v.raw,
    discount: v.discount || '0',
    serviceCharge: v.serviceCharge || '0',
    inclusive: !!v.inclusive,
    idle: Number(v.idle),
    folder: v.folder,
  }
}
export function Settings({ onSaved }: { onSaved?: () => void }) {
  const [folder, choose] = useState<string>()
  const [s] = useLoad(() => call('settings'))
  const [printers, refreshPrinters] = useLoad(() => call('printers'))
  const [status, notify] = useState(''),
    [error, fail] = useState(''),
    [testing, test] = useState(false)
  if (!s) return <p>{t.loading}</p>
  return (
    <section className="stack settings-page">
      <div>
        <h1>{t.settings}</h1>
        <p className="page-hint">{t.settingsHint}</p>
      </div>
      <Form
        save={async (v) => {
          fail('')
          notify('')
          await call('saveSettings', readSettings(v))
          onSaved?.()
          notify(t.saved)
        }}
      >
        <section className="card settings-section">
          <label><input name="autoStart" type="checkbox" defaultChecked={s.autoStart !== false}/>Start at Windows login</label>
          <label>Payment terminal<select name="terminal" defaultValue={s.terminal ?? 'simulator'}><option value="simulator">Simulator — test payments</option><option value="paytm">Paytm USB terminal</option></select></label>
          <Field name="merchantId" label="Paytm merchant ID" defaultValue={s.merchantId}/>
          <Field name="comPort" label="Terminal COM port" defaultValue={s.comPort}/>
          <label>Simulator result<select name="simulatorOutcome" defaultValue={s.simulatorOutcome ?? 'success'}>{['success','decline','timeout','disconnect'].map(v=><option key={v}>{v}</option>)}</select></label>
          <Field name="wifiSsid" label="Shop Wi-Fi name" defaultValue={s.wifiSsid}/>
          <Field name="wifiPassword" label="Shop Wi-Fi password" type="password" defaultValue={s.wifiPassword}/>
          <h2>
            <Store />
            {t.shopDetails}
          </h2>
          {s.name !== t.restaurantName && (
            <button
              type="button"
              onClick={(e) => {
                const form = e.currentTarget.form!
                for (const [key, value] of Object.entries({
                  name: t.restaurantName,
                  address: t.restaurantAddress,
                  phone: t.restaurantPhone,
                })) {
                  const field = form.elements.namedItem(key) as HTMLInputElement
                  field.value = value
                }
              }}
            >
              {t.loadShop}
            </button>
          )}
          <div className="fields">
            {(['name', 'address', 'phone', 'gstin', 'fssai', 'footer'] as const).map((k) => (
              <Field
                key={k}
                name={k}
                label={t[k]}
                defaultValue={s[k]}
                required={['name', 'address', 'phone'].includes(k)}
              />
            ))}
          </div>
        </section>
        <section className="card settings-section">
          <h2>
            <Printer />
            {t.receiptSettings}
          </h2>
          <p>{t.printerHelp}</p>
          <div className="fields">
            <label>
              {t.printer}
              <select name="printer" defaultValue={s.printer}>
                <option value="">{t.defaultPrinter}</option>
                {[...new Set([s.printer, ...(printers ?? [])])].filter(k=>k && !/Microsoft XPS|OneNote|^Fax$/i.test(k)).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              {t.kitchenPrinter}
              <select name="kitchenPrinter" defaultValue={s.kitchenPrinter}>
                <option value="">{t.samePrinter}</option>
                {[...new Set([s.kitchenPrinter, ...(printers ?? [])])].filter(k=>k && !/Microsoft XPS|OneNote|^Fax$/i.test(k)).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>Customer copies<input name="customerCopies" type="number" min="1" max="5" defaultValue={s.customerCopies ?? 1}/></label><label>Shop copies<input name="shopCopies" type="number" min="0" max="5" defaultValue={s.shopCopies ?? 1}/></label>
            <Choice label={t.paper} name="width" values={['58', '80']} value={String(s.width)} />
          </div>
          <div className="settings-actions">
            <button type="button" onClick={()=>call('openReceipts').catch(e=>fail(message(e)))}>Open receipt folder</button>
            <button type="button" onClick={refreshPrinters}>
              <RefreshCw />
              {t.refreshPrinters}
            </button>
            <button
              type="button"
              disabled={testing}
              onClick={async (e) => {
                const form = e.currentTarget.form!
                if (!form.reportValidity()) return
                const current = readSettings(data(form))
                test(true)
                fail('')
                notify('')
                try {
                  const folder = await call('testPrint', current)
                  notify(folder ? t.pdfSaved + folder : t.printed)
                } catch (e) {
                  fail(message(e))
                } finally {
                  test(false)
                }
              }}
            >
              <Printer />
              {testing ? t.printing : t.test}
            </button>
          </div>
          <p className="helper">{t.testCurrent}</p>
          <details>
            <summary>ESC/POS</summary>
            <label>
              <input type="checkbox" name="raw" defaultChecked={s.raw} />
              ESC/POS
            </label>
          </details>
        </section>
        <section className="card settings-section">
          <h2>
            <SlidersHorizontal />
            {t.billingSettings}
          </h2>
          <div className="fields">
            <Field
              name="discount"
              label={t.discount}
              defaultValue={s.discount ?? '0'}
              inputMode="decimal"
            />
            <Field
              name="serviceCharge"
              label={t.serviceCharge}
              defaultValue={s.serviceCharge ?? '0'}
              inputMode="decimal"
            />
            <Field
              name="idle"
              label={t.idle}
              type="number"
              min="1"
              max="480"
              required
              defaultValue={s.idle}
            />
            <p className="helper">Keep this off to add GST to fixed menu prices. A 100.00 item at 10% costs 110.00.</p>
            <label className="check-row">
              <input name="inclusive" type="checkbox" defaultChecked={s.inclusive} />
              {t.inclusive}
            </label>
          </div>
        </section>
        <section className="card settings-section">
          <h2>
            <HardDrive />
            {t.backupSettings}
          </h2>
          <div className="folder-field">
            <Field name="folder" label={t.folder} value={folder ?? s.folder} readOnly />
            <button
              type="button"
              onClick={async () => {
                try {
                  const v = await call('folder')
                  if (v) choose(v)
                } catch (e) {
                  fail(message(e))
                }
              }}
            >
              {t.chooseFolder}
            </button>
          </div>
          <div className="settings-actions">
            <button
              type="button"
              onClick={async () => {
                fail('')
                notify('')
                try {
                  notify(await call('backup'))
                } catch (e) {
                  fail(message(e))
                }
              }}
            >
              {t.backup}
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!confirm(t.overwrite)) return
                try {
                  const safety = await call('restoreBackup')
                  if (safety) {
                    alert(t.safety + ' ' + safety)
                    location.reload()
                  }
                } catch (e) {
                  fail(message(e))
                }
              }}
            >
              {t.restoreBackup}
            </button>
          </div>
        </section>
        {status && (
          <p className="notice success" role="status">
            {status}
          </p>
        )}
        {error && <p role="alert">{error}</p>}
      </Form>
    </section>
  )
}
