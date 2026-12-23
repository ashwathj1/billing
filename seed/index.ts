import { en as labels } from '../src/shared/en'
import type { DB } from '../src/main/db'
import { User } from '../src/shared/model'
import { products, saveStaff, staff } from '../src/main/services/catalog'
import { z } from 'zod'
import { pin } from '../src/main/services/auth'
export const samplePins = z.tuple([pin, pin])
export function seed(db: DB, u: User, pins: [string, string]) {
  if (staff(db).length || products(db, u).length) throw Error(labels.seedError)
  db.transaction(() => {
    pins.forEach((pin, i) => saveStaff(db, u, { name: ['Meena', 'Arun'][i], active: true, pin }))
  })()
}
