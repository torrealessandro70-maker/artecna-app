/* eslint-disable @typescript-eslint/no-require-imports -- Client isolato senza rete. */
const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const {randomUUID}=require('node:crypto')
const utente=randomUUID(), richiedente=randomUUID(), chiave='a:'+richiedente
const al='2026-12-30T22:32:00Z',mese='2026-12'
const impresa={chiave,persona:null,nome:'Impresa',account:[{id:richiedente,email:'azienda@example.invalid'}],
  file:0,dati:1,traffico:2e9,dal:al,limiteSpazio:null,limiteTraffico:2e9,versione:1,modalita:'blocco',
  extra:1e9,limiteEffettivo:3e9}
const pacchetto={id:randomUUID(),byte:1e9,centesimi:1129,attivo:true,versione:2}
const ordine={id:randomUUID(),chiave,richiedente,pacchetto:pacchetto.id,creato:al,stato:'attesa',concluso:null,mese:null,
  byte:pacchetto.byte,centesimi:pacchetto.centesimi}
const quadro={al,mese,nonAttribuiti:0,imprese:[impresa],pacchetti:[pacchetto],ordini:[ordine]}

function carica(file,dipendenze={}){
  const api={}
  const risultato=ts.transpileModule(readFileSync(join(__dirname,file+'.ts'),'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  })
  runInNewContext(risultato.outputText,{exports:api,require:id=>dipendenze[id],crypto:{randomUUID}})
  return api
}
function banco(){
  const dati=structuredClone(quadro)
  const richieste=[]
  const api=carica('clientConsumi',{
    '../../../lib/abbonamenti':carica('../../../lib/abbonamenti'),
    '../../../lib/quoteTraffico':carica('../../../lib/quoteTraffico'),
    './clientLicenze':{async richiediLicenza(db,p,id){
      assert.equal(id,utente)
      richieste.push({...p})
      return {ok:true,quadro:dati}
    }},
  })
  return {api,richieste,dati}
}
test('Pacchetti · conversione in centesimi senza arrotondare importi o accettare prezzi ambigui',()=>{
  const {leggiCentesimi}=banco().api
  assert.equal(leggiCentesimi('0,01'),1)
  assert.equal(leggiCentesimi(' 11,29 '),1129)
  assert.equal(leggiCentesimi('10.5'),1050)
  assert.equal(leggiCentesimi('1000000'),100_000_000)
  for(const s of ['0','-1','1,234','1.000,00','12,3.2','1000000,01','1e2','','NaN','0.005'])
    assert.throws(()=>leggiCentesimi(s))
})
test('Titolare · controllo dei limiti effettivi e degli ordini prima di mostrare le azioni',async()=>{
  for(const cambia of [
    q=>q.imprese[0].modalita='sempre', q=>q.imprese[0].extra=-1, q=>q.imprese[0].limiteEffettivo=2e9,
    q=>q.pacchetti[0].centesimi=0, q=>q.pacchetti[0].byte=0.1, q=>q.ordini[0].stato='accreditato',
    q=>q.ordini[0].concluso=al, q=>q.ordini[0].richiedente=null, q=>q.ordini[0].id='',
  ]){
    const {api,dati}=banco()
    assert.deepEqual(await api.leggiConsumi({},utente),quadro)
    cambia(dati)
    await assert.rejects(api.leggiConsumi({},utente),/incompleti/)
  }
})
test('Titolare · cambio modalità conserva la base mensile e la versione, non somma due volte gli extra',async()=>{
  const {api,richieste}=banco()
  for(const m of ['blocco','parziale','avviso']){
    await api.salvaLimiti({},utente,chiave,null,impresa.limiteTraffico,impresa.versione,m)
    assert.deepEqual(richieste.at(-1),{azione:'limitiConsumi',chiave,spazio:null,traffico:2e9,versione:1,modalita:m})
  }
})
test('Titolare · variazioni catalogo e accredito usano gli identificativi corretti',async()=>{
  const {api,richieste}=banco()
  await api.creaPacchetto({},utente,pacchetto.byte,pacchetto.centesimi)
  assert.match(richieste[0].id,/^[a-f0-9-]{36}$/)
  assert.deepEqual(richieste[0],{azione:'creaPacchetto',id:richieste[0].id,byte:1e9,centesimi:1129})
  await api.statoPacchetto({},utente,pacchetto)
  assert.deepEqual(richieste[1],{azione:'statoPacchetto',id:pacchetto.id,versione:2,attivo:false})
  for(const stato of ['annullato','accreditato']){
    await api.esitoOrdine({},utente,ordine,stato)
    assert.deepEqual(richieste.at(-1),{azione:'esitoOrdine',id:ordine.id,chiave,stato})
  }
})
const listino=['base','professional','premium'].map(codice=>({codice,attivo:true,mensile:3700,annuale:null,
  versione:4,spazio:null,traffico:2e9,moduli:['rapportini','agenda']}))
const abbonamento={codice:'base',versione:2,periodicita:'mensile',centesimi:3200,spazio:null,traffico:2e9,
  dal:'2026-12-29',scadenza:'2027-01-29',scaduto:false,moduli:['agenda']}
test('Abbonamenti · listino completo e contratto distinto, quote coerenti e scadenza valida',async()=>{
  for(const modifica of [
    q=>q.piani.pop(),q=>q.piani[2].codice='base',q=>q.piani[0].mensile=null,
    q=>q.imprese[0].abbonamento.moduli=['creaPOS'],q=>q.imprese[0].abbonamento.scaduto=0,
    q=>q.imprese[0].abbonamento.scadenza='2027-02-29',q=>q.imprese[0].abbonamento.scadenza='2026-12-29',
    q=>q.imprese[0].abbonamento.traffico=1e9,q=>q.imprese[0].abbonamento.spazio=0,
  ]){
    const {dati,api}=banco()
    dati.piani=structuredClone(listino)
    dati.imprese[0].abbonamento=structuredClone(abbonamento)
    assert.deepEqual((await api.leggiConsumi({},utente)).imprese[0].abbonamento,abbonamento)
    modifica(dati)
    await assert.rejects(api.leggiConsumi({},utente),/incompleti/)
  }
})
test('Abbonamenti · assegna e rimuove indicando le versioni lette, senza inviare dati dell’impresa',async()=>{
  const {api,richieste}=banco()
  await api.salvaPiano({},utente,listino[0])
  assert.deepEqual(richieste.at(-1),{azione:'salvaPiano',...listino[0]})
  await api.assegnaPiano({},utente,impresa,listino[1],'mensile','avviso',false)
  assert.deepEqual(richieste.at(-1),{azione:'assegnaPiano',chiave,versione:1,codice:'professional',
    versionePiano:4,periodicita:'mensile',modalita:'avviso',rinnovo:false})
  await api.rimuoviPiano({},utente,impresa)
  assert.deepEqual(richieste.at(-1),{azione:'rimuoviPiano',chiave,versione:1})
})
