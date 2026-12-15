import { expect, it } from 'vitest'
import { open } from '../../src/main/db'
import { Context, dispatch, routes } from '../../src/main/ipc'
import { options } from './helpers'
it('forces setup once, rotates recovery keys and protects admin operations', () => {
  const c: Context = { db: open(':memory:') }
  expect(routes.start(c, undefined).setup).toBe(true)
  expect(() => dispatch(c, 'settings')).toThrow()
  expect(() => routes.login(c, { secret: 'anything' })).toThrow()
  const key = routes.setup(c, options)
  expect(() => routes.setup(c, options)).toThrow()
  const next = routes.recover(c, { key, password: 'replacement' })
  expect(next).not.toBe(key)
  expect(() => routes.recover(c, { key, password: 'replacement' })).toThrow()
  expect(routes.login(c, { secret: 'replacement' }).role).toBe('admin')
  expect(dispatch(c, 'settings')).toMatchObject(options.shop)
  c.user = { id: 2, name: 'Sample', role: 'biller' }
  expect(() => dispatch(c, 'settings')).toThrow('Access denied')
  expect(() => dispatch(c, 'login', { secret: 'replacement' })).toThrow('Access denied')
  expect(() => dispatch(c, 'constructor')).toThrow('Access denied')
})
