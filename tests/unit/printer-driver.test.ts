import { it, expect, vi, beforeEach } from 'vitest'
import type { BrowserWindow } from 'electron'
import { shop } from '../../src/shared/model'
const mocked = vi.hoisted(() => ({
  printers: vi.fn(),
  print: vi.fn(),
  destroy: vi.fn(),
  size: vi.fn(),
}))
vi.mock('electron', () => ({
  BrowserWindow: class {
    webContents = {
      executeJavaScript: vi.fn().mockResolvedValue(240),
      print: mocked.print,
    }
    loadFile = vi.fn().mockResolvedValue(undefined)
    setContentSize = mocked.size
    destroy = mocked.destroy
  },
}))
import { printer } from '../../src/main/printer'
const s = shop.parse({
  name: 'Test',
  address: 'Road',
  phone: '123',
  printer: 'Thermal',
})
const copy = {
  title: 'Test',
  html: '<p>Receipt</p>',
  rows: [],
  raw: Buffer.from('test'),
}
const driver = () =>
  printer({
    webContents: { getPrintersAsync: mocked.printers },
  } as unknown as BrowserWindow)
beforeEach(() => {
  vi.clearAllMocks()
  mocked.printers.mockResolvedValue([{ name: 'Thermal' }])
})
it('uses the exact printer, one copy, no margins and correct thermal paper width', async () => {
  mocked.print.mockImplementation((options, callback) => callback(true))
  for (const width of [58, 80] as const) {
    await driver().send(copy, { ...s, width })
    expect(mocked.print).toHaveBeenLastCalledWith(
      expect.objectContaining({
        deviceName: 'Thermal',
        silent: true,
        copies: 1,
        margins: { marginType: 'none' },
        pageSize: { width: width * 1000, height: 73500 },
      }),
      expect.any(Function),
    )
  }
  expect(mocked.destroy).toHaveBeenCalledTimes(2)
})
it('reports missing, virtual and failed printers instead of silently succeeding', async () => {
  await expect(driver().send(copy, { ...s, printer: 'Missing' })).rejects.toThrow(
    'Printer not found',
  )
  mocked.printers.mockResolvedValue([{ name: 'Microsoft XPS Document Writer' }])
  await expect(driver().send(copy, { ...s, printer: 'Microsoft XPS Document Writer' })).rejects.toThrow(
    'physical receipt printer',
  )
  expect(mocked.print).not.toHaveBeenCalled()
  mocked.printers.mockResolvedValue([{ name: 'Thermal' }])
  mocked.print.mockImplementation((options, callback) => callback(false, 'Printer offline'))
  await expect(driver().send(copy, s)).rejects.toThrow('Printer offline')
  expect(mocked.destroy).toHaveBeenCalledOnce()
})
