/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguito da Node */
require('./supporto-tsx.cjs')
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path'),ts=require('typescript'),vm=require('vm'),crypto=require('crypto')
const {id,packet,digest,result}=require('../variante-fonti/fixture.cjs'),folder=path.resolve(__dirname,'../../components')
const {preparaRielaborazione,verificaFontiRielaborazione}=require('./rielabora-bozza')
const nodes=x=>x==null?[]:Array.isArray(x)?x.flatMap(nodes):typeof x==='object'?[x,...nodes(x.props?.children)]:[]
const text=x=>x==null?'':Array.isArray(x)?x.map(text).join(''):typeof x==='object'?text(x.props?.children):String(x)
const jsx={jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props}),Fragment:'fragment'}
function hooks(){let slots=[],cursor=0,effects=[];return{api:{useMemo:compute=>compute(),useState:init=>{let i=cursor++;if(!(i in slots))slots[i]=typeof init==='function'?init():init;return[slots[i],v=>slots[i]=typeof v==='function'?v(slots[i]):v]},useRef:init=>{let i=cursor++;return slots[i]??(slots[i]={current:init})},useEffect:f=>effects.push(f)},begin(){cursor=0},end(){for(const f of effects.splice(0))f()}}}
const contesti = require('../../components/contestiPannelliFixture.cjs')
function load(name,h,extra={}){const file=path.join(folder,name),code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,ex={};vm.runInNewContext(code,{exports:ex,require:n=>contesti[n]??(n==='react/jsx-runtime'?jsx:n==='react'?h.api:n.startsWith('./')?{__esModule:true,default:n,chiaveAnalisiVoce:(v,i)=>JSON.stringify([v.descrizione,v.unita_misura,i])}:require(path.resolve(folder,n))),Error,crypto:crypto.webcrypto,console:{log(){}},window:{addEventListener(){},removeEventListener(){},confirm:()=>true},...extra});return ex.default}
const btn=(tree,name)=>{const r=nodes(tree).find(n=>n.type==='button'&&text(n)===name);a(r,'Pulsante '+name);return r}
const tick=()=>new Promise(r=>setImmediate(r))
function snap(){const p=packet([]);return{lettura:{fonti:p,analisi:null},contratto:{id:id(14),voci:[{id:'1',descrizione:'Contratto separato',quantita:10,prezzo_unitario:20,unita_misura:'m²',quantita_riducibile:8}]},firma:digest('s'),genealogia:{cantiere_id:p.cantiere_id,variante_id:p.variante.id,preventivo_contrattuale_id:id(14),sopralluogo_origine_id:id(10)}}}
test('pannello reale con hooks/HTTP mock: anteprima, generazione, nessun autosave, conferma umana e singolo RPC',async()=>{
 const h=hooks(),s=snap(),calls=[];let saved=0
 const price={id:id(23),descrizione:'Posa piastrelle ceramiche',unita_misura:'m²',prezzo_unitario:31,tipo_prezzo:'artecna',fonte:'ARTECNA'}
 const db={
   auth:{getSession:async()=>({data:{session:{user:{id:id(1)},access_token:'synthetic-token'}}})},
   rpc:async(name,args)=>{
     if(name==='versione_prezzi_artecna')return {data:null,error:null}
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

test('Rielaborazione bloccata se cambiano appunti, documento, contratto o numero di lavorazioni, oppure manca un Quaderno',()=>{
 const s={...snap(),documento_confermato:id(24),lavorazioni_presenti:2}
 const doc={id:s.documento_confermato},appunti=s.lettura.fonti.variante.descrizione,contratto=s.contratto.id
 const verifica=(...args)=>()=>verificaFontiRielaborazione(s,...args)
 a.doesNotThrow(verifica(doc,2,appunti,contratto))
 a.throws(verifica(doc,2,appunti+' modificati',contratto),/cambiati/)
 a.throws(verifica({id:id(25)},2,appunti,contratto),/cambiati/)
 a.throws(verifica(null,2,appunti,contratto),/cambiati/)
 a.throws(verifica(doc,2,appunti,id(15)),/cambiati/)
 a.throws(verifica(doc,1,appunti,contratto),/cambiati/)
 s.lettura.fonti.quaderni[0].disponibile=false
 a.throws(verifica(doc,2,appunti,contratto),/Quaderno/)
})

test('Rielaborazione associa solo descrizione e UM univoche su entrambi i lati, senza sovrascrivere prezzi e quantità',()=>{
 const voce=Object.freeze({operazione:'nuova',riferimento_preventivo_lavorazione_id:null,
   descrizione:'Rasatura pareti',unita_misura:'m²',quantita:16,prezzo_unitario:8,
   da_verificare:false,revisione_confermata:true})
 const base=Object.freeze({...voce,id_riga_bozza:'61',quantita:10,prezzo_unitario:5})
 const simile={...voce,descrizione:' Rasatura pareti ',unita_misura:'m² '}
 a.deepEqual(preparaRielaborazione([base],[simile]),[
   {...simile,id_riga_bozza:'61',daQuadernoAi:true,da_verificare:true,revisione_confermata:false}
 ])
 const ids=(salvate,proposte)=>preparaRielaborazione(salvate,proposte).map(v=>v.id_riga_bozza)
 a.deepEqual(ids([base,{...base,id_riga_bozza:'62'}],[voce]),[undefined])
 a.deepEqual(ids([base],[voce,simile]),[undefined,undefined])
 a.deepEqual(ids([base],[{...voce,unita_misura:'m'},{...voce,descrizione:'Rasatura pareti esterne'}]),[undefined,undefined])
})

test('Rielaborazione rifiuta una proposta vuota o con operazioni collegate al contratto',()=>{
 const voce={descrizione:'Fissativo',unita_misura:'m²',operazione:'nuova',riferimento_preventivo_lavorazione_id:null}
 a.throws(()=>preparaRielaborazione([],[]),/bozza resta invariata/)
 for(const operazione of ['aumento','riduzione','eliminazione','nuova']) {
   const collegata={...voce,operazione,riferimento_preventivo_lavorazione_id:'1'}
   a.throws(()=>preparaRielaborazione([],[voce,collegata]),/bozza resta invariata/)
 }
 a.throws(()=>preparaRielaborazione([],[{...voce,operazione:'riduzione'}]),/bozza resta invariata/)
})

function bozzaDaRielaborare({ conflitto = false, rispostaObsoleta = false } = {}) {
 const s = { ...snap(), documento_confermato:id(24), lavorazioni_presenti:2 }
 s.lettura.fonti.variante.descrizione = 'Fissativo soffitto, 11 m² a 2,50 €/m²\nRasatura pareti, 12 m² a 6,00 €/m²'
 const righeSalvate = [
   { id:61, descrizione:'Rasatura pareti', quantita_delta:12, prezzo_unitario:5 },
   { id:62, descrizione:'Fissativo soffitto', quantita_delta:10, prezzo_unitario:2.5 },
 ].map(r => ({ ...r, operazione:'nuova', unita_misura:'m²', variante_id:id(5) }))
 const documento = { id:s.documento_confermato, descrizione_ai:'Finiture precedenti',
   provenienza_generazione:{lavorazioni_variante_id:['61','62']},
   json_voci_ai:righeSalvate.map(r => ({ ...r, quantita:r.quantita_delta })) }
 const iniziale = structuredClone({righeSalvate,documento})
 const prova = { conferma:false, richieste:[], scritture:[], conferme:[], aggiornamenti:0 }
 const db = {
   auth:{ getSession:async()=>({data:{session:{user:{id:id(1)},access_token:'synthetic-token'}}}) },
   rpc:async(name,args)=>{
     if(name==='leggi_contesto_preventivo_integrativo') return {data:s,error:null}
     if(name==='versione_prezzi_artecna')return {data:null,error:null}
     if(name==='leggi_memoria_prezzi_preventivo') return {data:[],error:null}
     prova.scritture.push({name,args:structuredClone(args)})
     if(name!=='revisiona_bozza_variante') throw Error('Scrittura inattesa')
     if(conflitto) return {data:null,error:{code:'40001'}}
     return {data:{variante_id:id(5),preventivo_id:documento.id,numero_righe:2,totale:99.5},error:null}
   },
   from:table=>{
     a(['prezzi_lavorazioni','preventivi_cantiere'].includes(table))
     const q = {}
     for(const op of ['select','eq','order']) q[op]=()=>q
     q.range=async()=>({data:[],error:null})
     q.maybeSingle=async()=>({data:documento,error:null})
     return q
   }
 }
 const h=hooks(), C=load('VariantePreventivoIntegrativoPanel.tsx',h,{
   window:{ addEventListener(){},removeEventListener(){},confirm(m){prova.conferme.push(m);return prova.conferma} },
   fetch:async(url,init)=>{
     prova.richieste.push({url,body:JSON.parse(init.body)})
     // Ordine invertito, una quantità e un prezzo modificati. I prezzi provengono dagli appunti.
     const voci=['Fissativo soffitto','Rasatura pareti'].map((descrizione,i)=>({
       descrizione, quantita:11+i, unita_misura:'m²', operazione:'nuova', riferimento_preventivo_lavorazione_id:null,
       prezzo_unitario:0, da_verificare:true, revisione_confermata:false, note:''
     }))
     return Response.json({ voci, descrizione_intervento:'Finiture aggiornate', integrativo:{
       firma:rispostaObsoleta ? digest('altra versione') : s.firma, rielabora:true, solo_suggerimenti:true,
       contratto:s.contratto, genealogia:s.genealogia, manifesto:s.lettura.fonti.manifesto, analisi_id:null
     } })
   }
 })
 const render=()=>{
   h.begin()
   const albero=C({supabase:db,varianteId:id(5),preventivoId:s.contratto.id,righeSalvate,onSalvato:()=>prova.aggiornamenti++})
   h.end()
   return albero
 }
 prova.apri=async()=>{
   const albero=render()
   btn(albero,'Modifica bozza')
   a.equal(prova.richieste.length,0)
   btn(albero,'Rielabora con AI').props.onClick()
   await tick()
   a.deepEqual(prova.richieste,[{url:'/api/genera-preventivo-ai',body:{
     tipo:'suggerimenti_integrativo',variante_id:id(5),rielabora:true,firma:s.firma
   }}])
   a.equal(prova.scritture.length,0)
   a.equal(prova.conferme.length,0)
   a.deepEqual({righeSalvate,documento},iniziale)
   return render()
 }
 prova.editor=()=>nodes(render()).find(n=>n.type==='./RevisionePreventivoAiPanel')?.props
 prova.confronto=()=>nodes(render()).find(n=>n.type==='./ConfrontoRielaborazione')?.props
 const editorHooks=hooks(), Editor=load('RevisionePreventivoAiPanel.tsx',editorHooks)
 prova.azione=nome=>{
   editorHooks.begin()
   const albero=Editor(prova.editor())
   editorHooks.end()
   return btn(albero,nome).props.onClick
 }
 prova.verificaOriginali=()=>a.deepEqual({righeSalvate,documento},iniziale)
 return prova
}

test('Rielabora con AI confronta con le voci salvate, annulla senza scrivere e conferma una sola revisione',async()=>{
 const prova=bozzaDaRielaborare()
 const albero=await prova.apri()
 const editor=prova.editor()
 a(editor,text(albero))
 a(prova.confronto())
 const valori=righe=>Array.from(righe,v=>[v.id_riga_bozza,v.quantita,v.prezzo_unitario])
 a.deepEqual(valori(editor.vociPreventivoAiOriginali),[['61',12,5],['62',10,2.5]])
 a.deepEqual(valori(editor.vociPreventivoAi),[['62',11,2.5],['61',12,6]])
 const salva=prova.azione('Salva modifiche alla bozza')
 await salva()
 a.equal(prova.conferme.length,1)
 a.equal(prova.scritture.length,0)
 a.equal(prova.aggiornamenti,0)
 prova.verificaOriginali()
 prova.conferma=true
 await Promise.all([salva(),salva()])
 a.equal(prova.scritture.length,1)
 const [{name,args}]=prova.scritture
 a.equal(name,'revisiona_bozza_variante')
 a.equal(args.p_variante_id,id(5))
 a.equal(args.p_documento.id,id(24))
 a.equal(args.p_documento.firma,digest('s'))
 a.equal(args.p_documento.descrizione_precedente,'Finiture precedenti')
 const valoriRpc=righe=>righe.map(v=>[v.id,v.quantita_delta,v.prezzo_unitario])
 a.deepEqual(valoriRpc(args.p_precedenti),[['61','12','5'],['62','10','2.5']])
 a.deepEqual(valoriRpc(args.p_righe),[['62','11','2.5'],['61','12','6']])
 a.equal(prova.aggiornamenti,1)
 prova.verificaOriginali()
})

test('Rielabora con AI conserva la revisione in caso di conflitto senza ripetere la scrittura',async()=>{
 const prova=bozzaDaRielaborare({conflitto:true})
 await prova.apri()
 prova.conferma=true
 await prova.azione('Salva modifiche alla bozza')()
 await tick()
 a.equal(prova.scritture.length,1)
 a.equal(prova.aggiornamenti,0)
 a.match(prova.editor().messaggioAi,/modifica|ricarica/i)
 prova.verificaOriginali()
})

test('Rielabora con AI scarta la risposta con firma diversa senza modificare la bozza',async()=>{
 const prova=bozzaDaRielaborare({rispostaObsoleta:true})
 const albero=await prova.apri()
 a.equal(prova.editor(),undefined)
 a.match(text(albero),/cambiat|non valida|aggiorna|riapri/i)
 a.equal(prova.aggiornamenti,0)
})

test('Mantieni voce recupera nella proposta la lavorazione salvata senza scrivere né duplicarla',async()=>{
 const prova=bozzaDaRielaborare()
 await prova.apri()
 const editor=prova.editor()
 editor.setVociPreventivoAi(editor.vociPreventivoAi.filter(v=>v.id_riga_bozza!=='61'))
 const Confronto=load('ConfrontoRielaborazione.tsx',hooks())
 const confronto=Confronto(prova.confronto())
 a.match(text(confronto),/Voci escluse dalla proposta · 1/)
 btn(confronto,'Mantieni voce 1').props.onClick()
 const righe=prova.editor().vociPreventivoAi
 a.equal(righe.length,2)
 a.equal(righe.find(v=>v.id_riga_bozza==='61').prezzo_unitario,5)
 a.equal(righe.find(v=>v.id_riga_bozza==='62').quantita,11)
 a.doesNotMatch(text(Confronto(prova.confronto())),/Mantieni voce/)
 const chiudi=prova.azione('Chiudi revisione')
 chiudi()
 a(prova.editor())
 prova.conferma=true
 chiudi()
 a.equal(prova.editor(),undefined)
 a.equal(prova.scritture.length,0)
 prova.verificaOriginali()
})

test('Modifica appunti invia solo testo precedente e corretto, conserva le correzioni in caso di conflitto',async()=>{
 for(const conflitto of [false,true]) {
   const h=hooks(), C=load('AppuntiVarianteBozza.tsx',h)
   const variante=packet([]).variante, chiamate=[], salvati=[]
   const supabase={rpc:async(nome,parametri)=>{
     chiamate.push({nome,parametri:structuredClone(parametri)})
     return conflitto ? {error:{code:'40001'}} : {data:{...variante,descrizione:parametri.p_descrizione}}
   }}
   const render=()=>{
     h.begin()
     const albero=C({supabase,variante,disabilitato:false,onSalvati:t=>salvati.push(t)})
     h.end()
     return albero
   }
   const azione=nome=>nodes(render()).find(n=>n.type==='button' && text(n).trim()===nome)
   const campo=()=>nodes(render()).find(n=>n.type==='textarea')
   azione('Modifica appunti').props.onClick()
   a.equal(campo().props.value,variante.descrizione)
   a.equal(azione('Salva appunti').props.disabled,true)
   const nuovo='Fissativo soffitto, 11 m² a 2,50 €/m²'
   campo().props.onChange({target:{value:nuovo}})
   a.equal(chiamate.length,0)
   const salva=azione('Salva appunti')
   a.equal(salva.props.disabled,false)
   salva.props.onClick()
   salva.props.onClick()
   await tick()
   a.deepEqual(chiamate,[{nome:'modifica_appunti_variante_bozza',parametri:{
     p_variante_id:variante.id,p_descrizione_precedente:variante.descrizione,p_descrizione:nuovo
   }}])
   a.deepEqual(salvati,conflitto ? [] : [nuovo])
   if(conflitto) {
     a.equal(campo().props.value,nuovo)
     a.match(text(render()),/appunti sono cambiati/)
   } else {
     a.equal(campo(),undefined)
     a.match(text(render()),/lavorazioni sono rimaste invariate/)
   }
 }
})
