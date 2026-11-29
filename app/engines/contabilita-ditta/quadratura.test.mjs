import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import ts from 'typescript'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url), cache = new Map()
function load(file) {
  file = path.resolve(file)
  if (cache.has(file)) return cache.get(file)
  const exports = {}; cache.set(file, exports)
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, { exports, require: n => n.startsWith('.') ? load(path.resolve(path.dirname(file), n + '.ts')) : require(n) })
  return exports
}
const e = load('app/engines/contabilita-ditta/quadratura.ts'), p = load('app/engines/contabilita-ditta/propostaOperativa.ts')
const periodo = { da: '2026-01-01', a: '2026-12-31' }
const fonti = () => Object.fromEntries(['fatture_emesse','fatture_fornitori','acconti_cantiere','incassi_non_fatturati','pagamenti_operai','pagamenti_fornitori'].map(n => [n, { stato: 'pronta', righe: [] }]))
const incassi = () => ({ totale: 500000, righe: [{ totale: 500000, quote: [{ id: 'q', fattura_id: 'f', importo: '5000', valida: false, revocata: false }] }] })
const invoice = () => ({ id: 'f', numero_fattura: '17', data_fattura: '2026-11-27', cantiere_id: 'c', cliente: 'Cliente sintetico', totale: '5000', importo_incassato: '0' })

