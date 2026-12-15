import { Shop } from '../../shared/model'
import { Bill } from '../../shared/bill'
import { decimal, scaled } from '../../shared/money'
import { en as t } from '../../shared/en'
export type Copy = { title: string; rows: string[]; html: string; raw: Buffer }
export type Kind = 'customer' | 'kitchen' | 'auditCopy'
export const escapeHtml = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
function summary(b: Bill) {
  const groups = new Map<number, { cg: number; sg: number; base: number; rate: string }>()
  for (const i of b.items) {
    const k = scaled(i.gst_percent, 2)
    const v = groups.get(k) ?? { cg: 0, sg: 0, base: 0, rate: i.gst_percent }
    v.cg += i.cgst_paise
    v.sg += i.sgst_paise
    v.base += i.taxable_paise
    groups.set(k, v)
  }
  return Array.from(groups.values()).flatMap((v) => [
    t.tax + ' ' + v.rate + '%   ' + t.taxable + ' ' + decimal(v.base),
    t.cgst + ' ' + decimal(v.cg) + '   ' + t.sgst + ' ' + decimal(v.sg),
  ])
}
function content(kind: Kind, b: Bill, s: Shop) {
  const identity = [b.bill_no, b.created_at.slice(0, 19).replace('T', ' ')]
  if (kind === 'kitchen')
    return [
      ...identity,
      ...b.items.flatMap((i) => [i.qty + ' ' + i.unit + '  ' + i.name, i.kitchen_note]),
    ].filter(Boolean)
  return [
    s.name,
    s.address,
    s.phone,
    s.gstin && t.gstin + ' ' + s.gstin,
    s.fssai && t.fssai + ' ' + s.fssai,
    ...identity,
    t.biller + ' ' + b.biller_name_snapshot + (kind === 'auditCopy' ? ' #' + b.biller_id : ''),
    kind === 'auditCopy' ? t.status + ' ' + b.status : '',
    '---',
    ...b.items.flatMap((i) => [
      i.name,
      i.qty + ' ' + i.unit + ' x ' + decimal(i.rate_paise) + ' = ' + decimal(i.line_total_paise),
    ]),
    '---',
    ...summary(b),
    t.round + ' ' + decimal(b.round_off_paise),
    t.total + ' Rs ' + decimal(b.total_paise),
    t.payment + ' ' + b.payment_mode,
    t.received + ' ' + decimal(b.amount_received_paise),
    t.change + ' ' + decimal(b.amount_received_paise - b.total_paise),
    s.footer,
  ].filter(Boolean)
}
export function layout(width: 58 | 80, kind: Kind, b: Bill, s: Shop, duplicate: boolean): Copy {
  const title = t[kind],
    kitchen = kind === 'kitchen'
  const rows = [...(duplicate ? [t.duplicate] : []), title, ...content(kind, b, s)]
  const body = rows
    .map(
      (r) =>
        '<div class="' +
        (r === title || r === t.duplicate || r.startsWith(t.total + ' ') ? 'big' : '') +
        '">' +
        escapeHtml(r) +
        '</div>',
    )
    .join('')
  const html = `<!doctype html><meta charset="utf-8"><style>
 @page{margin:0}*{box-sizing:border-box}body{width:${width - 8}mm;margin:2mm auto;font:${kitchen ? 'bold 16' : '10'}pt/1.3 monospace;overflow-wrap:anywhere;white-space:pre-wrap}
 .big{font-weight:bold;font-size:1.2em;text-align:center;margin:2mm 0}div{break-inside:avoid}</style>${body}`
  const safe = rows.join('\n').replace(/[^\x20-\x7e\n]/g, '?')
  const raw = Buffer.concat([
    Buffer.from([27, 64, 27, 69, kitchen ? 1 : 0, 29, 33, kitchen ? 17 : 0]),
    Buffer.from(safe + '\n\n\n\n'),
    Buffer.from([29, 86, 0]),
  ])
  return { title, html, rows, raw }
}
