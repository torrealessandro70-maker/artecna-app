/* eslint-disable @typescript-eslint/no-require-imports -- Contratto offline della guida. */
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
const vm=require('node:vm')
const leggi=p=>fs.readFileSync('app/'+p,'utf8')
function modulo(nome,importati={}){
  const exports={}
  vm.runInNewContext(ts.transpileModule(leggi('guida/'+nome+'.ts'),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
  }}).outputText,{exports,require:key=>importati[key]})
  return exports
}
const moduli=['agenda','rapportini','sopralluoghi','quaderno','preventivi','cantieri','varianti','sal']
const {aiuti,passi,areaAmbito,sezioni,percorsoMenu}=modulo('percorsi',
  Object.fromEntries(moduli.map(nome=>['./'+nome,modulo(nome)])))
const cartelle=['components','components/agenda','components/quaderno','schedule','field-workspace','quotes','cantieri']
const ui=leggi('page.tsx')+' '+cartelle.flatMap(d=>fs.readdirSync('app/'+d).filter(f=>f.endsWith('.tsx')).map(f=>leggi(d+'/'+f))).join(' ')
const riferimenti=[...ui.matchAll(/(?:data-guida=|guida:)(?:"([a-z0-9-]+)"|'([a-z0-9-]+)'|\{([^}]+)\})/g)]
  .flatMap(m=>m[1]??m[2]??Array.from(m[3].matchAll(/'((?:ag|at|ra|so|qu|pr|ca|va|sa)-[a-z0-9-]+)'/g),key=>key[1]))

test('Ogni comando della guida ha una spiegazione e ogni testo ha un comando',()=>{
  assert.deepEqual([...new Set(riferimenti)].sort(),Object.keys(aiuti).sort())
  for(const [titolo,descrizione] of Object.values(aiuti)){
    assert.ok(titolo.trim() && descrizione.length>15)
  }
})
test('I percorsi coprono le tre sezioni e le quattro finestre',()=>{
  for(const area of ['agenda','attivita','rapportini','ag-form','at-form','ra-scelta','ra-editor']){
    assert.ok(ui.includes('data-guida-scope="'+area+'"'))
    assert.ok(passi[area].length>=3)
    for(const k of passi[area])assert.ok(aiuti[k],k)
  }
  assert.ok(passi.agenda.includes('ag-apri'))
  assert.ok(passi['at-form'].includes('at-rapportino'))
  assert.ok(passi['ra-editor'].includes('ra-pausa'))
})
test('La guida identifica tutte le schede e i passaggi tra moduli',()=>{
  const chiavi=[...ui.matchAll(/data-guida-scope=(?:"([a-z0-9-]+)"|\{([^}]+)\})/g)]
    .flatMap(m=>m[1]??Array.from(m[2].matchAll(/'([a-z0-9-]+)'/g),key=>key[1]))
  assert.deepEqual([...new Set(chiavi)].sort(),Object.keys(passi).sort())
  for(const scope of chiavi){
    assert.ok(areaAmbito({dataset:{guidaScope:scope}}) in sezioni,scope)
    assert.ok(passi[scope].length>0,scope)
    for(const k of passi[scope])assert.ok(aiuti[k],k)
  }
  for(const [scope,area] of Object.entries({'qu-editor':'quaderno','so-form':'sopralluoghi','pr-manuale':'preventivi','pr-registro':'preventivi'}))
    assert.equal(areaAmbito({dataset:{guidaScope:scope}}),area)
  assert.equal(percorsoMenu('preventivi'),'Strumenti → Crea preventivo')
  assert.equal(percorsoMenu('quaderno'),'Strumenti → Quaderno')
})
test('Gli esempi G3 coprono inserimento, verifica e salvataggio simulato',()=>{
  const {esempiG3}=modulo('esempiG3')
  for(const [area,fine] of Object.entries({sopralluoghi:'Salva sopralluogo',quaderno:'Salva',preventivi:'Salva revisione'})){
    const esempio=esempiG3[area]
    assert.ok(esempio.length>=4)
    for(const p of esempio){
      assert.ok(p.schermata && p.titolo && p.comando && p.testo)
      if(p.campo)assert.ok(p.risposta)
    }
    assert.equal(esempio.at(-1).comando,fine)
  }
  assert.equal(esempiG3.preventivi.find(p=>p.campo==='prezzo').risposta,'25')
  assert.ok(esempiG3.preventivi.at(-1).dati.some(([,v])=>v.includes('600,00')))
})
test('G4 distingue cantieri, varianti e SAL anche dentro una finestra della scheda',()=>{
  for(const [scope,area] of Object.entries({'ca-scheda':'cantieri','ca-fascicolo':'cantieri','va-nuova':'varianti','va-revisione':'varianti','sa-tabella':'sal','sa-preparazione':'sal'})){
    assert.equal(areaAmbito({dataset:{guidaScope:scope}}),area)
    assert.ok(passi[scope]?.length,scope)
  }
  assert.equal(percorsoMenu('cantieri'),'Cantieri → Elenco')
  for (const scheda of ['ca-scheda','ca-fascicolo','sal']) assert.ok(passi[scheda].includes('sa-gestisci-acconti'))
  assert.ok(percorsoMenu('varianti').endsWith('→ Varianti'))
  assert.ok(percorsoMenu('sal').endsWith('→ SAL'))
  assert.ok(aiuti['va-conferma'] && aiuti['pr-salva'])
  assert.notEqual(aiuti['va-conferma'][1],aiuti['pr-salva'][1])
})
test('Gli esempi G4 separano la variante in bozza e calcolano il maturato sulla sola voce importata',()=>{
  const {esempiG4,maturatoEsempio,previsto,avanzamento}=modulo('esempiG4')
  assert.equal(esempiG4.cantieri.at(-1).comando,'Apri scheda')
  assert.equal(esempiG4.varianti.at(-1).comando,'Salva bozza')
  assert.equal(esempiG4.sal.at(-1).risposta,String(avanzamento))
  assert.equal(previsto,600)
  for(const [p,importo] of [[-1,'—'],[0,'0,00 €'],[12.5,'75,00 €'],[50,'300,00 €'],[100,'600,00 €'],[101,'—']])
    assert.equal(maturatoEsempio(p).replace(/\s/g,' '),importo)
  for(const percorso of Object.values(esempiG4)){
    assert.ok(percorso.length>=4)
    for(const p of percorso){
      assert.ok(p.schermata && p.titolo && p.comando && p.testo)
      if(p.campo)assert.ok(p.risposta)
    }
  }
})
test('La guida non invia richieste, non simula clic reali e non legge dati del gestionale',()=>{
  for(const f of fs.readdirSync('app/guida').filter(f=>/\.tsx?$/.test(f))){
    const codice=leggi('guida/'+f)
    assert.doesNotMatch(codice,/\b(fetch|supabase|localStorage|sessionStorage|indexedDB|XMLHttpRequest|FormData)\b|\.(click|requestSubmit|submit)\s*\(/,f)
    assert.doesNotMatch(codice,/from ['"]\.\.\//,f)
  }
})
