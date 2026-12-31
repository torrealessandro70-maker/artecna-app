import type { SupabaseClient } from '@supabase/supabase-js'
import type { SpesaPersonale } from '../fatture/spesePersonali'

const stati = ['da_eseguire','da_fatturare','fatturato','incassato'] as const
export type StatoIntervento = typeof stati[number]
export type RigaDocumento = {
  id:string; tipo:'scontrino'|'fattura'; riferimento:string; impronta:string; riga:number
  descrizione:string; unita:string; quantita:number; costo:number; ricarico:number
}
export type Intervento = {
  id:string; numero:string; revisione:number; cliente:string; indirizzo:string; telefono:string
  giorno:string; descrizione:string; ore:number; costo_ora:number; tariffa:number
  diritto:number; prezzo:number|null; stato:StatoIntervento; fattura:string; note:string
  addetto:string; ruolo:''|'tecnico'|'operaio'; documenti:RigaDocumento[]
}
export type Materiale = {
  id:string; intervento_id:string; fattura_id:string; riga_id:string; descrizione:string
  quantita:number; originale:number; unita:string; costo:number; ricarico:number
  origine:'personale'|'libera'; data:string; annullato:boolean
}
export type Registro = {interventi: Intervento[]; materiali: Materiale[]}
export type TariffaBaseCliente = {tariffa:number|null; revisione:number}
type DirittoBase = {diritto:number|null; revisione_diritto:number}
export type BasiIntervento = TariffaBaseCliente & DirittoBase
export type Sorgente = {
  fattura_id:string; riga_id:string; personale:number; totale:number; originale:number
  descrizione:string; unita:string; origine:Materiale['origine']
}
type Client = Pick<SupabaseClient,'rpc'>
const id = (v:unknown):v is string => typeof v==='string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v)
const valido = (v:number, decimali=2, max=999999999.99) =>
  typeof v==='number' && v>=0 && v<=max && Number(v.toFixed(decimali))===v
