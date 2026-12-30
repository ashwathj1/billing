import { Suppliers } from './Suppliers'
import { useEffect, useRef, useState } from 'react'
import { Bell, ChefHat, Plus, Printer, Wifi, WifiOff } from 'lucide-react'
import QRCode from 'qrcode'
import { en as t } from '../shared/en'
import { call, useLoad, message, Modal } from './ui'

function Code({ url, label }: { url: string; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (ref.current) void QRCode.toCanvas(ref.current, url, { width: 230, margin: 4 })
  }, [url])
  return <canvas ref={ref} aria-label={label} className="mx-auto" />
}

export function Dining() {
  const [data, reload] = useLoad(() => call('diningSetup'))
  const [staff, showStaff] = useState(false)
  const [label, setLabel] = useState('')
  const [selected, selectTable] = useState(0)
  const [host, setHost] = useState('')
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  async function change(action: () => Promise<void>) {
    wait(true)
    fail('')
    try {
      await action()
      reload()
    } catch (e) {
      fail(message(e))
    } finally {
      wait(false)
    }
  }
  if (!data) return null
  const active = data.tables.filter((x) => x.active)
  const table = active.find((x) => x.id === selected) ?? active[0]
  const tableUrl = data.url + (table?.path ?? '')
  const local = data.url.startsWith('http://127.')
  const wifiEscape=(v:string)=>v.replace(/[\\;,:"]/g, character => '\\'+character)
  const wifiQr='WIFI:T:WPA;S:'+wifiEscape(data.wifi.ssid)+';P:'+wifiEscape(data.wifi.password)+';;'
  return (
    <section className="stack">
      <div>
        <h1>{t.dining}</h1><Suppliers/>
        <p className="page-hint">{t.diningHint}</p>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="grid grid-cols-2 gap-5 items-start">
        <section className="card stack">
          <h2 className="flex items-center gap-2">
            {data.url ? <Wifi /> : <WifiOff />}
            {data.url ? (local ? t.localPreview : t.sharingOn) : t.sharingOff}
          </h2>
          {data.url ? (
            <>
              <details>
                <summary>Kitchen screen</summary>
                <p>Open this private link on the kitchen device. Staff can mark orders preparing and ready.</p>
                <label>Private kitchen link<input readOnly value={data.kitchen} onFocus={e=>e.target.select()} /></label>
                <Code label="Kitchen screen" url={data.kitchen} />
              </details>
              <div className="tabs">
                <button aria-pressed={!staff} onClick={() => showStaff(false)}>
                  {t.guestQr}
                </button>
                <button aria-pressed={staff} onClick={() => showStaff(true)}>
                  {t.staffQr}
                </button>
              </div>
              {!staff && active.length > 0 && (
                <label>
                  {t.table}
                  <select value={table.id} onChange={(e) => selectTable(Number(e.target.value))}>
                    {active.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {(staff || table) && (
                <Code url={staff ? data.waiter : tableUrl} label={staff ? t.staffQr : t.guestQr} />
              )}
              {!staff && data.wifi.ssid && <div><p>Join {data.wifi.ssid}</p><Code url={wifiQr} label="Join shop Wi-Fi"/></div>}
              {staff && (
                <label>
                  {t.waiterLink}
                  <input readOnly value={data.waiter} onFocus={(e) => e.target.select()} />
                </label>
              )}
              {!staff &&
                (table ? (
                  <button
                    onClick={async () => {
                      const canvas = document.createElement('canvas')
                      await QRCode.toCanvas(canvas, tableUrl, { width: 640, margin: 4 })
                      const sheet = document.createElement('canvas')
                      sheet.width = data.wifi.ssid ? 1280 : 640
                      sheet.height = 720
                      const ctx = sheet.getContext('2d')!
                      ctx.fillStyle = 'white'
                      ctx.fillRect(0, 0, sheet.width, 720)
                      if(data.wifi.ssid) { const wifi=document.createElement('canvas'); await QRCode.toCanvas(wifi,wifiQr,{width:640,margin:4});ctx.drawImage(wifi,640,0) }
                      ctx.drawImage(canvas, 0, 0)
                      ctx.fillStyle = 'black'
                      ctx.font = 'bold 38px sans-serif'
                      ctx.textAlign = 'center'
                      ctx.fillText(t.table + ' ' + table.label, 320, 685, 610)
                      if(data.wifi.ssid) ctx.fillText('Wi-Fi: '+data.wifi.ssid,960,685,610)
                      const a = document.createElement('a')
                      a.href = sheet.toDataURL()
                      a.download = 'Table-' + table.label + '.png'
                      a.click()
                    }}
                  >
                    {t.saveTableQr}
                  </button>
                ) : (
                  <p>{t.noTables}</p>
                ))}
              <p className={staff ? 'notice warning' : 'text-center'}>
                {staff ? t.staffHintQr : t.guestHint}
              </p>
              <button disabled={busy} onClick={() => change(() => call('sharing', ''))}>
                {t.stopSharing}
              </button>
            </>
          ) : (
            <>
              <label>
                {t.network}
                <select value={host || data.addresses[0]} onChange={(e) => setHost(e.target.value)}>
                  {data.addresses.map((a) => (
                    <option key={a} value={a}>
                      {a === '127.0.0.1' ? t.previewOnly : a}
                    </option>
                  ))}
                </select>
              </label>
              <p className="notice warning">{t.networkHint}</p>
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  change(async () => {
                    await call('sharing', host || data.addresses[0])
                    showStaff(false)
                  })
                }
              >
                {t.startSharing}
              </button>
            </>
          )}
        </section>
        <section className="card stack">
          <h2>{t.tableList}</h2>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault()
              void change(async () => {
                await call('saveTable', { label, active: true })
                setLabel('')
              })
            }}
          >
            <input
              className="mt-0"
              required
              maxLength={10}
              placeholder={t.table}
              aria-label={t.table}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
            <button className="primary shrink-0" disabled={busy}>
              <Plus />
              {t.addTable}
            </button>
          </form>
          {!data.tables.length && <p>{t.empty}</p>}
          {data.tables.map((x) => (
            <div className="row" key={x.id}>
              <b>
                {t.table} {x.label}
              </b>
              <button
                disabled={busy}
                onClick={() =>
                  change(() => call('saveTable', { label: x.label, active: !x.active }))
                }
              >
                {x.active ? t.hide : t.show}
              </button>
            </div>
          ))}
        </section>
      </div>
    </section>
  )
}

export function Inbox() {
  const [list, reload] = useLoad(() => call('inbox'))
  const [open, show] = useState(false)
  const [sent, tab] = useState(false)
  const [error, fail] = useState('')
  const [output, note] = useState('')
  const [printing, print] = useState(0)
  useEffect(() => window.stall.onIncoming(reload), [reload])
  const pending = list?.filter((x) => !x.sent_at && x.stage !== 'Served') ?? []
  const done = list?.filter((x) => x.sent_at || x.stage === 'Served').reverse() ?? []
  const rows = sent ? done : pending
  async function send(id: number) {
    print(id)
    fail('')
    try {
      const pdf=await call('sendTicket', id)
      note(pdf ? t.pdfSaved+pdf : t.printed)
    } catch (e) {
      fail(message(e))
    } finally {
      print(0)
      reload()
    }
  }
  return (
    <>
      <button
        className={pending.length ? 'primary' : ''}
        onClick={() => {
          tab(false)
          show(true)
        }}
      >
        <Bell />
        {t.incoming} · {pending.length}
      </button>
      {open && (
        <Modal title={t.incoming} close={() => show(false)}>
          <div className="stack">
            <div className="tabs">
              <button onClick={() => tab(false)} aria-pressed={!sent}>
                {t.waiting} · {pending.length}
              </button>
              <button onClick={() => tab(true)} aria-pressed={sent}>
                {t.sent} · {done.length}
              </button>
            </div>
            {error && (
              <p role="alert">
                {error} {t.retryHint}
              </p>
            )}
            {output && <p className="notice" role="status">{output}</p>}
            {!rows.length && <p className="notice">{sent ? t.noTickets : t.noOrders}</p>}
            {rows.map((o) => (
              <article key={o.id} className="card stack">
                <div className="row">
                  <h2>
                    {t.table} {o.label}
                  </h2>
                  <b>
                    {t.orderNumber}
                    {o.id}
                  </b>
                </div>
                <p>
                  {o.customer ? 'Customer ' + o.customer : 'Waiter ' + o.waiter} / {o.service} / {o.stage} · {o.created_at.slice(0, 16).replace('T', ' ')}{' '}
                  {o.ticket && ' · ' + t.ticket + ' #' + o.ticket}
                </p>
                {o.lines.map((l, i) => (
                  <div key={i}>
                    <b>
                      {l.qty} × {l.name} ({l.unit})
                    </b>
                    {l.kitchen_note && <p>{l.kitchen_note}</p>}
                  </div>
                ))}
                {o.status === 'PENDING' && <button onClick={async()=>{ const reason=prompt('Reason for rejection'); if(reason) try { await call('rejectOrder',{id:o.id,reason}); reload() } catch(e){fail(message(e))} }}>Reject order</button>}
                {!o.bill_id && !['PENDING','REJECTED'].includes(o.status) && <button onClick={()=>{show(false);window.dispatchEvent(new CustomEvent('load-table',{detail:o.table_id}))}}>Load table into bill</button>}
                {o.status === 'PENDING' && (
                  <button className="primary" onClick={async () => { try { await call('acceptOrder', o.id); reload() } catch(e) { fail(message(e)) } }}>Accept customer order</button>
                )}
                {o.sent_at ? (
                  <b className="flex gap-2 text-wine">
                    <ChefHat />
                    Ticket issued · {o.sent_at.slice(11, 16)}
                  </b>
                ) : (
                  <button disabled={!!printing || ['PENDING','REJECTED'].includes(o.status)} className="primary" onClick={() => send(o.id)}>
                    <Printer />
                    {printing === o.id ? t.printing : o.ticket ? t.retry : t.sendKitchen}
                  </button>
                )}
              </article>
            ))}
          </div>
        </Modal>
      )}
    </>
  )
}
