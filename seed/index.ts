import { en as labels } from '../src/shared/en'
import type { DB } from '../src/main/db'
import { User } from '../src/shared/model'
import { products, saveProduct, saveStaff, staff } from '../src/main/services/catalog'
import { z } from 'zod'
import { pin } from '../src/main/services/auth'
export const samplePins = z.tuple([pin, pin])
// Demonstration rates only. Verify HSN and GST before real sales.
const samples = [
  ['Laddu', 24000],
  ['Jalebi', 32000],
  ['Mysore Pa', 52000],
  ['Kaju Katli', 96000],
  ['Gulab Jamun', 2000],
  ['Rasgulla', 2500],
  ['Milk Peda', 44000],
  ['Badusha', 3500],
  ['Murukku', 28000],
  ['Samosa', 2000],
  ['Mixture', 24000],
  ['Ribbon Pakoda', 30000],
  ['Vada', 1500],
  ['Kachori', 2500],
  ['Banana Chips', 36000],
] as const
export function seed(db: DB, u: User, pins: [string, string]) {
  if (staff(db).length || products(db, u).length) throw Error(labels.seedError)
  db.transaction(() => {
    pins.forEach((pin, i) => saveStaff(db, u, { name: ['Meena', 'Arun'][i], active: true, pin }))
    samples.forEach(([name, price_paise], i) =>
      saveProduct(db, u, {
        name,
        category: i < 8 ? 'Sweets' : 'Snacks',
        unit: price_paise < 10000 ? 'piece' : 'kg',
        price_paise,
        gst_percent: '5',
        hsn: i < 8 ? '2106' : '1905',
        kitchen_note: '',
        active: 1,
        quick_tap: [0, 1, 2, 8, 9, 10].includes(i) ? 1 : 0,
      }),
    )
  })()
}
