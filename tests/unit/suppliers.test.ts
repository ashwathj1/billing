import { expect,it,vi } from 'vitest'
import { admin } from './helpers'
import { routes } from '../../src/main/ipc'
import { SupplierSessions } from '../../src/main/services/suppliers'

it('authenticates individual suppliers and expires sessions daily',()=>{
  const c=admin(), sessions=new SupplierSessions()
  vi.useFakeTimers()
  try {
    vi.setSystemTime(new Date('2027-01-01T12:00:00+05:30'))
    routes.saveSupplier(c,{name:'Server',pin:'0123',active:true})
    const id=routes.suppliers(c,undefined)[0].id
    const token=sessions.login(c.db,{id,pin:'0123'})
    expect(sessions.get(c.db,'Bearer '+token)?.name).toBe('Server')
    vi.setSystemTime(new Date('2027-01-02T00:00:00+05:30'))
    expect(sessions.get(c.db,'Bearer '+token)).toBeUndefined()
    for(let n=0;n<5;n++) expect(()=>sessions.login(c.db,{id,pin:'9999'})).toThrow()
    expect(()=>sessions.login(c.db,{id,pin:'0123'})).toThrow()
    routes.saveSupplier(c,{id,name:'Server',pin:'0123',active:false})
    expect(()=>sessions.login(c.db,{id,pin:'0123'})).toThrow()
  } finally {vi.useRealTimers();c.db.close()}
})
