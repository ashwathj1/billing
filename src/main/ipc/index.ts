import { reportTemplate } from '../../print/templates/report'
import * as paymentsService from '../services/payments'
import { suppliers, saveSupplier, supplierInput } from '../services/suppliers'
import { vegetarian } from '../services/vegetarian'
import type { Phones } from '../services/phones'
import * as dining from '../services/dining'
import { tableLabel } from '../../shared/dining'
import { en as labels } from '../../shared/en'
import { backup, restore } from '../services/backup'
import { expire, Session } from '../services/session'
import { samplePins, seed } from '../../../seed'
import { filters, report, selectedRows, registerRows, monthlyDaily } from '../services/reports'
import * as corrections from '../services/corrections'
import { bill } from '../services/billing'
import { revision, reasons } from '../../shared/bill'
import * as printing from '../services/printing'
import { quote, create, own, nextReference } from '../services/billing'
import { cart, checkout } from '../../shared/bill'
import * as catalog from '../services/catalog'
import { id, product, shop } from '../../shared/model'
import { z } from 'zod'
import { DB, settings } from '../db'
import { User } from '../../shared/model'
import { authenticate, credentials, password, setup, setupSchema, start } from '../services/auth'

export type Context = paymentsService.PaymentContext &
  Session & {
    openReceipts?: () => Promise<void>
    choose?: (folder: boolean) => Promise<string | undefined>
    phones?: Phones
    seeding?: boolean
    saveRegister?: typeof import('../export').saveRegister
  }