test('fixture generale: 17 fatture 2026, 7 precedenti, nove senza cantiere e rettifiche separate', () => {
  const gross=[2500,1650,1000,1950,1000,1000,414.80,860,1200,1000,1200,9431.52,7161,10000,8467.51,6710,5000]
  const senza=new Set([2,3,5,6,8,9,10,11,12]), dichiarati={13:7161,14:10,15:8467.51,16:6710},f=fonti()
  f.fatture_emesse.righe=gross.map((totale,i)=>({id:'f'+(i+1),numero_fattura:String(i+1),data_fattura:'2026-11-27',cliente:'Cliente sintetico '+i,cantiere_id:senza.has(i+1)?null:'c'+i,totale,importo_incassato:dichiarati[i+1]??0}))
  f.fatture_emesse.righe.push(...Array.from({length:7},(_,i)=>({...invoice(),id:'precedente'+i,data_fattura:'2025-11-27'})))
  f.fatture_fornitori.righe=[{id:'fornitore',data_fattura:'2026-11-27',importo_totale:20036.86},...[1,10,20,30,40,5,38.66].map((n,i)=>({id:'nc'+i,data_fattura:'2026-11-27',importo_totale:-n,tipo_documento:'TD04'}))]
  const dati={totale:1500000,righe:[{totale:1000000,quote:[{id:'q14',fattura_id:'f14',importo:10000,revocata:false,valida:false}]},{totale:500000,quote:[{id:'q17',fattura_id:'f17',importo:5000,revocata:false,valida:false}]}]}
  const q=e.costruisciQuadratura(f,periodo,{...periodo,dati,errore:''})
  assert.equal(q.righe.length,17);assert.equal(q.righe.filter(r=>!r.cantiereId).length,9);assert.equal(q.lordo,6054483);assert.equal(q.storico,2234851);assert.equal(q.finanziario.verificato,1500000);assert.equal(q.finanziario.attribuito,1500000);assert.equal(q.finanziario.disponibile,0);assert.equal(q.credito,null);assert.equal(q.ricevuteConSegno,1989220);assert.equal(q.righe.find(r=>r.numero==='17').residuo,0)
})
test('TD04 positivo o già negativo: una sola inversione, nessun rimborso presunto',()=>{
 for(const totale of [20,-20]){const f=fonti();f.fatture_emesse.righe=[{...invoice(),totale,bluenext_tipo:'TD04'}];const q=e.costruisciQuadratura(f,periodo,null);assert.equal(q.lordo,-2000);assert.equal(q.finanziario,null);assert.equal(q.credito,null)}
})
test('fatturato indipendente da storico mancante, incoerente o negativo',()=>{
 for(const importo_incassato of [null,6000,-1]){const f=fonti();f.fatture_emesse.righe=[{...invoice(),importo_incassato}];const q=e.costruisciQuadratura(f,periodo,null);assert.equal(q.lordo,500000);assert.equal(q.storico,null)}
})
test('anomalie del pagamento non nascondono i documenti né diventano zero',()=>{
 const f=fonti();f.fatture_emesse.righe=[invoice()];const dati=incassi();dati.righe[0].quote[0].importo='5001';const q=e.costruisciQuadratura(f,periodo,{...periodo,dati,errore:''});assert.equal(q.lordo,500000);assert.equal(q.finanziario,null);assert.match(q.avviso,/incoerente/)
})
test('quote superiori al documento non invalidano il fatturato, ma non sono riconciliazione certificata',()=>{
 const f=fonti();f.fatture_emesse.righe=[invoice()];const dati=incassi();dati.totale=dati.righe[0].totale=1000000;dati.righe[0].quote[0].importo='10000';const q=e.costruisciQuadratura(f,periodo,{...periodo,dati,errore:''});assert.equal(q.lordo,500000);assert.equal(q.finanziario.verificato,1000000);assert.equal(q.finanziario.attribuito,null);assert.equal(q.finanziario.disponibile,null)
})
test('TESTA anonimo: quota finanziaria completa anche senza SdI; nessuna somma agli storici', () => {
  const f = fonti(); f.fatture_emesse.righe = [invoice()]
  const r = e.costruisciQuadratura(f, periodo, { dati: incassi(), ...periodo, errore: '' })
  assert.equal(r.lordo, 500000); assert.equal(r.storico, 0); assert.equal(r.finanziario.attribuito, 500000); assert.equal(r.finanziario.disponibile, 0); assert.equal(r.righe[0].residuo, 0); assert.equal(r.credito, null)
})
test('periodi diversi e lettura fallita non diventano zeri', () => {
  for (const lettura of [null, { dati: incassi(), da: '2026-10-01', a: periodo.a, errore: '' }, { dati: incassi(), ...periodo, errore: 'ACL' }]) assert.equal(e.costruisciQuadratura(fonti(), periodo, lettura).finanziario, null)
})
test('parziali e storico dichiarato non provano il credito residuo', () => {
  const f = fonti(); f.fatture_emesse.righe = [{ ...invoice(), importo_incassato: 5000 }]
  const r = e.costruisciQuadratura(f, periodo, null)
  assert.equal(r.storico, 500000); assert.equal(r.righe[0].residuo, null); assert.equal(r.righe[0].utilizzato, null)
})
test('note negative sottratte una volta nel saldo documentale, senza modificare la fonte', () => {
  const f = fonti(); f.fatture_fornitori.righe = [{ id: 'a', data_fattura: '2026-01-01', importo_totale: '20036.86' }, { id: 'b', data_fattura: '2026-02-01', importo_totale: '-144.66' }]
  const before = JSON.stringify(f); assert.equal(e.costruisciQuadratura(f, periodo, null).ricevuteConSegno, 1989220); assert.equal(JSON.stringify(f), before)
})
test('date mancanti, duplicati, importi non validi e fonti parziali bloccano i totali', () => {
  for (const righe of [[{ ...invoice(), data_fattura: '' }], [invoice(), invoice()], [{ ...invoice(), totale: 'abc' }]]) { const f = fonti(); f.fatture_emesse.righe = righe; assert.equal(e.costruisciQuadratura(f, periodo, null).lordo, null) }
  const f = fonti(); f.fatture_fornitori.stato = 'parziale'; assert.equal(e.costruisciQuadratura(f, periodo, null).ricevuteConSegno, null)
})
test('assenza cantiere non cancella il fatturato e non costituisce errore contabile', () => {
  const f = fonti(); f.fatture_emesse.righe = [{ ...invoice(), cantiere_id: null }]
  const r = e.costruisciQuadratura(f, periodo, null); assert.equal(r.lordo, 500000); assert.equal(r.righe[0].problemi.length, 0)
})
test('anno diverso escluso, numero uguale non duplicato', () => {
  const f = fonti(); f.fatture_emesse.righe = [invoice(), { ...invoice(), id: 'old', data_fattura: '2025-11-27' }]
  assert.equal(e.costruisciQuadratura(f, periodo, null).righe.length, 1)
})
test('overbooking, duplicazione quote e precisione invalida rifiutati', () => {
  const d = incassi(); d.righe[0].quote[0].importo = '5001'; assert.throws(() => e.coperturaFinanziaria(d))
  d.righe[0].quote[0].importo = '1.001'; assert.throws(() => e.coperturaFinanziaria(d))
  d.righe[0].quote[0].importo = '5000'; d.righe.push(d.righe[0]); d.totale *= 2; assert.throws(() => e.coperturaFinanziaria(d))
})
test('revoca libera disponibilità senza eliminare il pagamento', () => {
  const d = incassi(); d.righe[0].quote[0].revocata = true
  const r = e.coperturaFinanziaria(d); assert.equal(r.verificato, 500000); assert.equal(r.attribuito, 0); assert.equal(r.disponibile, 500000)
})
function snapshot(groups = [{ indice: 0, imponibile: 4545.45, iva: 454.55, aliquota: 10, natura: null }]) {
  return { fatture: [{ id: 'f', totale: 5000, documento: { valida: true, gruppi: groups }, quote: [] }], acconti: [{ id: 'a', importo: groups.reduce((n, g) => n + g.imponibile, 0), attribuito: 0 }], incassi: [{ id: 'i', acconto_id: 'a', disponibile: 5000 }] }
}
test('proposta precompila i dati documentati e riusa un solo incasso senza attestazioni automatiche', () => {
  const d = snapshot(), before = JSON.stringify(d), r = p.propostaOperativa(d, 'f', 'a')
  assert.equal(r.valori[0], '4545.45'); assert.equal(r.incasso, 'i'); assert.equal(JSON.stringify(d), before)
})
test('IVA mista, 22 e zero documentati; nessuna aliquota presunta', () => {
  for (const groups of [[{ indice: 0, imponibile: 100, iva: 22, aliquota: 22 }], [{ indice: 0, imponibile: 100, iva: 0, aliquota: 0, natura: 'N4' }], [{ indice: 0, imponibile: 50, iva: 5, aliquota: 10 }, { indice: 1, imponibile: 50, iva: 11, aliquota: 22 }]]) assert.equal(p.propostaOperativa(snapshot(groups), 'f', 'a').incasso, 'i')
})
test('ambiguità pagamento e assenza fonte non producono una selezione certa', () => {
  const d = snapshot(); d.incassi.push({ ...d.incassi[0], id: 'i2' }); assert.equal(p.propostaOperativa(d, 'f', 'a').incasso, '')
  d.fatture[0].documento.valida = false; assert.equal(Object.keys(p.propostaOperativa(d, 'f', 'a').valori).length, 0)
})
test('acconti parziali non ripartiti automaticamente e quote già attribuite preservate', () => {
  const d = snapshot(); d.acconti[0].importo = 2000; assert.equal(Object.keys(p.propostaOperativa(d, 'f', 'a').valori).length, 0)
  d.fatture[0].quote = [{ revocata: false, allocazioni: [{ indice: 0, imponibile: 4545.45, iva: 454.55 }] }]; assert.equal(p.propostaOperativa(d, 'f', 'a').incasso, '')
})

