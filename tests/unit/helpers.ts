import { open,settings } from '../../src/main/db'
import { Context, routes } from '../../src/main/ipc'
export const options = {
  shop: { name: 'Sample', address: 'Main Road', phone: '123' },
  password: 'TestOnly!',
}
export function admin(file = ':memory:') {
  const c: Context = { db: open(file) }
  routes.setup(c, options)
  routes.login(c, { secret: options.password })
  routes.saveSettings(c,{...settings(c.db),inclusive:true})
  return c
}
export const item = {
  name: 'Fixture 0',
  category: 'Main dishes',
  unit: 'piece',
  price_paise: 5000,
  gst_percent: '5',
  hsn: '123',
  kitchen_note: 'Fresh',
  quick_tap: 1,
  active: 1,
} as const
export function register() {
  const c = admin()
  const productId = routes.saveProduct(c, item)
  const id = routes.saveStaff(c, { name: 'Ani', pin: '4242', active: true })
  routes.logout(c, undefined)
  routes.login(c, { id, secret: '4242' })
  return { c, productId, id }
}
