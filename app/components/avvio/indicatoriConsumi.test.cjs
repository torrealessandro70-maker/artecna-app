/* eslint-disable @typescript-eslint/no-require-imports -- Prove isolate con node:test. */
const test=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const api={}
const risultato=ts.transpileModule(readFileSync(join(__dirname,'indicatoriConsumi.ts'),'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
})
runInNewContext(risultato.outputText,{exports:api})
const {leggiMB,campoMB,quantita,livello}=api

test('Limiti in MB decimali · input italiano, campi facoltativi e precisione al byte',()=>{
  assert.equal(leggiMB('   '),null)
  assert.equal(leggiMB('0,001'),1000)
  assert.equal(leggiMB('1.234567'),1234567)
  assert.equal(leggiMB(' 1250,15 '),1250150000)
  assert.equal(campoMB(1250150000),'1250,15')
  for(const n of [null,1,123,1000,1234567,1000000000,1e15])assert.equal(leggiMB(campoMB(n)),n)
  for(const v of ['-2','0','0,0000001','1,0,0','2.000,50','5e3','1 000','NaN','Infinity','1000000000,000001','9007199255'])assert.throws(()=>leggiMB(v))
})

test('Consumi · confronto sulle quantità originali, prima degli arrotondamenti',()=>{
  assert.equal(quantita(0),'0 B')
  assert.equal(quantita(1500000),'1,5 MB')
  assert.equal(quantita(1000000000),'1 GB')
  assert.equal(livello(null,10),0)
  assert.equal(livello(1000,null),0)
  for(const [uso,stato] of [[0,0],[799999,0],[800000,1],[949999,1],[950000,2],[999999,2],[1000000,3],[2000000,3]])
    assert.equal(livello(uso,1_000_000),stato)
})
