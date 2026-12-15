import { createHash, createPublicKey, verify } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, win32 } from 'node:path'
import { en } from '../../shared/en'

export function windowsIdentity() {
  const program = join(
    process.env.SystemRoot ?? 'C:\\Windows',
    'System32',
    'WindowsPowerShell',
    'v1.0',
    'powershell.exe',
  )
  const script = `
 $ErrorActionPreference='Stop'
 $id = (Get-ItemProperty -LiteralPath 'HKLM:\\SOFTWARE\\Microsoft\\Cryptography').MachineGuid
 $hardware = (Get-CimInstance -ClassName Win32_ComputerSystemProduct).UUID
 Write-Output "$id|$hardware"
 `
  return execFileSync(program, ['-NoProfile', '-NonInteractive', '-Command', script], {
    windowsHide: true,
    encoding: 'utf8',
    timeout: 15000,
  }).trim()
}

export function requestFor(publicKey: string, identity: string, folder: string) {
  const ids = identity.toLowerCase().split('|')
  const guid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
  if (
    ids.length !== 2 ||
    ids.some((s) => !guid.test(s) || /^[0-]+$|^[f-]+$/.test(s)) ||
    !/^([a-z]):\\/i.test(folder)
  )
    throw Error(en.identityFailed)
  const key = createPublicKey({
    key: Buffer.from(publicKey, 'base64'),
    format: 'der',
    type: 'spki',
  })
  if (key.asymmetricKeyType !== 'ed25519') throw Error(en.identityFailed)
  const hash = createHash('sha256')
    .update(JSON.stringify([...ids, win32.normalize(folder).toLowerCase()]))
    .digest('hex')
  return 'sweet-stall-v1:' + publicKey + ':' + hash
}

export function authorized(request: string, license: string, publicKey: string) {
  const signature = license.trim()
  if (!/^[A-Za-z0-9+/]{86}==$/.test(signature)) return false
  const bytes = Buffer.from(signature, 'base64')
  return (
    bytes.toString('base64') === signature &&
    verify(
      null,
      Buffer.from(request),
      { key: Buffer.from(publicKey, 'base64'), format: 'der', type: 'spki' },
      bytes,
    )
  )
}

// Check before opening SQLite or registering any IPC handlers.
export function activationRequired(folder: string, request: string, publicKey: string) {
  const license = join(folder, 'SweetStall.lic')
  if (existsSync(license) && authorized(request, readFileSync(license, 'utf8'), publicKey))
    return false
  writeFileSync(join(folder, 'activation-request.txt'), request + '\n')
  return true
}
