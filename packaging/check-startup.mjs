import { strict as assert } from 'node:assert'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { _electron as electron } from 'playwright'

// check.ps1 passes the freshly extracted, disposable register folder.
const folder = process.argv[2]
const database = join(folder, 'Data', 'register.sqlite')
assert.ok(!existsSync(database), 'Expected a fresh register')
const app = await electron.launch({ executablePath: join(folder, 'Sweet Stall Billing.exe') })
try {
  const page = await app.firstWindow({ timeout: 30000 })
  await page.getByText('Set up your shop', { exact: true }).waitFor()
  assert.ok(existsSync(database), 'Expected the portable register database')
  assert.ok(!existsSync(join(folder, 'activation-request.txt')), 'Unexpected activation request')
} finally {
  await app.close()
}
