/* eslint-disable @typescript-eslint/no-require-imports -- Offline PDF context regressions. */
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),cp=require('node:child_process')
function load(file,extra={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,structuredClone,AbortController,Error,...extra});return exports}
const api=load('app/lib/quadernoPdf.ts'),png=id=>'data:image/png;base64,'+Buffer.from(id).toString('base64')
function renderer(id,present=true,ready=true){const s={id,pronto:ready,presente:present};return{s,export:()=>api.esportaPaginePdf({richiesto:id,stato:()=>s,pagine:['p1','p2'],render:async p=>png(id+p)})}}
test('UUID corretto, ordine e output immutabile',async()=>{const x=await renderer('A').export();a.deepEqual(Array.from(x.pagine),[png('Ap1'),png('Ap2')]);a(Object.isFrozen(x));a(Object.isFrozen(x.pagine))})
test('UUID diverso rifiutato prima del renderer',async()=>{let calls=0;await a.rejects(api.esportaPaginePdf({richiesto:'B',stato:()=>({id:'A',pronto:true,presente:true}),pagine:['p'],render:async()=>{calls++;return png('A')}}));a.equal(calls,0)})
test('loading non equivale a nessun Quaderno',async()=>{await a.rejects(renderer('B',false,false).export());const x=await renderer('B',false,true).export();a.equal(x.quadernoPresente,false);a.equal(x.pagine.length,0)})
test('nessun Quaderno non invoca il renderer né usa pagine residue',async()=>{const x=await api.esportaPaginePdf({richiesto:'B',stato:()=>({id:'B',pronto:true,presente:false}),pagine:['residuoA'],render:()=>{throw Error('Non deve renderizzare')}});a.equal(x.pagine.length,0)})
test('pagina assente, vuota o non PNG: export intero rifiutato',async()=>{for(const result of [null,'','data:image/jpeg;BAD'])await a.rejects(api.esportaPaginePdf({richiesto:'A',stato:()=>({id:'A',pronto:true,presente:true}),pagine:['p'],render:async()=>result}));await a.rejects(api.esportaPaginePdf({richiesto:'A',stato:()=>({id:'A',pronto:true,presente:true}),pagine:[],render:async()=>png('A')}))})
test('cambio A→B durante un await invalida export A',async()=>{const s={id:'A',pronto:true,presente:true};await a.rejects(api.esportaPaginePdf({richiesto:'A',stato:()=>s,pagine:['p1','p2'],render:async()=>{s.id='B';return png('A')}}))})
test('unmount/cancellazione impedisce export tardivo',async()=>{const c=new AbortController();await a.rejects(api.esportaPaginePdf({richiesto:'A',stato:()=>({id:'A',pronto:true,presente:true}),pagine:['p'],signal:c.signal,render:async()=>{c.abort();return png('A')}}))})
function motore(legacy){const page=legacy?cp.execFileSync('git',['show','HEAD:app/page.tsx'],{encoding:'utf8'}):fs.readFileSync('app/page.tsx','utf8'),start=page.indexOf('const generaPdfSopralluogo ='),end=page.indexOf('const normalizzaDataFotoRapportino',start),calls=[];const code=ts.transpileModule(page.slice(start,end)+';exports.genera=generaPdfSopralluogo;', {compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,exports={};const forbidden=new Proxy({},{get(){throw Error('Residuo globale consultato')}});vm.runInNewContext(code,{exports,testataPdf:()=>false,modelloDocumenti:null,supabase:forbidden,fotoDocumentoSopralluogo:async(db,id,tipo)=>{a(legacy);a.equal(tipo,'pdf');return legacy.foto.filter(f=>f.sopralluogo_id===id)},jsPDF:function(){return new Proxy({splitTextToSize:s=>[s]},{get(o,k){if(k in o)return o[k];return(...args)=>calls.push([k,...args])}})},appuntiRefs:legacy?{current:legacy.pagine.map(img=>({getCanvas:()=>({toDataURL:()=>img})}))}:forbidden,fotoSopralluoghi:legacy?legacy.foto:forbidden,firmaCliente:legacy?legacy.firma:forbidden});return{genera:exports.genera,calls}}
async function context(id,present=true){const pages=await renderer(id,present).export();return api.componiContestoPdf(id,{id,cliente:'Cliente '+id,note:'Note '+id,firma_cliente:'FIRMA_'+id},[{sopralluogo_id:id,immagine_base64:'FOTO_'+id}],pages)}
test('A→B→A: PDF riceve esclusivamente firma/foto/appunti del proprio UUID',async()=>{for(const id of ['A','B','A']){const x=await context(id),m=motore();await m.genera(x.sopralluogo,x);const images=m.calls.filter(c=>c[0]==='addImage').map(c=>c[1]);a.deepEqual(images,['FOTO_'+id,'FIRMA_'+id,png(id+'p1'),png(id+'p2')]);a.equal(m.calls.filter(c=>c[0]==='save').length,1)}})
test('A con appunti→B senza appunti: nessun ref/canvas/cache di A',async()=>{await context('A');const b=await context('B',false),m=motore();await m.genera(b.sopralluogo,b);a.equal(b.pagine.length,0);a.deepEqual(m.calls.filter(c=>c[0]==='addImage').map(c=>c[1]),['FOTO_B','FIRMA_B'])})
test('firma/record o foto di UUID diverso rifiutati',async()=>{const pages=await renderer('B').export();a.throws(()=>api.componiContestoPdf('B',{id:'A',firma_cliente:'FIRMA_A'},[],pages));a.throws(()=>api.componiContestoPdf('B',{id:'B'},[{sopralluogo_id:'A'}],pages));a.throws(()=>api.componiContestoPdf('A',{id:'A'},[],pages))})
test('assenza firma/foto non genera immagini fittizie',async()=>{const x=api.componiContestoPdf('B',{id:'B'},[],await renderer('B',false).export()),m=motore();await m.genera(x.sopralluogo,x);a.equal(m.calls.filter(c=>c[0]==='addImage').length,0)})
test('snapshot non conserva oggetti mutabili del chiamante',async()=>{const record={id:'A',firma_cliente:'FIRMA_A'},foto=[{sopralluogo_id:'A',immagine_base64:'FOTO_A'}],x=api.componiContestoPdf('A',record,foto,await renderer('A').export());record.firma_cliente='B';foto[0].immagine_base64='B';a.equal(x.firma,'FIRMA_A');a.equal(x.foto[0].immagine_base64,'FOTO_A');a(Object.isFrozen(x.foto[0]))})
test('renderer unico: rasterizzazione spostata senza duplicare disegni o cambiare conversione',()=>{const file='app/components/SopralluogoAppunti.tsx',old=cp.execFileSync('git',['show','HEAD:'+file],{encoding:'utf8'}),now=fs.readFileSync(file,'utf8'),canvas=s=>{const start=s.indexOf('    const canvas =',s.indexOf('const rasterizzaPaginaQuaderno')),end=s.indexOf('  return { immaginePng, layout }',start);a(start>=0&&end>start);return s.slice(start,end)},b=canvas(old),n=canvas(now);a.equal(n.replace(/\s/g,''),b.replace(/\s/g,''));a.equal((now.match(/await Canvg.fromString/g)||[]).length,1);a(now.includes('(richiestaExportPdf ? exportRootRef.current : document)?.querySelector'));a(now.includes('await attendiPagineMontate'));a(now.includes('rasterizzaPaginaQuaderno(pagina, true)'))})
test('mode export blocca autosave, writer e scorciatoie; non esegue RPC del journal',()=>{const s=fs.readFileSync('app/components/SopralluogoAppunti.tsx','utf8');a(s.includes('if (soloFile || richiestaExportPdf || !documentoId'));a(s.includes('richiestaExportPdf || progettoQuadernoId || richiamoAperto'));a(s.includes('if (!notaVisibile || richiestaExportPdf) return'));a(s.includes('if (!richiestaExportPdf && !progettoQuadernoId && !importazioneFile)'));const c=fs.readFileSync('app/components/PdfSopralluogoFocus.tsx','utf8');a(!/\.(insert|update|upsert|upload|remove|rpc)\(/.test(c));a(c.includes('componiContestoPdf'));a(c.includes('if (!attivo.current) return'))})
test('callback righe A/B e prevenzione fallback globale',()=>{const s=fs.readFileSync('app/components/SopralluoghiList.tsx','utf8');a(s.includes('onApriPdf?.(String(s.id))'));a(!s.includes("PDF sopralluogo: azione in arrivo"));const p=fs.readFileSync('app/page.tsx','utf8');a(p.includes('contestoPdf ? contestoPdf.pagine : appuntiRefs.current'));const c=fs.readFileSync('app/components/PdfSopralluogoFocus.tsx','utf8');a(!c.includes('appuntiRefs'));a(!c.includes('firmaCliente'))})
test('Preventivo, workflow economici e responsive non modificati',()=>{a.equal(cp.spawnSync('git',['diff','--quiet','HEAD','--','app/components/PreventivoSopralluogoFocus.tsx','app/components/RegistroPanel.tsx','app/engines/quaderno/persistenza.ts','supabase','app/api',
  ':(exclude)supabase/migrations/20261231000500_diritto_interventi.sql',
  ':(exclude)supabase/migrations/20261231000600_anteprime_sopralluoghi.sql',
  ':(exclude)supabase/migrations/20261231000700_sincronizza_avvio.sql',
  ':(exclude)supabase/migrations/20270101000100_timbra_privata.sql',
  ':(exclude)supabase/migrations/20270101000200_portale_legacy_privato.sql',
  ':(exclude)supabase/migrations/20270101000300_protezione_aziendale.sql',
  ':(exclude)app/api/analizza-rapportino/route.ts',
  ':(exclude)app/api/analizza-rapportino/sessione.ts',
  ':(exclude)app/api/rapportino/salva/route.ts',
  ':(exclude)app/api/rapportino/stato/route.ts',
  ':(exclude)app/api/timbra/route.ts',
  ':(exclude)supabase/migrations/20261231000800_protezione_sopralluoghi.sql',
  ':(exclude)app/api/sopralluoghi/anteprima/route.ts']).status,0);const file='app/components/SopralluoghiList.tsx',b=cp.execFileSync('git',['show','HEAD:'+file],{encoding:'utf8'}),n=fs.readFileSync(file,'utf8');a.equal(n.match(/<style>[\s\S]*?<\/style>/)[0],b.match(/<style>[\s\S]*?<\/style>/)[0])})

test('strumenti e writer del Quaderno invariati, le foto di stampa e analisi si leggono su richiesta',()=>{const file='app/components/SopralluogoAppunti.tsx',old=cp.execFileSync('git',['show','HEAD:'+file],{encoding:'utf8'}),now=fs.readFileSync(file,'utf8'),functions=s=>{const ast=ts.createSourceFile(file,s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),m=new Map();function walk(n){if(ts.isVariableDeclaration(n)&&ts.isIdentifier(n.name)&&n.initializer&&(ts.isArrowFunction(n.initializer)||ts.isFunctionExpression(n.initializer)))m.set(n.name.text,n.initializer.getText(ast).replace(/\s/g,''));ts.forEachChild(n,walk)}walk(ast);return m},before=functions(old),after=functions(now),allowed=new Set(['creaSvgPaginaStampa','incorporaImmaginiSvg','generaPdfQuadernoBlob','caricaNota']);for(const [name,body] of before){if(allowed.has(name))continue;const next=after.get(name);if(name==='analizzaNota'){
  const normalizza=x=>x.replace(/constsignal=letturaFotoNota[\s\S]*?constimmagini=/,'constimmagini=').replace('concat(originali.map','concat(fotoCollegate.map')
  a(next.includes('awaitoriginaliQuaderno(supabase,documentoId,fotoCollegate,signal)'))
  a.equal(normalizza(next),normalizza(body),name)
}else if(name==='stampaNota'){
  a(next.includes('awaitoriginaliQuaderno(supabase,documentoId,fotoCollegate,signal)'))
  a(next.includes('img.decode()'))
  a(next.includes('window.print()'))
  a.doesNotMatch(next,/\.(insert|update|upsert|rpc|delete)\(/)
}else a.equal(next,body,name)}})

test('righe A/B invocano callback PDF con UUID corretto senza altre azioni', () => {
  let i = 0, stopped = 0
  const ids = [], IconaApp = () => null, jsx = (type, props) => ({ type, props })
  const nodes = x => Array.isArray(x) ? x.flatMap(nodes) : x?.props ? [x, ...nodes(x.props.children)] : []
  const txt = x => Array.isArray(x) ? x.map(txt).join('') : x?.props ? txt(x.props.children) : typeof x === 'string' ? x : ''
  const exports = {}, hooks = { useState: v => [i++ === 1 ? ['A', 'B'] : v, () => {}], useEffect: () => {}, useMemo: f => f() }
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('app/components/SopralluoghiList.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { exports, require: n => n === 'react' ? hooks : n === 'react/jsx-runtime' ? { jsx, jsxs: jsx } : n === '../design/IconaApp' ? { IconaApp } : {} })
  const tree = exports.default({
    sopralluoghi: [{ id: 'A' }, { id: 'B' }], onApriPdf: id => ids.push(id),
    onApriPreventivo: () => a.fail('Il pulsante PDF non deve aprire il preventivo'),
    buttonPrimary: {}, buttonSecondary: {},
  })
  const buttons = nodes(tree).filter(n => n.type === 'button' && txt(n).trim() === 'PDF')
  a.equal(buttons.length, 2)
  for (const b of buttons) {
    a(nodes(b).some(n => n.type === IconaApp && n.props.nome === 'FileText'))
    b.props.onClick({ stopPropagation() { stopped++ } })
  }
  a.equal(stopped, 2)
  a.deepEqual(ids, ['A', 'B'])
})

test('Canvg non riceve anteprime polilinea senza geometria; nessuna modifica ai nodi editor',()=>{const s=fs.readFileSync('app/components/SopralluogoAppunti.tsx','utf8'),start=s.indexOf('const incorporaImmaginiSvg ='),end=s.indexOf('const rasterizzaPaginaQuaderno',start),body=s.slice(start,end);a(body.includes("if (rigoroso) documento.querySelectorAll('polyline,polygon')"));a(body.includes("if (!nodo.getAttribute('points')?.trim()) nodo.remove()"));a(body.includes('parser.parseFromString'))})

test('layout/impaginazione PDF identici al parent per contenuti equivalenti',async()=>{const x=await context('A'),old=motore(x),now=motore();await old.genera(x.sopralluogo);await now.genera(x.sopralluogo,x);a.deepEqual(now.calls,old.calls)})

test('UUID caricato proviene dalla nota reale, non dal solo parametro della query',()=>{a.deepEqual({...api.identificaNotaPdf('B','u',{sopralluogo_id:'B',user_id:'u'})},{id:'B',presente:true});a.throws(()=>api.identificaNotaPdf('B','u',{sopralluogo_id:'A',user_id:'u'}));a.throws(()=>api.identificaNotaPdf('B','u',{sopralluogo_id:'B',user_id:'altro'}));a.throws(()=>api.identificaNotaPdf('B','',null));a.deepEqual({...api.identificaNotaPdf('B','u',null)},{id:'B',presente:false})})
