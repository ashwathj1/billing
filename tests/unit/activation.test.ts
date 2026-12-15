import { generateKeyPairSync, sign } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import {
  openSync,
  closeSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { expect, it } from 'vitest'
import { activationRequired, authorized, requestFor } from '../../src/main/services/activation'

const identity = '1ac15c27-0905-4c0e-88bd-d839c2dff64b|07d174de-6463-4c30-b885-5ec4ad91be96'
const folder = 'D:\\Register\\Sweet Stall Billing'
const pair = generateKeyPairSync('ed25519')
const key = pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64')
const request = requestFor(key, identity, folder)
const signature = sign(null, Buffer.from(request), pair.privateKey).toString('base64')

it('approves only the signed PC and local folder, even if all files are copied', () => {
  expect(authorized(request, signature, key)).toBe(true)
  expect(requestFor(key, identity.toUpperCase(), folder.toLowerCase())).toBe(request)
  expect(request).not.toContain('Register')
  for (const id of identity.split('|')) expect(request).not.toContain(id)
  for (const other of [
    requestFor(key, identity, folder + ' copy'),
    requestFor(key, identity.replace('1ac1', '2ac1'), folder),
    requestFor(key, identity.replace('07d1', '23d1'), folder),
  ]) {
    expect(authorized(other, signature, key)).toBe(false)
  }
})
it('rejects malformed, forged and edited licenses', () => {
  const forged = sign(
    null,
    Buffer.from(request),
    generateKeyPairSync('ed25519').privateKey,
  ).toString('base64')
  for (const text of [
    '',
    forged,
    'a'.repeat(500),
    signature + 'junk',
    signature.slice(0, -4) + 'xy==',
  ]) {
    expect(authorized(request, text, key)).toBe(false)
  }
  expect(authorized(request + ' ', signature, key)).toBe(false)
})
it('refuses missing or placeholder identifiers and network paths', () => {
  for (const value of [
    '',
    identity.split('|')[0],
    identity.replace(/[a-f0-9]/g, '0'),
    identity.replace(/[a-f0-9]/g, 'f'),
  ])
    expect(() => requestFor(key, value, folder)).toThrow()
  expect(() => requestFor(key, identity, '\\\\host\\share')).toThrow()
  expect(() => requestFor('', identity, folder)).toThrow()
})
it('round-trips an offline request through the publisher CLI without touching the database', () => {
  const root = mkdtempSync(join(tmpdir(), 'stall-activation-'))
  const issuer = resolve('scripts/issuer.mjs')
  const cli = (arg: string) => {
    const file = join(root, 'output.txt')
    const output = openSync(file, 'w')
    try {
      execFileSync(process.execPath, [issuer, arg], {
        env: { ...process.env, HOME: root, USERPROFILE: root },
        stdio: ['ignore', output, 'ignore'],
      })
    } finally {
      closeSync(output)
    }
    return readFileSync(file, 'utf8').trim()
  }
  try {
    const pub = cli('key').split(/\r?\n/).at(-1)!
    expect(pub.length).toBe(60)
    expect(cli('key')).toBe(pub)
    const first = requestFor(pub, identity, folder)
    expect(activationRequired(root, first, pub)).toBe(true)
    const input = join(root, 'activation-request.txt')
    expect(readFileSync(input, 'utf8').trim()).toBe(first)
    cli(input)
    expect(activationRequired(root, first, pub)).toBe(false)
    expect(activationRequired(root, requestFor(pub, identity, folder + ' copy'), pub)).toBe(true)
    expect(() => cli(input)).toThrow()
    writeFileSync(input, request)
    expect(() => cli(input)).toThrow()
    expect(existsSync(join(root, 'register.sqlite'))).toBe(false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
