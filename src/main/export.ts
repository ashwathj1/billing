import { dialog } from 'electron'
import { writeFile } from 'node:fs/promises'
import { documentWindow } from './printer'
import { escapeHtml } from '../print/templates/layout'
export async function saveRegister(rows: string[][], month: string, format: 'xlsx' | 'pdf', days: {date:string;bills:number;sales:number;gst:number;products:{name:string;unit:string;qty_milli:number;sales:number}[]}[] = []) {
  const { filePath } = await dialog.showSaveDialog({
    defaultPath: 'Sales-' + month + '.' + format,
    filters: [{ name: format.toUpperCase(), extensions: [format] }],
  })
  if (!filePath) return false
  if (format === 'xlsx') {
    const Excel = (await import('exceljs')).default
    const book = new Excel.Workbook()
    const sheet = book.addWorksheet(month, { views: [{ state: 'frozen', ySplit: 1 }] })
    sheet.addRows(rows)
    sheet.columns.forEach((col, i) => {
      col.width = [24, 24, 24, 8, 15, 15, 18, 14, 14, 12, 16, 24][i]
    })
    sheet.getRow(1).font = { bold: true }
    sheet.autoFilter = 'A1:L1'
    await book.xlsx.writeFile(filePath)
  } else {
    const cells = (row: string[]) =>
      '<tr>' + row.map((v) => '<td>' + escapeHtml(v) + '</td>').join('') + '</tr>'
    const daily = days.map((d) => '<h3>' + escapeHtml(d.date) + '</h3><p>Bills: ' + d.bills + ' &nbsp; Collection: ₹' + (d.sales / 100).toFixed(2) + ' &nbsp; GST: ₹' + (d.gst / 100).toFixed(2) + '</p><table><thead><tr><td>Product</td><td>Quantity</td><td>Sales</td></tr></thead><tbody>' + d.products.map((p) => '<tr><td>' + escapeHtml(p.name) + '</td><td>' + (p.qty_milli / 1000) + ' ' + escapeHtml(p.unit) + '</td><td>₹' + (p.sales / 100).toFixed(2) + '</td></tr>').join('') + '</tbody></table>').join('')
    const html =
      '<meta charset="utf-8"><style>body{font:9pt sans-serif}table{border-collapse:collapse;width:100%}td{border:1px solid #ccc;padding:5px;overflow-wrap:anywhere;max-width:100px}thead{font-weight:bold}tr{break-inside:avoid}</style><h2>' +
      month +
      '</h2><h1>Daily summary</h1>' + daily + '<h1>Bill-wise sales register</h1><table><thead>' +
      cells(rows[0]) +
      '</thead><tbody>' +
      rows.slice(1).map(cells).join('') +
      '</tbody></table>'
    const pdf = await documentWindow<Buffer>(html, (w) =>
      w.webContents.printToPDF({ landscape: true, pageSize: 'A4' }),
    )
    await writeFile(filePath, pdf)
  }
  return true
}
