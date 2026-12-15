import { contextBridge, ipcRenderer } from 'electron'
import type { Call } from '../main/ipc'
const call: Call = async (method, ...args) => {
  const result = await ipcRenderer.invoke('register', method, args[0])
  if (result.error) throw Error(result.error)
  return result.value
}
contextBridge.exposeInMainWorld('stall', {
  call,
  onLock: (callback: () => void) => {
    ipcRenderer.on('locked', () => callback())
  },
})
