// node --test tests/incassi-home.test.mjs (Node 24)
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'

const load = async (path, vars={}) => {
  let js = stripTypeScriptTypes(readFileSync(new URL('../app/'+path+'.ts',import.meta.url),'utf8'))
  for (const [name,url] of Object.entries(vars)) js=js.replaceAll("'"+name+"'","'"+url+"'")
  return 'data:text/javascript;base64,'+Buffer.from(js).toString('base64')
}
const base='engines/contabilita-ditta/'
const riepilogo=await load(base+'riepilogo')
const {calcolaIncassi}=await import(await load(base+'incassiFatturazione',{'./riepilogo':riepilogo}))
const {incassiPeriodo,flussiDatati}=await import(await load('home/incassiHome'))
const id=n=>'11111111-2222-3333-4444-'+String(n).padStart(12,'0')
const periodo={da:'2026-01-01',a:'2026-12-31'}
const movimento={id:id(1),cantiere_id:id(2),acconto_id:id(3),cantiere:'Prova',importo:'5000.00',netto_acconto:'4545.45',data:'2026-12-21',metodo:'Bonifico',fonte:'test',descrizione:null,nota:null,imputazione:'test',identita_valida:true,assenza_collegamenti_verificata:true,fiscale:{stato:'test'},quote:[]}
const quota={id:id(4),fattura_id:id(5),numero:'17',cliente:'Cliente test',importo:'5000',valida:true,revocata:false}
const collegato={...movimento,assenza_collegamenti_verificata:false,quote:[quota]}
const calc=(...movimenti)=>calcolaIncassi({versione:1,completa:true,autore:id(6),...periodo,fotografia:'2026-12-21T11:00:00Z',ambito:'test',storici_da_riconciliare:1,movimenti})
const vista=dati=>incassiPeriodo({...periodo,dati,errore:'',storici:1},periodo)
test('acconto prima e dopo fatturazione',()=>{
 const a=vista(calc(movimento)),b=vista(calc(collegato))
 assert.deepEqual([a.totale,b.totale,a.senzaFattura,b.fatturato,b.senzaFattura],[500000,500000,500000,500000,0])
})
test('categorie miste senza doppio conteggio',()=>{
 const d=vista(calc(collegato,{...movimento,id:id(7),acconto_id:null,netto_acconto:null,importo:'25.09'}))
 assert.deepEqual([d.totale,d.fatturato,d.senzaFattura],[502509,500000,2509])
})
test('quota parziale mantiene il resto da riconciliare',()=>{
 const d=vista(calc({...collegato,quote:[{...quota,importo:'1200'}]}))
 assert.deepEqual([d.totale,d.fatturato,d.senzaFattura,d.riconciliare],[500000,120000,0,380000])
})
test('revoca senza verifica non classifica come senza fattura',()=>assert.equal(vista(calc({...collegato,quote:[{...quota,revocata:true}]})).riconciliare,500000))
test('duplicato movimento',()=>assert.throws(()=>calc(movimento,movimento)))
test('duplicato quota',()=>assert.throws(()=>calc({...collegato,quote:[quota,quota]})))
test('periodo errato',()=>assert.equal(incassiPeriodo({...periodo,dati:calc(movimento),errore:''},{...periodo,a:'2026-10-31'}),null))
test('lettura mancante non equivale a zero',()=>{assert.equal(incassiPeriodo(null,periodo),null);assert.equal(vista(calc()).totale,0)})
test('lettura fallita',()=>assert.equal(incassiPeriodo({...periodo,dati:calc(movimento),errore:'timeout'},periodo),null))
test('quadratura incoerente',()=>assert.equal(vista({...calc(movimento),totale:12}),null))
test('uscite e differenza parziale',()=>assert.deepEqual(flussiDatati(500000,130000,50000),{uscite:180000,differenza:320000}))
test('uscite incomplete',()=>assert.deepEqual(flussiDatati(100,null,0),{uscite:null,differenza:null}))
test('precisione superata',()=>assert.equal(flussiDatati(100,Number.MAX_SAFE_INTEGER,1).uscite,null))
