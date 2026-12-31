/* eslint-disable @typescript-eslint/no-require-imports -- Offline navigation regression. */
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),cp=require('node:child_process')
const jsx=(type,props)=>({type,props}),nodes=x=>Array.isArray(x)?x.flatMap(nodes):x?.props?[x,...nodes(x.props.children)]:[],txt=x=>Array.isArray(x)?x.map(txt).join(''):x?.props?txt(x.props.children):typeof x==='string'?x:''
function load(file,hooks,imports={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,require:n=>n==='react'?hooks:n==='react/jsx-runtime'?{jsx,jsxs:jsx}:imports[n]||(n==='./avvio/ModuliAbbonamento'?{useModulo:()=>()=>false}:{default:n}),window:{confirm:()=>true}});return exports}
const f='app/components/PreventivoSopralluogoFocus.tsx',docs=[{id:'pA',sopralluogo_id:'A',cantiere:'C',origine_ai:true},{id:'pB',sopralluogo_id:'B',cantiere:'C',origine_ai:false}],hooks={useState:v=>[typeof v==='function'?v():v,()=>{}],useEffect:()=>{},useMemo:f=>f()}
test('resolver usa solo sopralluogo_id autorevole, mai titolo/cantiere o primo array',()=>{const m=load(f,hooks);a.deepEqual(Array.from(m.preventiviDelSopralluogo(docs,'B')), [docs[1]]);a.equal(m.preventiviDelSopralluogo(docs,'C').length,0);a.equal(m.preventiviDelSopralluogo([{sopralluogo_id:'A'}],'A').length,0)})
test('zero documenti: inizio esistente in focus, nessuna generazione al render',()=>{let calls=0;const tree=load(f,hooks).default({sopralluogo:{id:'X',cliente:'Cliente'},preventivi:docs,iniziale:{type:'existing-actions',props:{}},onChiudi:()=>calls++,children:()=>{throw Error('Non deve aprire documenti')}});a.equal(tree.props.titolo,'Preventivo');a.equal(tree.props.etichettaRitorno,'← Torna a Sopralluoghi');a(nodes(tree).some(n=>n.type==='existing-actions'));a.equal(calls,0)})
test('uno: apre esattamente il documento associato e ne conserva origine/stato/UUID',()=>{let opened;load(f,hooks).default({sopralluogo:{id:'B'},preventivi:docs,children:p=>{opened=p}});a.equal(opened,docs[1]);a.equal(opened.origine_ai,false)})
test('più documenti: nessuna priorità silenziosa, scelta per UUID poi editor esistente',()=>{let selected=null,opened;const h={useState:()=>[selected,v=>selected=v]},render=()=>load(f,h).default({sopralluogo:{id:'A'},preventivi:[...docs,{...docs[0],id:'pA2'}],children:p=>{opened=p}});let tree=render();a.equal(opened,undefined);const buttons=nodes(tree).filter(n=>n.type==='button');a.equal(buttons.length,2);buttons[1].props.onClick();render();a.equal(opened.id,'pA2')})
test('ritorno chiude solo focus e nessuna mutazione dei dati',()=>{let closed=0;const snapshot=JSON.stringify(docs);const t=load(f,hooks).default({sopralluogo:{id:'A'},preventivi:docs,children:()=>null,onChiudi:()=>closed++});t.props.onChiudi();a.equal(closed,1);a.equal(JSON.stringify(docs),snapshot)})
test('riga A e B inviano UUID differenti, PDF usa callback dedicata', () => {
  let i = 0, stopped = 0
  const ids = [], pdf = [], IconaApp = () => null
  const h = { ...hooks, useState: v => [i++ === 1 ? ['A', 'B'] : v, () => {}] }
  const m = load('app/components/SopralluoghiList.tsx', h, { '../design/IconaApp': { IconaApp } })
  const tree = m.default({
    sopralluoghi: [{ id: 'A' }, { id: 'B' }], mostraElencoSopralluoghi: false,
    onApriPreventivo: id => ids.push(id), onApriPdf: id => pdf.push(id),
    buttonPrimary: {}, buttonSecondary: {},
  })
  const buttons = label => nodes(tree).filter(n => n.type === 'button' && txt(n).trim() === label)
  const preventivi = buttons('Preventivo'), documenti = buttons('PDF')
  a.equal(preventivi.length, 2)
  a.equal(documenti.length, 2)
  const event = { stopPropagation() { stopped++ } }
  for (const b of preventivi) {
    a(nodes(b).some(n => n.type === IconaApp && n.props.nome === 'Bot'))
    b.props.onClick(event)
  }
  a.equal(stopped, 2)
  a.deepEqual(ids, ['A', 'B'])
  a.deepEqual(pdf, [])
  for (const b of documenti) b.props.onClick(event)
  a.deepEqual(pdf, ['A', 'B'])
  a.deepEqual(ids, ['A', 'B'])
})
test('ingresso Registro riusa componenti canonici e non usa AI globale di altro documento',()=>{const calls=[],base={documentoIngresso:docs[1],sezioneAttiva:'registro',registroTab:'preventivi',preventivi:docs,preventivoAiGenerato:docs[0],mostraRevisionePreventivoAi:true};for(const name of ['Edit','Cantiere','NomeFile','Importo','Note'])base['setPreventivoRegistro'+name]=v=>calls.push(v);const tree=load('app/components/RegistroPanel.tsx',{...hooks,useEffect:f=>f()}).default(base);const table=nodes(tree).find(n=>n.type==='./RegistroPreventiviPanel');a(table);a.equal(table.props.preventivi[0],docs[1]);a.equal(table.props.preventivoAiGenerato,null);a.equal(table.props.mostraRevisionePreventivoAi,false);a.equal(calls[0],'pB');a(!nodes(tree).some(n=>n.type==='./RegistroHeaderToolbar'))})
test('stesso documento AI verificato può aprire la revisione canonica', () => {
  const panel = load('app/components/RegistroPanel.tsx', hooks, {
    '../engines/preventivo/salvataggio': load('app/engines/preventivo/salvataggio.ts', hooks),
  })
  const doc = { ...docs[0], json_voci_ai: [{ revisione_artecna: 3 }] }
  const render = ingresso => {
    const tree = panel.default({
      documentoIngresso: ingresso, sezioneAttiva: 'registro', registroTab: 'preventivi',
      preventivi: [ingresso, docs[1]], preventivoAiGenerato: ingresso, mostraRevisionePreventivoAi: true,
    })
    const table = nodes(tree).find(n => n.type === './RegistroPreventiviPanel')
    a.equal(table.props.preventivoAiGenerato, ingresso)
    a.equal(table.props.mostraRevisionePreventivoAi, true)
    const revisione = table.props.pannelloRevisione
    const prezzi = nodes(revisione).find(n => n.type?.name === 'PrezziRevisione')
    a(prezzi, 'la revisione attende le voci del prezzario')
    const apri = attesa => prezzi.props.children([], attesa)
    a.equal(nodes(apri(true)).find(n => n.type === 'fieldset').props.disabled, true)
    return [revisione, apri(false)]
  }
  const revisione = render(doc)
  a(nodes(revisione).some(n => n.type === './RevisionePreventivoAiPanel'))
  a(nodes(revisione).some(n => n.type === 'p' && n.props.children.includes(3)))
  a.equal(nodes(revisione).find(n => n.type === 'fieldset').props.disabled, false)
  const bloccata = render({ ...doc, stato_preventivo: 'creazione_cantiere:in_corso' })
  a.equal(nodes(bloccata).find(n => n.type === 'fieldset').props.disabled, true)
})
test('generazione resta solo azione esplicita, nel componente originale',()=>{let generated=[];const h={...hooks,useState:v=>[typeof v==='boolean'?true:v,()=>{}]},tree=load('app/components/SopralluogoAzioniPreventivo.tsx',h).default({soloPreventivo:true,sopralluogoAperto:{id:'B'},generaPreventivoDaSopralluogo:s=>generated.push(s.id),buttonPrimary:{}});a.deepEqual(generated,[]);const generate=nodes(tree).find(n=>n.type==='button'&&txt(n).trim()==='Genera Preventivo');generate.props.onClick();a.deepEqual(generated,['B']);a(!txt(tree).includes('Esporta PDF'))})
test('generatori Preventivo, writer e responsive certificato invariati',()=>{const p='app/page.tsx',old=cp.execFileSync('git',['show','HEAD:'+p],{encoding:'utf8'}),now=fs.readFileSync(p,'utf8');for(const [start,end] of [['const generaPreventivoDaSopralluogo','const convertiSopralluogoInCantiere']]){const take=s=>s.slice(s.indexOf(start),s.indexOf(end,s.indexOf(start)+start.length));a.equal(take(now),take(old))}const path='app/components/SopralluoghiList.tsx',before=cp.execFileSync('git',['show','HEAD:'+path],{encoding:'utf8'}),after=fs.readFileSync(path,'utf8');a.equal(after.match(/<style>[\s\S]*?<\/style>/)[0],before.match(/<style>[\s\S]*?<\/style>/)[0]);a(!fs.readFileSync(f,'utf8').includes('supabase'));a(now.includes('onApriPreventivo={(id: string)'))})

test('etichette consultazione Registro contestuali senza alterare etichette editor',()=>{const s=fs.readFileSync(f,'utf8');a(s.includes("content: 'Cantiere'"));a(s.includes("content: 'Nome file'"));a(s.includes('.preventivo-sopralluogo-registro > div > div > table'));a(fs.readFileSync('app/components/RegistroPanel.tsx','utf8').includes('← Torna al preventivo'))})

test('scelte omonime distinguibili tramite UUID e importo del documento',()=>{const t=load(f,hooks).default({sopralluogo:{id:'A'},preventivi:[docs[0],{...docs[0],id:'pA2',importo_totale:123}],formatMoney:n=>'EUR '+n});const text=txt(t);a(text.includes('pA'));a(text.includes('pA2'));a(text.includes('EUR 123'))})
