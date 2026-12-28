import { networkInterfaces } from 'node:os'
import { randomBytes } from 'node:crypto'
import { createServer, ServerResponse, Server, IncomingMessage } from 'node:http'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { DB } from '../db'
import { menu, submit } from './dining'
import { en as t } from '../../shared/en'

function addresses() {
  const local = Object.values(networkInterfaces())
    .flatMap((n) => n ?? [])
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
  private server?: Server
  private streams = new Set<ServerResponse>()
  private timer?: NodeJS.Timeout
  private url = ''
  private token = ''
  constructor(
    private context: { db: DB },
    private assets: string,
    private notify: () => void,
  ) {}

  info() {
    return {
      addresses: addresses(),
      url: this.url,
      waiter: this.url ? this.url + '/waiter#' + this.token : '',
    }
  }

  async start(host: string, port = 47820) {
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
      this.token = randomBytes(32).toString('hex')
      this.timer = setInterval(() => this.broadcast(': keepalive\n\n'), 15000)
    } catch {
      this.stop()
      throw Error(t.networkFailed)
    }
  }

  stop() {
    this.url = this.token = ''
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

  refresh() {
    this.broadcast('data: refresh\n\n')
  }

  private async handle(req: IncomingMessage, res: ServerResponse) {
    const { method, url, headers } = req
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'",
    )
    if (
      !this.url ||
      'http://' + headers.host !== this.url ||
      (headers.origin && headers.origin !== this.url)
    )
      return res.writeHead(403).end()
    const json = (value: unknown) =>
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(value))
    const staff = headers.authorization === 'Bearer ' + this.token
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
    if (method === 'GET') {
      if (url === '/' || url === '/waiter' || (match && !match[2]))
        return res
          .writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
          .end(
            '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
              t.menu +
              '</title><link rel="stylesheet" href="/phone.css"><div id="root"></div><script defer src="/phone.js"></script>',
          )
      if (url === '/phone.js' || url === '/phone.css') {
        const file = readFileSync(join(this.assets, url.slice(1)))
        return res
          .writeHead(200, { 'Content-Type': url.endsWith('js') ? 'text/javascript' : 'text/css' })
          .end(file)
      }
      if (url === '/menu') return json(menu(this.context.db))
      if (match?.[2] === 'menu') return json({ ...menu(this.context.db), table, staff })
      if (url === '/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' })
        res.write('data: refresh\n\n')
        this.streams.add(res)
        res.once('close', () => this.streams.delete(res))
        return
      }
    }
    if (method === 'POST' && match?.[2] === 'orders' && table) {
      if (headers['content-type'] !== 'application/json') return res.writeHead(403).end()
      const v = await body(req)
      if (!this.token || headers.authorization !== 'Bearer ' + this.token)
        return res.writeHead(403).end()
      if (!v || typeof v !== 'object' || !('tableId' in v) || v.tableId !== table.id)
        return res.writeHead(400).end()
      if (staff && v && typeof v === 'object') (v as Record<string, unknown>).source = 'staff'
      if (!staff && v && typeof v === 'object') (v as Record<string, unknown>).source = 'customer'
      const id = submit(this.context.db, { ...v, waiter: staff ? (v as { waiter?: string }).waiter : 'Customer', tableId: table.id })
      this.notify()
      return json({ id })
    }
    res.writeHead(404).end()
  }
}