const qta = (v:number) => Number.isSafeInteger(Math.round(v*1e6)) && valido(v,6,9e9) && v>0
const campiDocumento = ['id','tipo','riferimento','impronta','riga','descrizione','unita','quantita','costo','ricarico'] as const
export function validaRigaDocumento(d:RigaDocumento) {
  return !!d && id(d.id) && Object.keys(d).length===campiDocumento.length &&
    (d.tipo==='fattura'||d.tipo==='scontrino') && typeof d.impronta==='string' && /^[a-f0-9]{64}$/.test(d.impronta) &&
    Number.isInteger(d.riga) && d.riga>=1 && d.riga<=1000000 &&
    [d.riferimento,d.descrizione,d.unita].every((v,k)=>typeof v==='string' && !!v.trim() && v.length<=[180,350,16][k]) &&
    qta(d.quantita) && d.quantita<=1000000 && valido(d.costo) && valido(d.ricarico,2,1000)
}
function documentiUnici(righe:RigaDocumento[]) {
  return new Set(righe.map(r=>r.id)).size===righe.length &&
    new Set(righe.map(r=>r.impronta+':'+r.riga)).size===righe.length
}
const cent = (n:number) => Math.round(n*100)
const quota = (n:number) => Math.round(n*1e6)
// Arrotondamento commerciale su importi positivi, compresi i mezzi centesimi.
function proporzione(importo:number, parte:number, intero:number) {
  const num=BigInt(importo)*BigInt(parte), den=BigInt(intero)
  return Number((num*BigInt(2)+den)/(den*BigInt(2)))
}
export function nuovoIntervento():Intervento {
  return {id:crypto.randomUUID(),numero:'',revisione:0,cliente:'',indirizzo:'',telefono:'',
    giorno:new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(new Date()),
    descrizione:'',ore:0,costo_ora:0,tariffa:0,diritto:0,prezzo:null,stato:'da_eseguire',fattura:'',note:'',
    addetto:'',ruolo:'',documenti:[]}
}
export const aperto = (i:Intervento) => i.stato==='da_eseguire'||i.stato==='da_fatturare'
export function prezzoMateriale(m:Pick<Materiale,'costo'|'ricarico'>) {
  if(!Number.isFinite(m.costo)||!Number.isFinite(m.ricarico)) return 0
  return proporzione(cent(m.costo),10000+cent(m.ricarico),10000)/100
}
export function valoriIntervento(i:Intervento, materiali:readonly Materiale[]) {
  // Il costo del documento è già il totale di riga, anche per più pezzi.
  const righe=[...i.documenti,...materiali.filter(m=>m.intervento_id===i.id && !m.annullato)]
  const cm=righe.reduce((s,m)=>s+cent(m.costo),0)
  const vm=righe.reduce((s,m)=>s+cent(prezzoMateriale(m)),0)
  const ore=(v:number)=>Number.isFinite(v)&&Number.isFinite(i.ore)?proporzione(cent(i.ore),cent(v),100):0
  const cl=ore(i.costo_ora), vl=ore(i.tariffa)
  const costo=cm+cl, proposto=vm+vl+cent(i.diritto||0), ricavo=i.prezzo==null ? proposto : cent(i.prezzo)
  return {costoMateriali:cm/100,venditaMateriali:vm/100,costoLavoro:cl/100,venditaLavoro:vl/100,
    costo:costo/100,proposto:proposto/100,ricavo:ricavo/100,margine:(ricavo-costo)/100}
}
function scheda(i:Intervento) {
  return !!i && id(i.id) && Number.isSafeInteger(i.revisione) && i.revisione>=0 &&
    typeof i.addetto==='string' && i.addetto.length<=160 &&
    (i.addetto.trim()?i.ruolo==='operaio'||i.ruolo==='tecnico':i.ruolo==='') &&
    Array.isArray(i.documenti) && i.documenti.length<=100 && i.documenti.every(validaRigaDocumento) && documentiUnici(i.documenti) &&
    typeof i.numero==='string' && (!i.revisione||!!i.numero) && stati.includes(i.stato) &&
    [i.cliente,i.indirizzo,i.telefono,i.descrizione,i.note,i.fattura].every((v,k)=>
      typeof v==='string' && v.length<=[160,250,60,1000,2000,100][k]) &&
    !!i.cliente.trim() && !!i.descrizione.trim() && /^\d{4}-\d{2}-\d{2}$/.test(i.giorno) &&
    Number.isFinite(Date.parse(i.giorno)) && new Date(i.giorno).toISOString().slice(0,10)===i.giorno &&
    valido(i.ore,2,9999.99) && [i.costo_ora,i.tariffa,i.diritto].every(n=>valido(n)) &&
    (i.prezzo===null||valido(i.prezzo))
}
function materiale(m:Materiale) {
  return !!m && [m.id,m.intervento_id,m.fattura_id,m.riga_id].every(id) && typeof m.descrizione==='string' &&
    typeof m.unita==='string' && qta(m.quantita) && qta(m.originale) && m.quantita<=m.originale &&
    valido(m.ricarico,2,1000) && valido(m.costo,2,9e12) && ['personale','libera'].includes(m.origine) &&
    typeof m.annullato==='boolean' && Number.isFinite(Date.parse(m.data))
}
export type Impiego = {usata:number; originale:number; costo:number; origine:Materiale['origine']; fattura:string; voci:Materiale[]}
export function perRiga(materiali:readonly Materiale[]) {
  const res=new Map<string,Impiego>()
  for(const m of materiali) {
    if(m.annullato) continue
    const r=res.get(m.riga_id)??{usata:0,originale:m.originale,costo:0,origine:m.origine,fattura:m.fattura_id,voci:[] as Materiale[]}
    r.usata=(quota(r.usata)+quota(m.quantita))/1e6
    r.costo=(cent(r.costo)+cent(m.costo))/100
    if(r.usata>r.originale || m.originale!==r.originale || m.origine!==r.origine || m.fattura_id!==r.fattura)
      throw Error('Quantità degli interventi incoerenti. Ricarica il registro.')
    r.voci.push(m)
    res.set(m.riga_id,r)
  }
  return res
}
export function residuoPersonale(s:SpesaPersonale, uso?:Impiego): SpesaPersonale | undefined {
  if(!uso) return s
  if(uso.origine==='libera'||uso.usata===uso.originale) return undefined
  return {...s,totale:Math.max(0,Number((s.totale-uso.costo).toFixed(6)))}
}
export function anteprima(r:Sorgente, uso:Impiego|undefined, quantita:number, ricarico:number) {
  const usata=uso?.usata??0
  if(!id(r.riga_id)||!id(r.fattura_id)||!Number.isSafeInteger(r.personale)||r.personale<0||
    !qta(r.originale)||!qta(quantita)||!(r.totale>0)||r.totale>9e12||!Number.isSafeInteger(cent(r.totale))||
    !valido(ricarico,2,1000) || (uso && (r.fattura_id!==uso.fattura||uso.originale!==r.originale||uso.origine!==r.origine))) return
  const restano=quota(r.originale)-quota(usata)
  if(restano<quota(quantita))return
  const disponibile=Math.round(Number((r.totale*100).toFixed(6)))-cent(uso?.costo??0)
  if(disponibile<0)return
  const costo=proporzione(disponibile,quota(quantita),restano)
  return {usata,costo:costo/100,prezzo:prezzoMateriale({costo:costo/100,ricarico}),
    residuo:(restano-quota(quantita))/1e6,importoResiduo:(disponibile-costo)/100}
}
const incerto='Esito da verificare. Ricarica il registro prima di riprovare.'
async function invia(db:Client, nome:string, parametri:Record<string,unknown>) {
  const {data,error}=await db.rpc(nome,parametri)
  if(error) {
    if(['40001','55P03','23505'].includes(error.code))throw Error('I dati sono cambiati. Ricarica e verifica prima di riprovare.')
    if(error.code==='42501')throw Error('Interventi riservati al titolare autorizzato.')
    if(/^(P0001|22023|23514)$/.test(error.code))throw Error(error.message)
    throw Error(nome==='leggi_interventi_chiamata'?'Registro interventi non disponibile. Riprova.':incerto)
  }
  return data
}
function preferenzaValida(importo:number|null,revisione:number){
  return Number.isSafeInteger(revisione)&&revisione>=0&&(importo===null||(revisione>0&&valido(importo)))
}
export async function leggiBasiIntervento(db:Client):Promise<BasiIntervento>{
  const v:BasiIntervento=await invia(db,'leggi_basi_interventi',{})
  if(!v||!preferenzaValida(v.tariffa,v.revisione)||!preferenzaValida(v.diritto,v.revisione_diritto))
    throw Error('Tariffa base o diritto di chiamata non verificabile.')
  return v
}
export async function salvaTariffaBase(db:Client,tariffa:number|null,revisione:number):Promise<TariffaBaseCliente>{
  if((tariffa!==null&&!valido(tariffa))||!Number.isSafeInteger(revisione)||revisione<0)throw Error('Controlla la tariffa base.')
  const v:TariffaBaseCliente=await invia(db,'salva_tariffa_interventi',{p_tariffa:tariffa,p_revisione:revisione})
  if(v?.revisione!==revisione+1||v.tariffa!==tariffa)throw Error(incerto)
  return {tariffa,revisione:v.revisione}
}
export async function salvaDirittoBase(db:Client,diritto:number|null,revisione:number):Promise<DirittoBase>{
  if((diritto!==null&&!valido(diritto))||!Number.isSafeInteger(revisione)||revisione<0)throw Error('Controlla il diritto di chiamata.')
  const v:DirittoBase=await invia(db,'salva_diritto_interventi',{p_diritto:diritto,p_revisione:revisione})
  if(v?.revisione_diritto!==revisione+1||v.diritto!==diritto)throw Error(incerto)
  return {diritto,revisione_diritto:v.revisione_diritto}
}
export async function leggiInterventi(db:Client):Promise<Registro>{
  const r:Registro=await invia(db,'leggi_interventi_chiamata',{})
  const problema='Registro interventi non verificabile. Ricarica e riprova.'
  if(!Array.isArray(r?.interventi)||!Array.isArray(r?.materiali))throw Error(problema)
  const ids=new Set(r.interventi.map(i=>i?.id))
  if(ids.size!==r.interventi.length||r.interventi.some(i=>!scheda(i)||!i.revisione)||
    !documentiUnici(r.interventi.flatMap(i=>i.documenti))||r.materiali.some(m=>!materiale(m)||!ids.has(m.intervento_id))||
    new Set(r.materiali.map(m=>m.id)).size!==r.materiali.length)throw Error(problema)
  perRiga(r.materiali)
  return r
}
export async function salvaIntervento(db:Client,i:Intervento):Promise<Intervento> {
  if(!scheda(i))throw Error('Controlla cliente, data, descrizione e importi.')
  const dati={...i,addetto:i.addetto.trim()}
  const risultato:Intervento=await invia(db,'salva_intervento_chiamata',{p_dati:dati})
  if(!scheda(risultato)||risultato.id!==i.id||risultato.revisione!==i.revisione+1||risultato.stato!==i.stato||
      risultato.addetto!==dati.addetto||risultato.ruolo!==i.ruolo||risultato.documenti.length!==i.documenti.length||
      !i.documenti.every((d,n)=>campiDocumento.every(k=>d[k]===risultato.documenti[n][k])))throw Error(incerto)
  return risultato
}
export async function assegnaMateriale(db:Client,i:Intervento,r:Sorgente,uso:Impiego|undefined,quantita:number,ricarico:number,richiesta:string,sostituisci?:string):Promise<Materiale> {
  const p=anteprima(r,uso,quantita,ricarico)
  if(!p||!aperto(i)||!id(richiesta)||!i.revisione)throw Error('Controlla intervento, quantità disponibile e ricarico.')
  const dati={id:richiesta,intervento_id:i.id,revisione:i.revisione,fattura_id:r.fattura_id,riga_id:r.riga_id,
    personale:r.personale,totale:r.totale,originale:r.originale,quantita,usata:p.usata,ricarico,costo:p.costo}
  if(i.documenti.length && sostituisci!=='aggiungi' && !i.documenti.some(d=>d.id===sostituisci))
    throw Error('Scegli se aggiungere il materiale o sostituire una riga del documento.')
  const collega=sostituisci && sostituisci!=='aggiungi'
  if(collega && !i.documenti.some(d=>d.id===sostituisci))throw Error('Riga da sostituire non disponibile.')
  const m:Materiale=collega
    ?await invia(db,'collega_materiale_chiamata',{p_dati:{...dati,sostituisci}})
    :await invia(db,'assegna_materiale_chiamata',{p_dati:dati})
  if(!materiale(m)||m.annullato||m.id!==richiesta||m.intervento_id!==i.id||m.riga_id!==r.riga_id||m.fattura_id!==r.fattura_id||
      m.quantita!==quantita||m.ricarico!==ricarico||m.costo!==p.costo||m.origine!==r.origine)throw Error(incerto)
  return m
}
export async function annullaMateriale(db:Client,m:Materiale,i:Intervento) {
  if(!aperto(i)||m.annullato||m.intervento_id!==i.id)throw Error('Questo trasferimento non si può annullare.')
  const esito:Materiale=await invia(db,'annulla_materiale_chiamata',{p_id:m.id,p_revisione:i.revisione})
  if(!materiale(esito)||!esito.annullato||esito.id!==m.id||esito.intervento_id!==i.id)throw Error(incerto)
  return esito
}