type Role = 'guest' | 'either' | 'admin' | 'biller' | 'any'
function route<S extends z.ZodTypeAny, R>(
  role: Role,
  schema: S,
  fn: (c: Context, u: User, input: z.output<S>) => R,
) {
  return (c: Context, input: z.input<S>): R => {
    expire(c)
    if (
      role !== 'any' &&
      (role === 'guest' ? !!c.user : !c.user || (role !== 'either' && c.user.role !== role))
    )
      throw Error(labels.denied)
    const data = schema.safeParse(input)
    if (!data.success) throw Error(labels.invalid)
    return fn(c, c.user!, data.data)
  }
}
const none = z.undefined()
export const routes = {
  holdBill: route('biller',z.string().uuid(),(c,u,key)=>paymentsService.hold(c,u,key)),
  resumePayment: route('either',z.object({id,mode:z.enum(['Cash','UPI','Card']),received:z.number().int().nonnegative().safe().optional()}),(c,u,v)=>paymentsService.retryPayment(c,u,v.id,v.mode,v.received)),
  pendingPayments: route('either',none,(c,u)=>paymentsService.pending(c,u)),
  paymentStatus: route('either',id,(c,u,id)=>paymentsService.settle(c,u,id)),
  retryPayment: route('either',id,(c,u,id)=>paymentsService.retryPayment(c,u,id)),
  overridePayment: route('admin',z.object({id,reference:z.string().trim().min(1).max(100)}),(c,u,v)=>paymentsService.override(c,u,v.id,v.reference)),
  suppliers: route('admin',none,c=>suppliers(c.db)),
  saveSupplier: route('admin',supplierInput,(c,u,v)=>saveSupplier(c.db,u,v)),
  sharingStatus: route('any',none,c=>c.phones?.status()),
  diningSetup: route('admin', none, (c) => ({
    wifi: {ssid:settings(c.db).wifiSsid ?? '',password:settings(c.db).wifiPassword ?? ''},
    ...c.phones!.info(),
    tables: dining.tableLinks(c.db),
  })),
  sharing: route('admin', z.string().max(15), async (c, _, host) => {
    if (host) await c.phones!.start(host)
    else c.phones!.stop()
  }),
  saveTable: route('admin', z.object({ label: tableLabel, active: z.boolean() }), (c,u,v) => {
    dining.saveTable(c.db,u,v.label,v.active)
    c.phones?.refresh()
  }),
  inbox: route('biller', none, (c) => dining.inbox(c.db)),
  tableCart: route('biller', id, (c,u,id) => dining.tableCart(c.db,id)),
  rejectOrder: route('biller', z.object({id,reason:z.string().trim().min(1).max(250)}), (c,u,v) => { dining.reject(c.db,u,v.id,v.reason); c.phones?.refresh() }),
  acceptOrder: route('biller', id, (c,u,v) => { dining.accept(c.db,u,v); c.phones?.refresh() }),
  sendTicket: route('biller', id, (c,u,v) => dining.sendTicket(c,u,v)),
  touch: route('biller', none, (c) => {
    c.lastActive = Date.now()
  }),
  backup: route('admin', none, (c) => backup(c.db)),
  folder: route('admin', none, (c) => c.choose!(true)),
  restoreBackup: route('admin', none, async (c, u) => {
    const file = await c.choose!(false)
    if (!file) return
    if (c.user !== u) throw Error(labels.denied)
    c.phones?.stop()
    return restore(c, file)
  }),
  seed: route('admin', samplePins, (c, u, v) => {
    if (!c.seeding) throw Error(labels.denied)
    seed(c.db, u, v)
    c.seeding = false
  }),
  reportPreview: route('admin',filters,(c,u,v)=>reportTemplate(selectedRows(c.db,v),'Sales register')),
  exportReport: route('admin',z.object({filters,format:z.enum(['pdf','xlsx'])}),(c,u,v)=>c.saveRegister!(selectedRows(c.db,v.filters),'Selected-report',v.format)),
  report: route('admin', filters, (c, u, v) => report(c.db, v)),
  export: route(
    'admin',
    z.object({
      month: z.string().regex(/^[0-9]{4}-(0[1-9]|1[012])$/),
      format: z.enum(['xlsx', 'pdf']),
    }),
    (c, u, v) => c.saveRegister!(registerRows(c.db, v.month), v.month, v.format, monthlyDaily(c.db, v.month)),
  ),
  find: route('admin', z.string().max(100), (c, u, v) => corrections.find(c.db, v)),
  bill: route('admin', id, (c, u, v) => bill(c.db, v)),
  history: route('admin', id, (c, u, v) => corrections.history(c.db, v)),
  activity: route('admin', id, (c, u, v) => corrections.activity(c.db, v)),
  preview: route('admin', revision, (c, u, v) => corrections.preview(c.db, v)),
  edit: route('admin', revision.extend({ reason: z.string().trim().min(1).max(250) }), (c, u, v) =>
    corrections.edit(c.db, u, v, v.reason),
  ),
  void: route('admin', z.object({ id, reason: z.enum(reasons) }), (c, u, v) =>
    corrections.changeStatus(c.db, u, v.id, v.reason),
  ),
  restore: route('admin', id, (c, u, v) => corrections.changeStatus(c.db, u, v)),
  openReceipts: route('admin',none,c=>c.openReceipts?.()),
  output: route('either',none,c=>{
    const s = settings(c.db)
    return {pdf: !s.printer || s.printer === 'Microsoft Print to PDF',width:s.width,printer:s.printer,terminal:s.terminal??'simulator'}
  }),
  printers: route('admin', none, (c) => c.printer?.list() ?? Promise.resolve([])),
  testPrint: route('admin', shop.optional(), (c, u, v) => printing.testPrint(c, v)),
  pendingPrints: route('either', none, (c, u) => printing.pending(c, u)),
  reprint: route('admin', id, (c, u, v) => printing.reprint(c, u, v)),
  retry: route('either', id, (c, u, v) => printing.retry(c, u, v)),
  quote: route('biller', cart, (c, u, v) => quote(c.db, v)),
  create: route('biller', checkout, (c, u, v) => {
    if (c.printing) throw Error(labels.busyPrinter)
    if(c.paying && v.payment!=='Cash' && !v.hold) throw Error('Terminal is busy.')
    if(v.requestId) {
      const prior=c.db.prepare('SELECT id FROM bills WHERE request_id=? AND biller_id=?').get(v.requestId,u.id) as {id:number}|undefined
      if(prior) return paymentsService.settle(c,u,prior.id)
    }
    const b = c.db.transaction(() => {
      const saved = create(c.db, u, v)
      if(v.requestId) c.db.prepare('UPDATE bills SET request_id=? WHERE id=?').run(v.requestId,saved.id)
      if(v.hold){
        c.db.prepare("UPDATE bills SET payment_state='PENDING' WHERE id=?").run(saved.id)
        if(!v.requestId) throw Error('Missing bill request ID')
        return paymentsService.hold(c,u,v.requestId)
      }
      paymentsService.prepare(c.db,saved)
      if(v.payment==='Cash') printing.enqueue(c, u, saved)
      return saved
    })()
    if(v.hold) return {bill:b,failure:'Held before payment.'}
    return v.payment==='Cash' ? printing.print(c, u, b, false, true) : paymentsService.settle(c,u,b.id,true)
  }),
  nextReference: route('biller', none, (c) => nextReference(c.db)),
  own: route('biller', none, (c, u) => own(c.db, u)),
  start: route('any', none, (c) => ({
    ...start(c.db),
    user: c.user,
    seeding: !!c.seeding && c.user?.role === 'admin',
  })),
  setup: route('guest', setupSchema, (c, _, v) => c.db.transaction(() => {
    const key = setup(c.db, v)
    if (v.vegetarian) vegetarian(c.db, c.db.prepare("SELECT id,name,role FROM users WHERE role='admin'").get() as User)
    return key
  })()),
  vegetarian: route('admin', none, (c,u) => {
    const n = vegetarian(c.db,u)
    c.phones?.refresh()
    return n
  }),
  recover: route(
    'guest',
    z.object({ key: z.string().length(40), password }),
    (c, _, v) => authenticate(c.db, { secret: v.key }, v.password) as string,
  ),
  login: route('guest', credentials, (c, _, v) => {
    const user = authenticate(c.db, v) as User
    c.lastActive = Date.now()
    return (c.user = user)
  }),
  logout: route('either', none, (c) => {
    delete c.user
  }),
  settings: route('admin', none, (c) => settings(c.db)),
  saveSettings: route('admin', shop, (c, u, v) => {
    catalog.saveSettings(c.db, u, v)
    c.phones?.refresh()
  }),
  staff: route('admin', none, (c) => catalog.staff(c.db)),
  saveStaff: route('admin', catalog.staffSchema, (c, u, v) => catalog.saveStaff(c.db, u, v)),
  removeStaff: route('admin', id, (c, u, v) => catalog.removeStaff(c.db, u, v)),
  products: route('either', none, (c, u) => catalog.products(c.db, u)),
  saveProduct: route('admin', product, (c, u, v) => {
    const id = catalog.saveProduct(c.db, u, v)
    c.phones?.refresh()
    return id
  }),
}
type Routes = typeof routes
export type Call = <K extends keyof Routes>(
  method: K,
  ...args: Parameters<Routes[K]>[1] extends undefined ? [] : [Parameters<Routes[K]>[1]]
) => Promise<Awaited<ReturnType<Routes[K]>>>
export function dispatch(c: Context, method: string, input?: unknown) {
  if (!Object.hasOwn(routes, method)) throw Error(labels.denied)
  return routes[method as keyof Routes](c, input as never)
}
