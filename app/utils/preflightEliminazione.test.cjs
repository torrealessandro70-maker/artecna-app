/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const compile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText
const api={};vm.runInNewContext(compile(fs.readFileSync('app/utils/preflightEliminazione.ts','utf8')),{exports:api})
const page=fs.readFileSync('app/page.tsx','utf8').replace(/\r/g,'')
const result=(entity,state='eliminabile')=>({versione:1,entita:entity,id:'00000000-0000-4000-8000-000000000001',stato:state,verifica_completa:state!=='non_verificabile',categorie:state==='bloccato'?['foto']:[],azione_consigliata:state==='eliminabile'?'conferma_eliminazione':state==='bloccato'&&entity==='cantiere'?'segna_concluso':'nessuna',verificato_at:'2026-11-06T12:00:00Z'})
function mount(entity,response){
 const trace=[],id=result(entity).id
 const start=page.indexOf(entity==='cantiere'?'  const eliminaCantiere =':'const eliminaSopralluogo =')
 const end=page.indexOf(entity==='cantiere'?'  const chiudiEliminazioneCantiere':'const generaVociAutomatiche',start)
 const source=page.slice(start,end).trim()+`;globalThis.action=${entity==='cantiere'?'eliminaCantiere':'eliminaSopralluogo'}`
 const context={console,globalThis:null,preflightInCorso:{current:false},invioEliminazioneCantiere:{current:false},eliminazioneCantiere:null,cantieri:[{id,nome:'Cantiere fixture'}],cantieriEliminatiRef:{current:new Set()},alert:()=>trace.push('alert'),confirm:()=>{trace.push('confirm');return false},focusPrimaEliminazione:{current:null},document:{activeElement:null},HTMLElement:class{},sopralluogoAperto:null,
 supabase:{rpc:async(name,args)=>{trace.push(['rpc',name,args]);return response},from:()=>{trace.push('DELETE_FORBIDDEN');throw Error('DELETE non atteso')}},
 richiediPreflight:api.richiediPreflight,eliminazioneConsentita:api.eliminazioneConsentita,
 setEsitoPreflight:e=>trace.push(['blocked',e]),setTestoConfermaCantiere:()=>{},setErroreEliminazioneCantiere:()=>{},setEsitoEliminazioneCantiere:()=>{},setEliminazioneCantiere:e=>trace.push(['confirm-dialog',e])}
 context.globalThis=context;vm.runInNewContext(compile(source),context)
 return {trace,context,run:()=>entity==='cantiere'?context.action('Cantiere fixture',id):context.action(id)}
}
test('Elimina: preflight prima della conferma esistente; Annulla non scrive',async()=>{
 for(const entity of ['cantiere','sopralluogo']){
  const m=mount(entity,{data:result(entity),error:null});await m.run()
  assert.equal(m.trace[0][0],'rpc');assert.equal(m.trace[0][1],'preflight_eliminazione_'+entity)
  assert.equal(entity==='cantiere'?m.trace[1][0]:m.trace[1],entity==='cantiere'?'confirm-dialog':'confirm')
  assert(!m.trace.includes('DELETE_FORBIDDEN'))
 }
})
test('bloccato/non_verificabile: nessuna conferma, DELETE o RPC distruttiva',async()=>{
 for(const e of ['cantiere','sopralluogo'])for(const state of ['bloccato','non_verificabile']){
  const m=mount(e,{data:result(e,state),error:null});await m.run();assert.equal(m.trace[1][0],'blocked');assert.equal(m.trace[1][1].stato,state)
  assert.equal(m.trace.length,2)
 }
})
test('risposta malformata, errore RPC, rete o identita diversa bloccano senza dettagli grezzi',async()=>{
 for(const e of ['cantiere','sopralluogo']){
  const good=result(e)
  for(const data of [null,[],{}, {...good,id:'other'},{...good,versione:2},{...good,verifica_completa:false},{...good,categorie:['segreto']},{...good,verificato_at:'no'},{...good,stato:'bloccato'},{...good,verifica_completa:1}]){
   const r=await api.richiediPreflight({rpc:async()=>({data,error:null})},e,good.id);assert.equal(r.stato,'non_verificabile')
  }
  const m=mount(e,{data:good,error:{message:'SQL segreto'}});await m.run();assert.equal(m.trace[1][1].stato,'non_verificabile');assert(!JSON.stringify(m.trace).includes('SQL segreto'))
  const r=await api.richiediPreflight({rpc:async()=>{throw Error('network')}},e,good.id);assert.equal(r.stato,'non_verificabile')
 }
})
test('doppio click concorrente: una sola RPC; nessun token persistente',async()=>{
 const m=mount('sopralluogo',{data:result('sopralluogo','bloccato'),error:null});await Promise.all([m.run(),m.run()]);assert.equal(m.trace.filter(x=>x[0]==='rpc').length,1);assert.equal(m.context.preflightInCorso.current,false)
})
test('Sopralluogo: dopo la conferma elimina solo per ID e chiude la scheda solo se eliminata',async()=>{
 const data=result('sopralluogo'),id=data.id
 for(const [aperto,error] of [[id,null],['altro',null],[id,{message:'Errore simulato'}]]){
  const {context,trace,run}=mount('sopralluogo',{data,error:null})
  context.sopralluogoAperto={id:aperto}
  context.confirm=()=>{trace.push('confirm');return true}
  context.supabase.from=table=>{
   trace.push(['from',table])
   return {delete(){
    trace.push('delete')
    return {eq(field,target){trace.push(['eq',field,target]);return {error}}}
   }}
  }
  context.setSopralluogoAperto=value=>trace.push(['aperto',value])
  context.caricaSopralluoghi=async()=>trace.push('ricarica')
  await run()
  const expected=[
   ['rpc','preflight_eliminazione_sopralluogo',{p_sopralluogo_id:id}],
   'confirm',['from','sopralluoghi'],'delete',['eq','id',id],
  ]
  if(!error && aperto===id)expected.push(['aperto',null])
  if(!error)expected.push('ricarica')
  expected.push('alert')
  assert.deepEqual(structuredClone(trace),expected)
 }
})
test('Cantiere: richiede la seconda conferma e rifiuta una risposta per un altro ID',async()=>{
 const data=result('cantiere')
 const {context,trace,run}=mount('cantiere',{data,error:null})
 await run()
 const dialog=trace[1][1]
 assert.equal(dialog.fase,1)
 assert.equal(dialog.id,data.id)
 const ast=ts.createSourceFile('page.tsx',page,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
 let action
 function visit(n){
  if(ts.isVariableDeclaration(n)&&n.name.getText(ast)==='eseguiEliminazioneCantiere')action=n.initializer.getText(ast)
  ts.forEachChild(n,visit)
 }
 visit(ast)
 assert(action)
 const rpc=[]
 let errore
 context.console={error(){}}
 context.eliminazioneCantiere=dialog
 context.testoConfermaCantiere='ELIMINA'
 context.setEliminazioneCantiereInCorso=()=>{}
 context.setErroreEliminazioneCantiere=msg=>{errore=msg}
 context.supabase.rpc=async(name,args)=>{
  rpc.push([name,{...args}])
  return {data:[{eliminato:true,cantiere_id:'00000000-0000-4000-8000-000000000002'}],error:null}
 }
 vm.runInNewContext(compile('globalThis.invia='+action),context)
 await context.invia()
 assert.equal(rpc.length,0)
 context.eliminazioneCantiere={...dialog,fase:2}
 context.testoConfermaCantiere='ELIMINA '
 await context.invia()
 assert.equal(rpc.length,0)
 context.testoConfermaCantiere='ELIMINA'
 await context.invia()
 assert.deepEqual(rpc,[['elimina_cantiere_definitivamente',{p_cantiere_id:data.id,p_conferma:'ELIMINA'}]])
 assert.match(errore,/non confermata/)
 assert.equal(context.cantieriEliminatiRef.current.size,0)
 assert.equal(context.invioEliminazioneCantiere.current,false)
})
test('UI categorie leggibili; Segna come concluso apre solo la modifica locale esistente',()=>{
 const exports={},jsx=(type,props)=>({type,props})
 vm.runInNewContext(compile(fs.readFileSync('app/components/PreflightEliminazioneDialog.tsx','utf8')),{exports,require:id=>id==='react'?{useRef:()=>({current:null}),useEffect:()=>{}}:id==='react/jsx-runtime'?{jsx,jsxs:jsx}:api})
 const nodes=x=>Array.isArray(x)?x.flatMap(nodes):x?.props?[x,...nodes(x.props.children)]:[]
 const text=x=>Array.isArray(x)?x.map(text).join(''):x?.props?text(x.props.children):typeof x==='string'?x:''
 let closed=0,proposed=0
 const tree=exports.default({esito:{...result('cantiere','bloccato'),categorie:['sal','economia','quaderno']},onChiudi:()=>closed++,onSegnaConcluso:()=>proposed++})
 assert(text(tree).includes('SAL e relative sorgenti'));assert(text(tree).includes('Economia e raccolte'));assert(!text(tree).includes('Elimina forzatamente'))
 nodes(tree).find(n=>n.type==='button'&&text(n)==='Segna come concluso').props.onClick();assert.equal(proposed,1)
 nodes(tree).find(n=>n.type==='button'&&text(n)==='Chiudi').props.onClick();assert.equal(closed,1)
 const block=page.slice(page.indexOf('onSegnaConcluso={esitoPreflight'),page.indexOf('{eliminazioneCantiere && ('))
 assert(block.includes('preparaModificaRegistroCantiere(c)'));assert(block.includes('setCantiereRegistroConcluso(true)'));assert(!/supabase|salvaModifica|\.update\(/.test(block))
})