const copertura = (totale = 0, id = 'f') => ({ impronta: 'a'.repeat(64), quote: totale ? [{ id: 'q-'+id, incasso_id: 'i-'+id, importo: totale, revocata: false, direzione: 'incasso' }] : [] })
test('consolidato 2026: dieci euro storici già coperti, nessuna mutazione, 2025 separato', () => {
 const gross=[2500,1650,1000,1950,1000,1000,414.80,860,1200,1000,1200,9431.52,7161,10000,8467.51,6710,5000],f=fonti()
 f.fatture_emesse.righe=gross.map((totale,i)=>({id:'f'+(i+1),numero_fattura:String(i+1),data_fattura:'2026-11-27',totale,importo_incassato:i===13?10:0,contabilita_dichiarazione:[13,16].includes(i)?null:{stato:'interamente_incassata',documentata:false},quote_finanziarie_impresa:copertura(i===13?10000:i===16?5000:0,'f'+(i+1))}))
 f.fatture_emesse.righe.push(...Array.from({length:7},(_,i)=>({id:'old'+i,data_fattura:'2025-11-27',totale:[1000,1000,1500,800,1210,3000,1100][i],importo_incassato:0,contabilita_dichiarazione:{stato:'interamente_incassata',documentata:false},quote_finanziarie_impresa:copertura()})))
 const before=JSON.stringify(f),r=e.costruisciQuadratura(f,periodo,null)
 assert.equal(r.lordo,6054483);assert.equal(r.titolare,4555483);assert.equal(r.sovrapposto,1000);assert.equal(r.dichiaratoNonSovrapposto,4554483);assert.equal(r.quoteDocumentali,1500000);assert.equal(r.consolidato,6054483);assert.equal(r.residuoGestionale,0);assert.equal(r.dichiaratiSenzaData,4554483);assert.equal(r.credito,null);assert.equal(JSON.stringify(f),before)
 const old=e.costruisciQuadratura(f,{da:'2025-01-01',a:'2025-12-31'},null);assert.equal(old.righe.length,7);assert.equal(old.consolidato,961000);assert.equal(old.residuoGestionale,0);const all=e.costruisciQuadratura(f,{da:'2025-01-01',a:'2026-12-31'},null);assert.equal(all.consolidato,7015483);assert.equal(all.dichiaratoNonSovrapposto,5515483);assert.equal(all.residuoGestionale,0)
})
test('quote fuori anno finanziario restano copertura della fattura; nessuna data inventata',()=>{
 const f=fonti();f.fatture_emesse.righe=[{...invoice(),totale:5000,importo_incassato:10,quote_finanziarie_impresa:copertura(5000)}];const r=e.costruisciQuadratura(f,periodo,{...periodo,errore:'',dati:{totale:0,righe:[]}});assert.equal(r.consolidato,500000);assert.equal(r.dichiaratoNonSovrapposto,0);assert.equal(r.residuoGestionale,0);assert.equal(r.finanziario.verificato,0)
})
test('copertura documentale assente o parziale e dichiarazione ignota non certificano consolidato',()=>{
 const f=fonti();f.fatture_emesse.righe=[{...invoice(),contabilita_dichiarazione:{stato:'interamente_incassata',documentata:false}}];assert.equal(e.costruisciQuadratura(f,periodo,null).consolidato,null)
 f.fatture_emesse.righe[0].quote_finanziarie_impresa=copertura(1000);f.fatture_emesse.righe[0].contabilita_dichiarazione={stato:'da_verificare',documentata:false};assert.equal(e.costruisciQuadratura(f,periodo,null).consolidato,null)
})
test('parziale e rimborso non sono nuovi incassi; credito negativo resta separato',()=>{
 const f=fonti();f.fatture_emesse.righe=[{...invoice(),contabilita_dichiarazione:{stato:'parzialmente_incassata',documentata:false,importo_cumulativo:2000},quote_finanziarie_impresa:copertura(1000)}];let r=e.costruisciQuadratura(f,periodo,null);assert.equal(r.consolidato,200000);assert.equal(r.residuoGestionale,300000);assert.equal(r.dichiaratoNonSovrapposto,100000)
 f.fatture_emesse.righe.push({...invoice(),id:'credit',totale:-100,tipo_documento:'TD04',contabilita_dichiarazione:{stato:'interamente_incassata',documentata:false},quote_finanziarie_impresa:copertura()});r=e.costruisciQuadratura(f,periodo,null);assert.equal(r.consolidato,190000);assert.equal(r.rimborsiDichiarati,10000);assert.equal(r.rimborsiConsolidati,10000);f.fatture_emesse.righe[1].contabilita_dichiarazione=null;f.fatture_emesse.righe[1].quote_finanziarie_impresa=copertura(100);r=e.costruisciQuadratura(f,periodo,null);assert.equal(r.rimborsiDichiarati,0);assert.equal(r.rimborsiConsolidati,10000);assert.equal(r.consolidato,190000)
})

