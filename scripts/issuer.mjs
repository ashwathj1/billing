// This file belongs on the publisher's computer. Only the public key goes into the app.
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const keyPath = join(homedir(), '.sweet-stall-issuer', 'issuer.pem')
function ownerKey(create) {
  if (!existsSync(keyPath)) {
    if (!create) throw Error('Restore the original issuer.pem on the publisher PC.')
    mkdirSync(dirname(keyPath), { recursive: true, mode: 0o700 })
    const { privateKey } = generateKeyPairSync('ed25519')
    writeFileSync(keyPath, privateKey.export({ type: 'pkcs8', format: 'pem' }), {
      flag: 'wx',
      mode: 0o600,
    })
    console.log('Back up the private signing key securely. Never distribute ' + keyPath)
  }
  const key = createPrivateKey(readFileSync(keyPath))
  if (key.asymmetricKeyType !== 'ed25519') throw Error('Expected an Ed25519 issuer key.')
  return key
}
function publicValue(key) {
  return createPublicKey(key).export({ format: 'der', type: 'spki' }).toString('base64')
}
export function buildKey() {
  const value = process.env.STALL_LICENSE_PUBLIC_KEY?.trim()
  if (value) {
    const key = createPublicKey({ key: Buffer.from(value, 'base64'), type: 'spki', format: 'der' })
    if (
      key.asymmetricKeyType !== 'ed25519' ||
      key.export({ type: 'spki', format: 'der' }).toString('base64') !== value
    )
      throw Error('Invalid public key.')
    return value
  }
  if (process.env.CI)
    throw Error('Set the STALL_LICENSE_PUBLIC_KEY repository variable using npm run license:key.')
  return publicValue(ownerKey(true))
}
function issue(input) {
  if (!input) throw Error('Usage: npm run license -- "path/to/activation-request.txt"')
  const request = readFileSync(input, 'utf8').trim()
  const key = ownerKey(false)
  const [version, issuer, digest, ...extra] = request.split(':')
  if (
    version !== 'sweet-stall-v1' ||
    issuer !== publicValue(key) ||
    !/^[a-f0-9]{64}$/.test(digest ?? '') ||
    extra.length
  )
    throw Error('Invalid activation request or different publisher key.')
  const license = sign(null, Buffer.from(request), key).toString('base64')
  const output = join(dirname(resolve(input)), 'SweetStall.lic')
  if (existsSync(output) && readFileSync(output, 'utf8').trim() === license) {
    console.log('Existing license matches this request.')
    return
  }
  writeFileSync(output, license + '\n', { flag: 'wx' })
  console.log('Return only this file to the register: ' + output)
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv[2] === 'key') console.log(publicValue(ownerKey(true)))
  else issue(process.argv[2])
}
