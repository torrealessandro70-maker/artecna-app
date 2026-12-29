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

test('Primo avvio 3D · attende il modulo anche con load anticipato e invia una sola volta',()=>{
  const avvio=source('../../../public/quaderno-3d/v1/avvio.js')
  assert.ok(avvio.lastIndexOf("avvisa('quaderno3d:disponibile')")>avvio.indexOf("window.addEventListener('message'"))
  for(const locale of [true,false]){
    let listener,stato
    const origine='https://app.invalid', invii=[], effetti=[], rif=[]
    const figlio={postMessage:(dati,origin)=>invii.push({dati,origin}),focus(){}}
    const react={
      useState:iniziale=>[iniziale,s=>{stato=s}],useCallback:fn=>fn,
      useLayoutEffect:fn=>effetti.push(fn),useRef:current=>{const r={current};rif.push(r);return r}
    }
    const jsx=(type,props)=>({type,props})
    const deps={react,'react-dom':{createPortal:x=>x},'react/jsx-runtime':{jsx,jsxs:jsx}}
    const mod={exports:{},require:n=>deps[n]||{default:{}},document:{body:{style:{}}},location:{origin:origine},
      window:{addEventListener:(k,fn)=>{listener=fn},removeEventListener(){},setTimeout(){},clearTimeout(){}}}
    vm.runInNewContext(ts.transpileModule(source('VistaQuaderno3D.tsx'),{compilerOptions:{
      jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
    }}).outputText,mod)
    const nodo=mod.exports.default({chiudi(){},passaAl2D:locale?undefined:()=>{}})
    rif[0].current={showModal(){},close(){}}
    rif[1].current={contentWindow:figlio,focus(){}}
    const pulizia=effetti.map(e=>e())
    nodo.props.children[0].props.onLoad?.()
    const messaggio={origin:origine,source:figlio,data:{tipo:'quaderno3d:disponibile'}}
    listener({...messaggio,origin:'https://altro.invalid'})
    listener({...messaggio,source:{}})
    assert.equal(invii.length,0)
    listener(messaggio)
    listener(messaggio)
    assert.equal(invii.length,1)
    assert.equal(invii[0].origin,origine)
    assert.equal(invii[0].dati.tipo,'quaderno3d:apri')
    assert.equal(invii[0].dati.sopralluogo,!locale)
    listener({...messaggio,data:{tipo:'quaderno3d:pronto'}})
    assert.equal(stato,'pronto')
    pulizia.forEach(fn=>fn())
  }
})
