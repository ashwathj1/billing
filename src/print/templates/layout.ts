import { Shop } from '../../shared/model'
import { Bill } from '../../shared/bill'
import { decimal, scaled } from '../../shared/money'
import { en as t } from '../../shared/en'
export type Copy = { fileName?:string; title: string; rows: string[]; html: string; raw: Buffer }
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

export function layout(width: 58 | 80, kind: Kind, b: Bill, s: Shop, duplicate: boolean): Copy {
  const title = t[kind],
    kitchen = kind === 'kitchen'
  const cols = width === 58 ? 32 : 46
  const rows: string[] = [],
    htmlRows: string[] = [],
    rawRows: string[] = []
  function add(text: string, style = '') {
    if (!text) return
    const centered = ['shop', 'center', 'heading'].includes(style)
    const bold = ['shop', 'heading', 'grand', 'columns'].includes(style)
    rows.push(text)
    htmlRows.push('<div class="' + style + '">' + escapeHtml(text) + '</div>')
    const safe = text.replace(/[^\x20-\x7e]/g, '?')
    rawRows.push(
      '\x1ba' +
        (centered ? '1' : '0') +
        '\x1bE' +
        (bold || kitchen ? '1' : '0') +
        '\x1d!' +
        (kitchen ? '\x11' : style === 'grand' || style === 'shop' ? '\x01' : '\x00') +
        safe +
        '\n',
    )
  }
  const rule = () => add('-'.repeat(cols), 'rule')
  const right = (label: string, value: string) =>
    label.padEnd(Math.max(label.length + 1, cols - value.length)) + value
  const date = b.created_at.slice(0, 10).split('-').reverse().join('-')
  const time = b.created_at.slice(11, 16)
  const order = b.order
  const ref = b.reference || b.bill_no
  const totalQty =
    new Set(b.items.map((i) => i.unit)).size === 1
      ? String(b.items.reduce((n, i) => n + scaled(i.qty, 3), 0) / 1000)
      : ''
  if (duplicate) add(t.duplicate, 'heading')
  if (kitchen) {
    add(title, 'heading')
    add(ref, 'center')
    if (order) {
      add(order.mode.toUpperCase() + ' / ' + order.location, 'center')
      add('Table: ' + order.table + (order.kot ? '  KOT: ' + order.kot : ''))
      add(order.steward)
    }
    add(date + ' ' + time, 'center')
    for (const i of b.items) {
      add(i.qty + ' ' + i.unit + '  ' + i.name, 'food')
      add(i.kitchen_note, 'note')
    }
  } else {
    add(s.name.toUpperCase(), 'shop')
    const address = s.address.split(/,\s*(?=chennai\b)/i)
    add(address.length === 2 ? address[0] : s.address, 'center')
    if (address.length === 2) add(address[1] + '.PH: ' + s.phone, 'center')
    else add('PH: ' + s.phone, 'center')
    if (s.gstin) add(t.gstin + ': ' + s.gstin, 'center')
    if (s.fssai) add(t.fssai + ': ' + s.fssai, 'center')
    add(b.payment_mode.toUpperCase() + ' BILL', 'heading')
    if (kind === 'auditCopy') add(title, 'heading')
    if (order) {
      const waiter = order.steward || (order.mode === 'Parcel' ? 'Parcel' : b.biller_name_snapshot)
      const left = 'WTR:' + waiter + ' NoP:' + order.persons
      const num = 'BillNo:' + ref
      if (left.length + num.length < cols) add(right(left, num))
      else {
        add(left)
        add(num)
      }
    } else add('Bill No: ' + ref)
    add(right('Time: ' + time, 'Date: ' + date))
    if (order) add('Table:' + order.table + (order.kot ? '  KOT:' + order.kot : ''))
    if (kind === 'auditCopy' && b.reference) add(b.bill_no)
    add(t.biller + ' ' + b.biller_name_snapshot + ' #' + b.biller_id)
    if (kind === 'auditCopy') add(t.status + ' ' + b.status)
    const items = b.items.map((i) => [
      i.name + (i.unit === 'piece' || i.unit === 'serving' ? '' : ' (' + i.unit + ')'),
      i.qty,
      decimal(i.rate_paise),
      decimal(b.inclusive ? i.line_total_paise : i.taxable_paise),
    ])
    const head = ['ITEM', 'QTY', 'PRICE', 'AMOUNT']
    const sizes = head.map((h, n) => Math.max(h.length, ...items.map((i) => i[n].length)))
    const available = cols - sizes[1] - sizes[2] - sizes[3] - 3
    sizes[0] = Math.max(4, available)
    const line = (values: string[]) =>
      values.map((v, n) => (n ? v.padStart(sizes[n]) : v.padEnd(sizes[n]))).join(' ')
    rule()
    if (available >= 4) add(line(head), 'columns')
    else add(right('ITEM / QTY x PRICE', 'AMOUNT'), 'columns')
    rule()
    for (const item of items) {
      // Keep the product name readable on its own line, with the three
      // numeric columns directly below it like the shop's reference bill.
      add(item[0])
      const numericSizes = [sizes[1], sizes[2], sizes[3]]
      const numeric = item.slice(1).map((v, n) => v.padStart(numericSizes[n])).join(' ')
      add(numeric.padStart(cols))
    }
    rule()
    const qtyLabel = (totalQty ? totalQty + ' ' : '') + (b.inclusive ? 'TOTAL' : 'SUBTOTAL')
    const sum = decimal(b.inclusive ? b.total_paise - b.round_off_paise : b.subtotal_paise)
    const place = order?.location ?? ''
    if (place.length + qtyLabel.length + sum.length + 2 > cols) {
      add(place)
      add(right(qtyLabel, sum))
    } else
      add(
        right(
          place.padEnd(Math.min(Math.floor(cols * 0.4), cols - qtyLabel.length - sum.length - 1)) +
            qtyLabel,
          sum,
        ),
      )
    if (b.adjustments?.discountPaise)
      add(
        right(
          'Discount incl. ' + b.adjustments.discount + '%',
          '-' + decimal(b.adjustments.discountPaise),
        ),
      )
    if (b.adjustments?.servicePaise)
      add(
        right(
          'Service incl. ' + b.adjustments.serviceCharge + '%',
          decimal(b.adjustments.servicePaise),
        ),
      )
    if (!b.inclusive) {
      const rates = new Set(b.items.map(i=>Number(i.gst_percent)))
      for (const rate of rates) {
        const group=b.items.filter(i=>Number(i.gst_percent)===rate)
        const suffix = ' ' + (rate / 2) + '%'
        add(right(t.cgst + suffix,decimal(group.reduce((sum,i)=>sum+i.cgst_paise,0))))
        add(right(t.sgst + suffix,decimal(group.reduce((sum,i)=>sum+i.sgst_paise,0))))
      }
    }
    add(right(t.round, decimal(b.round_off_paise)))
    add('-------------'.padStart(cols), 'short')
    add(decimal(b.total_paise).padStart(cols), 'grand')
    add('-------------'.padStart(cols), 'short')
    add(b.inclusive ? '*** Including GST ***' : '*** GST added ***', 'heading')
    if (b.inclusive) for (const row of summary(b)) add(row)
    add(t.received + ' ' + decimal(b.amount_received_paise))
    add(t.change + ' ' + decimal(b.amount_received_paise - b.total_paise))
    add(
      '** ' + (s.footer === t.thanks ? 'Thank You Visit Again' : s.footer || t.thanks) + ' **',
      'heading',
    )
  }
  if (order && !kitchen) add(order.mode.toUpperCase(), 'center')
  const html =
    '<!doctype html><meta charset="utf-8"><style>@page{margin:0}*{box-sizing:border-box}body{width:' +
    (width === 58 ? 48 : 72) +
    'mm;margin:2mm ' +
    (width === 58 ? 5 : 4) +
    'mm;color:#000;font:' +
    (kitchen ? 'bold 14pt' : width === 58 ? '7pt' : '7.25pt') +
    '/1.32 Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}' +
    'div{break-inside:avoid}.shop,.heading,.center{text-align:center}.shop{font:bold 10pt/1.15 Arial,sans-serif;letter-spacing:.25pt;margin-bottom:1mm}.heading,.columns{font-weight:bold}.heading{margin:1.5mm 0}.grand{font:bold 12pt monospace;text-align:right;white-space:normal}.rule,.short{line-height:1}.food{border-top:1px dashed;padding-top:2mm;margin-top:2mm}.note{font-size:10pt}.watermark{position:fixed;top:45%;right:0;max-width:24mm;text-align:center;font:bold 12pt Arial,sans-serif;opacity:.09;transform:rotate(-90deg);z-index:-1;overflow-wrap:anywhere}</style>' +
    (kitchen ? '' : '<div class="watermark">' + escapeHtml(s.name) + '</div>') +
    htmlRows.join('')
  const raw = Buffer.concat([
    Buffer.from([27, 64]),
    Buffer.from(rawRows.join('') + '\n\n\n', 'ascii'),
    Buffer.from([29, 86, 0]),
  ])
  return { title, html, rows, raw }
}
