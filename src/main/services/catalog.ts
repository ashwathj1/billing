import { en as labels } from '../../shared/en'
import { z } from 'zod'
import { DB, log, set, settings } from '../db'
import { categories, now, id, name, product, Product, User, Shop, Staff } from '../../shared/model'
import { hash, pin } from './auth'
export const staffSchema = z.object({
  id: id.optional(),
  name,
  pin: pin.optional(),
  active: z.boolean(),
})
export function staff(db: DB) {
  return db
    .prepare(
      "SELECT id,name,active,(SELECT count(*) FROM bills WHERE biller_id=users.id) AS bills,EXISTS(SELECT 1 FROM kitchen_tickets WHERE cashier_id=users.id) AS issuedTicket FROM users WHERE role='biller' ORDER BY name",
    )
    .all() as Staff[]
}
export function saveStaff(db: DB, u: User, v: z.infer<typeof staffSchema>) {
  return db.transaction(() => {
    const old = staff(db).find((x) => x.id === v.id)
    if (v.id && !old) throw Error(labels.unknownStaff)
    if (!v.id && !v.pin) throw Error(labels.pinRequired)
    const key =
      v.id ??
      Number(
        db
          .prepare(
            "INSERT INTO users(name,role,pin_or_password_hash,active,created_at) VALUES(?,'biller',?,?,?)",
          )
          .run(v.name, hash(v.pin!), +v.active, now()).lastInsertRowid,
      )
    if (v.id) {
      db.prepare('UPDATE users SET name=?,active=? WHERE id=?').run(v.name, +v.active, key)
      if (v.pin)
        db.prepare(
          'UPDATE users SET pin_or_password_hash=?,failed_attempts=0,locked_until=NULL WHERE id=?',
        ).run(hash(v.pin), key)
    }
    log(
      db,
      u,
      'SAVE_BILLER',
      'user',
      key,
      old,
      { name: v.name, active: v.active },
      v.pin ? 'PIN set' : undefined,
    )
    return key
  })()
}
export function removeStaff(db: DB, u: User, key: number) {
  db.transaction(() => {
    const old = staff(db).find((x) => x.id === key)
    if (!old || old.bills || old.issuedTicket) throw Error(labels.retainStaff)
    db.prepare("DELETE FROM users WHERE id=? AND role='biller'").run(key)
    log(db, u, 'DELETE_BILLER', 'user', key, old)
  })()
}
export const hotelOnly = '1=1'
export function products(db: DB, u: User) {
  return db
    .prepare(
      'SELECT * FROM products WHERE ' +
        hotelOnly +
        ' ' +
        (u.role === 'admin' ? '' : 'AND active=1 ') +
        'ORDER BY quick_tap DESC,name',
    )
    .all() as Product[]
}
export function saveProduct(db: DB, u: User, v: z.infer<typeof product>) {
  return db.transaction(() => {
    const old = db.prepare('SELECT * FROM products WHERE id=?').get(v.id ?? 0)
    if (v.id && !old) throw Error(labels.unknownProduct)
    const values = [
      v.name,
      v.category,
      v.unit,
      v.price_paise,
      v.gst_percent,
      v.hsn,
      v.kitchen_note,
      v.quick_tap,
      v.active,
      now(),
    ]
    const key =
      v.id ??
      Number(
        db
          .prepare(
            'INSERT INTO products(name,category,unit,price_paise,gst_percent,hsn,kitchen_note,quick_tap,active,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
          )
          .run(...values, now()).lastInsertRowid,
      )
    if (v.id)
      db.prepare(
        'UPDATE products SET name=?,category=?,unit=?,price_paise=?,gst_percent=?,hsn=?,kitchen_note=?,quick_tap=?,active=?,updated_at=? WHERE id=?',
      ).run(...values, key)
    let code = v.code ?? (old as Product | undefined)?.code ?? 'G' + String(key).padStart(4, '0')
    const exists = db.prepare('SELECT id FROM products WHERE code=? AND id<>?')
    if (v.code && exists.get(code, key)) throw Error(labels.codeTaken)
    let suffix = 0
    while (exists.get(code, key)) code = 'P' + key + '-' + ++suffix
    db.prepare('UPDATE products SET code=?,exempt=?,available=? WHERE id=?').run(
      code,
      v.exempt ?? (old as Product | undefined)?.exempt ?? 0,
      v.available ?? (old as Product | undefined)?.available ?? 0,
      key,
    )
    db.prepare('UPDATE products SET photo=? WHERE id=?').run(v.photo ?? (old as Product|undefined)?.photo ?? '',key)
    log(db, u, 'SAVE_PRODUCT', 'product', key, old ? {...old as Product,photo:undefined}:undefined, {...v,photo:v.photo?'Image updated':undefined})
    return key
  })()
}
export function saveSettings(db: DB, u: User, v: Shop) {
  db.transaction(() => {
    log(db, u, 'SETTINGS', 'shop', null, settings(db), v)
    set(db, 'shop', JSON.stringify(v))
  })()
}
