/* eslint-disable @typescript-eslint/no-require-imports -- Editor e formato nativo, con risorse sintetiche. */
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const vm=require('node:vm')
const ts=require('typescript')
const leggi=p=>readFileSync(join(__dirname,p),'utf8')
const compila=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
const editor=ts.createSourceFile('editor.tsx',leggi('../components/SopralluogoAppunti.tsx'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
const funzioni=new Map()
function trova(n){
  if(ts.isVariableDeclaration(n) && n.initializer)funzioni.set(n.name.getText(editor),n.initializer)
  if(ts.isFunctionDeclaration(n) && n.name)funzioni.set(n.name.text,n)
  ts.forEachChild(n,trova)
}
trova(editor)
const codice=nome=>compila('('+funzioni.get(nome).getText(editor)+')')
const nativo={}
class Lettore{
  async readAsDataURL(blob){
    this.result='data:'+blob.type+';base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64')
    this.onload()
  }
}
vm.runInNewContext(compila(leggi('../engines/quaderno/fileNativo.ts')),{
  exports:nativo,require,crypto,FileReader:Lettore,TextEncoder,TextDecoder,Uint8Array,Blob
})

function banco(){
  const originale={titolo:'Esempio',testo:'rilievo',checklist:[],analisi_ai:null,disegni:[
    {id:'p1',titolo:'Prima pagina',disegni:[],sfondoDisegno:'file:img'}
  ]}
  const contesto=vm.createContext({
    structuredClone,Blob,Uint8Array,soloFile:true,pronto:true,progettoQuadernoId:'locale',
    allegatiInCorsoRef:{current:0},allegati:[{id:'a',nome_file:'esempio.txt',tipo:'allegato',storage_path:'file:testo'}],
    titolo:'Esempio',risorseImportateRef:{current:[
      {id:'testo',mime:'text/plain',bytes:new TextEncoder().encode('testo offline')},
      {id:'img',mime:'image/png',bytes:Uint8Array.of(1,2,3)}
    ]},
    fileAzione:fn=>fn(),preparaContenuto:()=>originale,leggiModello:()=>undefined,
    firmaPersistitaRef:{current:null},contenutoCorrenteRef:{current:()=>originale},
    setStato:()=>{},setQuadernoDirty:d=>{contesto.dirty=d},esportaArteCna:nativo.esportaArteCna,
    scaricaFile:bytes=>{contesto.file=bytes},dirty:true
  })
  contesto.allegatiLocaliRef={current:contesto.allegati}
  for(const nome of ['firmaSuDisco','documentoIntero','recuperaContenutoFile','salvaSuFile','salvaNota','eseguiSalvataggioNota'])
    contesto[nome]=vm.runInContext(codice(nome),contesto)
  return contesto
}

test('Locale · la pagina diretta usa la licenza e non monta Home o registri',()=>{
  const pagina=leggi('QuadernoLocale.tsx')
  assert.match(leggi('page.tsx'),/<QuadernoLocale\/>/)
  assert.match(pagina,/<AccessoLocale /)
  assert.match(pagina,/soloFile integrato onApriFileLocale=\{apri\}/)
  assert.doesNotMatch(pagina,/HomeSource|AppAutenticata|\.rpc\(|supabase\./)
})
const locale={}
vm.runInNewContext(compila(leggi('fileLocale.ts')),{
  exports:locale,require:n=>{assert.equal(n,'../engines/quaderno/fileNativo');return nativo},Uint8Array
})

test('Locale · Apri da file indirizza i tre formati e rifiuta i file estranei o troppo grandi',async()=>{
  assert.match(locale.formatiLocali,/^\.artecna,\.json,\.skp,/)
  const b=banco()
  await b.salvaNota()
  const modello=new File(['{}'],'modello.JSON')
  const skp=new File(['binario'],'rilievo.SkP',{type:'application/octet-stream'})
  for(const file of [modello,skp]){
    const aperto=await locale.leggiFileLocale(file)
    assert.equal(aperto.tipo,'3d')
    assert.strictEqual(aperto.file,file)
  }
  const archivio=await locale.leggiFileLocale(new File([b.file],'esempio.ARTECNA'))
  assert.equal(archivio.tipo,'2d')
  assert.equal(archivio.quaderno.documento.titolo,'Esempio')
  for(const [name,size,motivo] of [['altro.skp.txt',1,/\.artecna.*\.json.*\.skp/],['grande.json',16000001,/16 MB/],
    ['grande.artecna',150*1024*1024+1,/150 MB/],['grande.SKP',32*1024*1024+1,/32 MB/]])
    await assert.rejects(locale.leggiFileLocale({name,size}),motivo)
  await assert.rejects(locale.leggiFileLocale(new File(['file non valido'],'guasto.artecna')))
})

function selettore(incluso=true,nelQuadernoLocale){
  const events=[]
  const jsx=(type,props)=>({type,props})
  const dipendenze={
    'react/jsx-runtime':{jsx,jsxs:jsx},react:{useState:()=>[undefined,file=>events.push(file)]},
    'next/dynamic':()=> 'QuadernoLocale','../design/IconaApp':{},'../quaderno-locale/fileLocale':locale,
    './avvio/ModuliAbbonamento':{useModulo:()=>()=>incluso,useAvvisoModulo:()=>id=>events.push(id)}
  }
  const mod={}
  const src=ts.transpileModule(leggi('../components/ApriFileQuaderno.tsx'),{compilerOptions:{
    jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true
  }}).outputText
  vm.runInNewContext(src,{exports:mod,require:n=>dipendenze[n]})
  const tree=mod.default({stile:{},disabilitato:false,nelQuadernoLocale})
  const input=tree.props.children[0].props.children.find(x=>x.type==='input')
  assert.equal(input.props.accept,locale.formatiLocali)
  return {events, scegli(file){
    const currentTarget={files:file?[file]:[],value:'percorso'}
    input.props.onChange({currentTarget})
    assert.equal(currentTarget.value,'')
  }}
}
test('App · stesso selettore in Strumenti e File e CAD, anche se si annulla o si riseleziona lo stesso file',()=>{
  const pannello=leggi('../components/QuadernoProgettiPanel.tsx')
  assert.match(pannello,/<ApriFileQuaderno /)
  assert.match(pannello,/Importa \.artecna come progetto/)
  const foglio=leggi('../components/SopralluogoAppunti.tsx')
  assert.match(foglio,/!inPreventivo && <ApriFileQuaderno /)
  assert.doesNotMatch(foglio,/artecna-quaderno-file/)
  const s=selettore()
  s.scegli()
  assert.equal(s.events.length,0)
  for(const nome of ['Lavoro.artecna','Casa.SKP','Modello.JSON']){
    const file=new File([],nome)
    s.scegli(file)
    s.scegli(file)
    assert.deepEqual(s.events.splice(0),[file,file])
  }
})
test('App · controllo modulo prima della lettura e riuso del banco locale dal 2D',()=>{
  const selezione=[],limitato=selettore(false),aperto=selettore(true,file=>selezione.push(file))
  const foglio=new File([],'a.artecna'),modello=new File([],'b.JSON'),skp=new File([],'c.SkP')
  for(const file of [foglio,modello,skp]){
    limitato.scegli(file)
    aperto.scegli(file)
  }
  assert.deepEqual(limitato.events,[foglio,'quaderno3D','quaderno3D'])
  assert.deepEqual(selezione,[foglio,modello,skp])
  assert.deepEqual(aperto.events,[])
})
test('Locale · Salva produce un file riapribile con sfondo e allegato senza alcun client remoto',async()=>{
  const b=banco()
  await b.salvaNota()
  const file=await nativo.apriArteCna(b.file)
  assert.equal(file.documento.testo,'rilievo')
  assert.match(file.documento.disegni[0].sfondoDisegno,/^data:image\/png/)
  assert.equal(new TextDecoder().decode(file.risorse.find(r=>r.tipo==='allegato').bytes),'testo offline')
  assert.equal(b.dirty,false)
})
test('Locale · autosalvataggio e percorsi online disabilitati anche in caso di risorsa assente',async()=>{
  const b=banco()
  assert.equal(await b.salvaNota(false),null)
  assert.equal(await b.eseguiSalvataggioNota(),null)
  await assert.rejects(b.recuperaContenutoFile('https://esempio.invalid/foto'),/assente/)
  assert.equal(b.file,undefined)
  assert.equal(b.dirty,true)
})
test('Locale · le modifiche intervenute durante lo scaricamento restano da salvare',async()=>{
  const b=banco()
  b.scaricaFile=()=>{b.allegatiLocaliRef.current=[]}
  await b.salvaNota()
  assert.equal(b.dirty,true)
})
