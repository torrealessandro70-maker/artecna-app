/* eslint-disable @typescript-eslint/no-require-imports -- Client online e richieste simulate. */
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const ts=require('typescript')
const vm=require('node:vm')
const {randomUUID}=require('node:crypto')
const {createClient}=require('@supabase/supabase-js')
function banco(lab=false){
  const chiamate=[], eventi=[], db={}, filtro={}, misura={}, profilo={}, piani={}
  const ambiente={window:{dispatchEvent:e=>eventi.push(e.type)},Headers,Request,Response,URL,Event,AbortController,AbortSignal,setTimeout,clearTimeout,
    process:{env:lab?{NEXT_PUBLIC_ARTECNA_LAB_MODE:'true'}:{}},
    fetch:async(input,init)=>{
      chiamate.push({path:new URL(input).pathname,metodo:init?.method})
      return new Response('[]',{status:200})
    }}
  const carica=(nome,mod)=>vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname,nome+'.ts'),'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText,{...ambiente,exports:mod,require:p=>{
    if(p.endsWith('abbonamenti'))return piani
    if(p.endsWith('quoteTraffico'))return filtro
    if(p.endsWith('trafficoArtecna'))return misura
    if(p.endsWith('clientLicenze'))return {}
    if(p==='@supabase/supabase-js')return {createClient:(u,k,options)=>createClient(u,k,{...options,accessToken:async()=>'sessione-di-prova-limitata-al-test'})}
    throw Error(p)
  }})
  carica('abbonamenti',piani)
  carica('quoteTraffico',filtro)
  carica('trafficoArtecna',misura)
  carica('../app/components/avvio/clientTraffico',profilo)
  if(!lab)carica('supabaseClient',db)
  return {chiamate,eventi,filtro,profilo,client:db.supabase}
}
test('Parziale · il client ferma le letture pesanti prima del trasferimento e lascia disponibili lavoro e salvataggi',async()=>{
  const {client:db,chiamate,filtro}=banco()
  filtro.applicaQuota('u','parziale')
  for(const risposta of [
    await db.from('prezzi_lavorazioni').select('*'),
    await db.rpc('versione_prezzi_artecna'),
    await db.rpc('quaderno_su_richiesta',{p_azione:'apri'}),
    await db.rpc('quaderno_su_richiesta',{p_azione:'archivio'}),
    await db.storage.from('file').download('a.txt'),
    await db.storage.from('file').createSignedUrl('a.txt',60),
  ])assert.ok(risposta.error)
  assert.equal(chiamate.length,0)
  assert.equal((await db.from('agenda_attivita').select('id')).error,null)
  assert.equal((await db.rpc('quaderno_su_richiesta',{p_azione:'salva',p_documento:{testo:'esempio'}})).error,null)
  assert.equal((await db.rpc('quaderno_su_richiesta',{p_azione:'indice'})).error,null)
  assert.equal(chiamate.length,3)
})
test('Blocco · nessun accesso ai dati online, un precedente utente non può togliere il blocco',async()=>{
  const {client:db,chiamate,filtro,eventi}=banco()
  filtro.applicaQuota('b','blocco')
  filtro.rimuoviQuota('a')
  assert.equal((await db.from('cantieri').select('*')).status,429)
  assert.equal((await db.rpc('quaderno_su_richiesta',{p_azione:'salva'})).status,429)
  assert.ok((await db.storage.from('file').download('b.txt')).error)
  assert.equal(chiamate.length,0)
  assert.ok(eventi.includes('artecna:operazione-limitata'))
  filtro.applicaQuota('b','libero')
  assert.equal((await db.from('cantieri').select()).error,null)
  assert.equal(chiamate.length,1)
  filtro.applicaQuota('b','blocco')
  filtro.rimuoviQuota('b')
  assert.equal((await db.from('cantieri').select()).error,null)
})
test('Il profilo respinge somme incoerenti, utenti diversi e stati impossibili',()=>{
  const {profilo}=banco(true)
  const utente=randomUUID()
  const quota={chiave:'a:'+utente,titolare:false,modalita:'blocco',mese:'2026-12',limiteTraffico:100,traffico:110,extra:10,limiteEffettivo:110,stato:'blocco'}
  assert.equal(profilo.verificaQuota(quota,utente),quota)
  assert.throws(()=>profilo.verificaQuota(quota,randomUUID()))
  for(const valore of [{mese:'2026-14'},{traffico:-1},{limiteEffettivo:100},{stato:'libero'},{titolare:true},{modalita:'altro'}])
    assert.throws(()=>profilo.verificaQuota({...quota,...valore},utente))
  assert.doesNotThrow(()=>profilo.verificaQuota({...quota,stato:'libero',titolare:true},utente))
  assert.doesNotThrow(()=>profilo.verificaQuota({...quota,chiave:'p:'+randomUUID(),stato:'libero',modalita:'avviso'},utente))
})

test('Abbonamenti · il cliente accetta soltanto un piano coerente con la propria quota',()=>{
  const {profilo}=banco(true)
  const utente=randomUUID()
  const quota={chiave:'a:'+utente,titolare:false,modalita:'avviso',mese:'2026-12',limiteTraffico:100,traffico:12,extra:50,limiteEffettivo:150,stato:'libero'}
  const piano={codice:'premium',periodicita:'annuale',centesimi:1,versione:1,spazio:null,traffico:100,moduli:['agenda'],
    dal:'2026-12-30',scadenza:'2027-12-30',scaduto:false}
  const leggi=a=>profilo.verificaQuota({...quota,abbonamento:a},utente)
  assert.equal(leggi(null).abbonamento,null)
  assert.equal(leggi(piano).abbonamento,piano)
  for(const dati of [{moduli:['altro']},{moduli:['agenda','agenda']},{scaduto:1},{traffico:150},{periodicita:'annuo'},
    {codice:'Premium'},{dal:'2026-02-29'},{scadenza:'2025-01-02'},{spazio:'senza limite'}])
    assert.throws(()=>leggi({...piano,...dati}))
})
