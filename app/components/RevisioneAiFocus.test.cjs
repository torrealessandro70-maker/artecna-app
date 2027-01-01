/* eslint-disable @typescript-eslint/no-require-imports -- Offline UI navigation regressions. */
require('../engines/preventivo-generation/supporto-tsx.cjs')
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),cp=require('node:child_process');
const read=p=>fs.readFileSync(p,'utf8'),jsx=(type,props)=>({type,props}),nodes=x=>!x?[]:Array.isArray(x)?x.flatMap(nodes):typeof x==='object'?[x,...nodes(x.props?.children)]:[];
const compile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
const text = x => Array.isArray(x) ? x.map(text).join('') : x?.props ? text(x.props.children) : typeof x === 'string' ? x : ''
const modules = {
  '../quotes/preferences': require('../quotes/preferences'),
  ...require('./contestiPannelliFixture.cjs'),
}
function load(file,react={}){const exports={};vm.runInNewContext(compile(read(file)),{exports,window:{confirm(){throw Error('Unexpected confirm')}},require:id=>modules[id]??(id==='react/jsx-runtime'?{jsx,jsxs:jsx}:id==='react'?react:id.includes('supabaseClient')?{supabase:{}}:{default:id.split('/').pop()})});return exports.default}
function mount(){let states=[],i=0,writes=0;const doc={id:'doc',origine_ai:true,nome_file:'Bozza AI',cantiere:'Pidatella',json_voci_ai:[{descrizione:'Voce',quantita:2,prezzo_unitario:25}],descrizione_ai:'Descrizione',importo_totale:50};const p={sezioneAttiva:'registro',registroTab:'preventivi',registroCerca:'Pidatella',registroFiltroCantiere:'site',registroFiltroDataDa:'2026-01-01',preventivoRegistroEdit:'doc',preventivoRegistroCantiere:doc.cantiere,preventivoRegistroNomeFile:doc.nome_file,preventivoRegistroNote:'',preventivoAiGenerato:null,preventivi:[doc],mostraRevisionePreventivoAi:false,formatMoney:v=>String(v),parseImporto:Number,vociPreventivoAi:[],vociPreventivoAiOriginali:[],salvaRevisionePreventivoAi:()=>writes++,approvaPreventivoAiECreaCantiere:()=>writes++,generaExcelDefinitivoPreventivoAi:()=>writes++};
for(const key of ['MostraRevisionePreventivoAi','VociPreventivoAi','VociPreventivoAiOriginali','DescrizionePreventivoAi','PreventivoAiGenerato'])p['set'+key]=v=>p[key[0].toLowerCase()+key.slice(1)]=v;
const Component=load('app/components/RegistroPanel.tsx',{ useEffect:()=>{}, useState:initial=>{const n=i++;if(!(n in states))states[n]=initial;return[states[n],v=>states[n]=typeof v==='function'?v(states[n]):v]}}),render=()=>{i=0;return Component(p)},registry=()=>nodes(render()).find(n=>n.type==='RegistroPreventiviPanel'),focus=()=>registry().props.pannelloRevisione,listino=[{id:'p1',prezzo_unitario:25}],
 area=(inAttesa=false)=>nodes(focus()).find(n=>n.type?.name==='PrezziRevisione')?.props.children(listino,inAttesa),
 editor=(inAttesa=false)=>nodes(area(inAttesa)).find(n=>n.type==='RevisionePreventivoAiPanel');
const button=()=>{
  const Registry=load('app/components/RegistroPreventiviPanel.tsx')
  return nodes(Registry(registry().props)).find(n=>n.type==='button' && text(n).trim()==='Revisione AI')
}
const open=()=>{
  const review = button()
  assert(review)
  assert.equal(nodes(review).find(n=>n.type==='IconaApp').props.nome,'Bot')
  assert.equal(review.props.disabled,false)
  review.props.onClick()
  return focus()
}
return{p,doc,render,registry,focus,editor,area,listino,button,open,writes:()=>writes}}
test('Revisione AI disabilitata con testata modificata o operazione in corso',()=>{
  const m=mount()
  m.p.preventivoRegistroNote='Modifica locale'
  assert.equal(m.button().props.disabled,true)
  m.p.preventivoRegistroNote=''
  m.p.preventivoOccupato=true
  assert.equal(m.button().props.disabled,true)
  assert.equal(m.writes(),0)
})
test('azione reale Revisione AI apre focus e seleziona documento',()=>{const m=mount(),f=m.open();assert.equal(f.type,'PreventivoManualeFocus');assert.equal(f.props.titolo,'Revisione AI');assert.equal(f.props.etichettaRitorno,'← Torna al Registro');assert.strictEqual(m.p.preventivoAiGenerato,m.doc)});
test('riusa editor AI esistente con stesse righe, originali e descrizione',()=>{const m=mount();m.open();const e=m.editor();assert.strictEqual(e.props.vociPreventivoAi,m.p.vociPreventivoAi);assert.strictEqual(e.props.vociPreventivoAiOriginali,m.p.vociPreventivoAiOriginali);assert.equal(e.props.vociPreventivoAi[0].quantita,2);assert.equal(e.props.vociPreventivoAi[0].prezzo_unitario,25);assert.equal(e.props.descrizionePreventivoAi,'Descrizione')});
test('durante la rilettura del catalogo righe e contesto sono conservati e il salvataggio resta bloccato',()=>{
 const m=mount();m.open()
 assert.strictEqual(m.editor().props.prezziRiferimento,m.listino)
 assert.strictEqual(m.editor(true).props.vociPreventivoAi,m.p.vociPreventivoAi)
 assert.equal(m.area(true).props.disabled,true)
 assert.equal(m.editor(true).props.confermaInCorso,true)
 assert(!m.area().props.disabled)
 assert.equal(m.writes(),0)
})
test('Torna chiude solo focus, mantiene ricerca/filtri/record e righe',()=>{const m=mount(),f=m.open(),rows=m.p.vociPreventivoAi;f.props.onChiudi();assert.equal(m.focus(),null);assert.equal(m.p.registroTab,'preventivi');assert.equal(m.p.registroCerca,'Pidatella');assert.equal(m.p.registroFiltroCantiere,'site');assert.equal(m.p.registroFiltroDataDa,'2026-01-01');assert.equal(m.p.preventivoRegistroEdit,'doc');assert.strictEqual(m.p.preventivoAiGenerato,m.doc);assert.strictEqual(m.p.vociPreventivoAi,rows)});
test('Salva e export usano callback originali e non chiudono la revisione',()=>{const m=mount();m.open();const e=m.editor();assert.strictEqual(e.props.salvaRevisionePreventivoAi,m.p.salvaRevisionePreventivoAi);assert.strictEqual(e.props.generaExcelDefinitivoPreventivoAi,m.p.generaExcelDefinitivoPreventivoAi);e.props.salvaRevisionePreventivoAi();assert(m.focus())});
test('Approva resta disponibile e passa record originale al callback esistente',()=>{const m=mount();let selected;m.p.approvaPreventivoAiECreaCantiere=v=>selected=v;m.open();nodes(m.area()).find(n=>n.type==='button').props.onClick();assert.strictEqual(selected,m.doc);assert(m.focus())});
test('Approva conserva esclusioni approvato, integrativo e riga non in modifica',()=>{for(const mode of ['approvato','integrativo','non-selezionato']){const m=mount();m.open();if(mode==='approvato')m.doc.approvato=true;if(mode==='integrativo')m.doc.natura='integrativo';if(mode==='non-selezionato')m.p.preventivoRegistroEdit=null;assert(!nodes(m.area()).some(n=>n.type==='button'),mode)}});
test('Chiudi usa stesso setter e non introduce conferme nuove',()=>{const m=mount();m.open();assert.strictEqual(m.editor().props.setMostraRevisionePreventivoAi,m.p.setMostraRevisionePreventivoAi);m.editor().props.setMostraRevisionePreventivoAi(false);assert.equal(m.focus(),null)});
test('ingresso e uscita non invocano writer',()=>{const m=mount();m.open().props.onChiudi();assert.equal(m.writes(),0)});
test('contesto fuori Registro non crea un nuovo ingresso dal cantiere',()=>{const m=mount();m.p.sezioneAttiva='cantieri';assert.equal(m.render(),null)});
test('focus funziona anche per bozza selezionata da documento fuori elenco',()=>{const m=mount();m.open();m.p.preventivi=[];assert(m.editor());assert.equal(m.focus().props.contesto,'Registro · Preventivi')});
test('titolo configurabile e isolamento riusano VistaOperativa',()=>{const Focus=load('app/components/PreventivoManualeFocus.tsx');const child={type:'editor',props:{}},tree=Focus({titolo:'Revisione AI',etichettaRitorno:'← Torna al Registro',children:child});assert.equal(tree.type,'VistaOperativa');assert.equal(tree.props.titolo,'Revisione AI');assert.strictEqual(nodes(tree).find(n=>n.type==='editor'),child);assert(read('app/components/VistaOperativa.tsx').includes('display: none !important'))});
test('responsive riutilizza container query e impilamento certificati',()=>{const s=read('app/components/PreventivoManualeFocus.tsx');assert(s.includes('@container preventivo-manuale (max-width: 1100px)'));assert(s.includes('minWidth: 0'));assert(s.includes('overflow-wrap: anywhere'));assert(!s.includes('innerWidth'))});
test('editor, calcoli, AI, writer, approvazione e dati invariati',()=>{for(const f of ['app/components/RevisionePreventivoAiPanel.tsx','app/components/RegistroPreventiviPanel.tsx','app/components/PreventivoManualePanel.tsx','app/components/VistaOperativa.tsx','app/engines','supabase','lib'])assert.equal(cp.spawnSync('git',['diff','--quiet','HEAD','--',f]).status,0,f)});
