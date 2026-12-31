import { app, BrowserWindow, shell } from 'electron'
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { Printer } from './services/printing'
import { en as t } from '../shared/en'
export async function documentWindow<T>(html: string, action: (w: BrowserWindow) => Promise<T>) {
  const folder = await mkdtemp(join(tmpdir(), 'stall-print-'))
  const w = new BrowserWindow({
    show: false,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  try {
    const file = join(folder, 'print.html')
    await writeFile(file, html, { mode: 0o600 })
    await w.loadFile(file)
    await w.webContents.executeJavaScript('document.fonts.ready.then(() => true)')
    return await action(w)
  } finally {
    w.destroy()
    await rm(folder, { recursive: true, force: true }).catch(() => {})
  }
}
export function pdfFolder() {
  return join(app.getPath('userData'), 'Receipts')
}
export async function openReceipts() {
  await mkdir(pdfFolder(), {recursive:true})
  const error=await shell.openPath(pdfFolder())
  if(error) throw Error(error)
}
export function printer(win: BrowserWindow): Printer {
  return {
    list: async () => (await win.webContents.getPrintersAsync()).map((p) => p.name),
    async send(copy, s) {
      if (!s.printer || s.printer === 'Microsoft Print to PDF') {
        return documentWindow(copy.html, async w => {
          const height = await w.webContents.executeJavaScript('document.body.getBoundingClientRect().height')
          const bytes = await w.webContents.printToPDF({
            printBackground:true,
            pageSize:{width:s.width / 25.4, height: Math.max(2, height / 96 + 10 / 25.4)},
            margins:{top:0,bottom:0,left:0,right:0},
          })
          const label = (copy.fileName || copy.title).replace(/[^a-zA-Z0-9_-]/g,'-')
          const folder = pdfFolder()
          await mkdir(folder,{recursive:true})
          await writeFile(join(folder,Date.now()+'-'+label+'.pdf'),bytes,{flag:'wx'})
          return folder
        })
      }
      const printers = await win.webContents.getPrintersAsync()
      const selected = printers.find((p) => p.name === s.printer)
      if (!selected) throw Error(t.noPrinter)
      if (/Microsoft XPS|OneNote|^Fax$/i.test(selected.name))
        throw Error(t.virtualPrinter)
      if (s.raw) return spool(selected.name, copy.raw)
      return documentWindow(copy.html, async (w) => {
        w.setContentSize(Math.ceil((s.width * 96) / 25.4), 600)
        const height = await w.webContents.executeJavaScript(
          'document.body.getBoundingClientRect().height',
        )
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => reject(Error(t.printTimeout)), 30000)
          try {
            w.webContents.print(
              {
                silent: true,
                printBackground: true,
                deviceName: selected.name,
                copies: 1,
                margins: { marginType: 'none' },
                pageSize: {
                  width: s.width * 1000,
                  height: Math.max(50000, Math.ceil((height * 25400) / 96) + 10000),
                },
              },
              (ok, reason) => {
                clearTimeout(timer)
                ok ? resolve() : reject(Error(reason || t.printFail))
              },
            )
          } catch (e) {
            clearTimeout(timer)
            reject(e)
          }
        })
      })
    },
  }
}
// Raw mode bypasses the driver's page rendering. Data and queue name never enter the script.
const script = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class Spool {
 [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
 public class Info {public string doc="Receipt";public string output=null;public string type="RAW";}
 [DllImport("winspool.drv",CharSet=CharSet.Unicode)] static extern bool OpenPrinter(string name,out IntPtr handle,IntPtr def);
 [DllImport("winspool.drv",CharSet=CharSet.Unicode)] static extern int StartDocPrinter(IntPtr h,int level,[In] Info i);
 [DllImport("winspool.drv")] static extern bool WritePrinter(IntPtr h,byte[] b,int length,out int written);
 [DllImport("winspool.drv")] static extern bool EndDocPrinter(IntPtr h);
 [DllImport("winspool.drv")] static extern bool ClosePrinter(IntPtr h);
 public static void Send(string name,byte[] data){
 IntPtr h; int n;
 if(!OpenPrinter(name,out h,IntPtr.Zero)) throw new Exception();
 try{if(StartDocPrinter(h,1,new Info())==0) throw new Exception();
 try{if(!WritePrinter(h,data,data.Length,out n)||n!=data.Length)throw new Exception();}
 finally{if(!EndDocPrinter(h))throw new Exception();}}
 finally{ClosePrinter(h);}
 }
}
'@
[Spool]::Send($env:STALL_QUEUE,[Convert]::FromBase64String([Console]::In.ReadToEnd()))
`
function spool(queue: string, data: Buffer) {
  if (process.platform !== 'win32' || !queue) throw Error(t.rawQueue)
  return new Promise<void>((resolve, reject) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      windowsHide: true,
      env: { ...process.env, STALL_QUEUE: queue },
      stdio: ['pipe', 'ignore', 'ignore'],
    })
    const timer = setTimeout(() => {
      child.kill()
      reject(Error(t.printTimeout))
    }, 30000)
    child.on('error', reject)
    child.stdin.on('error', reject)
    child.on('close', (code) => {
      clearTimeout(timer)
      code === 0 ? resolve() : reject(Error(t.printFail))
    })
    child.stdin.end(data.toString('base64'))
  })
}
