import type {AttivitaAgenda as Item} from './utils'
import {fields,fromRow,toRow,type Row} from './bridge'
import {uniqueIndex} from './absence'
import type {SupabaseClient} from '@supabase/supabase-js'

export type Change={item:Item;remove:boolean}
export class Conflict extends Error {}
export class DuplicateAbsence extends Conflict {}
export async function fetchItems(db:SupabaseClient,user:string){
 const rows:Item[]=[]
 for(;;){
  const {data,error,count}=await db.from('agenda_attivita').select(fields,{count:'exact'})
   .eq('user_id',user).order('id').range(rows.length,rows.length+499)
  if(error||!data)throw Error('Lettura non riuscita')
  rows.push(...(data as unknown as Row[]).map(fromRow))
  if(count===null||rows.length>=count)break
  if(!data.length)throw Error('Lettura incompleta')
 }
 if(new Set(rows.map(a=>a.id)).size!==rows.length)throw Error('Ricaricare')
 return rows
}
export async function send(db:SupabaseClient,user:string,{item,remove}:Change){
 const table=db.from('agenda_attivita')
 const row=toRow(item,user)
 if(remove&&item.revisione===undefined)throw new Conflict()
 const mutation=()=>{
  if(item.revisione===undefined)return table.insert(row)
  const {id,user_id,created_at,...values}=row
  void created_at
  const q=(remove?table.delete():table.update(values)).eq('user_id',user_id).eq('id',id)
  return item.revisione===null?q.is('updated_at',null):q.eq('updated_at',item.revisione)
 }
 const {data,error}=await mutation().select(fields)
 if(!remove&&item.piano?.indisponibile&&error?.code==='23505'&&error.message?.includes(uniqueIndex))throw new DuplicateAbsence()
 if(error?.code==='23505'||(!error&&data?.length!==1))throw new Conflict()
 if(error||!data)throw Error('Scrittura non confermata')
 return fromRow(data[0] as unknown as Row)
}
