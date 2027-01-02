import { menuPhotos } from '../../shared/menuPhotos'
import { SupplierSessions, suppliers } from './suppliers'
import { today } from '../../shared/model'
import { quote } from './billing'
import { cart } from '../../shared/bill'
import { networkId, SharingStore, Connection } from './sharing'
import { networkInterfaces } from 'node:os'
import { randomBytes } from 'node:crypto'
import { createServer, ServerResponse, Server, IncomingMessage } from 'node:http'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { DB } from '../db'
import { menu, submit, tables, board, advance } from './dining'
import { en as t } from '../../shared/en'

function addresses() {
  const local = Object.entries(networkInterfaces())
    .sort(([a],[b])=>Number(/virtual|vethernet|vpn/i.test(a))-Number(/virtual|vethernet|vpn/i.test(b)) ||
      Number(/^wi-?fi|^ethernet$/i.test(b))-Number(/^wi-?fi|^ethernet$/i.test(a)))
    .flatMap(([,n]) => n ?? [])
    .filter(
      (n) => n.family === 'IPv4' && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address),
    )
    .map((n) => n.address)
  return [...new Set(local), '127.0.0.1']
}

async function body(req: IncomingMessage) {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > 16384) throw Error()
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
}

export class Phones {
  private suppliers = new SupplierSessions()
  private server?: Server
  private streams = new Set<ServerResponse>()
  private timer?: NodeJS.Timeout
  private url = ''
  private token = ''
  private kitchen = ''
  private recent = new Map<string, number[]>()
  private saved?:Connection
  private monitor?:NodeJS.Timeout
  private issue = ''
  private checking = false
  private generation = 0
  private checkedAt = 0
  constructor(
    private context: { db: DB },
    private assets: string,
    private notify: () => void,
    private store: SharingStore,
    private active: (connected:boolean)=>void,
  ) {}

  private rotatePairing() {
    if(this.saved && this.saved.day!==today()) {
      this.saved={...this.saved,day:today(),waiter:randomBytes(32).toString('hex')}
      this.token=this.saved.waiter
      this.store.save(this.saved)
      this.suppliers.clear()
    }
  }
  info() {
    this.rotatePairing()
    return {
      addresses: addresses(),
      savedHost: this.saved?.host,
      issue: this.issue,
      url: this.url,
      kitchen: this.url ? this.url + '/kitchen#' + this.kitchen : '',
      waiter: this.url ? this.url + '/waiter#' + this.token : '',
    }
  }

  status() {
    return {online:!!this.url, preview:this.saved?.host==='127.0.0.1', waiting:!!this.saved && !this.url}
  }

  restore() {
    try { this.saved=this.store.read() }
    catch { this.issue='Cannot read saved access. Start sharing again on this PC.' }
    if (this.saved) this.watch()
  }

  private watch() {
    clearInterval(this.monitor)
    this.monitor=setInterval(()=>void this.check(), 5000)
    void this.check()
  }

  private async check() {
    const saved=this.saved
    if (!saved || this.checking) return
    this.checking=true
    try {
      if(!addresses().includes(saved.host)) {
        this.disconnect()
        this.issue='Waiting for '+saved.host+'. Reconnect the shop network or restore the reserved address.'
        return
      }
      if (this.url && Date.now()-this.checkedAt < 60000) return
      const network=await networkId(saved.host)
      if (saved!==this.saved) return
      if (network!==saved.network) {
        this.disconnect()
        this.issue='Waiting for the saved shop network.'
        return
      }
      this.checkedAt=Date.now()
      if (!this.server) await this.listen(saved)
      this.issue=''
    } catch {
      if(saved===this.saved) {
        this.disconnect()
        this.issue='Reconnecting. Check the network and port 47820.'
      }
    } finally { this.checking=false }
  }