test('lettore quote riusa RPC autorizzata, preserva storici e gestisce diniego senza zeri',async()=>{
 const {leggiFontiDitta}=load('app/engines/contabilita-ditta/lettura.ts'),imp='00000000-0000-4000-8000-000000000001',fid='00000000-0000-4000-8000-000000000002',uid='00000000-0000-4000-8000-000000000003',calls=[]
 const row={id:fid,data_fattura:'2026-01-01',totale:100,importo_incassato:10,contabilita_impresa_id:imp,contabilita_dichiarazione:{stato:'interamente_incassata',documentata:false}}
 let denied=false
 const client={from:table=>({select:()=>({order:()=>({range:async()=>({data:table==='fatture_emesse'?[row]:[],count:table==='fatture_emesse'?1:0,error:null})})})}),rpc:async(name,args)=>{calls.push(name);if(name==='leggi_fonti_fiscali_impresa')return{error:null,data:{completa:true,righe:[]}};if(denied)return{error:{message:'denied'}};return{error:null,data:{versione:1,autore:uid,impresa:imp,da:args.p_da,a:args.p_a,impronta:'a'.repeat(64),fatture:[{id:fid,data:row.data_fattura,cantiere_id:null,totale:100,storico_dichiarato:10,quote:[]}],pagamenti:[]}}}}
 const before=JSON.stringify(row),r=await leggiFontiDitta(client);assert.equal(r.fatture_emesse.righe[0].quote_finanziarie_impresa.quote.length,0);assert.equal(JSON.stringify(row),before);assert(calls.every(n=>['leggi_fonti_fiscali_impresa','leggi_incassi_impresa'].includes(n)));denied=true;const missing=await leggiFontiDitta(client);assert.equal(missing.fatture_emesse.righe[0].quote_finanziarie_impresa,undefined)
})
