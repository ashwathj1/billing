import { escapeHtml } from './layout'
export function reportTemplate(rows: string[][], title: string) {
  const cells = (row: string[]) => '<tr>'+row.map(v=>'<td>'+escapeHtml(v)+'</td>').join('')+'</tr>'
  return '<!doctype html><meta charset="utf-8"><style>body{font:10pt sans-serif}table{border-collapse:collapse;width:100%}td{border:1px solid #ccc;padding:5px;overflow-wrap:anywhere}thead{font-weight:bold}tr{break-inside:avoid}</style><h1>'+escapeHtml(title)+'</h1><table><thead>'+cells(rows[0])+'</thead><tbody>'+rows.slice(1).map(cells).join('')+'</tbody></table>'
}
