import { en as labels } from '../../shared/en'
import { scaled } from '../../shared/money'
import { Product } from '../../shared/model'
import { Line, Quote } from '../../shared/bill'
function divide(value: bigint, divisor: bigint) {
  return Number((value + divisor / 2n) / divisor)
}
type PricedItem = Pick<
  Product,
  'id' | 'name' | 'unit' | 'price_paise' | 'gst_percent' | 'kitchen_note' | 'hsn'
>
export function line(p: PricedItem, qty: string, inclusive: boolean): Line {
  const q = scaled(qty, 3)
  if (q <= 0 || q > 9999999 || (['piece', 'plate'].includes(p.unit) && q % 1000))
    throw Error(labels.badQty)
  const amount = divide(BigInt(q) * BigInt(p.price_paise), 1000n)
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
export function totals(items: Line[], inclusive: boolean): Quote {
  const subtotal_paise = items.reduce((n, i) => n + i.taxable_paise, 0)
  const cgst_paise = items.reduce((n, i) => n + i.cgst_paise, 0)
  const sgst_paise = items.reduce((n, i) => n + i.sgst_paise, 0)
  const gross = subtotal_paise + cgst_paise + sgst_paise
  const total_paise = divide(BigInt(gross), 100n) * 100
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
