import { en as labels } from './en'
import { scaled } from './money'
import { Product } from './model'
import { Line, Quote } from './bill'
function divide(value: bigint, divisor: bigint) {
  return Number((value + divisor / 2n) / divisor)
}
type PricedItem = Pick<
  Product,
  'id' | 'name' | 'unit' | 'price_paise' | 'gst_percent' | 'kitchen_note' | 'hsn'
>
export function line(
  p: PricedItem,
  qty: string,
  inclusive: boolean,
  rates?: NonNullable<Quote['adjustments']>,
): Line {
  const q = scaled(qty, 3)
  if (q <= 0 || q > 9999999 || (['piece', 'plate', 'serving'].includes(p.unit) && q % 1000))
    throw Error(labels.badQty)
  const base = divide(BigInt(q) * BigInt(p.price_paise), 1000n)
  const discount =
    rates && !rates.exempt.includes(p.id)
      ? divide(BigInt(base) * BigInt(scaled(rates.discount, 2)), 10000n)
      : 0
  const service = rates
    ? divide(BigInt(base - discount) * BigInt(scaled(rates.serviceCharge, 2)), 10000n)
    : 0
  if (rates) {
    rates.discountPaise += discount
    rates.servicePaise += service
  }
  const amount = base - discount + service
  const percent = BigInt(scaled(p.gst_percent, 2))
  const tax = divide(BigInt(amount) * percent, inclusive ? 10000n + percent : 10000n)
  const taxable = inclusive ? amount - tax : amount
  const cgst = divide(BigInt(tax), 2n)
  return {
    product_id: p.id,
    name: p.name,
    unit: p.unit,
    qty,
    rate_paise: p.price_paise,
    hsn: p.hsn,
    gst_percent: p.gst_percent,
    kitchen_note: p.kitchen_note,
    taxable_paise: taxable,
    cgst_paise: cgst,
    sgst_paise: tax - cgst,
    line_total_paise: taxable + tax,
  }
}
export function totals(items: Line[], inclusive: boolean, exactPaise = false): Quote {
  const subtotal_paise = items.reduce((n, i) => n + i.taxable_paise, 0)
  const cgst_paise = items.reduce((n, i) => n + i.cgst_paise, 0)
  const sgst_paise = items.reduce((n, i) => n + i.sgst_paise, 0)
  const gross = subtotal_paise + cgst_paise + sgst_paise
  const total_paise = exactPaise ? gross : divide(BigInt(gross), 100n) * 100
  if (!total_paise || total_paise > 999999999999) throw Error(labels.badTotal)
  return {
    items,
    inclusive: +inclusive,
    subtotal_paise,
    cgst_paise,
    sgst_paise,
    total_paise,
    round_off_paise: total_paise - gross,
  }
}

export function splitLabel(items: {gst_percent:string}[]) {
  const rates = new Set(items.map(i=>Number(i.gst_percent)))
  return rates.size === 1 ? ' ' + (Number(items[0].gst_percent) / 2) + '%' : ''
}
