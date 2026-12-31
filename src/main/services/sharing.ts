import { safeStorage } from 'electron'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { z } from 'zod'

const key = z.string().regex(/^[a-f0-9]{64}$/)
const schema = z.object({
  day: z.string().default(''),
  host: z.string().ip({version:'v4'}),
  network: z.string().min(1),
  waiter: key,
  kitchen: key,
})
export type Connection = z.infer<typeof schema>

// Keep session credentials on this Windows account, outside the portable register backup.
export class SharingStore {
  constructor(private file:string) {}
  read() {
    if (!existsSync(this.file)) return
    return schema.parse(JSON.parse(safeStorage.decryptString(readFileSync(this.file))))
  }
  save(value:Connection) {
    if (!safeStorage.isEncryptionAvailable()) throw Error('Windows credential storage is unavailable.')
    writeFileSync(this.file, safeStorage.encryptString(JSON.stringify(schema.parse(value))), {mode:0o600})
  }
  clear() { rmSync(this.file,{force:true}) }
}

export async function networkId(host:string) {
  if (host === '127.0.0.1') return 'loopback'
  const script = [
    "$ErrorActionPreference='Stop'",
    '$ip = Get-NetIPAddress -AddressFamily IPv4 -IPAddress $env:REGISTER_IP | Select-Object -First 1',
    '$profile = Get-NetConnectionProfile -InterfaceIndex $ip.InterfaceIndex | Select-Object -First 1',
    'if (!$profile.Name) { exit 1 }',
    '[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($profile.Name))'
  ].join('\n')
  const result = await promisify(execFile)('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{
    windowsHide:true,timeout:10000,env:{...process.env,REGISTER_IP:host}
  })
  return result.stdout.trim()
}