  async start(host:string) {
    if(this.saved || this.server || !addresses().includes(host)) throw Error(t.networkFailed)
    const generation=++this.generation
    try {
      const network=await networkId(host)
      if(generation!==this.generation) throw Error()
      const saved={host,network,day:today(),waiter:randomBytes(32).toString('hex'),kitchen:randomBytes(32).toString('hex')}
      await this.listen(saved)
      if(generation!==this.generation) throw Error()
      this.store.save(saved)
      this.saved=saved
      this.issue=''
      this.checkedAt=Date.now()
      this.watch()
    } catch {
      if(generation===this.generation) this.disconnect()
      throw Error(t.networkFailed)
    }
  }

  private async listen(saved:Connection) {
    const {host}=saved
    const port=47820
    if (this.server || !addresses().includes(host)) throw Error(t.networkFailed)
    const server = createServer({ requestTimeout: 10000, headersTimeout: 10000 }, (req, res) => {
      this.handle(req, res).catch(() => {
        if (!res.headersSent) res.writeHead(400)
        res.end()
      })
    })
    server.maxConnections = 256
    this.server = server
    try {
      await new Promise<void>((resolve, reject) => {
        server.once('error', reject)
        server.listen(port, host, resolve)
      })
      const endpoint = server.address()
      if (!endpoint || typeof endpoint === 'string' || this.server !== server) throw Error()
      this.url = 'http://' + host + ':' + endpoint.port
      this.kitchen = saved.kitchen
      this.token = saved.waiter
      this.active(true)
      this.timer = setInterval(() => this.broadcast(': keepalive\n\n'), 15000)
    } catch {
      if (this.server===server) this.disconnect()
      throw Error(t.networkFailed)
    }
  }

  stop() {
    this.shutdown()
    this.store.clear()
  }

  shutdown() {
    ++this.generation
    clearInterval(this.monitor)
    this.saved=undefined
    this.issue=''
    this.disconnect()
  }

  private disconnect() {
    if(this.url) this.active(false)
    this.recent.clear()
    this.url = this.token = this.kitchen = ''
    clearInterval(this.timer)
    for (const res of this.streams) res.end()
    this.streams.clear()
    this.server?.close()
    this.server?.closeAllConnections()
    this.server = undefined
  }

  private broadcast(message: string) {
    for (const res of this.streams) if (!res.write(message)) res.destroy()
  }

  private orderUpdate() {
    this.notify()
    this.broadcast('event: orders\ndata: update\n\n')
  }

  refresh() {
    this.broadcast('data: refresh\n\n')
  }

