/* eslint-disable @typescript-eslint/no-require-imports -- Offline UI navigation tests. */
const {test}=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm'), ts=require('typescript');
const read=f=>fs.readFileSync('app/components/'+f,'utf8');
const nodes=x=>!x?[]:Array.isArray(x)?x.flatMap(nodes):typeof x==='object'?[x,...nodes(x.props?.children)]:[];
const text=x=>!x?'':Array.isArray(x)?x.map(text).join(''):typeof x==='object'?text(x.props?.children):String(x);
const button=(tree,label)=>nodes(tree).find(n=>n.type==='button' && (n.props['aria-label'] ?? text(n).trim())===label);
function mount(file='CantieriElencoPanel.tsx'){const state=[];let cursor=0;const focus=()=>null;const p={cantieri:file==='RegistroCantieriPanel.tsx'?[{id:'c1',nome:'Pidatella',preventivo:100}]:[],preventivi:[],registroCerca:'Pidatella',formatMoney:String,cantiereRegistroEdit:null,preparaModificaRegistroCantiere(c){p.cantiereRegistroEdit=c.id;p.cantiereRegistroNome=c.nome},annullaModificaRegistroCantiere(){p.cantiereRegistroEdit=null;p.cantiereRegistroNome=''},salvaModificaRegistroCantiere(){assert.fail('unexpected write')},ricercaCantiere:'Pidatella',nomeCantiere:'',preventivoCantiereInput:'',mostraCantieriConclusi:true,aggiungiCantiere(){assert.fail('unexpected write')},setNomeCantiere(v){p.nomeCantiere=v},setRicercaCantiere(v){p.ricercaCantiere=v},setPreventivoCantiereInput(v){p.preventivoCantiereInput=v}};const exports={};vm.runInNewContext(ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,require(id){if(id==='react')return {useMemo:f=>f(),useRef:()=>({current:null}),useState:init=>{const i=cursor++;if(!(i in state))state[i]=init;return[state[i],v=>state[i]=v]}};if(id==='react/jsx-runtime')return{jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};if(id==='./VistaOperativa')return{default:focus};return{mappaPreventiviElenco:()=>new Map()}}});const render=()=>{cursor=0;return exports.default(p)};const open=()=>{button(render(),file==='RegistroCantieriPanel.tsx'?'Modifica cantiere':'Nuovo cantiere').props.onClick();return nodes(render()).find(n=>n.type===focus)};return{p,render,open,focus};}
test('Nuovo cantiere apre VistaOperativa con ritorno ai cantieri',()=>{const m=mount(),f=m.open();assert.equal(f.props.titolo,'Nuovo cantiere');assert.equal(f.props.etichettaRitorno,'← Torna ai cantieri');assert(f.props.ritornoFocusRef)});
test('ritorno conserva ricerca, conclusi e importo locale senza scritture',()=>{const m=mount();m.p.preventivoCantiereInput='123';m.open().props.onChiudi();assert(!nodes(m.render()).some(n=>n.type===m.focus));assert.equal(m.p.ricercaCantiere,'Pidatella');assert.equal(m.p.mostraCantieriConclusi,true);assert.equal(m.p.preventivoCantiereInput,'123')});
test('Aggiungi chiama una volta il callback originale e conserva la bozza senza esito',async()=>{
  const m=mount()
  let chiamate=0
  m.p.aggiungiCantiere=async()=>{chiamate++}
  const f=m.open()
  const aggiungi=button(f,'Aggiungi')
  assert.equal(aggiungi.props.disabled,true)
  await aggiungi.props.onClick()
  assert.equal(chiamate,0)
  nodes(f).find(n=>n.type==='input'&&n.props.placeholder==='Nome cantiere').props.onChange({target:{value:'Prova'}})
  const bozza=nodes(m.render()).find(n=>n.type===m.focus)
  assert.equal(button(bozza,'Aggiungi').props.disabled,false)
  assert(!button(bozza,'Annulla'))
  await button(bozza,'Aggiungi').props.onClick()
  assert.equal(chiamate,1)
  assert(nodes(m.render()).some(n=>n.type===m.focus))
  assert.equal(m.p.nomeCantiere,'Prova')
});
test('form responsive usa wrapping e box sizing senza larghezze viewport',()=>{const s=read('CantieriElencoPanel.tsx');assert(s.includes("flexWrap: 'wrap'"));assert(s.includes("maxWidth: '100%', boxSizing: 'border-box'"));assert(!s.includes('innerWidth'))});

