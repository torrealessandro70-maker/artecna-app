/* eslint-disable @typescript-eslint/no-require-imports -- Componenti reali senza rete né dati aziendali. */
const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'), ts = require('typescript'), vm = require('node:vm')
const source = name => fs.readFileSync(__dirname+'/'+name,'utf8')
function carica(file, dipendenze={}) {
  const jsx=(type,props)=>({type,props})
  const mod={exports:{},require:n=>n==='react/jsx-runtime'?{jsx,jsxs:jsx}:dipendenze[n]||{default:{}}}
  const out=ts.transpileModule(source(file+'.tsx'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  vm.runInNewContext(out.outputText,mod)
  return mod.exports
}
test('Sopralluogo · scelta esplicita, pausa e ripresa, nessun accesso al 3D prima della lettura',()=>{
  const {SceltaQuaderno,CambioQuaderno}=carica('SceltaQuaderno')
  const azioni=[]
  const props={apri2D:()=>azioni.push(2),apri3D:()=>azioni.push(3)}
  const pulsanti=pronto=>SceltaQuaderno({...props,pronto}).props.children[1].props.children
  assert.ok(pulsanti(false)[1].props.disabled)
  assert.equal(pulsanti(true)[1].props.disabled,false)
  for(const p of pulsanti(true))p.props.onClick()
  for(const inPausa of [false,true]){
    const b=CambioQuaderno({...props,inPausa,pronto:true}).props.children[1]
    assert.equal(b.props.children.at(-1),inPausa?'Riprendi 3D':'Passa al 3D')
    b.props.onClick()
  }
  assert.deepEqual(azioni,[2,3,3,3])
})
test('Sopralluogo · il passaggio al 2D conserva il modello e segnala le modifiche, fuori dal sopralluogo resta invariato',()=>{
  const src=source('../../../public/quaderno-3d/v1/avvio.js')
  for(const sopralluogo of [true,false]){
    let listener,button
    const dirty=new Set(['model']),calls=[],parent={postMessage:(v,o)=>calls.push([v,o])},origin='https://example.test'
    const context={window:{parent,addEventListener:(k,fn)=>listener=fn},integrato:true,location:{origin},
      avvisa(){},q:()=>({before:b=>button=b}),document:{createElement:()=>({})},dirty,stanzeDaFogli:()=>({stanze:[]})}
    vm.runInNewContext(src.slice(src.indexOf('let ricevuto=false')),context)
    const data={tipo:'quaderno3d:apri',sopralluogo,fogli:sopralluogo?[]:undefined}
    listener({origin,source:{},data});assert.equal(button,undefined)
    listener({origin,source:parent,data});assert.equal(!!button,sopralluogo)
    if(sopralluogo){
      button.onclick()
      assert.equal(calls[0][0].tipo,'quaderno3d:pausa')
      assert.equal(calls[0][0].daSalvare,true)
      assert.equal(calls[0][1],origin)
      assert.ok(dirty.has('model'))
      dirty.clear();button.onclick();assert.equal(calls[1][0].daSalvare,false)
    }
  }
})
