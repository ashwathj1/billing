import { BrowserWindow } from 'electron'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { Printer } from './services/printing'
import { en as t } from '../shared/en'
export async function documentWindow<T>(html: string, action: (w: BrowserWindow) => Promise<T>) {
  const folder = await mkdtemp(join(tmpdir(), 'stall-print-'))
  const w = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  })
  try {
    const file = join(folder, 'print.html')
    await writeFile(file, html, { mode: 0o600 })
    await w.loadFile(file)
    return await action(w)
  } finally {
    w.destroy()
    await rm(folder, { recursive: true, force: true }).catch(() => {})
  }
}
export function printer(win: BrowserWindow): Printer {
  return {
    list: async () => (await win.webContents.getPrintersAsync()).map((p) => p.name),
    async send(copy, s) {
      if (s.raw) return spool(s.printer, copy.raw)
      await documentWindow(copy.html, async (w) => {
        const height = await w.webContents.executeJavaScript('document.body.offsetHeight')
        await new Promise<void>((resolve, reject) =>
          w.webContents.print(
            {
              silent: true,
              printBackground: true,
              deviceName: s.printer,
              margins: { marginType: 'none' },
              pageSize: {
                width: s.width * 1000,
                height: Math.max(50000, Math.ceil((height * 25400) / 96) + 10000),
              },
            },
            (ok, reason) => (ok ? resolve() : reject(Error(reason || t.printFail))),
          ),
        )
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
    child.on('error', reject)
    child.stdin.on('error', reject)
    child.on('close', (code) => (code === 0 ? resolve() : reject(Error(t.printFail))))
    child.stdin.end(data.toString('base64'))
  })
}
