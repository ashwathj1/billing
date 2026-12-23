import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, existsSync } from 'node:fs'
import { copyFile, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { getMakeNsisPath } from 'app-builder-lib/out/toolsets/windows.js'

if (process.platform !== 'win32') throw Error('Build the Windows release on Windows x64.')
const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const dist = resolve('dist')
const app = join(dist, 'win-unpacked')
const result = join(dist, 'SweetStallBilling-Portable-' + version + '.zip')
const installedCompiler =
  [process.env['ProgramFiles(x86)'], process.env.ProgramFiles]
    .filter(Boolean)
    .map((root) => join(root, 'NSIS', 'makensis.exe'))
    .find(existsSync)
const compiler = installedCompiler ? { path: installedCompiler } : await getMakeNsisPath()

async function sha256(path) {
  const hash = createHash('sha256')
  for await (const block of createReadStream(path)) hash.update(block)
  return hash.digest('hex')
}

function archive(folder, file, level) {
  const command = `
 $ErrorActionPreference = 'Stop'
 Add-Type -AssemblyName System.IO.Compression
 Add-Type -AssemblyName System.IO.Compression.FileSystem
 [IO.Compression.ZipFile]::CreateFromDirectory($env:STALL_INPUT,$env:STALL_OUTPUT,[IO.Compression.CompressionLevel]::${level},$false)
 `
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], {
    stdio: 'inherit',
    env: { ...process.env, STALL_INPUT: folder, STALL_OUTPUT: file },
  })
}

if (
  !existsSync(join(app, 'Sweet Stall Billing.exe')) ||
  !existsSync(join(app, 'resources', 'app.asar'))
)
  throw Error('Missing packaged Windows application.')
for (const file of ['Data', 'SweetStall.lic', 'activation-request.txt', 'issuer.pem']) {
  if (existsSync(join(app, file))) throw Error('Use a clean build directory. Found ' + file)
}
await mkdir(dist, { recursive: true })
const staging = await mkdtemp(join(dist, 'setup-'))
try {
  const payload = join(staging, 'Register.zip')
  const setup = join(staging, 'Setup.exe')
  archive(app, payload, 'Optimal')
  const digest = await sha256(payload)
  execFileSync(
    compiler.path,
    ['/V3', '/DOUTPUT=' + setup, '/DPAYLOAD_SHA256=' + digest, resolve('packaging/setup.nsi')],
    { stdio: 'inherit', env: { ...process.env, ...compiler.env } },
  )
  await copyFile('packaging/Read me.txt', join(staging, 'Read me.txt'))
  await rm(result, { force: true })
  archive(staging, result, 'NoCompression')
  await copyFile(payload, resolve('Register.zip'))
  await copyFile(setup, resolve('Setup.exe'))
  console.log('Portable release ready at ' + result)
} finally {
  await rm(staging, { recursive: true, force: true })
}
