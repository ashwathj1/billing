import { en as labels } from '../../shared/en'
import { compareSync, hashSync } from 'bcryptjs'
import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { DB, log, set, setting } from '../db'
import { now, User, shop, id } from '../../shared/model'
export const password = z
  .string()
  .min(8)
  .refine((v) => Buffer.byteLength(v) <= 72)
export const pin = z.string().regex(/^\d{4,6}$/)
export const hash = (secret: string) => hashSync(secret, 12)
type Account = User & {
  pin_or_password_hash: string
  failed_attempts: number
  locked_until: string | null
}
function key(db: DB) {
  const value = randomBytes(20).toString('hex')
  set(db, 'recovery', hash(value))
  return value
}
export function start(db: DB) {
  const admin = db.prepare("SELECT id FROM users WHERE role='admin'").get()
  return {
    setup: !admin,
    shop: admin ? (JSON.parse(setting(db, 'shop')!).name as string) : '',
    billers: db
      .prepare("SELECT id,name FROM users WHERE active=1 AND role='biller' ORDER BY name")
      .all() as Pick<User, 'id' | 'name'>[],
  }
}
export const setupSchema = z.object({
  vegetarian: z.boolean().optional(),
  password,
  shop: shop.pick({ name: true, address: true, phone: true }),
})
export function setup(db: DB, input: z.infer<typeof setupSchema>) {
  return db
    .transaction(() => {
      if (!start(db).setup) throw Error(labels.alreadySetup)
      db.prepare(
        "INSERT INTO users(name,role,pin_or_password_hash,created_at) VALUES('Admin','admin',?,?)",
      ).run(hash(input.password), now())
      set(db, 'shop', JSON.stringify(shop.parse(input.shop)))
      return key(db)
    })
    .immediate()
}
export const credentials = z.object({ id: id.optional(), secret: z.string().min(1).max(72) })
export function authenticate(
  db: DB,
  { id, secret }: z.infer<typeof credentials>,
  reset?: string,
): User | string {
  const a = db
    .prepare(
      id
        ? "SELECT * FROM users WHERE role='biller' AND active=1 AND id=?"
        : "SELECT * FROM users WHERE role='admin'",
    )
    .get(...(id ? [id] : [])) as Account | undefined
  if (!a) {
    if (id) log(db, { role: 'biller', name: 'Unknown', id }, 'LOGIN_FAILED', 'user', id)
    throw Error(labels.loginFailed)
  }
  if (a.locked_until && a.locked_until > now()) {
    log(db, a, 'LOGIN_FAILED', 'user', a.id, undefined, undefined, labels.lockout)
    throw Error(labels.lockout)
  }
  const u: User = { id: a.id, name: a.name, role: a.role }
  if (
    Buffer.byteLength(secret) > 72 ||
    !compareSync(secret, reset ? setting(db, 'recovery')! : a.pin_or_password_hash)
  ) {
    const attempts = a.failed_attempts + 1
    db.transaction(() => {
      db.prepare('UPDATE users SET failed_attempts=?,locked_until=? WHERE id=?').run(
        attempts >= 5 ? 0 : attempts,
        attempts >= 5 ? now(Date.now() + 300000) : null,
        a.id,
      )
      log(db, u, 'LOGIN_FAILED', 'user', u.id, undefined, undefined, reset ? 'Recovery' : 'Sign in')
    })()
    throw Error(attempts >= 5 ? labels.lockout : labels.loginFailed)
  }
  return db.transaction(() => {
    db.prepare('UPDATE users SET failed_attempts=0,locked_until=NULL WHERE id=?').run(u.id)
    if (reset) {
      db.prepare('UPDATE users SET pin_or_password_hash=? WHERE id=?').run(hash(reset), u.id)
      log(db, u, 'PASSWORD_RESET', 'user', u.id)
      return key(db)
    }
    return u
  })()
}
