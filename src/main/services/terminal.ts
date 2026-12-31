import { spawn } from 'node:child_process'
import { DB } from '../db'

export type TerminalResult = {state:'SUCCESS'|'DECLINED'|'UNKNOWN'|'NOT_FOUND';reference?:string}
export type TerminalRequest = {attemptId:string;amountPaise:number;mode:'UPI'|'Card'}
export type TerminalConfig = {terminal:'simulator'|'paytm';merchantId:string;comPort:string;simulatorOutcome:'success'|'decline'|'timeout'|'disconnect'}
export interface PaymentTerminal {
  sale(request:TerminalRequest):Promise<TerminalResult>
  status(request:TerminalRequest):Promise<TerminalResult>
}
export class Simulator implements PaymentTerminal {
  constructor(private db:DB,private outcome:TerminalConfig['simulatorOutcome']) {}
  async sale(request:TerminalRequest):Promise<TerminalResult> {
    if(this.outcome==='disconnect') return {state:'UNKNOWN'}
    this.db.prepare('INSERT OR IGNORE INTO terminal_simulator VALUES(?,?,?)').run(request.attemptId,this.outcome==='decline'?'DECLINED':'SUCCESS',request.amountPaise)
    if(this.outcome==='timeout') return {state:'UNKNOWN'}
    return this.status(request)
  }
  async status(request:TerminalRequest):Promise<TerminalResult> {
    const row=this.db.prepare('SELECT * FROM terminal_simulator WHERE id=?').get(request.attemptId) as {state:TerminalResult['state'];amount_paise:number}|undefined
    if(!row) return {state:this.outcome==='disconnect'?'UNKNOWN':'NOT_FOUND'}
    if(row.amount_paise!==request.amountPaise) throw Error('Terminal amount mismatch.')
    return {state:row.state,reference:'SIM-'+request.attemptId}
  }
}
export class PaytmTerminal implements PaymentTerminal {
  constructor(private executable:string,private config:TerminalConfig) {}
  sale(request:TerminalRequest){return this.call('sale',request)}
  status(request:TerminalRequest){return this.call('status',request)}
  private call(operation:string,request:TerminalRequest):Promise<TerminalResult> {
    return new Promise(resolve=>{
      const child=spawn(this.executable,[],{windowsHide:true,stdio:['pipe','pipe','ignore']})
      let output=''
      const timer=setTimeout(()=>child.kill(),150000)
      child.on('error',()=>{clearTimeout(timer);resolve({state:'UNKNOWN'})})
      child.stdout.on('data',chunk=>{output+=chunk; if(output.length>16384) child.kill()})
      child.on('close',()=>{
        clearTimeout(timer)
        try {
          const value=JSON.parse(output)
          if(value.attemptId!==request.attemptId || !['SUCCESS','DECLINED','UNKNOWN','NOT_FOUND'].includes(value.state)) throw Error()
          resolve({state:value.state,reference:value.reference})
        } catch {resolve({state:'UNKNOWN'})}
      })
      child.stdin.on('error',()=>{})
      child.stdin.end(JSON.stringify({...request,operation,merchantId:this.config.merchantId,comPort:this.config.comPort})+'\n')
    })
  }
}
