/* eslint-disable @typescript-eslint/no-require-imports -- Offline focus regressions. */
const contesti = require('./contestiPannelliFixture.cjs')
require('../engines/preventivo-generation/supporto-tsx.cjs')
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path'),vm=require('vm'),ts=require('typescript'),cp=require('child_process'),crypto=require('crypto');
const {id,packet,digest}=require('../engines/variante-fonti/fixture.cjs'),read=f=>fs.readFileSync(f,'utf8'),jsx=(type,props)=>({type,props}),nodes=x=>x==null?[]:Array.isArray(x)?x.flatMap(nodes):typeof x==='object'?[x,...nodes(x.props?.children)]:[],text=x=>x==null?'':Array.isArray(x)?x.map(text).join(''):typeof x==='object'?text(x.props?.children):String(x),tick=()=>new Promise(r=>setImmediate(r));
function mount(soloManuale=false,generaMock=false){let slots=[],cursor=0,effects=[],deps=[],clean=[],confirm=true,writes=[],reads=[],saved=0;const listeners=new Set(),p=packet([]),snap={lettura:{fonti:p,analisi:null},contratto:{id:id(14),voci:[{id:'1',descrizione:'Contratto',quantita:10,prezzo_unitario:20,unita_misura:'m²',quantita_riducibile:8}]},firma:digest('s'),genealogia:{cantiere_id:p.cantiere_id,variante_id:p.variante.id,preventivo_contrattuale_id:id(14),sopralluogo_origine_id:null}};
const react={
  useMemo(fn,d){
    const i=cursor++
    if(!deps[i]||d.some((v,j)=>!Object.is(v,deps[i][j]))){deps[i]=d;slots[i]=fn()}
    return slots[i]
  },
  useMemo:calcola=>calcola(),useState:init=>{const i=cursor++;if(!(i in slots))slots[i]=typeof init==='function'?init():init;return[slots[i],v=>slots[i]=typeof v==='function'?v(slots[i]):v]},useRef:init=>{const i=cursor++;return slots[i]??(slots[i]={current:init})},useEffect:(f,d)=>{const i=cursor++;if(!deps[i]||d.some((v,j)=>v!==deps[i][j])){deps[i]=d;effects.push(()=>{clean[i]?.();clean[i]=f()})}}};
const db={rpc:async(name,args)=>{if(name==='leggi_contesto_preventivo_integrativo'){reads.push(name);return{data:snap,error:null}}if(name==='versione_prezzi_artecna')return{data:{utente:id(1),totale:0,versione:'a'.repeat(32)},error:null};if(name==='leggi_memoria_prezzi_preventivo')return{data:[],error:null};writes.push({name,args});return{data:{preventivo_id:args.p_richiesta_id,variante_id:args.p_variante_id},error:null}},from:()=>{const q={};for(const op of ['select','eq','order','range','in','gt'])q[op]=()=>q;q.then=f=>Promise.resolve({data:[],error:null}).then(f);return q}};
db.auth={getSession:async()=>({data:{session:{access_token:'mock-token',user:{id:id(1)}}},error:null})};
const props={supabase:db,varianteId:p.variante.id,soloManuale,metadatiManuali:{cliente:'Test',titolo:'Integrativo',data:'2026-11-04'},onSalvato:()=>saved++},file='app/components/VariantePreventivoIntegrativoPanel.tsx',exports={};vm.runInNewContext(ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,{exports,crypto:crypto.webcrypto,Error,console,window:{confirm:()=>confirm,addEventListener:(_n,f)=>listeners.add(f),removeEventListener:(_n,f)=>listeners.delete(f)},require:n=>contesti[n]??(n==='react'?react:n==='react/jsx-runtime'?{jsx,jsxs:jsx}:n.startsWith('./')?{__esModule:true,default:n}:require(path.resolve('app/components',n))),fetch:async()=>{if(!generaMock)throw Error('AI non consentita');return{ok:true,json:async()=>({descrizione_intervento:'Mock generato',integrativo:{firma:snap.firma},voci:[{descrizione:'Voce mock',unita_misura:'m²',quantita:2,prezzo_unitario:15,operazione:'nuova',riferimento_preventivo_lavorazione_id:null,da_verificare:true,note:''}]})}}});
const render=()=>{cursor=0;const t=exports.default(props);for(const f of effects.splice(0))f();return t},button=(t,name)=>nodes(t).find(n=>n.type==='button'&&text(n)===name),focus=()=>nodes(render()).find(n=>n.type==='./PreventivoManualeFocus'),editor=()=>nodes(render()).find(n=>n.type==='./RevisionePreventivoAiPanel'),open=async()=>{button(render(),'Compila manualmente').props.onClick();await tick();return focus()};return{props,snap,db,render,focus,editor,open,writes,reads,listeners,button,setConfirm:v=>confirm=v,saved:()=>saved}}
test('apertura manuale da variante riusa focus e stesso editor',async()=>{const m=mount(),f=await m.open();a.equal(f.props.titolo,'Revisione preventivo integrativo');a.equal(f.props.etichettaRitorno,'← Torna alla preparazione');a(m.editor());a.equal(m.writes.length,0)});
test('ingresso annidato ritorna al preventivo manuale',async()=>{const m=mount(true),f=await m.open();a.equal(f.props.etichettaRitorno,'← Torna alla preparazione');const p=m.props;f.props.onChiudi();a(!m.focus());a.strictEqual(m.props,p)});
test('Torna preserva conferma esistente: rifiuto conserva revisione, consenso chiude',async()=>{const m=mount(),f=await m.open();m.setConfirm(false);f.props.onChiudi();a(m.focus());m.setConfirm(true);m.focus().props.onChiudi();a(!m.focus());a.equal(m.writes.length,0)});
test('protezione beforeunload attiva durante revisione, rimossa alla chiusura',async()=>{const m=mount();await m.open();a.equal(m.listeners.size,1);m.focus().props.onChiudi();m.render();a.equal(m.listeners.size,0)});
test('Chiudi editor conserva stessa conferma e reset visibilita',async()=>{const m=mount();await m.open();m.setConfirm(false);m.editor().props.setMostraRevisionePreventivoAi(false);a(m.focus());m.setConfirm(true);m.editor().props.setMostraRevisionePreventivoAi(false);a(!m.focus())});
test('contratto, sorgenti e variante restano identici, nessuna scrittura in ingresso/uscita',async()=>{const m=mount(),snapshot=JSON.stringify(m.snap),id=m.props.varianteId;await m.open();a.equal(m.editor().props.integrativo.id,m.snap.contratto.id);m.focus().props.onChiudi();a.equal(m.props.varianteId,id);a.equal(JSON.stringify(m.snap),snapshot);a.equal(m.writes.length,0);a.deepEqual(m.reads,['leggi_contesto_preventivo_integrativo'])});
test('Conferma usa writer originale, stesso payload e callback; chiude dopo successo',async()=>{const m=mount();await m.open();m.editor().props.setVociPreventivoAi([{descrizione:'Voce',unita_misura:'m²',quantita:2,prezzo_unitario:15,operazione:'nuova',riferimento_preventivo_lavorazione_id:null,revisione_confermata:true,da_verificare:false,origine_documento:'manuale'}]);const rows=m.editor().props.vociPreventivoAi;await m.editor().props.salvaRevisionePreventivoAi();a.equal(m.writes.length,1);const w=m.writes[0];a.equal(w.name,'salva_preventivo_integrativo_manuale');a.equal(w.args.p_variante_id,m.props.varianteId);a.strictEqual(w.args.p_voci,rows);a.equal(w.args.p_firma,m.snap.firma);a.equal(w.args.p_metadati.cliente,'Test');a.equal(m.saved(),1);a(!m.focus())});
test('Torna è bloccato durante il salvataggio, poi si può uscire senza ripetere una scrittura incerta', async () => {
  const m = mount()
  await m.open()
  m.editor().props.setVociPreventivoAi([{descrizione:'Voce',unita_misura:'m²',quantita:2,prezzo_unitario:15,operazione:'nuova',riferimento_preventivo_lavorazione_id:null,revisione_confermata:true,da_verificare:false}])
  const calls = []
  let release
  const pending = new Promise(resolve => { release = resolve })
  m.db.rpc = name => { calls.push(name); return pending }
  const work = m.editor().props.salvaRevisionePreventivoAi()
  a.equal(m.focus().props.occupata, true)
  m.focus().props.onChiudi()
  a(m.focus())
  m.editor().props.setMostraRevisionePreventivoAi(false)
  a(m.focus())

  release({error:{message:'Errore controllato'}})
  await work
  const focus = m.focus()
  a.equal(focus.props.occupata, false)
  a.equal(nodes(focus).find(n => n.type === 'fieldset').props.disabled, true)
  a.equal(m.editor().props.confermaInCorso, true)
  a.match(m.editor().props.messaggioAi, /Salvataggio non confermato/)
  await m.editor().props.salvaRevisionePreventivoAi()
  a.deepEqual(calls, ['salva_preventivo_integrativo_manuale'])
  a.equal(m.saved(), 0)
  m.setConfirm(false)
  m.focus().props.onChiudi()
  a(m.focus())
  m.setConfirm(true)
  m.focus().props.onChiudi()
  a(!m.focus())
  a.equal(m.button(m.render(),'Compila manualmente').props.disabled, true)
})
test('funzioni asincrone e payload immutati byte per byte rispetto al parent',()=>{const f='app/components/VariantePreventivoIntegrativoPanel.tsx',before=cp.execFileSync('git',['show','HEAD:'+f],{encoding:'utf8'}),after=read(f);function asyncs(s){s=s.replace(/\r\n/g,'\n');const out={},source=ts.createSourceFile(f,s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);function visit(n){if(ts.isFunctionDeclaration(n)&&n.modifiers?.some(m=>m.kind===ts.SyntaxKind.AsyncKeyword))out[n.name.text]=n.getText(source);ts.forEachChild(n,visit)}visit(source);return out}a.deepEqual(asyncs(after),asyncs(before))});
test('editor prezzi, sorgenti, RPC, P2101 e Registro invariati',()=>{for(const f of ['app/components/RevisionePreventivoAiPanel.tsx','app/components/PreventivoManualePanel.tsx','app/components/RegistroPanel.tsx','app/engines','supabase','lib'])a.equal(cp.spawnSync('git',['diff','--quiet','HEAD','--',f]).status,0,f)});
test('focus condiviso conserva titolo, responsive e stato occupato',()=>{const s=read('app/components/PreventivoManualeFocus.tsx');a(s.includes('occupata={occupata}'));a(s.includes('@container preventivo-manuale'));a(s.includes('minWidth: 0'));a(!s.includes('innerWidth'))});
test('focus annidati: CSS nasconde il precedente, logica VistaOperativa invariata',()=>{const f='app/components/VistaOperativa.tsx',s=read(f),before=cp.execFileSync('git',['show','HEAD:'+f],{encoding:'utf8'});a(read('app/components/PreventivoManualeFocus.tsx').includes('[data-attivita-operativa]:has(~ [data-attivita-operativa])'));a.equal(s,before)});

test('generazione solo mock apre lo stesso focus, nessun writer implicito',async()=>{const m=mount(false,true);m.button(m.render(),'Genera Preventivo Integrativo').props.onClick();await tick();m.button(m.render(),'Genera').props.onClick();await tick();await tick();a(m.focus());a.equal(m.editor().props.manuale,false);a.equal(m.editor().props.descrizionePreventivoAi,'Mock generato');a.equal(m.editor().props.vociPreventivoAi.length,1);a.equal(m.writes.length,0);m.focus().props.onChiudi();a(!m.focus());a.equal(m.writes.length,0)});
