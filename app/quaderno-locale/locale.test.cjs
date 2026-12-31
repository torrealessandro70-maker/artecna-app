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
  const pagina=leggi('page.tsx')
  assert.match(pagina,/<AccessoLocale /)
  assert.match(pagina,/soloFile integrato/)
  assert.doesNotMatch(pagina,/HomeSource|AppAutenticata|\.rpc\(|supabase\./)
})
test('Locale · Apri da file indirizza i tre formati e rifiuta i file estranei o troppo grandi',async()=>{
  const pagina=leggi('page.tsx')
  assert.match(pagina,/accept="\.artecna,\.json,\.skp[",]/)
  const sorgente=pagina.slice(pagina.indexOf('async function apri(documento:'),pagina.indexOf('function crea()'))
  const aperti=[],errori=[]
  const ctx=vm.createContext({
    attivo:{current:false},attendi(){},avvisa:e=>{if(e)errori.push(e)},
    apri3D:p=>aperti.push(p.file),cambia:p=>aperti.push(p.documento.titolo),
    require:n=>{assert.equal(n,'../engines/quaderno/fileNativo');return nativo},Uint8Array
  })
  vm.runInContext(compila(sorgente),ctx)
  const b=banco()
  await b.salvaNota()
  const modello=new File(['{}'],'modello.JSON')
  const skp=new File(['binario'],'rilievo.SkP',{type:'application/octet-stream'})
  await ctx.apri(modello)
  await ctx.apri(new File([b.file],'esempio.ARTECNA'))
  await ctx.apri(skp)
  assert.deepEqual(aperti,[modello,'Esempio',skp])
  assert.deepEqual(errori,[])
  for(const [name,size] of [['altro.txt',1],['grande.json',16000001],['grande.artecna',150*1024*1024+1],['grande.SKP',32*1024*1024+1]])
    await ctx.apri({name,size})
  assert.equal(aperti.length,3)
  assert.match(errori[0],/\.artecna.*\.json.*\.skp/)
  assert.match(errori[1],/16 MB/)
  assert.match(errori[2],/150 MB/)
  assert.match(errori[3],/32 MB/)
  assert.equal(ctx.attivo.current,false)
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
