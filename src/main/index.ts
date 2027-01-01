import { SharingStore } from './services/sharing'
import { powerSaveBlocker } from 'electron'
import { Phones } from './services/phones'
import { saveRegister } from './export'
import { printer,openReceipts } from './printer'
import { daily } from './services/backup'
import { expire } from './services/session'
import { en } from '../shared/en'
import { app, BrowserWindow, ipcMain, dialog } from 'electron'
import { dirname, join } from 'node:path'
import { mkdirSync, realpathSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { open, settings } from './db'
import { Context, dispatch } from './ipc'
if (app.isPackaged) {
  try {
    const data = join(dirname(realpathSync.native(process.execPath)), 'Data')
    mkdirSync(data, { recursive: true })
    app.setPath('userData', data)
  } catch {
    dialog.showErrorBox(en.brand, en.dataFolderFailed)
    app.exit(1)
  }
}
if (!app.isPackaged && process.env.STALL_TEST_DIR)
  app.setPath('userData', process.env.STALL_TEST_DIR)
if (!app.requestSingleInstanceLock()) app.quit()
else
  app.whenReady().then(async () => {
    const file = join(app.getPath('userData'), 'register.sqlite')
    const c: Context = { db: open(file), saveRegister, terminalPath: app.isPackaged ? join(process.resourcesPath,'terminal-helper','TerminalHelper.exe') : join(app.getAppPath(),'terminal-helper','bin','TerminalHelper.exe') }
    function startupPreference() {
      if (app.isPackaged) app.setLoginItemSettings({openAtLogin:settings(c.db).autoStart !== false,path:process.execPath})
    }
    if (c.db.prepare("SELECT id FROM users WHERE role='admin'").get()) startupPreference()
    const ui = join(__dirname, 'ui', 'index.html')
    const win = new BrowserWindow({
      width: 1420,
      height: 920,
      minWidth: 1024,
      minHeight: 730,
      autoHideMenuBar: true,
      titleBarStyle: 'hidden',
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        preload: join(__dirname, 'preload.cjs'),
      },
    })
    let keepAwake: number | undefined
    c.phones = new Phones(c, join(__dirname, 'phone'), () => {
      if (c.user?.role === 'biller' && !win.isDestroyed()) win.webContents.send('incoming')
    },new SharingStore(join(app.getPath('userData'),'sharing.bin')),online=>{
      if(online && keepAwake===undefined) keepAwake=powerSaveBlocker.start('prevent-app-suspension')
      if(!online && keepAwake!==undefined) {
        powerSaveBlocker.stop(keepAwake)
        keepAwake=undefined
      }
    })
    if (c.db.prepare("SELECT id FROM users WHERE role='admin'").get()) c.phones.restore()
    c.openReceipts = openReceipts
    c.printer = printer(win)
    if (!app.isPackaged && process.env.STALL_TEST_DIR && !process.env.STALL_TEST_PDF)
      c.printer = {
        list: async () => ['Test thermal printer'],
        send: async (copy) => {
          if (process.env.STALL_TEST_PRINT_FAILURE === '1' && copy.title === en.auditCopy)
            throw Error('Test printer offline')
        },
      }
    c.seeding = !app.isPackaged && process.argv.includes('--seed')
    c.choose = async (folder) => {
      const result = await dialog.showOpenDialog(
        win,
        folder
          ? { properties: ['openDirectory', 'createDirectory'] }
          : {
              properties: ['openFile'],
              filters: [{ name: 'Sweet Stall', extensions: ['sqlite'] }],
            },
      )
      return result.filePaths[0]
    }
    let warned = false
    function maintain() {
      try {
        daily(c.db)
        warned = false
      } catch {
        if (!warned) {
          warned = true
          dialog.showErrorBox(en.brand, en.backupFailed)
        }
      }
    }
    maintain()
    const backupTimer = setInterval(maintain, 60000)
    const timer = setInterval(() => {
      if (expire(c)) win.webContents.send('locked')
    }, 1000)

    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', (event) => event.preventDefault())
    ipcMain.handle('register', async (event, method, input) => {
      if (
        !event.senderFrame ||
        event.sender !== win.webContents ||
        event.senderFrame !== win.webContents.mainFrame ||
        event.senderFrame.url !== pathToFileURL(ui).href
      )
        return { error: en.denied }
      try {
        if (expire(c)) win.webContents.send('locked')
        const value = await dispatch(c, method, input)
        if (method === 'saveSettings' || method === 'setup') { maintain(); startupPreference() }
        return { value }
      } catch (err) {
        const message = err instanceof Error ? err.message : en.failed
        return { error: message.includes('UNIQUE') ? en.duplicateName : message }
      }
    })
    win.webContents.on('will-prevent-unload', (event) => {
      if (
        dialog.showMessageBoxSync(win, {
          message: en.discard,
          buttons: [en.cancel, en.logout],
          cancelId: 0,
        }) === 1
      )
        event.preventDefault()
    })
    win.on('closed', () => {
      clearInterval(timer)
      clearInterval(backupTimer)
      c.phones?.shutdown()
      c.db.close()
    })
    app.on('second-instance', () => win.focus())
    await win.loadFile(ui)
  })
app.on('window-all-closed', () => app.quit())
