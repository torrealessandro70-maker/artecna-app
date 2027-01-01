/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguiti da Node */
require('./supporto-tsx.cjs')
const { test } = require('node:test')
const a = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ExcelJS = require('exceljs')
const ts = require('typescript')
const vm = require('node:vm')
const { approvaConCantiere, verificaImporto, leggiConfermato, numeroRevisione } = require('../preventivo/salvataggio')
const { compilaVociExcelPreventivo } = require('../preventivo/excel-layout')
const { baseContrattuale, contrattoAggiornato, totaleContratti } = require('../economia/contrattiAggiornati')
const { scomponiVarianti } = require('../economia/riepilogoEconomico')
const c=require('./contesto.ts'),s=require('./servizio.ts'),{creaRichiestaPreventivoAi}=require('./richiesta.ts'),{buildSopralluogoMemory}=require('../sopralluogo-memory/builder.ts'),{id,packet,result,digest}=require('../variante-fonti/fixture.cjs')
const contratto={id:id(14),voci:[1,2,3].map(n=>({id:String(n),descrizione:'VOCE SOLO CONTRATTO '+n,unita_misura:'m²',quantita:10,prezzo_unitario:20,quantita_riducibile:8}))}
function snapshot(photos=false){const p=packet(photos?undefined:[]);return{lettura:{fonti:p,analisi:null},contratto, firma:digest('contesto'),genealogia:{cantiere_id:p.cantiere_id,variante_id:p.variante.id,preventivo_contrattuale_id:contratto.id,sopralluogo_origine_id:id(10)}}}
const voce=(op='nuova',ref=null)=>({descrizione:'Posa piastrelle ceramiche',unita_misura:'m²',quantita:2,prezzo_unitario:999,operazione:op,riferimento_preventivo_lavorazione_id:ref,da_verificare:false,note:''})
const dati=vs=>({descrizione_intervento:'Descrizione sintetica delta',voci:vs})
test('baseline: richiesta provider pre-refactor identica byte/logicamente per due input, stesso modello/JSON forzato',()=>{
 for(const g of require('./baseline.fixture.json')){const request=creaRichiestaPreventivoAi(g.input);a.equal(digest(JSON.stringify(request)),g.sha256);a.equal(request.model,'gpt-4.1-mini');a.deepEqual(request.text.format,{type:'json_object'})}
})
test('adapter Sopralluogo: Memory invariata e stesso payload legacy',()=>{
 for(const input of [{sopralluogoId:id(10),descrizioneIniziale:'Descrizione',quaderno:{titolo:'Nota',testo:'Testo'}},{sopralluogoId:id(10)}]){const old=buildSopralluogoMemory(input),next=c.contestoSopralluogo(input).memoria;a.equal(next.testoUnificato,old.testoUnificato);a.deepEqual(next.quaderno,old.quaderno);a.equal(next.descrizioneIniziale,old.descrizioneIniziale)}
})
test('Variante sola descrizione, senza fonti implicite',()=>{const p=snapshot();p.lettura.fonti.quaderni=[];p.lettura.fonti.manifesto.quaderni=[];const v=c.contestoVariante(p);a.equal(v.narrativa.fonti.length,1);a(v.narrativa.testoUnificato.includes('Descrizione Variante'));a(!v.narrativa.testoUnificato.includes('VOCE SOLO CONTRATTO'))})
test('Variante + Quaderno: identita/versione conservate',()=>{const v=c.contestoVariante(snapshot());a.equal(v.narrativa.fonti.length,2);a(v.narrativa.fonti.some(f=>f.source_id===id(6)&&f.source_version==='2026-10-25T10:00:00+00:00'))})
test('foto separate da narrativa; adapter riusa le sole immagini selezionate',()=>{const p=snapshot(true),v=c.contestoVariante(p);a.equal(v.foto.length,1);a(!v.narrativa.testoUnificato.includes('data:image'));const r=s.richiestaIntegrativa(p,[{immagine_base64:'data:image/png;base64,c3ludGhldGlj',nota:'Fixture'}],[]);a.equal(r.input[0].content.filter(i=>i.type==='input_image').length,1)})
function withAnalysis(p,aligned=true){p.lettura.analisi={id:id(30),data:'2026-10-25T11:00:00Z',modello:'gpt-4.1-mini',allineata:aligned,fonti:{manifesto:p.lettura.fonti.manifesto,foto_bytes:[]},risultato:result};return p}
test('Osservatore allineato entra come fonte esplicita, non viene rieseguito',()=>{const p=withAnalysis(snapshot());const v=c.contestoVariante(p);a(v.narrativa.testoUnificato.includes(result.sintesi));a.equal(v.narrativa.fonti.find(f=>f.source_id===id(30)).origine,'variante')})
test('contratto separato dalla narrativa e presente solo nel messaggio strutturato di confronto',()=>{const p=snapshot(),v=c.contestoVariante(p),r=s.richiestaIntegrativa(p,[],[]);a(!v.narrativa.testoUnificato.includes('VOCE SOLO CONTRATTO'));a(!r.input[0].content[0].text.includes('VOCE SOLO CONTRATTO'));a(r.input[0].content[1].text.includes('VOCE SOLO CONTRATTO'));a(r.input[0].content[1].text.includes('NON ricopiare'))})
for(const op of ['nuova','aumento','riduzione','eliminazione'])test('voce '+op+': identita e segno economico',()=>{const [v]=c.leggiRispostaIntegrativa(dati([voce(op,op==='nuova'?null:'1')]),contratto);a.equal(v.operazione,op);a.equal(v.quantita,['riduzione','eliminazione'].includes(op)?-2:2);if(op!=='nuova'){a.equal(v.riferimento_preventivo_lavorazione_id,'1');a.equal(v.prezzo_unitario,20)}a.equal(v.revisione_confermata,false)})
test('riferimento incerto non inventato, da_verificare e conferma bloccata',()=>{const [v]=c.leggiRispostaIntegrativa(dati([voce('riduzione','999')]),contratto);a.equal(v.riferimento_preventivo_lavorazione_id,null);a.equal(v.da_verificare,true);a.throws(()=>c.validaRevisione([{...v,revisione_confermata:true,da_verificare:false}],contratto))})
test('Price Engine esistente: prezzo AI ignorato, prezzo interno autorevole',()=>{const p=[{descrizione:voce().descrizione,unita_misura:'m²',prezzo_unitario:31,fonte:'ARTECNA',tipo_prezzo:'artecna'}];const [v]=c.leggiRispostaIntegrativa(dati([voce()]),contratto,p);a.equal(v.prezzo_unitario,31);a.equal(v.priceResolution.matched,true)})
test('revisione umana obbligatoria, riduzione negativa, eliminazione esatta sul residuo',()=>{let [v]=c.leggiRispostaIntegrativa(dati([voce('eliminazione','1')]),contratto);a.throws(()=>c.validaRevisione([v],contratto));v={...v,quantita:-8,revisione_confermata:true,da_verificare:false};a.equal(c.validaRevisione([v],contratto),-160);a.throws(()=>c.validaRevisione([{...v,quantita:-9}],contratto));a.throws(()=>c.validaRevisione([{...v,quantita:8}],contratto))})
const req=(auth=true)=>new Request('https://test.invalid/api/genera-preventivo-ai',{method:'POST',headers:auth?{Authorization:'Bearer synthetic-token'}:{}})
test('HTTP simulato: stesso generatore, nessuna scrittura o AI Osservatore, sola generazione esplicita mock',async()=>{
 let calls=[];const p=snapshot(true),fn=s.creaGeneratoreIntegrativo({authorize:async token=>{calls.push('auth');a.equal(token,'synthetic-token');return{read:async()=>p,prices:async()=>[]}},photo:async()=>{calls.push('photo');return{immagine_base64:'data:image/png;base64,Zml4dHVyZQ=='}},generate:async input=>{calls.push('provider mock');a.equal(input.model,'gpt-4.1-mini');return{output_text:JSON.stringify(dati([voce()]))}}});
 const r=await fn(req(),{tipo:'integrativo',variante_id:id(5)});a.equal(r.status,200);const body=await r.json();a.equal(body.integrativo.genealogia.variante_id,id(5));a.equal(body.integrativo.firma,p.firma);a.deepEqual(calls,['auth','photo','provider mock']);a.equal(body.voci.length,1)
})
test('HTTP simulato: analisi obsoleta blocca prima di foto/provider; altro utente e anonimo negati',async()=>{
 let ai=0,photos=0;const fn=s.creaGeneratoreIntegrativo({authorize:async()=>({read:async()=>withAnalysis(snapshot(),false),prices:async()=>[]}),photo:async()=>{photos++;return{immagine_base64:''}},generate:async()=>{ai++;return{output_text:''}}});
 const r=await fn(req(),{tipo:'integrativo',variante_id:id(5)});a.equal(r.status,409);a((await r.json()).error.includes('non è allineata'));a.equal(ai,0);a.equal(photos,0);a.equal((await fn(req(false),{tipo:'integrativo',variante_id:id(5)})).status,401)
 const denied=s.creaGeneratoreIntegrativo({authorize:async()=>{throw Error('cross-user')},photo:()=>{throw Error('non chiamare')},generate:()=>{throw Error('non chiamare')}});a.equal((await denied(req(),{tipo:'integrativo',variante_id:id(5)})).status,401)
})
test('foto con byte cambiati allo stesso path: confronto attivo con la provenienza Osservatore, nessuna AI se divergono',async()=>{
 const p=withAnalysis(snapshot(true));p.lettura.analisi.fonti.foto_bytes=[{source_id:id(7),source_type:'foto_cantiere',sha256:digest('precedente')}];let ai=0,current=digest('nuovo');
 const fn=s.creaGeneratoreIntegrativo({authorize:async()=>({read:async()=>p,prices:async()=>[]}),photo:async()=>({immagine_base64:'data:image/png;base64,Zml4dHVyZQ==',sha256:current}),generate:async()=>{ai++;return{output_text:JSON.stringify(dati([voce()]))}}});
 a.equal((await fn(req(),{tipo:'integrativo',variante_id:id(5)})).status,409);a.equal(ai,0);current=digest('precedente');a.equal((await fn(req(),{tipo:'integrativo',variante_id:id(5)})).status,200);a.equal(ai,1)
})
test('bozza gia valorizzata o documento confermato: nessuna nuova generazione/provider',async()=>{
 for(const extra of [{lavorazioni_presenti:1},{documento_confermato:id(40)}]){let chiamate=0;const p={...snapshot(),...extra};const fn=s.creaGeneratoreIntegrativo({authorize:async()=>({read:async()=>p,prices:async()=>[]}),photo:async()=>{throw Error('non chiamare')},generate:async()=>{chiamate++;return{output_text:'{}'}}});a.equal((await fn(req(),{tipo:'integrativo',variante_id:id(5)})).status,409);a.equal(chiamate,0)}
})
test('nessun contratto/URL/payload autorevole accettato dal browser; JSON e numeri errati rifiutati',async()=>{const fn=s.creaGeneratoreIntegrativo({authorize:()=>{throw Error('non chiamare')}});a.equal((await fn(req(),{tipo:'integrativo',variante_id:id(5),contratto:{id:'altro'}})).status,400);for(const q of [-1,NaN,'2'])a.throws(()=>c.leggiRispostaIntegrativa(dati([{...voce(),quantita:q}]),contratto));a.deepEqual(s.parseJsonPreventivo('```json\n{"voci":[]}\n```'),{voci:[]})})
// Esegue le funzioni reali della pagina senza montare la dashboard o contattare servizi esterni.
function paginaPreventivi(contesto) {
  const sorgente = fs.readFileSync(path.join(__dirname, '../../page.tsx'), 'utf8')
  const pagina = ts.createSourceFile('page.tsx', sorgente, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX)
  const nomi = ['parseImporto', 'totalePreventiviCaricati', 'scaricaExcelSalvato', 'generaExcelDaPreventivoAi']
  const funzioni = new Map()
  function visita(nodo) {
    if (ts.isVariableDeclaration(nodo) && nomi.includes(nodo.name.text)) {
      funzioni.set(nodo.name.text, nodo.initializer.getText(pagina))
    }
    ts.forEachChild(nodo, visita)
  }
  visita(pagina)
  const codice = nomi.map(nome => {
    a(funzioni.has(nome), nome)
    return 'const ' + nome + ' = ' + funzioni.get(nome)
  }).join('\n') + '\n;({ totalePreventiviCaricati, generaExcelDaPreventivoAi })'
  const { outputText } = ts.transpileModule(codice, { compilerOptions: { target: ts.ScriptTarget.ES2022 } })
  return vm.runInNewContext(outputText, {
    modelloDocumenti: { originale:true }, ExcelJS, Blob, verificaImporto, leggiConfermato, numeroRevisione, compilaVociExcelPreventivo,
    eseguiOperazionePreventivo: azione => azione(), alert: messaggio => a.fail(messaggio),
    ...contesto,
  })
}

