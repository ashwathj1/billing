import { dialog } from 'electron'
import { writeFile } from 'node:fs/promises'
import { documentWindow } from './printer'
import { reportTemplate } from '../print/templates/report'
export async function saveRegister(rows: string[][], month: string, format: 'xlsx' | 'pdf', days: {date:string;bills:number;sales:number;gst:number;products:{name:string;unit:string;qty_milli:number;sales:number}[]}[] = []) {
  const { filePath } = await dialog.showSaveDialog({
    defaultPath: 'Sales-' + month + '.' + format,
    filters: [{ name: format.toUpperCase(), extensions: [format] }],
  })
  if (!filePath) return false
  if (format === 'xlsx') {
    const Excel = (await import('exceljs')).default
    const book = new Excel.Workbook()
    const sheet = book.addWorksheet("Sales", { views: [{ state: 'frozen', ySplit: 1 }] })
    sheet.addRows(rows)
    sheet.columns.forEach((col, i) => {
      col.width = [24, 24, 24, 8, 15, 15, 18, 14, 14, 12, 16, 24][i]
    })
    sheet.getRow(1).font = { bold: true }
    sheet.autoFilter = {from:{row:1,column:1},to:{row:1,column:rows[0].length}}
    await book.xlsx.writeFile(filePath)
  } else {
    const html = reportTemplate(rows, month)
    const pdf = await documentWindow<Buffer>(html, (w) =>
      w.webContents.printToPDF({ landscape: true, pageSize: 'A4' }),
    )
    await writeFile(filePath, pdf)
  }
  return true
}
