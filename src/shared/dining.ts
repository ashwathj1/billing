import { z } from 'zod'
import { id, Product } from './model'

export const tableLabel = z
  .string()
  .trim()
  .min(1)
  .max(10)
  .regex(/^[\p{L}\p{N} -]+$/u)
export const submission = z
  .object({
    requestId: z.string().uuid(),
    tableId: id,
    waiter: z
      .string()
      .trim()
      .min(1)
      .max(30)
      .regex(/^[^\p{Cc}]+$/u),
    source: z.enum(['customer', 'staff']).default('staff'),
    lines: z
      .array(z.object({ id, qty: z.number().int().min(1).max(999) }).strict())
      .min(1)
      .max(100),
  })
  .strict()
export const customerRequest = submission.omit({ waiter: true }).extend({
  customer: submission.shape.waiter,
  service: z.enum(['Dine-in','Takeaway']),
}).strict()
export type CustomerRequest = z.input<typeof customerRequest>
export type Submission = z.input<typeof submission>
export type DiningTable = { id: number; label: string; active: number }
export type Dish = Pick<Product, 'id' | 'name' | 'category' | 'unit' | 'price_paise' | 'gst_percent' | 'exempt' | 'photo'>
export type Menu = { name: string; dishes: Dish[]; inclusive: boolean; discount: string; serviceCharge: string }
export type DiningOrder = {
  id: number
  label: string
  table_id: number
  bill_id: number | null
  customer: string
  service: 'Dine-in' | 'Takeaway'
  stage: 'New' | 'Preparing' | 'Ready' | 'Served'
  waiter: string
  created_at: string
  ticket: number | null
  sent_at: string | null
  source: 'customer' | 'staff'
  status: 'PENDING' | 'ACCEPTED' | 'READY' | 'SERVED' | 'REJECTED'
  lines: { name: string; qty: number; unit: string; kitchen_note: string }[]
}

