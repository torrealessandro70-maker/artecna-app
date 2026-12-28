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
const {aiuti,passi}=modulo('percorsi',{'./agenda':modulo('agenda'),'./rapportini':modulo('rapportini')})
const cartelle=['components','components/agenda','schedule']
const ui=cartelle.flatMap(d=>fs.readdirSync('app/'+d).filter(f=>f.endsWith('.tsx')).map(f=>leggi(d+'/'+f))).join(' ')
const riferimenti=[...ui.matchAll(/(?:data-guida=|guida:)(?:"([a-z0-9-]+)"|'([a-z0-9-]+)'|\{([^}]+)\})/g)]
  .flatMap(m=>m[1]??m[2]??Array.from(m[3].matchAll(/'((?:ag|at|ra)-[a-z0-9-]+)'/g),key=>key[1]))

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
test('La guida non invia richieste, non simula clic reali e non legge dati del gestionale',()=>{
  for(const f of fs.readdirSync('app/guida').filter(f=>/\.tsx?$/.test(f))){
    const codice=leggi('guida/'+f)
    assert.doesNotMatch(codice,/\b(fetch|supabase|localStorage|sessionStorage|indexedDB|XMLHttpRequest|FormData)\b|\.(click|requestSubmit|submit)\s*\(/,f)
    assert.doesNotMatch(codice,/from ['"]\.\.\//,f)
  }
})
