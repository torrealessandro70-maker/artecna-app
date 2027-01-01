/* eslint-disable @typescript-eslint/no-require-imports -- Offline navigation regression. */
const contesti = require('./contestiPannelliFixture.cjs')
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),cp=require('node:child_process');
const read=p=>fs.readFileSync(p,'utf8'),nodes=x=>!x?[]:Array.isArray(x)?x.flatMap(nodes):typeof x==='object'?[x,...nodes(x.props?.children)]:[];
const jsx=(type,props)=>({type,props}),compile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
const fragment=s=>s.slice(s.indexOf("{vistaCantieriAttiva === 'scheda' && cantiereSelezionatoDaId?.id && <section"),s.indexOf('{/* ================= CANTIERI - ELENCO'));
function mount(modulo=true){const p={consentita:id=>id==='creaPreventivo'?modulo:true,IconaApp:'IconaApp',vistaCantieriAttiva:'scheda',sezioneAttiva:'cantieri',cantiereSelezionatoDaId:{id:'cantiere-id',nome:'Pidatella'},mostraManualeCantiere:false,supabase:{},cantieri:[],caricaEconomia(){},generaExcelDaPreventivoAi(){},sezione:'documenti',ricerca:'Pidatella'};p.setMostraManualeCantiere=v=>p.mostraManualeCantiere=typeof v==='function'?v(p.mostraManualeCantiere):v;const exports={};vm.runInNewContext(compile(`export default function Panel(p){const {${Object.keys(p).join(',')}}=p;return <>${fragment(read('app/page.tsx'))}</>}`),{exports,PreventivoManualePanel:'form',PreventivoManualeFocus:'focus',require:()=>({jsx,jsxs:jsx})});const render=()=>exports.default(p),open=()=>{nodes(render()).find(n=>n.type==='button' && n.props['data-guida']==='ca-nuovo-preventivo').props.onClick();return nodes(render()).find(n=>n.type==='focus')};return{p,render,open}};
test('senza il modulo preventivi il cantiere non propone la compilazione manuale',()=>{
  assert(!nodes(mount(false).render()).some(n=>n.props?.['data-guida']==='ca-nuovo-preventivo'||n.type==='focus'))
})
test('bottone reale del cantiere apre focus, con stesso form e UUID',()=>{const m=mount(),f=m.open();assert(f);const form=nodes(f).find(n=>n.type==='form');assert.equal(form.props.cantiereId,'cantiere-id');assert.equal(f.props.contesto,'Pidatella');assert.strictEqual(form.props.db,m.p.supabase)});
test('Torna chiude soltanto focus e conserva cantiere/sezione/ricerca',()=>{const m=mount(),f=m.open(),c=m.p.cantiereSelezionatoDaId;f.props.onChiudi();assert(!nodes(m.render()).some(n=>n.type==='focus'));assert.strictEqual(m.p.cantiereSelezionatoDaId,c);assert.equal(m.p.sezione,'documenti');assert.equal(m.p.ricerca,'Pidatella')});
test('callback chiudi, salvato ed Excel restano originali; nessuna scrittura in ingresso/uscita',()=>{const m=mount();let calls=0;m.p.caricaEconomia=()=>calls++;const f=m.open(),form=nodes(f).find(n=>n.type==='form');assert.strictEqual(form.props.salvato,m.p.caricaEconomia);assert.strictEqual(form.props.excel,m.p.generaExcelDaPreventivoAi);form.props.chiudi();assert.equal(calls,0);assert.equal(m.p.mostraManualeCantiere,false)});
test('wrapper riusa VistaOperativa a tutta larghezza, senza clonare il form',()=>{const exports={};vm.runInNewContext(compile(read('app/components/PreventivoManualeFocus.tsx')),{exports,require:id=>id==='react/jsx-runtime'?{jsx,jsxs:jsx}:{default:'vista'}});const child={type:'form',props:{}},close=()=>{},tree=exports.default({contesto:'Cantiere',onChiudi:close,children:child});assert.equal(tree.type,'vista');assert.equal(tree.props.titolo,'Preventivo manuale');assert.strictEqual(tree.props.onChiudi,close);assert.strictEqual(nodes(tree).find(n=>n.type==='form'),child);assert(nodes(tree).some(n=>n.props?.style?.width==='100%'))});
test('responsive confinato al wrapper, con righe impilate e etichette dei valori',()=>{const s=read('app/components/PreventivoManualeFocus.tsx');assert(s.includes('@container preventivo-manuale'));for(const label of ['Descrizione','U.M.','Quantità','Prezzo','Totale','Azioni'])assert(s.includes(`content: '${label}'`));assert(s.includes('td:not([colspan])'));assert(s.includes('box-sizing: border-box'));assert(!s.includes('innerWidth'))});
const fileManuale = 'app/components/PreventivoManualePanel.tsx'
function named(source, name) {
  const sf = ts.createSourceFile(fileManuale, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  let found
  function visit(n) {
    if (ts.isFunctionDeclaration(n) && n.name?.text === name) found = n.getText(sf)
    ts.forEachChild(n, visit)
  }
  visit(sf)
  assert(found, name)
  return found.replace(/\r\n/g, '\n')
}
test('documento, undo, prezzi e guardie invariati, salvataggio integrato con Quaderno ed Excel', () => {
  for (const p of ['app/components/VistaOperativa.tsx','app/engines/preventivo-generation/manuale.ts']) assert.equal(cp.spawnSync('git',['diff','--quiet','HEAD','--',p]).status, 0, p)
  const s = read(fileManuale), baseline = cp.execFileSync('git',['show','0defc02f8295802858e823bed6fe1ba3aeec186a:' + fileManuale],{encoding:'utf8'})
  assert.equal(named(s, 'documento'), named(baseline, 'documento'))
  require('./verificaPannelliFixture.cjs').verificaTesto(named(s, 'salva'), '5ba695a155d7ab463161ba283aaffc82c57da3eb15093f0485078f1793148a7f', 'salva')
  assert(s.includes("window.addEventListener('beforeunload'"))
  assert(s.includes("window.confirm('Chiudere il preventivo? Le modifiche non salvate saranno perse.')"))
  assert(s.includes('salvaRevisionePreventivoAi={() => salva()}'))
  assert(s.includes('generaExcelDefinitivoPreventivoAi={() => salva(true)}'))
})

function salvataggio(salvaVersione) {
  const stato = {
    inCorso: {current:false}, incerto:false, persistito: {current:null}, db:{}, id:'doc',
    cliente:'Cliente', titolo:'Titolo', data:'2026-03-04', descrizione:'Note', cantiere:'site',
    cantieri:[{id:'site',nome:'Cantiere'}], progettoId:'quaderno',
    voci:[{id:1}, {id:2, quaderno_preventivo_id:'obsoleto'}], validaManuale(){},
    salvaVersione, numeroRevisione: () => 2, eventi:[],
    setBusy: v => { stato.busy = v }, setIncerto: v => { stato.incerto = v },
    setErrore: v => { stato.messaggio = v },
    excel: async doc => { stato.eventi.push(['excel', doc]); return true },
    salvato: async doc => stato.eventi.push(['registro', doc]),
  }
  const sorgente = read(fileManuale)
  const codice = [named(sorgente, 'documento'), named(sorgente, 'salva'), 'salva'].join('\n')
  stato.salva = vm.runInNewContext(compile(codice), stato)
  return stato
}
test('Esporta attende una sola scrittura e passa a Excel e Registro la revisione confermata', async () => {
  const richieste = [], confermato = {id:'doc', revisione:2}
  let conferma
  const m = salvataggio((...args) => { richieste.push(args); return new Promise(resolve => { conferma = resolve }) })
  const originale = structuredClone(m.voci)
  const fine = m.salva(true)
  await m.salva(true)
  assert.equal(richieste.length, 1)
  assert.equal(m.busy, true)
  assert.deepEqual(m.eventi, [])
  const [db, iniziale, dati, id] = richieste[0]
  assert.equal(db, m.db)
  assert.equal(iniziale, null)
  assert.equal(id, 'doc')
  assert.equal(dati.cantiere_id, 'site')
  assert.deepEqual(structuredClone(dati.json_voci_ai), [{id:1,quaderno_preventivo_id:'quaderno'}, {id:2}])
  assert.deepEqual(m.voci, originale)
  conferma(confermato)
  await fine
  assert.equal(m.persistito.current, confermato)
  assert.deepEqual(m.eventi, [['excel', confermato], ['registro', confermato]])
  assert.equal(m.busy, false)
  const secondo = m.salva()
  assert.equal(richieste[1][1], confermato)
  const nuova = {id:'doc', revisione:3}
  conferma(nuova)
  await secondo
  assert.deepEqual(m.eventi[2], ['registro', nuova])
  assert.equal(m.eventi.length, 3)
})
test('salvataggio non confermato blocca Excel, aggiornamento del Registro e seconda scrittura', async () => {
  let tentativi = 0
  const m = salvataggio(async () => { tentativi++; throw Error('Interrotto') })
  await m.salva(true)
  await m.salva(true)
  assert.equal(tentativi, 1)
  assert.equal(m.incerto, true)
  assert.equal(m.busy, false)
  assert.equal(m.persistito.current, null)
  assert.deepEqual(m.eventi, [])
})

function registro(){let state=[],i=0,confirm=true,writes=0;const exports={},p={sezioneAttiva:'registro',registroTab:'preventivi',registroCerca:'Pidatella',registroFiltroCantiere:'site',registroFiltroDataDa:'2026-01-01',preventivoRegistroEdit:'doc',cantieri:[],ricaricaPreventivi(){writes++},generaExcelDaPreventivoAi(){}};
vm.runInNewContext(compile(read('app/components/RegistroPanel.tsx')),{exports,window:{confirm:()=>confirm},require:id=>contesti[id]??(id==='react'?{ useEffect:()=>{}, useState:initial=>{const n=i++;if(!(n in state))state[n]=initial;return[state[n],v=>state[n]=typeof v==='function'?v(state[n]):v]}}:id==='react/jsx-runtime'?{jsx,jsxs:jsx}:id.includes('supabaseClient')?{supabase:{}}:{default:id.split('/').pop()})});
const render=()=>{i=0;return exports.default(p)},find=type=>nodes(render()).find(n=>n.type===type),open=()=>{nodes(render()).find(n=>n.type==='button'&&n.props['data-guida']==='pr-nuovo').props.onClick();nodes(render()).find(n=>n.type==='button'&&n.props.children==='Compila manualmente').props.onClick();return find('PreventivoManualeFocus')};return{p,render,find,open,setConfirm:v=>confirm=v,writes:()=>writes}}
test('Registro: Compila manualmente apre stesso focus ed editor nuovo',()=>{const m=registro(),f=m.open();assert(f);assert.equal(f.props.etichettaRitorno,'← Torna al Registro');assert.equal(nodes(f).find(n=>n.type==='PreventivoManualePanel').props.iniziale,undefined)});
test('Registro: Revisione manuale passa documento e cantiere allo stesso editor',()=>{const m=registro(),doc={id:'doc',cantiere_id:'site',json_voci_ai:[{quantita:2,prezzo:10}]};m.find('RegistroPreventiviPanel').props.apriManuale(doc);assert.strictEqual(nodes(m.find('PreventivoManualeFocus')).find(n=>n.type==='PreventivoManualePanel').props.iniziale,doc)});
test('Registro: Torna conserva ricerca, filtri, sezione e selezione',()=>{const m=registro(),before={...m.p},f=m.open();f.props.onChiudi();assert(!m.find('PreventivoManualeFocus'));for(const k of Object.keys(before))assert.strictEqual(m.p[k],before[k],k)});
test('Registro: Torna preserva protezione uscita non salvata',()=>{const m=registro(),f=m.open();m.setConfirm(false);f.props.onChiudi();assert(m.find('PreventivoManualeFocus'));m.setConfirm(true);f.props.onChiudi();assert(!m.find('PreventivoManualeFocus'))});
test('Registro: Salva ricarica una volta, preserva il callback Excel e lascia aperto il preventivo',async()=>{
 const m=registro(), cambi={}
 for (const key of ['Cantiere','Importo','NomeFile','Note']) m.p['setPreventivoRegistro'+key]=v=>{cambi[key]=v}
 const form=nodes(m.open()).find(n=>n.type==='PreventivoManualePanel')
 assert.strictEqual(form.props.excel,m.p.generaExcelDaPreventivoAi)
 await form.props.salvato({id:'doc',cantiere:'Prova',nome_file:'Gamma',importo_totale:0})
 assert.deepEqual(cambi,{Cantiere:'Prova',Importo:'0',NomeFile:'Gamma',Note:''})
 assert.equal(m.writes(),1)
 assert(m.find('PreventivoManualeFocus'))
 await form.props.salvato({id:'altro',cantiere:'Altra scheda'})
 assert.equal(m.writes(),2)
 assert.equal(cambi.Cantiere,'Prova')
})
test('Registro: Chiudi originale resetta editor senza modificare filtri',()=>{const m=registro(),form=nodes(m.open()).find(n=>n.type==='PreventivoManualePanel');form.props.chiudi();assert(!m.find('PreventivoManualeFocus'));assert.equal(m.p.registroCerca,'Pidatella')});
test('Registro: ingresso e ritorno non invocano salvataggio',()=>{const m=registro();m.open().props.onChiudi();assert.equal(m.writes(),0)});
test('focus Registro inoltra etichetta e usa isolamento VistaOperativa esistente',()=>{const exports={};vm.runInNewContext(compile(read('app/components/PreventivoManualeFocus.tsx')),{exports,require:id=>id==='react/jsx-runtime'?{jsx,jsxs:jsx}:{default:'vista'}});assert.equal(exports.default({contesto:'Registro',etichettaRitorno:'← Torna al Registro',children:null}).props.etichettaRitorno,'← Torna al Registro');assert(read('app/components/VistaOperativa.tsx').includes('display: none !important'))});
