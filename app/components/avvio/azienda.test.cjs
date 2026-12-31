/* eslint-disable @typescript-eslint/no-require-imports -- Test locali con node:test. */
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const {webcrypto}=require('node:crypto')
const ts=require('typescript')
function carica(file, dipendenze={}){
  const api={}
  const out=ts.transpileModule(readFileSync(join(__dirname,file+'.ts'),'utf8'),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}
  })
  runInNewContext(out.outputText,{exports:api,require:n=>dipendenze[n],JSON,crypto:webcrypto,TextEncoder,TextDecoder,atob,btoa})
  return api
}
const online=carica('online')
const tipi=carica('../../modello/tipi')
const {nuova,conta,registri,profiloVuoto,valida}=carica('azienda',{'./online':online,'../../modello/tipi':tipi})
const {cifra,decifra}=carica('archivio')
const vuota=()=>nuova({...profiloVuoto,nome:'Azienda di prova'})

test('Un’azienda nasce con registri vuoti indipendenti e compatibili con le letture online',()=>{
  const a=vuota(),b=vuota()
  assert.deepEqual([...registri].sort(),Object.keys(online.campiOnline).sort())
  assert.equal(conta(a),0)
  a.dati.cantieri.push({id:'c1',nome:'Prova'})
  assert.equal(conta(b),0)
  assert.equal(conta(a),1)
})

test('Trasferimento cifrato di un cantiere, relativo SAL e Agenda senza perdita dei collegamenti',async()=>{
  const a=vuota(),chiave='Solo test trasferimento'
  a.dati.cantieri.push({id:'c1',nome:'Cantiere',preventivo:1275.24})
  a.dati.sal_lavorazioni.push({id:'s1',cantiere_id:'c1',percentuale:42})
  a.dati.agenda_attivita.push({id:'a',titolo:'Misura',checklist:[{testo:'Porte',completata:true}]})
  const b=valida(await decifra(await cifra(a,chiave),chiave))
  assert.equal(conta(b),3)
  assert.equal(JSON.stringify(a),JSON.stringify(b))
})

test('Il modello facoltativo resta nel backup della sola impresa che lo ha impostato',async()=>{
  const a=vuota(),b=vuota(),chiave='Solo test del modello'
  a.modello={...tipi.vuoto,usaLogo:false,nome:'Intestazione di prova',sottotitolo:'Restauri'}
  const copia=valida(await decifra(await cifra(valida(a),chiave),chiave))
  assert.equal(copia.modello.nome,'Intestazione di prova')
  assert.equal(copia.profilo.nome,a.profilo.nome)
  assert.equal(valida(b).modello,undefined)
  delete copia.modello
  assert.equal(valida(copia).modello,undefined)
})

test('Il ripristino rifiuta modelli malformati e campi estranei senza alterare i registri',()=>{
  const a=vuota()
  const m={...tipi.vuoto,usaLogo:false,nome:'Prova'}
  for(const modello of [null,{}, {...m,pin:'1234'}, {...m,usaLogo:true,png:'data:image/svg+xml;base64,abc'}]){
    assert.throws(()=>valida({...a,modello}),/Modello aziendale/)
  }
  assert.throws(()=>valida({...a,modello:m,extra:'estraneo'}))
  assert.equal(conta(a),0)
})

for(const [motivo,modifica] of [
  ['versione sconosciuta',a=>a.formato='ARTECNA-AZIENDA-2'],
  ['registro mancante',a=>delete a.dati.cantieri],
  ['registro esterno',a=>a.dati.elimina=[]],
  ['riga priva di dati',a=>a.dati.operai=[{id:'uno'}]],
  ['data di esportazione errata',a=>a.salvata='invalida'],
  ['PIN del portale',a=>a.dati.operai.push({id:'o1',pin:'1234'})],
  ['logo attivo',a=>a.profilo.logo='data:image/svg+xml;base64,abc'],
  ['identificativo duplicato',a=>a.dati.cantieri=[{id:'1',nome:'A'},{id:1,nome:'B'}]],
  ['oggetto al posto del nome',a=>a.dati.cantieri.push({id:'1',nome:{nome:'A'}})],
  ['proprietà vietata',a=>a.dati.agenda_attivita.push({id:'a',checklist:[{constructor:'test'}]})],
]){
  test('Il ripristino rifiuta '+motivo,()=>{
    const a=vuota()
    modifica(a)
    assert.throws(()=>valida(a))
  })
}
test('I manifest sono coerenti e ogni icona ha le dimensioni dichiarate',()=>{
  const root=join(__dirname,'../../..')
  const manifest=JSON.parse(readFileSync(join(root,'app/manifest.webmanifest'),'utf8'))
  assert.deepEqual(manifest, JSON.parse(readFileSync(join(root,'public/manifest.json'),'utf8')))
  assert.equal(manifest.display,'standalone')
  assert.equal(manifest.start_url,'/?avvio=app')
  assert(manifest.icons.some(i=>i.purpose==='maskable'))
  for(const icona of manifest.icons){
    const dati=readFileSync(join(root,'public',icona.src))
    assert.equal(dati.readUInt32BE(0),0x89504e47)
    assert.equal(dati.readUInt32BE(16)+'x'+dati.readUInt32BE(20),icona.sizes)
  }
})
