import { useState } from 'react'
import { call, useLoad, Form, Field, Modal } from './ui'

export function Suppliers() {
  const [rows,reload]=useLoad(()=>call('suppliers'))
  const [edit,setEdit]=useState<{id?:number;name:string;active:number}>()
  return <section className="card stack"><h2>Suppliers / servers</h2>
    <button onClick={()=>setEdit({name:'',active:1})}>Add supplier</button>
    {rows?.map(row=><button key={row.id} onClick={()=>setEdit(row)}>{row.name} · {row.active?'Active':'Inactive'}</button>)}
    {edit && <Modal title="Supplier login" close={()=>setEdit(undefined)}><Form save={async v=>{
      await call('saveSupplier',{id:edit.id,name:v.name,pin:v.pin||undefined,active:!!v.active});setEdit(undefined);reload()
    }}><Field name="name" label="Name" defaultValue={edit.name}/><Field name="pin" label="New PIN (4–6 digits)" type="password"/><label><input name="active" type="checkbox" defaultChecked={!!edit.active}/>Active</label><button className="primary">Save</button></Form></Modal>}
  </section>
}
