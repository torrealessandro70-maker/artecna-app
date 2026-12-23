/* eslint-disable @typescript-eslint/no-require-imports -- Test locali con Node */
const {test}=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript'), fs=require('node:fs')
require.extensions['.ts']=(m,p)=>m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,p)
const {statoFattura,filtraIncassi}=require('../app/engines/contabilita-ditta/filtriIncassi.ts')
const f={numero:'01',cliente:'Alfa',totale:100,storico_dichiarato:0,quote:[]}
const conQuota=(importo,revocata=false)=>({...f,quote:[{importo,revocata}]})
test('saldate per storico, dichiarazione o quote',()=>{
 for(const r of [{...f,storico_dichiarato:100},{...f,dichiarazione:{stato:'interamente_incassata',documentata:false}},{...conQuota(100),storico_dichiarato:null}])
  assert.equal(statoFattura(r),'Incassate')
})
test('non somma quote e dichiarazioni sovrapposte, ignora revoche',()=>{
 for(const r of [f,conQuota(100,true),{...conQuota(60),storico_dichiarato:60},conQuota(99.99)])
  assert.equal(statoFattura(r),'Da incassare')
})
test('importi incerti, note di credito e da verificare solo in Tutte',()=>{
 const righe=[{...f,totale:null},{...f,totale:-100},{...f,totale:0},{...f,storico_dichiarato:null},{...f,dichiarazione:{stato:'da_verificare',documentata:false}}]
 const g=filtraIncassi(righe,'')
 assert.deepEqual(g.Tutte,righe)
 assert.deepEqual(g.verifica,righe)
 assert.equal(g.Incassate.length+g['Da incassare'].length,0)
})
test('ricerca prima dei filtri, senza perdere le pagine successive',()=>{
 const lista=Array.from({length:13},(_,i)=>({...f,numero:String(i)}))
 const g=filtraIncassi([...lista,{...f,cliente:'Beta'},conQuota(100)],' ALFA ')
 assert.deepEqual(g['Da incassare'],lista)
 assert.equal(g.Tutte.length,14)
 assert.equal(g.Incassate.length,1)
 assert.equal(filtraIncassi(lista,'12').Tutte.length,1)
})
