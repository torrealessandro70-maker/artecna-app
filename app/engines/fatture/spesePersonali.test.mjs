import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'
import { fileURLToPath } from 'node:url'

async function api(modulo) {
  const bundle = buildSync({ entryPoints: [fileURLToPath(new URL(modulo, import.meta.url))],
    bundle: true, write: false, platform: 'node', format: 'esm' })
  return import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
}
const { coerente, ripartizione, totaliPersonali, attiva, leggiPersonali, salvaPersonale } = await api('./spesePersonali.ts')
const { contaAssegnate, contaClassificazione, statoClassificazione } = await api('./statoRigheFattura.ts')
const attesa = { id: crypto.randomUUID(), fattura: crypto.randomUUID(), totale: 23.97, assegnata: 3, categoria: 'materiale_cantiere', revisione: 0 }
const scelta = { tipo:'personale', riferimento:'Esempio', quota:0, iva:0, costo:0, uscita:null, motivo:'Per la casa' }
const riga = { ...scelta, riga_id:attesa.id, fattura_id:attesa.fattura, totale:attesa.totale, descrizione:'Acquisto di prova', data:'2026-12-01T10:00:00Z', revisione:1 }
const promiscua = { ...riga, tipo:'promiscuo', quota:50, iva:30, costo:40 }
test('Separazione al centesimo fra impresa e archivio, pagamento ignoto diverso da zero', () => {
  assert.deepEqual(ripartizione(riga), {impresa:0, personale:2397, sospeso:0})
  assert.deepEqual(ripartizione(promiscua), {impresa:1199, personale:1198, sospeso:0})
  assert.deepEqual(ripartizione({...riga, tipo:'da_verificare'}), {impresa:0, personale:0, sospeso:2397})
  assert.ok(coerente({...riga, uscita:0}) && coerente(riga) && coerente(promiscua))
  assert.equal(attiva({...riga, tipo:'ripristina'}),undefined)
})
test('Percentuali indipendenti e limiti di precisione, nessuna deduzione automatica', () => {
  for (const patch of [{riferimento:' '},{motivo:''},{tipo:'da_verificare'},{iva:1},{costo:1},{uscita:-1},{uscita:0.123},{quota:null}])
    assert.equal(coerente({...riga,...patch}),false)
  for(const patch of [{quota:100},{quota:0},{iva:101},{costo:-1},{quota:1.101},{iva:null}])
    assert.equal(coerente({...promiscua,...patch}),false)
  assert.ok(coerente({...riga, tipo:'da_verificare', iva:null, costo:null}))
})
test('Una sola scrittura per riga con revisione e importi attesi, mai assegnazioni o pagamenti', async () => {
  const chiamate = []
  const esito=await salvaPersonale({rpc:async(nome,p)=>{chiamate.push([nome,p]); return {data:riga}}},attesa,scelta)
  assert.equal(esito.riga_id, attesa.id)
  assert.equal(chiamate.length,1)
  assert.equal(chiamate[0][0],'salva_spesa_personale')
  const dati=chiamate[0][1]
  assert.deepEqual([dati.p_assegnata,dati.p_uscita,dati.p_revisione,dati.p_categoria,dati.p_totale],[3,null,0,'materiale_cantiere',23.97])
})
test('Un conflitto non viene ritentato. Rifiuta conferme su righe diverse e letture duplicate', async () => {
  let n=0
  await assert.rejects(salvaPersonale({rpc:async()=>{n++;return {error:{code:'40001'}}}},attesa,scelta),/Riga cambiata/)
  assert.equal(n,1)
  await assert.rejects(salvaPersonale({rpc:async()=>({data:{...riga, riga_id:crypto.randomUUID()}})},attesa,scelta),/non verificabile/)
  await assert.rejects(leggiPersonali({rpc:async()=>({data:[riga,riga]})}),/incoerente/)
  await assert.rejects(leggiPersonali({rpc:async()=>({data:[riga]})},crypto.randomUUID()),/incoerente/)
})
test('Fattura mista con storico su riga personale, altra assegnata e storno conteggiati una volta', () => {
  const indice=new Map()
  contaClassificazione(indice,'f','spesa_generale','Spese personali','p')
  contaClassificazione(indice,'f','storno_escluso',undefined,'s')
  const f=indice.get('f')
  f.personali=new Set(['p'])
  f.totale=3
  const d=Object.fromEntries(['p','s','a'].map(id=>[id,{fattura_riga_id:id,quantita_assegnata:id==='s'?'0.000000':'1.000000',quantita_residua:'0.000000'}]))
  f.assegnate=contaAssegnate(f,d)
  assert.equal(f.assegnate,1)
  assert.equal(statoClassificazione(f).titolo,'Completata · 3 su 3')
  f.sospese=1
  assert.equal(statoClassificazione(f).completo,false)
  d.s.quantita_assegnata='1.000000'
  assert.equal(contaAssegnate(f,d),null)
})

test('I millesimi di una fattura si sommano prima di arrotondare, senza stimare le uscite',()=>{
  const righe=[1.006,2.006,3.006].map(totale=>({...riga,totale}))
  assert.deepEqual(totaliPersonali(righe),{personale:602,azienda:0,sospeso:0,ignote:3,uscite:0,arrotondamento:-1})
  assert.equal(totaliPersonali([...righe,{...riga,tipo:'ripristina'}]).personale,602)
})
