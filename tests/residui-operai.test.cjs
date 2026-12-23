/* eslint-disable @typescript-eslint/no-require-imports -- Test locali con Node */
const {test}=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript'), fs=require('node:fs')
require.extensions['.ts']=(m,p)=>m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,p)
const {stimaResidui}=require('../app/engines/economia/residuiOperaio.ts')
const lavoro=(cantiere,costo,data='2026-11-02')=>({cantiere,costo,data,ore:costo/17})
const giorni=[lavoro('A',1364.25,'2026-10-10'),lavoro('B',2152.2),lavoro('C',102,'2026-12-10')]
test('esclude il saldato e conserva la quota scoperta e le ore equivalenti',()=>{
 const r=stimaResidui(giorni,3618.45-1909.95)
 assert.deepEqual(r.map(x=>[x.nome,x.centesimi]),[['B',160650],['C',10200]])
 assert.equal(r[0].ore.toFixed(2),'94.50')
})
test('saldato e credito',()=>{ for(const v of [0,-5]) assert.deepEqual(stimaResidui(giorni,v),[]) })
test('stessa data in proporzione e indipendenza dall’ordine',()=>{
 const f=[lavoro('A',100),lavoro('B',300)]
 assert.deepEqual(stimaResidui(f,100).map(x=>x.centesimi),[7500,2500])
 assert.deepEqual(stimaResidui(f,100.01),stimaResidui([...f].reverse(),100.01))
})
test('stesso cantiere su più giorni',()=>{
 const r=stimaResidui([lavoro('A',100),lavoro('A',60,'2026-11-03')],90)
 assert.equal(r.length,1);assert.equal(r[0].centesimi,9000)
})
test('cantiere non indicato',()=>assert.equal(stimaResidui([lavoro('',25)],10)[0].nome,'Cantiere non indicato'))
test('date o valori non verificabili',()=>{
 for(const r of [lavoro('A',20,''),lavoro('A',NaN),lavoro('A',-5)]) assert.equal(stimaResidui([r],10),null)
 assert.equal(stimaResidui([],5),null)
})
test('arrotondamento giornaliero e quadratura su 1000 residui',()=>{
 const f=Array.from({length:40},(_,i)=>lavoro(String(i%4),17*(i+1)/60,'2026-11-'+String(i%12+1).padStart(2,'0')))
 for(let i=1;i<=1000;i++){
   const r=stimaResidui(f,i/100)
   assert.ok(r.every(x=>x.centesimi>0));assert.equal(r.reduce((a,x)=>a+x.centesimi,0),i)
 }
})
