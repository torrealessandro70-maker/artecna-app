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
const moduli=['agenda','rapportini','sopralluoghi','quaderno','preventivi']
const {aiuti,passi,areaAmbito,sezioni,percorsoMenu}=modulo('percorsi',
  Object.fromEntries(moduli.map(nome=>['./'+nome,modulo(nome)])))
const cartelle=['components','components/agenda','components/quaderno','schedule','field-workspace','quotes']
const ui=cartelle.flatMap(d=>fs.readdirSync('app/'+d).filter(f=>f.endsWith('.tsx')).map(f=>leggi(d+'/'+f))).join(' ')
const riferimenti=[...ui.matchAll(/(?:data-guida=|guida:)(?:"([a-z0-9-]+)"|'([a-z0-9-]+)'|\{([^}]+)\})/g)]
  .flatMap(m=>m[1]??m[2]??Array.from(m[3].matchAll(/'((?:ag|at|ra|so|qu|pr)-[a-z0-9-]+)'/g),key=>key[1]))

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
test('G3 identifica ogni scheda, anche nel passaggio tra Quaderno, sopralluogo e preventivo',()=>{
  const chiavi=[...ui.matchAll(/data-guida-scope=(?:"([a-z0-9-]+)"|\{([^}]+)\})/g)]
    .map(m=>m[1]??m[2].match(/'((?:so|qu|pr)-[a-z0-9-]+)'/)[1])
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
test('La guida non invia richieste, non simula clic reali e non legge dati del gestionale',()=>{
  for(const f of fs.readdirSync('app/guida').filter(f=>/\.tsx?$/.test(f))){
    const codice=leggi('guida/'+f)
    assert.doesNotMatch(codice,/\b(fetch|supabase|localStorage|sessionStorage|indexedDB|XMLHttpRequest|FormData)\b|\.(click|requestSubmit|submit)\s*\(/,f)
    assert.doesNotMatch(codice,/from ['"]\.\.\//,f)
  }
})
