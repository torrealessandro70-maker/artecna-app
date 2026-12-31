/* eslint-disable @typescript-eslint/no-require-imports -- Prove eseguite con Node */
const {test}=require('node:test')
const assert=require('node:assert/strict')
require('../engines/preventivo-generation/supporto-tsx.cjs')
const {modelloValido,testataHtml,vuoto}=require('./tipi.ts')
const {intestazione,leggiRegistro,bozza}=require('./registro.ts')
const titolare={account:'uno',chiave:'a:uno',titolare:true}
const altra={account:'due',chiave:'p:tre',titolare:false}
const base={nome:'Ditta Prova',piva:'123'}
const modello={...vuoto,...base,usaLogo:false}
const vuota={versione:0,modello:null,base:null}
const db=risposta=>({rpc:(nome,{p})=>{
  assert.equal(nome,'modello_aziendale_v1')
  return {abortSignal:async()=>({data:risposta(p)})}
}})
test('Solo il titolare nella propria azienda usa il template ARTECNA originale',async()=>{
  assert.equal(intestazione(titolare,vuota).originale,true)
  assert.equal(intestazione(titolare,{...vuota,modello}).originale,false)
  assert.equal(intestazione({...titolare,chiave:'p:tre'},vuota).originale,false)
  assert.equal(intestazione(altra,null).originale,false)
  assert.equal(intestazione(altra,vuota).modello,null)
  assert.deepEqual(await bozza({...vuota,base},false),{...vuoto,...base})
  assert.deepEqual(await bozza(vuota,false),vuoto)
})
test('Il salvataggio vincola versione, account e impresa. Risposta di altro account rifiutata',async()=>{
  const api=db(p=>{
    assert.deepEqual(p,{azione:'salva',modello,versione:0,chiave:altra.chiave,account:altra.account})
    return {chiave:p.chiave,versione:1,modello}
  })
  assert.equal((await leggiRegistro(api,altra,undefined,{modello,versione:0})).modello,modello)
  await assert.rejects(leggiRegistro(db(()=>({...vuota,chiave:altra.chiave})),titolare))
  await assert.rejects(leggiRegistro(db(()=>({errore:'conflitto'})),altra),/altro dispositivo/)
  await assert.rejects(leggiRegistro(db(()=>({errore:'accesso'})),altra),/permessi/)
  assert.equal(await leggiRegistro(db(p=>({chiave:p.chiave,versione:p.nota})),altra,1),undefined)
})
test('Dati caricati in sola forma testuale, nessun link esterno o codice nelle stampe',()=>{
  const m={...modello,nome:'A & B <test>',telefono:'<script>',indirizzo:'"esempio"'}
  assert.equal(modelloValido(m),true)
  for(const x of [{nome:' '},{usaLogo:true},{png:'https://example.invalid'},{nome:'A'.repeat(101)},{colori:4},{versione:0}])
    assert.equal(modelloValido({...m,...x}),false)
  const html=testataHtml({originale:false,modello:m})
  assert.match(html,/A &amp; B &lt;test&gt;/)
  assert.doesNotMatch(html,/<script>|<img|ARTECNA/)
})
