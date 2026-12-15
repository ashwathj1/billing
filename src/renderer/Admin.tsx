import React, { useState } from 'react'
import { Plus } from 'lucide-react'
import { categories, units, Product, Staff } from '../shared/model'
import { decimal, paise, money } from '../shared/money'
import { en as t } from '../shared/en'
import { call, Field, Choice, Form, useLoad, Modal, message } from './ui'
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
  return (
    <section className="stack">
      <div className="row">
        <h1>{t.staff}</h1>
        <button className="primary" onClick={() => set({})}>
          <Plus />
          {t.newUser}
        </button>
      </div>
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
                {!v.bills && (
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
              await call('saveStaff', {
                name: v.name,
                pin: v.pin || undefined,
                active: !!v.active,
                id: edit.id,
              })
              set(undefined)
              reload()
            }}
          >
            <Field label={t.user} name="name" required defaultValue={edit.name} />
            <Field
              label={edit.id ? t.reset : t.pin}
              type="password"
              name="pin"
              pattern="[0-9]{4,6}"
              maxLength={6}
              required={!edit.id}
            />
            <Active v={edit.active} />
          </Form>
        </Modal>
      )}
    </section>
  )
}
export function Products() {
  const [list, reload] = useLoad(() => call('products'))
  const [edit, set] = useState<Partial<Product>>(),
    [q, search] = useState('')
  return (
    <section className="stack">
      <div className="row">
        <h1>{t.products}</h1>
        <button className="primary" onClick={() => set({})}>
          <Plus />
          {t.newItem}
        </button>
      </div>
      <input placeholder={t.search} value={q} onChange={(e) => search(e.target.value)} />
      <table>
        <thead>
          <tr>
            {[t.user, t.category, t.rate, t.gst, t.status, ''].map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {list
            ?.filter((v) => v.name.toLowerCase().includes(q.toLowerCase()))
            .map((v) => (
              <tr key={v.id}>
                <td>
                  {v.name} {v.quick_tap ? '★' : ''}
                </td>
                <td>{v.category}</td>
                <td>
                  {money(v.price_paise)} / {v.unit}
                </td>
                <td>{v.gst_percent}%</td>
                <td>{v.active ? t.active : t.inactive}</td>
                <td>
                  <button onClick={() => set(v)}>{t.edit}</button>
                </td>
              </tr>
            ))}
        </tbody>
      </table>
      {edit && (
        <Modal title={edit.id ? t.edit : t.newItem} close={() => set(undefined)}>
          <Form
            save={async (v) => {
              await call('saveProduct', {
                id: edit.id,
                name: v.name,
                category: v.category as Product['category'],
                unit: v.unit as Product['unit'],
                gst_percent: v.gst,
                price_paise: paise(v.price),
                hsn: v.hsn,
                kitchen_note: v.note,
                quick_tap: v.quick ? 1 : 0,
                active: v.active ? 1 : 0,
              })
              set(undefined)
              reload()
            }}
          >
            <Field label={t.user} name="name" required defaultValue={edit.name} />
            <div className="fields">
              <Choice
                name="category"
                label={t.category}
                values={categories}
                value={edit.category}
              />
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
                defaultValue={edit.gst_percent}
              />
              <Field label={t.hsn} name="hsn" required defaultValue={edit.hsn} />
              <Field label={t.note} name="note" defaultValue={edit.kitchen_note} />
              <label>
                <input name="quick" type="checkbox" defaultChecked={!!edit.quick_tap} />
                {t.quick}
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
export function Settings({ onSaved }: { onSaved?: () => void }) {
  const [folder, choose] = useState<string>()
  const [s, reload] = useLoad(() => call('settings'))
  const [printers] = useLoad(() => call('printers'))
  if (!s) return null
  return (
    <section className="stack">
      <h1>{t.settings}</h1>
      <div className="card">
        <Form
          save={async (v) => {
            await call('saveSettings', {
              name: v.name,
              address: v.address,
              phone: v.phone,
              gstin: v.gstin,
              fssai: v.fssai,
              footer: v.footer,
              width: v.width === '58' ? 58 : 80,
              printer: v.printer,
              raw: !!v.raw,
              inclusive: !!v.inclusive,
              idle: Number(v.idle),
              folder: v.folder,
            })
            reload()
            onSaved?.()
            alert(t.saved)
          }}
        >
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
            <Choice label={t.paper} name="width" values={['58', '80']} value={String(s.width)} />
            <label>
              {t.printer}
              <select name="printer" defaultValue={s.printer}>
                <option value="">{t.defaultPrinter}</option>
                {[...new Set([s.printer, ...(printers ?? [])])].filter(Boolean).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              <input type="checkbox" name="raw" defaultChecked={s.raw} />
              ESC/POS
            </label>
            <button
              type="button"
              onClick={() =>
                call('testPrint')
                  .then(() => alert(t.printed))
                  .catch((e) => alert(message(e)))
              }
            >
              {t.test}
            </button>
            <Field
              name="idle"
              label={t.idle}
              type="number"
              min="1"
              max="480"
              required
              defaultValue={s.idle}
            />
            <div className="flex gap-2 items-end">
              <Field name="folder" label={t.folder} value={folder ?? s.folder} readOnly />
              <button type="button" onClick={() => call('folder').then((v) => v && choose(v))}>
                {t.chooseFolder}
              </button>
            </div>
            <label>
              <input name="inclusive" type="checkbox" defaultChecked={s.inclusive} />
              {t.inclusive}
            </label>
          </div>
          <p>{t.keep}</p>
        </Form>
      </div>
      <div className="row card">
        <button
          onClick={() =>
            call('backup')
              .then((v) => alert(v))
              .catch((e) => alert(message(e)))
          }
        >
          {t.backup}
        </button>
        <button
          onClick={async () => {
            if (!confirm(t.overwrite)) return
            try {
              const safety = await call('restoreBackup')
              if (safety) {
                alert(t.safety + ' ' + safety)
                location.reload()
              }
            } catch (e) {
              alert(message(e))
            }
          }}
        >
          {t.restoreBackup}
        </button>
      </div>
    </section>
  )
}
