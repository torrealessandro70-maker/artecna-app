import type { SupabaseClient } from '@supabase/supabase-js'
import { identificativo, pianoValido, type PianoManutenzione } from './manutenzioni'

type Client = Pick<SupabaseClient,'from'|'auth'|'rpc'>
export type ObiettiviIntervento = { costoTitolare:number|null; utile:number|null }
type Impostazioni = ObiettiviIntervento & { revisione:number }
type Riga = {chiave:string;valore:string}

const chiaveCosti = (utente:string) => 'interventi.costi.v1.'+utente
const prefisso = (utente:string) => 'manutenzione.v1.'+utente+'.'
const errore = 'Dati non disponibili. Ricarica e controlla la connessione.'
const conflitto = 'Salvataggio non confermato. La scheda potrebbe essere cambiata su un altro dispositivo. Ricarica prima di riprovare.'

// Lo storico aziendale è riservato al titolare. L’accesso è sempre verificato
// lato server (RLS). Evita anche di usare una scheda rimasta aperta al cambio utente.
async function verifica(db:Client,utente:string) {
  if (!identificativo(utente)) throw Error(errore)
  const {data,error} = await db.auth.getSession()
  if (error || data.session?.user.id!==utente) throw Error('Sessione cambiata. Riapri il registro.')
  const permesso=await db.rpc('accesso_aziendale_artecna')
  if (permesso.error || permesso.data!==true) throw Error('Accesso aziendale non disponibile. Ricarica il registro.')
}

function leggi<T extends {revisione:number}>(r:Riga, valido:(v:T)=>boolean):T {
  try {
    const v:T=JSON.parse(r.valore)
    if (valido(v) && v.revisione>0 && r.valore.startsWith('{"revisione":'+v.revisione+',')) return v
  } catch { /* Non sostituire un record illeggibile con dati vuoti. */ }
  throw Error('Verifica del registro non riuscita. Ricarica i dati.')
}

async function scrivi<T extends {revisione:number}>(db:Client,utente:string,chiave:string,voce:T) {
  const {revisione,...campi}=voce
  const nuova={revisione:revisione+1,...campi}
  if (!Number.isSafeInteger(nuova.revisione)) throw Error(errore)
  await verifica(db,utente)
  // Una chiave univoca per scheda. Sul testo JSON il prefisso include la virgola
  // per distinguere 1 da 10. Solo il numero di revisione entra nel filtro HTTP.
  const valore=JSON.stringify(nuova)
  const tabella=db.from('impostazioni_app')
  const query=revisione===0 ? tabella.insert({chiave,valore}) :
    tabella.update({valore}).eq('chiave',chiave).like('valore','{"revisione":'+revisione+',%')
  const {data,error}=await query.select('chiave,valore').single()
  if (error || data?.chiave!==chiave || data.valore!==valore) throw Error(conflitto)
  return nuova
}

function importo(n:number|null,max:number) {
  return n===null || (typeof n==='number' && n>=0 && n<=max && Number(n.toFixed(2))===n)
}

function valida(v:Impostazioni) {
  return !!v && Number.isSafeInteger(v.revisione) && v.revisione>=0 &&
    importo(v.costoTitolare,999999999.99) && importo(v.utile,1000)
}

export async function leggiObiettivi(db:Client,utente:string):Promise<Impostazioni> {
  await verifica(db,utente)
  const chiave=chiaveCosti(utente)
  const {data,error}=await db.from('impostazioni_app').select('chiave,valore').eq('chiave',chiave).maybeSingle()
  if (error || (data && data.chiave!==chiave)) throw Error(errore)
  return data ? leggi(data,valida) : {revisione:0,costoTitolare:null,utile:null}
}

export async function salvaObiettivi(db:Client,utente:string,v:Impostazioni):Promise<Impostazioni> {
  if (!valida(v)) throw Error('Controlla il costo orario e la percentuale.')
  return scrivi(db,utente,chiaveCosti(utente),v)
}

export async function leggiPiani(db:Client,utente:string) {
  await verifica(db,utente)
  const chiavi=prefisso(utente)
  const piani=new Map<string,PianoManutenzione>()
  let totale:number|undefined
  do {
    const {data,error,count}=await db.from('impostazioni_app').select('chiave,valore',{count:'exact'})
      .like('chiave',chiavi+'%').order('chiave').range(piani.size,piani.size+199)
    if (error || !data || count===null || (totale!==undefined && count!==totale) ||
      (!data.length && piani.size<count)) throw Error(errore)
    totale=count
    for (const r of data) {
      const p=leggi(r,pianoValido)
      if (r.chiave!==chiavi+p.id || piani.has(p.id)) throw Error(errore)
      piani.set(p.id,p)
    }
  } while (piani.size<totale)
  return [...piani.values()]
}

export async function salvaPiano(db:Client,utente:string,p:PianoManutenzione):Promise<PianoManutenzione> {
  if (!pianoValido(p)) throw Error('Controlla i dati, l’email e la scadenza. La scadenza deve seguire l’ultima esecuzione.')
  return scrivi(db,utente,prefisso(utente)+p.id,p)
}
