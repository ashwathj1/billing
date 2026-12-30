import type { DiningOrder } from '../../shared/dining'
import { en as t } from '../../shared/en'
import { Copy, escapeHtml } from './layout'

export function ticketCopy(order: DiningOrder, width: 58 | 80): Copy {
  const rows = [
    t.kitchen,
    t.ticket + ' #' + order.ticket + ' · ' + t.orderNumber + order.id,
    t.table + ' ' + order.label,
    order.service + ' / ' + (order.customer || order.waiter),
    order.created_at.slice(0, 16).replace('T', ' '),
    ...order.lines.flatMap((l) =>
      [l.qty + ' × ' + l.name + ' (' + l.unit + ')', l.kitchen_note].filter(Boolean),
    ),
  ]
  const html =
    `<!doctype html><meta charset="utf-8"><style>@page{margin:0}
    body{margin:2mm ${width === 58 ? 5 : 4}mm;width:${width === 58 ? 48 : 72}mm;font:bold 14pt/1.35 sans-serif;overflow-wrap:anywhere}
    div:nth-child(-n+5){font-size:11pt;text-align:center}
    div:nth-child(5){padding-bottom:2mm;border-bottom:1px dashed;margin-bottom:2mm}
    div:first-child,div:nth-child(3){font-size:16pt}</style>` +
    rows.map((s) => '<div>' + escapeHtml(s) + '</div>').join('')
  const ascii = rows
    .join('\n')
    .replaceAll('×', 'x')
    .replaceAll('·', '/')
    .replace(/[^\x20-\x7e\n]/g, '?')
  return {
    title: t.kitchen,
    rows,
    html,
    raw: Buffer.from('\x1b@\x1bE\x01\x1d!\x01' + ascii + '\n\n\n\n\x1dV\x00'),
  }
}
