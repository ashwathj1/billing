import { z } from 'zod'
import { id, Product } from './model'
export const payments = ['Cash', 'UPI', 'Card'] as const
export const statuses = ['ACTIVE', 'EDITED', 'VOIDED'] as const
export const cart = z
  .array(z.object({ id, qty: z.string().regex(/^\d{1,4}(\.\d{1,3})?$/) }).strict())
  .min(1)
  .max(100)
export const orderSchema = z
  .object({
    mode: z.enum(['Restaurant', 'Parcel']),
    location: z.string().trim().min(1).max(20),
    table: z.string().trim().min(1).max(10),
    steward: z.string().trim().max(30),
    persons: z.number().int().min(1).max(999),
    kot: z.string().trim().max(20),
  })
  .strict()
export type Order = z.infer<typeof orderSchema>
export const checkout = z
  .object({
    order: orderSchema.optional(),
    hold: z.boolean().optional(),
    requestId: z.string().uuid().optional(),
    tableId: id.optional(),
    orderIds: z.array(id).min(1).optional(),
    items: cart,
    payment: z.enum(payments),
    received: z.number().int().min(0).max(999999999999).optional(),
  })
  .strict()
export type Cart = z.infer<typeof cart>
export type Line = Pick<Product, 'name' | 'unit' | 'gst_percent' | 'hsn' | 'kitchen_note'> & {
  product_id: number
  qty: string
  rate_paise: number
  taxable_paise: number
  cgst_paise: number
  sgst_paise: number
  line_total_paise: number
}
export type Adjustments = {
  exactPaise?: boolean
  discount: string
  serviceCharge: string
  discountPaise: number
  servicePaise: number
  exempt: number[]
}
export type Totals = {
  adjustments?: Adjustments
  subtotal_paise: number
  cgst_paise: number
  sgst_paise: number
  round_off_paise: number
  total_paise: number
}
export type Quote = Totals & { items: Line[]; inclusive: number }
export type RecordRow = Totals & {
  payment_state?: string
  payment_reference?: string
  manual_override?: number
  id: number
  reference?: string
  bill_no: string
  bill_date: string
  created_at: string
  biller_id: number
  biller_name_snapshot: string
  status: (typeof statuses)[number]
  payment_mode: (typeof payments)[number]
  amount_received_paise: number
  void_reason: string | null
  edited_count: number
  inclusive: number
}
export type Bill = RecordRow & { items: Line[]; order?: Order }
export const reasons = ['Torn', 'Wrong entry', 'Customer cancelled', 'Other'] as const
export const revision = z.object({ id, items: cart, version: z.number().int().min(0) })
export type Activity = {
  id: number
  at: string
  user_name: string
  action: string
  entity: string
  entity_id: number | null
  old_json: string | null
  new_json: string | null
  reason: string | null
}
