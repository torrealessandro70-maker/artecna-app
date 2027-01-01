import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
import {buildSync} from 'esbuild'
import {createClient} from '@supabase/supabase-js'

const js=buildSync({stdin:{resolveDir:fileURLToPath(new URL('../app/engines/interventi/',import.meta.url)),
  contents:"export * from './manutenzioni'; export * from './archivio'"},
  write:false,bundle:true,platform:'node',format:'cjs',packages:'external'})
const modulo={exports:{}}
new Function('module','require',js.outputFiles[0].text)(modulo,createRequire(import.meta.url))
const {leggiObiettivi,salvaObiettivi,leggiPiani,salvaPiano,nuovoPiano,completaPiano}=modulo.exports

// Usa il client reale con trasporto in memoria. Nessuna chiamata a Supabase.
function archivioProva() {
  const utente=randomUUID(), archivio=new Map(), chiamate=[]
  const risposta=(v,status=200,headers={})=>new Response(JSON.stringify(v),{status,headers})
  const client=createClient('https://prova.invalid','esempio',{auth:{persistSession:false,autoRefreshToken:false},
    global:{fetch:async(url,op)=>{
      const {pathname,searchParams:q}=new URL(url)
      chiamate.push(decodeURIComponent(String(url)))
      if (pathname!=='/rest/v1/impostazioni_app') return risposta(null,400)
      const metodo=op.method
      const filtro=q.get('chiave')||''
      if (metodo==='GET') {
        const righe=[...archivio.values()].filter(r=>filtro==='eq.'+r.chiave ||
          (filtro.startsWith('like.') && r.chiave.startsWith(filtro.slice(5,-1))))
        const offset=Number(q.get('offset'))||0
        return risposta(righe.slice(offset,offset+2),200,{'content-range':'*/'+righe.length})
      }
      const corpo=JSON.parse(op.body)
      const chiave=metodo==='POST'?corpo.chiave:filtro.slice(3)
      if (metodo==='POST' && archivio.has(chiave)) return risposta({code:'23505'},409)
      if (metodo==='PATCH') {
        const dove=q.get('valore')
        if (!dove?.startsWith('like.') || !dove.endsWith('%') ||
          !archivio.get(chiave)?.valore.startsWith(dove.slice(5,-1))) return risposta({},406)
      }
      const r={chiave,valore:corpo.valore}
      archivio.set(chiave,r)
      return risposta(r)
    }}})
  const db={auth:{getSession:async()=>({data:{session:{user:{id:utente}}}})},
    rpc:async nome=>({data:nome==='accesso_aziendale_artecna'}),from:client.from.bind(client)}
  return {utente,db,archivio,chiamate}
}
const esempio=()=>({...nuovoPiano(),cliente:'Cliente esempio',email:'prova@example.org',
  telefono:'3200000000',lavoro:'Manutenzione caldaia',prossima:'2024-02-29'})

test('Costo e utile vuoti fino al salvataggio, modificabili e separati dal registro',async()=>{
  const {db,utente,archivio}=archivioProva()
  const vuoto=await leggiObiettivi(db,utente)
  assert.deepEqual(vuoto,{costoTitolare:null,utile:null,revisione:0})
  assert.equal(archivio.size,0)
  const v=await salvaObiettivi(db,utente,{...vuoto,costoTitolare:22.55,utile:15})
  await assert.rejects(salvaObiettivi(db,utente,{...v,utile:1000.01}))
  await assert.rejects(salvaObiettivi(db,utente,{...v,costoTitolare:-1}))
  await assert.rejects(salvaObiettivi(db,utente,{...v,utile:1.101}))
  const aggiornata=await salvaObiettivi(db,utente,{...v,costoTitolare:0,utile:null})
  await assert.rejects(salvaObiettivi(db,utente,{...v,utile:50}),/Ricarica/)
  assert.deepEqual(await leggiObiettivi(db,utente),aggiornata)
  assert.deepEqual(await leggiPiani(db,utente),[])
  assert.equal(archivio.size,1)
})

test('Manutenzioni su più pagine, aggiornamento per singola scheda e nessun dato cliente negli URL',async()=>{
  const {db,utente,archivio,chiamate}=archivioProva()
  const piano=esempio()
  const inserita=await salvaPiano(db,utente,piano)
  await assert.rejects(salvaPiano(db,utente,piano),/Ricarica/)
  for(let i=0;i<4;i++) await salvaPiano(db,utente,esempio())
  const telefono=await leggiPiani(db,utente)
  assert.equal(telefono.length,5)
  const stesso=telefono.find(p=>p.id===piano.id)
  assert.deepEqual(stesso,inserita)
  const avvisato=await salvaPiano(db,utente,{...inserita,avvisata:inserita.prossima})
  await assert.rejects(salvaPiano(db,utente,{...stesso,attiva:false}),/Ricarica/)
  const eseguita=await salvaPiano(db,utente,completaPiano(avvisato,'2024-02-29'))
  assert.equal(eseguita.prossima,'2025-02-28')
  assert.equal(eseguita.avvisata,'')
  assert.equal(archivio.size,5)
  assert.deepEqual((await leggiPiani(db,utente)).find(p=>p.id===piano.id),eseguita)
  assert.doesNotMatch(chiamate.join(' '),/caldaia|3200000000|example.org|Cliente/i)
})

test('La revisione 1 non sovrascrive la 10 e i dati corrotti non diventano una lista vuota',async()=>{
  const {db,utente,archivio}=archivioProva()
  const prima=await salvaPiano(db,utente,esempio())
  let corrente=prima
  for(let i=1;i<10;i++) corrente=await salvaPiano(db,utente,corrente)
  assert.equal(corrente.revisione,10)
  await assert.rejects(salvaPiano(db,utente,prima),/Ricarica/)
  const r=[...archivio.values()][0]
  r.valore='incompleto'
  await assert.rejects(leggiPiani(db,utente))
})

test('Un cambio utente o la mancanza di autorizzazione fermano letture e scritture',async()=>{
  const {db,utente,chiamate}=archivioProva()
  for (const [client,id] of [[db,''],[db,randomUUID()],[{...db,rpc:async()=>({data:false})},utente]]) {
    await assert.rejects(leggiPiani(client,id))
    await assert.rejects(leggiObiettivi(client,id))
    await assert.rejects(salvaPiano(client,id,esempio()))
    await assert.rejects(salvaObiettivi(client,id,{costoTitolare:20,utile:10,revisione:0}))
  }
  assert.equal(chiamate.length,0)
})
