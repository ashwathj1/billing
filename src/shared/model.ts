import { en as labels } from './en'
import { z } from 'zod'
export const id = z.number().int().positive().safe()
export const name = z.string().trim().min(1).max(80)
export const shop = z.object({
  customerCopies: z.number().int().min(1).max(5).default(1),
  shopCopies: z.number().int().min(0).max(5).default(1),
  terminal: z.enum(['simulator','paytm']).default('simulator'),
  merchantId: z.string().max(100).default(''),
  comPort: z.string().max(30).default(''),
  simulatorOutcome: z.enum(['success','decline','timeout','disconnect']).default('success'),
  autoStart: z.boolean().default(true),
  wifiSsid: z.string().max(100).default(''),
  wifiPassword: z.string().max(100).default(''),
  name,
  address: z.string().trim().min(1).max(250),
  phone: z.string().trim().min(1).max(25),
  gstin: z.string().max(25).default(''),
  fssai: z.string().max(25).default(''),
  footer: z.string().max(250).default(labels.thanks),
  raw: z.boolean().default(false),
  width: z.union([z.literal(58), z.literal(80)]).default(58),
  kitchenPrinter: z.string().max(300).optional(),
  printer: z.string().max(300).default(''),
  discount: z
    .string()
    .regex(/^\d{1,2}(?:\.\d{1,2})?$/)
    .optional(),
  serviceCharge: z
    .string()
    .regex(/^\d{1,2}(?:\.\d{1,2})?$/)
    .optional(),
  inclusive: z.boolean().default(true),
  idle: z.number().int().min(1).max(480).default(10),
  folder: z.string().max(1000).default(''),
})
export type Shop = z.infer<typeof shop>
export type User = { id: number; name: string; role: 'admin' | 'biller' }
export function now(ms = Date.now()) {
  return new Date(ms + 19800000).toISOString().slice(0, -1) + '+05:30'
}
export function today() {
  return now().slice(0, 10)
}
export const categories = ["Tiffin","Breakfast","Lunch","Dosa & uthappam","Meals","Rice & biryani","Soups & starters","Indian breads","Main dishes","Fried rice & noodles","Evening tiffin","Desserts","Beverages"] as const
export const units = ['kg', '100g', 'piece', 'plate', 'serving'] as const
export const product = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{1,16}$/)
    .optional(),
  id: id.optional(),
  name,
  category: z.string().trim().min(1).max(40),
  photo: z.string().max(2800000).regex(/^(?:none|data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+)?$/).optional(),
  unit: z.enum(units),
  price_paise: z.number().int().positive().max(100000000),
  gst_percent: z.string().regex(/^(?:\d{1,2}(?:\.\d{1,2})?|100(?:\.00?)?)$/),
  hsn: z.string().trim().min(1).max(16),
  kitchen_note: z.string().max(160),
  exempt: z.union([z.literal(0), z.literal(1)]).optional(),
  available: z.union([z.literal(0), z.literal(1)]).optional(),
  quick_tap: z.union([z.literal(0), z.literal(1)]),
  active: z.union([z.literal(0), z.literal(1)]),
})
export type Product = z.infer<typeof product> & { id: number }
export type Staff = { id: number; name: string; active: number; bills: number; issuedTicket: number }