  private async handle(req: IncomingMessage, res: ServerResponse) {
    this.rotatePairing()
    const { method, url, headers } = req
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; object-src 'none'",
    )
    if (
      !this.url ||
      'http://' + headers.host !== this.url ||
      (headers.origin && headers.origin !== this.url)
    )
      return res.writeHead(403).end()
    const json = (value: unknown) =>
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(value))
    const paired = headers.authorization === 'Bearer ' + this.token && this.saved?.day===today()
    const supplier = this.suppliers.get(this.context.db,headers.authorization)
    const staff = !!supplier
    const cook = headers.authorization === 'Bearer ' + this.kitchen
    if(method==='GET' && url==='/suppliers' && paired) return json(suppliers(this.context.db).filter(s=>s.active))
    if(method==='POST' && url==='/supplier-login' && paired) return json({token:this.suppliers.login(this.context.db,await body(req))})
    const match = /^\/t\/([a-f0-9-]{36})(?:\/(menu|orders))?$/.exec(url ?? '')
    const table =
      match &&
      (this.context.db
        .prepare(
          `SELECT t.id,t.label FROM dining_tables t
      JOIN settings s ON s.value=CAST(t.id AS TEXT) WHERE s.key=? AND t.active=1`,
        )
        .get('table-qr-' + match[1]) as { id: number; label: string } | undefined)
    if (match && !table) return res.writeHead(404).end(t.tableUnavailable)
    if (method === 'POST' && url === '/quote') {
      const items=cart.parse(await body(req))
      const available=new Set(menu(this.context.db).dishes.map(d=>d.id))
      if(items.some(i=>!available.has(i.id))) throw Error(t.unavailable)
      return json(quote(this.context.db,items))
    }
    if (method === 'GET') {
      if (url === '/' || url === '/kitchen' || url === '/waiter' || (match && !match[2]))
        return res
          .writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
          .end(
            '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
              t.menu +
              '</title><link rel="stylesheet" href="/phone.css"><div id="root"></div><script defer src="/phone.js"></script>',
          )
      if (url?.startsWith('/menu/')) {
        const filename = url.slice('/menu/'.length)
        if (!Object.values(menuPhotos).some(photo => photo.file === filename)) return res.writeHead(404).end()
        try {
          const file = readFileSync(join(this.assets, '..', 'ui', 'menu', filename))
          const type = filename.endsWith('.png') ? 'image/png' : filename.endsWith('.webp') ? 'image/webp' : 'image/jpeg'
          return res.writeHead(200, { 'Content-Type': type }).end(file)
        } catch { return res.writeHead(404).end() }
      }
      if (url === '/phone.js' || url === '/phone.css') {
        const file = readFileSync(join(this.assets, url.slice(1)))
        return res
          .writeHead(200, { 'Content-Type': url.endsWith('js') ? 'text/javascript' : 'text/css' })
          .end(file)
      }
      if (url === '/board') {
        if (!staff && !cook) return res.writeHead(403).end()
        return json(board(this.context.db))
      }
      if (url === '/menu') return json(menu(this.context.db))
      if (url === '/waiter/menu') {
        if (!staff) return res.writeHead(403).end()
        return json({
          ...menu(this.context.db),
          tables: tables(this.context.db).filter((table) => table.active),
        })
      }
      if (match?.[2] === 'menu') return json({ ...menu(this.context.db), table })
      if (url === '/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' })
        res.write('data: refresh\n\n')
        this.streams.add(res)
        res.once('close', () => this.streams.delete(res))
        return
      }
    }
    if (method === 'POST' && url === '/stage') {
      if (!(staff || cook) || headers['content-type'] !== 'application/json') return res.writeHead(403).end()
      const data = await body(req) as {id:number; stage:string}
      if (!(cook || this.suppliers.get(this.context.db,headers.authorization)))
        return res.writeHead(403).end()
      advance(this.context.db, data.id, data.stage, cook)
      this.orderUpdate()
      return json({ok:true})
    }
    if (method === 'POST' && table && match?.[2] === 'orders') {
      if (headers['content-type'] !== 'application/json') return res.writeHead(403).end()
      const address = req.socket.remoteAddress ?? ''
      const now = Date.now()
      const recent = (this.recent.get(address) ?? []).filter(at => now - at < 60000)
      if (recent.length >= 10) return res.writeHead(429).end()
      this.recent.set(address, [...recent, now])
      const session = this.token
      const v = await body(req) as {tableId:number}
      if (session !== this.token || v.tableId !== table.id) return res.writeHead(400).end()
      const id = submit(this.context.db, v, true)
      this.orderUpdate()
      return json({id})
    }
    if (method === 'POST' && url === '/waiter/orders') {
      if (!staff || headers['content-type'] !== 'application/json') return res.writeHead(403).end()
      const v = await body(req)
      if (!this.suppliers.get(this.context.db,headers.authorization))
        return res.writeHead(403).end()
      const id = this.context.db.transaction(()=>{
        const id=submit(this.context.db,{...(v as object),waiter:supplier!.name})
        this.context.db.prepare('UPDATE dining_orders SET supplier_id=? WHERE id=? AND supplier_id IS NULL').run(supplier!.id,id)
        return id
      })()
      this.orderUpdate()
      return json({ id })
    }
    res.writeHead(404).end()
  }
}
