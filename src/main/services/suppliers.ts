import { randomBytes } from 'node:crypto'
import { compareSync } from 'bcryptjs'
import { z } from 'zod'
import { DB, log } from '../db'
import { hash, pin } from './auth'
import { id, name, now, today, User } from '../../shared/model'

export const supplierInput=z.object({id:id.optional(),name,pin:pin.optional(),active:z.boolean()})
export function suppliers(db:DB) {
  return db.prepare('SELECT id,name,active FROM suppliers ORDER BY name').all() as {id:number;name:string;active:number}[]
}
export function saveSupplier(db:DB,user:User,v:z.infer<typeof supplierInput>) {
  db.transaction(()=>{
    if(!v.id && !v.pin) throw Error('PIN required.')
    if(v.id) {
      if(!db.prepare('UPDATE suppliers SET name=?,active=? WHERE id=?').run(v.name,+v.active,v.id).changes) throw Error('Unknown supplier.')
      if(v.pin) db.prepare('UPDATE suppliers SET hash=?,failures=0,locked_until=NULL WHERE id=?').run(hash(v.pin),v.id)
    } else db.prepare('INSERT INTO suppliers(name,hash,active) VALUES(?,?,?)').run(v.name,hash(v.pin!),+v.active)
    log(db,user,'SUPPLIER','supplier',v.id ?? null,undefined,{name:v.name,active:v.active})
  })()
}
export class SupplierSessions {
  private sessions=new Map<string,{id:number;day:string}>()
  login(db:DB,input:unknown) {
    const v=z.object({id,pin}).parse(input)
    const row=db.prepare('SELECT * FROM suppliers WHERE id=? AND active=1').get(v.id) as {id:number;hash:string;failures:number;locked_until:string|null}|undefined
    if(!row || (row.locked_until && row.locked_until>now())) throw Error('Login unavailable.')
    if(!compareSync(v.pin,row.hash)) {
      const failures=row.failures+1
      db.prepare('UPDATE suppliers SET failures=?,locked_until=? WHERE id=?').run(failures>=5?0:failures,failures>=5?now(Date.now()+300000):null,row.id)
      db.prepare("INSERT INTO activity_log(at,user_name,action,entity,entity_id) VALUES(?,'Supplier','LOGIN_FAILED','supplier',?)").run(now(),row.id)
      throw Error('Login failed.')
    }
    db.prepare('UPDATE suppliers SET failures=0,locked_until=NULL WHERE id=?').run(row.id)
    const token=randomBytes(32).toString('hex')
    this.sessions.set(token,{id:row.id,day:today()})
    return token
  }
  get(db:DB,authorization?:string) {
    const session=this.sessions.get((authorization ?? '').replace(/^Bearer /,''))
    if(!session || session.day!==today()) return
    return db.prepare('SELECT id,name FROM suppliers WHERE id=? AND active=1').get(session.id) as {id:number;name:string}|undefined
  }
  clear(){this.sessions.clear()}
}
