/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let readOrder,moveTool
before(async()=>{
  const prior=Object.getOwnPropertyDescriptor(globalThis,'window')
  try{
    globalThis.window={addEventListener(){}}
    ;({readOrder,moveTool}=await import('../../../public/quaderno-3d/v1/editor/toolbar.js'))
  }finally{
    if(prior)Object.defineProperty(globalThis,'window',prior)
    else delete globalThis.window
  }
})
const defaults=['tool:select','tool:wall','tool:line']
const available=new Set([...defaults,'action:offset','action:catalog'])
test('Barra · conserva le scelte valide in ordine, esclude duplicati e comandi sconosciuti',()=>{
  const values=['action:offset','tool:select','<b>test</b>','action:offset',{},'action:catalog']
  assert.deepEqual(readOrder(JSON.stringify(values),available,defaults),['action:offset','tool:select','action:catalog'])
  assert.deepEqual(readOrder('[]',available,defaults),[])
  for(const raw of [null,'null','false','["action:palette"]','["__proto__"]','non valido','{}']){
    const result=readOrder(raw,available,defaults)
    assert.deepEqual(result,defaults)
    assert.notEqual(result,defaults)
  }
})
test('Barra · spostamenti ai due estremi, annullamento e destinazioni non valide',()=>{
  const copy=defaults.slice()
  const next=moveTool(copy,'tool:select',2)
  assert.deepEqual(next,['tool:wall','tool:line','tool:select'])
  assert.deepEqual(moveTool(next,'tool:select',0),defaults)
  for(const dest of [-1,1.2,3])assert.deepEqual(moveTool(copy,'tool:wall',dest),defaults)
  assert.deepEqual(moveTool(copy,'action:other',0),defaults)
  assert.deepEqual(copy,defaults)
})
