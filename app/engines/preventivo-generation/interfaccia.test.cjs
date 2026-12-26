/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguito da Node */
require('./supporto-tsx.cjs')
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path'),ts=require('typescript'),vm=require('vm'),crypto=require('crypto')
const {id,packet,digest,result}=require('../variante-fonti/fixture.cjs'),folder=path.resolve(__dirname,'../../components')
const nodes=x=>x==null?[]:Array.isArray(x)?x.flatMap(nodes):typeof x==='object'?[x,...nodes(x.props?.children)]:[]
const text=x=>x==null?'':Array.isArray(x)?x.map(text).join(''):typeof x==='object'?text(x.props?.children):String(x)
const jsx={jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props}),Fragment:'fragment'}
function hooks(){let slots=[],cursor=0,effects=[];return{api:{useMemo:compute=>compute(),useState:init=>{let i=cursor++;if(!(i in slots))slots[i]=typeof init==='function'?init():init;return[slots[i],v=>slots[i]=typeof v==='function'?v(slots[i]):v]},useRef:init=>{let i=cursor++;return slots[i]??(slots[i]={current:init})},useEffect:f=>effects.push(f)},begin(){cursor=0},end(){for(const f of effects.splice(0))f()}}}
function load(name,h,extra={}){const file=path.join(folder,name),code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,ex={};vm.runInNewContext(code,{exports:ex,require:n=>n==='react/jsx-runtime'?jsx:n==='react'?h.api:n.startsWith('./')?{__esModule:true,default:n,chiaveAnalisiVoce:(v,i)=>JSON.stringify([v.descrizione,v.unita_misura,i])}:require(path.resolve(folder,n)),Error,crypto:crypto.webcrypto,console:{log(){}},window:{addEventListener(){},removeEventListener(){},confirm:()=>true},...extra});return ex.default}
const btn=(tree,name)=>{const r=nodes(tree).find(n=>n.type==='button'&&text(n)===name);a(r,'Pulsante '+name);return r}
const tick=()=>new Promise(r=>setImmediate(r))
function snap(){const p=packet([]);return{lettura:{fonti:p,analisi:null},contratto:{id:id(14),voci:[{id:'1',descrizione:'Contratto separato',quantita:10,prezzo_unitario:20,unita_misura:'m²',quantita_riducibile:8}]},firma:digest('s'),genealogia:{cantiere_id:p.cantiere_id,variante_id:p.variante.id,preventivo_contrattuale_id:id(14),sopralluogo_origine_id:id(10)}}}
test('pannello reale con hooks/HTTP mock: anteprima, generazione, nessun autosave, conferma umana e singolo RPC',async()=>{
 const h=hooks(),s=snap(),calls=[];let saved=0
 const price={descrizione:'Posa piastrelle ceramiche',unita_misura:'m²',prezzo_unitario:31,tipo_prezzo:'artecna',fonte:'ARTECNA'}
 const db={
   auth:{getSession:async()=>({data:{session:{access_token:'synthetic-token'}}})},
   rpc:async(name,args)=>{
     calls.push({name,args})
     if(name==='leggi_contesto_preventivo_integrativo')return{data:s,error:null}
     if(name==='leggi_memoria_prezzi_preventivo')return{data:[],error:null}
     if(name==='salva_preventivo_integrativo_generato')return{data:{preventivo_id:args.p_richiesta_id,variante_id:args.p_variante_id,delta_totale:62},error:null}
     throw Error('RPC inattesa: '+name)
   },
   from:table=>{
     a(['prezzi_lavorazioni','preventivi_cantiere'].includes(table))
     const q={}
     for(const op of ['select','eq','order'])q[op]=()=>q
     q.range=async()=>({data:table==='prezzi_lavorazioni'?[price]:[],error:null})
     return q
   }
 }
 const C=load('VariantePreventivoIntegrativoPanel.tsx',h,{fetch:async(url,init)=>{calls.push({name:url,args:JSON.parse(init.body)});a.equal(url,'/api/genera-preventivo-ai');return Response.json({descrizione_intervento:'Delta soltanto',voci:[{descrizione:price.descrizione,quantita:2,unita_misura:'m²',prezzo_unitario:999,operazione:'nuova',riferimento_preventivo_lavorazione_id:null,da_verificare:false}],integrativo:{firma:s.firma}})}})
 const render=()=>{h.begin();const tree=C({supabase:db,varianteId:id(5),onSalvato:()=>saved++});h.end();return tree}
 const scritture=()=>calls.filter(x=>x.name.startsWith('salva'))
 let tree=render()
 a.equal(calls.length,0)
 btn(tree,'Genera Preventivo Integrativo').props.onClick()
 await tick()
 tree=render()
 const preview=nodes(tree).find(n=>n.props['aria-label']==='Anteprima generazione integrativa')
 a(preview)
 a(text(preview).includes('1 Quaderni'))
 a(text(preview).includes('Confronto con il preventivo base · '+s.contratto.voci.length+' voci'))
 a.deepEqual(calls.map(x=>x.name),['leggi_contesto_preventivo_integrativo'])
 a.equal(calls[0].args.p_variante_id,s.genealogia.variante_id)
 const genera=btn(preview,'Genera')
 a.equal(genera.props.disabled,false)
 genera.props.onClick()
 await tick()
 tree=render()
 const review=nodes(tree).find(n=>n.type==='./RevisionePreventivoAiPanel')
 a(review,text(tree))
 a.deepEqual(calls.filter(x=>x.name.startsWith('/api/')),[{name:'/api/genera-preventivo-ai',args:{tipo:'integrativo',variante_id:id(5)}}])
 a.equal(review.props.integrativo.id,s.genealogia.preventivo_contrattuale_id)
 a.deepEqual(review.props.integrativo.voci,s.contratto.voci)
 a.equal(review.props.vociPreventivoAi.length,1)
 a.equal(review.props.vociPreventivoAi[0].prezzo_unitario,31)
 a.equal(scritture().length,0)

 // Usa la stessa casella di verifica e lo stesso pulsante della revisione reale.
 const editorHooks=hooks(),Editor=load('RevisionePreventivoAiPanel.tsx',editorHooks)
 const renderEditor=()=>{
   const panel=nodes(render()).find(n=>n.type==='./RevisionePreventivoAiPanel')
   editorHooks.begin()
   const r=Editor(panel.props)
   editorHooks.end()
   return r
 }
 const conferma=t=>btn(t,'Conferma Preventivo Integrativo e lavorazioni nella bozza').props.onClick()
 await conferma(renderEditor())
 a.equal(scritture().length,0)
 const editor=renderEditor()
 a(text(editor).includes('Completa la revisione umana di ogni voce'))
 const voce=nodes(editor).find(n=>n.props['aria-label']==='Operazione voce 1')
 const check=nodes(voce).find(n=>n.type==='input'&&n.props.type==='checkbox')
 a.equal(check.props.checked,false)
 check.props.onChange({target:{checked:true}})
 const pronta=renderEditor()
 a.equal(scritture().length,0)
 await Promise.all([conferma(pronta),conferma(pronta)])
 await tick()
 tree=render()
 a.equal(saved,1)
 a.equal(scritture().length,1)
 const [{name,args}]=scritture()
 a.equal(name,'salva_preventivo_integrativo_generato')
 a.equal(args.p_firma,s.firma)
 a.equal(args.p_variante_id,id(5))
 a.equal(args.p_voci.length,1)
 a.equal(args.p_voci[0].revisione_confermata,true)
 a.equal(args.p_voci[0].quantita,2)
 a.equal(args.p_voci[0].prezzo_unitario,31)
 a.equal(args.p_voci[0].operazione,'nuova')
 a.equal(args.p_voci[0].riferimento_preventivo_lavorazione_id,null)
 a(text(tree).includes('salvato nel Registro'))
 a(!calls.some(x=>/osservatore|approva|salva_contratto/.test(x.name)))
})
test('Osservatore obsoleto: messaggio richiesto e Genera disabilitato, nessuna AI automatica',async()=>{
 const h=hooks(),s=snap();s.lettura.analisi={id:id(30),data:'2026-10-25T11:00:00Z',modello:'gpt-4.1-mini',allineata:false,fonti:{manifesto:s.lettura.fonti.manifesto,foto_bytes:[]},risultato:result}
 const C=load('VariantePreventivoIntegrativoPanel.tsx',h,{fetch:()=>{throw Error('Non chiamare AI')}}),render=()=>{h.begin();const r=C({supabase:{rpc:async()=>({data:s,error:null})},varianteId:id(5),onSalvato(){}});h.end();return r};let r=render();btn(r,'Genera Preventivo Integrativo').props.onClick();await tick();r=render();a(text(r).includes('L’analisi AI Osservatore non è allineata'));a.equal(btn(r,'Genera').props.disabled,true)
})
test('editor comune reale: operazione/riferimento/delta/revisione, legacy invariato e modifica invalida conferma',()=>{
 const h=hooks(),C=load('RevisionePreventivoAiPanel.tsx',h),s=snap();let rows=[{descrizione:'Riduzione sintetica',quantita:-2,unita_misura:'m²',prezzo_unitario:20,operazione:'riduzione',riferimento_preventivo_lavorazione_id:'1',da_verificare:false,revisione_confermata:true}]
 const props={messaggioAi:'',descrizionePreventivoAi:'Delta',setDescrizionePreventivoAi(){},vociPreventivoAiOriginali:rows,prezziRiferimento:[],memoriaRiferimento:[],calcolaMediaPrezziSimili:()=>null,verificaPrezzoAnomalo:()=>'',formatMoney:v=>String(v),miglioraVocePreventivoAi(){},salvaInMemoriaPrezzi(){},generaExcelDefinitivoPreventivoAi(){},salvaRevisionePreventivoAi(){},preventivoRegistroCantiere:'Prova',setMostraRevisionePreventivoAi(){},excelTable:{},excelTh:{},excelTd:{},buttonPrimary:{},buttonSecondary:{}}
 const render=integrativo=>{h.begin();const r=C({...props,vociPreventivoAi:rows,setVociPreventivoAi:v=>rows=v,integrativo});h.end();return r}
 let r=render(s.contratto)
 a(text(r).includes('Delta economico: -40'))
 a(text(r).includes('Voce contrattuale'))
 a(nodes(r).some(n=>n.type==='option'&&n.props.value==='eliminazione'))
 a(nodes(r).some(n=>n.type==='option'&&n.props.value==='1'&&text(n).includes('Contratto separato')))
 a(!nodes(r).some(n=>n.type==='button'&&/Excel/i.test(text(n))))
 const prezzo=nodes(r).find(n=>n.type==='input'&&n.props['aria-label']==='Prezzo unitario voce 1')
 a.equal(prezzo.props.disabled,true)
 a.equal(prezzo.props.value,20)
 const input=nodes(r).find(n=>n.type==='input'&&n.props['aria-label']==='Quantità voce 1')
 input.props.onChange({target:{value:'-3'}})
 a.equal(rows[0].quantita,-3)
 a.equal(rows[0].revisione_confermata,false)
 a.equal(rows[0].da_verificare,true)
 r=render(s.contratto)
 a(text(r).includes('Delta economico: -60'))
 const totale=nodes(r).find(n=>n.props['aria-label']==='Sub totale canonico del preventivo')
 a(text(totale).endsWith('-60'))
 r=render(undefined)
 a(!text(r).includes('Tipo operazione'))
 btn(r,'Salva e genera Excel definitivo')
 btn(r,'Salva revisione')
})