test('Registro/Excel/contabilità: il documento integrativo esporta il delta con segno e non crea un secondo contratto', async () => {
  const cantiere = { id: id(1), preventivo_contrattuale_id: id(14) }
  const originale = { id: id(14), cantiere_id: id(1), importo_totale: 1000 }
  const documento = {
    id: id(15), cantiere_id: id(1), cantiere: 'Cantiere prova', natura: 'integrativo',
    variante_id: id(5), preventivo_contrattuale_id: id(14), origine_ai: true, approvato: false,
    json_voci_ai: [{ ...voce('riduzione', '1'), quantita: -2, prezzo_unitario: 10 }],
    importo_totale: -20,
  }

  // Il Registro deve inoltrare proprio questo documento all'export, anche in modalità modifica.
  const css = require.extensions['.css']
  require.extensions['.css'] = () => {}
  let Registro
  try {
    Registro = require('../../components/RegistroPreventiviPanel').default
  } finally {
    if (css) require.extensions['.css'] = css
    else delete require.extensions['.css']
  }
  const esportati = [], download = []
  const pagina = paginaPreventivi({
    cantiereScheda: documento.cantiere,
    preventivi: [{ ...originale, cantiere: documento.cantiere }, documento, { ...originale, cantiere: 'Altro' }],
    supabase: { from(tabella) {
      a.equal(tabella, 'preventivi_cantiere')
      return { select: () => ({ eq: (campo, valore) => {
        a.equal(campo, 'id')
        a.equal(valore, documento.id)
        return { single: async () => ({ data: structuredClone(documento) }) }
      } }) }
    } },
    fetch: async url => {
      a.equal(url, '/templates/preventivo-template.xlsx')
      return new Response(fs.readFileSync(path.join(__dirname, '../../../public', url)))
    },
    saveAs: blob => download.push(blob),
  })
  a.equal(pagina.totalePreventiviCaricati, 1000)
  const albero = Registro({
    preventivi: [documento], registroCerca: '', mostraRegistroPreventiviCaricati: true,
    preventivoRegistroEdit: documento.id, formatMoney: String, parseImporto: Number,
    generaExcelDaPreventivoAi: p => { esportati.push(p); return pagina.generaExcelDaPreventivoAi(p) },
  })
  function pulsanti(n) {
    if (Array.isArray(n)) return n.flatMap(pulsanti)
    if (!n?.props) return []
    return n.type === 'button' ? [n] : pulsanti(n.props.children)
  }
  const azioni = pulsanti(albero)
  a(!azioni.some(b => String(b.props.children).includes('Approva e crea cantiere')))
  const excel = azioni.find(b => b.props.children === 'Genera Excel Integrativo')
  a(excel && !excel.props.disabled)
  await excel.props.onClick()
  a.equal(esportati.length, 1)
  a.equal(esportati[0], documento)
  const p = esportati[0]
  a.equal(verificaImporto(p), -20)
  a.throws(() => verificaImporto({ ...p, importo_totale: 20 }), /non coincidono/)
  const libro = new ExcelJS.Workbook()
  a.equal(download.length, 1)
  await libro.xlsx.load(await download[0].arrayBuffer())
  const foglio = libro.getWorksheet(1)
  a.match(foglio.getCell('A15').value, /PREVENTIVO INTEGRATIVO/)
  a.equal(foglio.getCell('D22').value, -2)
  a.equal(foglio.getCell('F22').result, -20)
  a.equal(foglio.getCell('F48').result, -20)

  const db = { from: () => a.fail('Nessuna operazione sul database per un integrativo') }
  await a.rejects(approvaConCantiere(db, { ...p, cantiere_id: null }, '2026-01-01'), /non è disponibile/)
  a.equal(baseContrattuale({ ...cantiere, preventivo_contrattuale_id: p.id }, p), null)
  const base = baseContrattuale(cantiere, originale)
  const riduzione = { id: p.variante_id, cantiere_id: cantiere.id, preventivo_contrattuale_id: originale.id,
    stato: 'approvata', importo_delta_approvato: p.importo_totale }
  const varianti = [riduzione, { ...riduzione, id: id(6), importo_delta_approvato: 100 },
    { ...riduzione, id: id(7), stato: 'bozza' }, { ...riduzione, id: id(8), preventivo_contrattuale_id: id(9) }]
  const calcola = righe => scomponiVarianti(righe, [], cantiere.id, originale.id)
  a.throws(() => calcola([...varianti, riduzione]), /Riepilogo non verificabile/)
  const aggiornato = contrattoAggiornato(base, { stato: 'verificato', scomposizione: calcola(varianti) })
  a.equal(aggiornato.base, 1000)
  a.equal(aggiornato.delta, 80)
  a.equal(aggiornato.aggiornato, 1080)
  const riga = { id: cantiere.id, contratto: aggiornato }
  a.equal(totaleContratti([riga]), 1080)
  a.equal(totaleContratti([riga, riga]), null)
})
module.exports={snapshot,voce,dati,contratto,withAnalysis}
