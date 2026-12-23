import { Phones } from './services/phones'
import { saveRegister } from './export'
import { printer } from './printer'
import { daily } from './services/backup'
import { expire } from './services/session'
import { en } from '../shared/en'
import { app, BrowserWindow, ipcMain, dialog } from 'electron'
import { dirname, join } from 'node:path'
import { mkdirSync, realpathSync } from 'node:fs'
import { activationRequired, requestFor, windowsIdentity } from './services/activation'
import { pathToFileURL } from 'node:url'
import { open } from './db'
import { Context, dispatch } from './ipc'
declare const __ISSUER_PUBLIC_KEY__: string
const protectedBuild = app.isPackaged || !!__ISSUER_PUBLIC_KEY__
const folder = dirname(realpathSync.native(process.execPath))
function activate() {
  try {
    const request = requestFor(__ISSUER_PUBLIC_KEY__, windowsIdentity(), folder)
    while (activationRequired(folder, request, __ISSUER_PUBLIC_KEY__)) {
      const choice = dialog.showMessageBoxSync({
        type: 'info',
        title: en.brand,
        message: en.activate,
        detail: en.activationHelp + '\n\n' + folder,
        buttons: [en.verifyLicense, en.exit],
        cancelId: 1,
      })
      if (choice !== 0) return false
    }
    return true
  } catch {
    dialog.showErrorBox(en.activate, en.activationFailed + '\n' + en.identityFailed)
    return false
  }
}
if (protectedBuild) {
  try {
    const data = join(folder, 'Data')
    mkdirSync(data, { recursive: true })
    app.setPath('userData', data)
  } catch {
    dialog.showErrorBox(en.brand, en.activationFailed)
    app.exit(1)
  }
}
if (!protectedBuild && process.env.STALL_TEST_DIR)
  app.setPath('userData', process.env.STALL_TEST_DIR)
if (!app.requestSingleInstanceLock()) app.quit()
else
  app.whenReady().then(async () => {
    if (protectedBuild && !activate()) {
      app.quit()
      return
    }
    const file = join(app.getPath('userData'), 'register.sqlite')
    const c: Context = { db: open(file), saveRegister }
    const ui = join(__dirname, 'ui', 'index.html')
    const win = new BrowserWindow({
      width: 1420,
      height: 920,
      minWidth: 1024,
      minHeight: 730,
      autoHideMenuBar: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        preload: join(__dirname, 'preload.cjs'),
      },
    })
    c.phones = new Phones(c, join(__dirname, 'phone'), () => {
      if (c.user?.role === 'biller' && !win.isDestroyed()) win.webContents.send('incoming')
    })
    c.printer = printer(win)
    if (!protectedBuild && process.env.STALL_TEST_DIR)
      c.printer = {
        list: async () => ['Test thermal printer'],
        send: async (copy) => {
          if (process.env.STALL_TEST_PRINT_FAILURE === '1' && copy.title === en.kitchen)
            throw Error('Test printer offline')
        },
      }
    c.seeding = !protectedBuild && process.argv.includes('--seed')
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
        if (method === 'saveSettings') maintain()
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
      c.phones?.stop()
      c.db.close()
    })
    app.on('second-instance', () => win.focus())
    await win.loadFile(ui)
  })
app.on('window-all-closed', () => app.quit())