test('Registro: click modifica apre soltanto il form nella VistaOperativa',()=>{const m=mount('RegistroCantieriPanel.tsx'),f=m.open();assert.equal(f.props.titolo,'Modifica cantiere');assert.equal(f.props.contesto,'Pidatella');assert.equal(f.props.etichettaRitorno,'← Torna al cantiere');assert(!text(f).includes('Registro cantieri'))});
test('Registro: Torna conserva ricerca, selezione e bozza senza chiamare Annulla',()=>{const m=mount('RegistroCantieriPanel.tsx'),f=m.open();m.p.cantiereRegistroNome='Bozza';f.props.onChiudi();assert(!nodes(m.render()).some(n=>n.type===m.focus));assert.equal(m.p.registroCerca,'Pidatella');assert.equal(m.p.cantiereRegistroEdit,'c1');assert.equal(m.p.cantiereRegistroNome,'Bozza')});
test('Registro: Salva usa stesso callback e stesso id',()=>{const m=mount('RegistroCantieriPanel.tsx');let received;m.p.salvaModificaRegistroCantiere=id=>received=id;const f=m.open();button(f,'Salva modifiche').props.onClick();assert.equal(received,'c1')});
test('Registro: Annulla usa callback originale e reset originale chiude focus',()=>{const m=mount('RegistroCantieriPanel.tsx'),f=m.open();const cancel=button(f,'Annulla modifiche');assert.strictEqual(cancel.props.onClick,m.p.annullaModificaRegistroCantiere);cancel.props.onClick();assert.equal(m.p.cantiereRegistroNome,'');assert(!nodes(m.render()).some(n=>n.type===m.focus))});
test('Registro: successo e errore rimangono governati dal callback originale',()=>{const m=mount('RegistroCantieriPanel.tsx');m.open();assert(nodes(m.render()).some(n=>n.type===m.focus));m.p.cantiereRegistroEdit=null;assert(!nodes(m.render()).some(n=>n.type===m.focus))});
test('responsive Registro: campi impilati secondo spazio utile del contenitore',()=>{const s=read('RegistroCantieriPanel.tsx');assert(s.includes('@container registro-cantieri (max-width: 900px)'));assert(s.includes("containerType: 'inline-size'"));assert(!s.includes('@media (max-width: 700px)'));assert(s.includes("content: 'Nome'"));assert(s.includes('box-sizing: border-box'));});

test('handler creazione, salvataggio, annulla, prompt scheda e Rapportini invariati',()=>{const cp=require('node:child_process');for(const f of ['app/components/RapportiniPanel.tsx','app/components/RapportiniCantierePanel.tsx'])assert.equal(cp.spawnSync('git',['diff','--quiet','HEAD','--',f]).status,0,f)});

test('Registro: elenco e modifica hanno contenitori indipendenti per lo stesso layout responsive',()=>{const m=mount('RegistroCantieriPanel.tsx');for(const tree of [m.render(),m.open()]){assert(nodes(tree).some(n=>n.props?.style?.containerType==='inline-size'&&n.props.style.containerName==='registro-cantieri'));assert(nodes(tree).some(n=>n.type==='table'&&n.props.className==='registro-cantieri-tabella'))}});
test('fix responsive non cambia nessun handler JSX del Registro',()=>{const cp=require('node:child_process');const handlers=s=>{const ast=ts.createSourceFile('panel.tsx',s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),out=[];const walk=n=>{if(ts.isJsxAttribute(n)&&/^(onClick|onChange)$/.test(n.name.text))out.push(n.getText(ast));ts.forEachChild(n,walk)};walk(ast);return out.sort()};assert.deepEqual(handlers(read('RegistroCantieriPanel.tsx')),handlers(cp.execFileSync('git',['show','HEAD:app/components/RegistroCantieriPanel.tsx']).toString()))});
