import { dialog } from 'electron'
import { writeFile } from 'node:fs/promises'
import { documentWindow } from './printer'
import { escapeHtml } from '../print/templates/layout'
export async function saveRegister(rows: string[][], month: string, format: 'xlsx' | 'pdf') {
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
    const html =
      '<meta charset="utf-8"><style>body{font:9pt sans-serif}table{border-collapse:collapse;width:100%}td{border:1px solid #ccc;padding:5px;overflow-wrap:anywhere;max-width:100px}thead{font-weight:bold}tr{break-inside:avoid}</style><h2>' +
      month +
      '</h2><table><thead>' +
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
