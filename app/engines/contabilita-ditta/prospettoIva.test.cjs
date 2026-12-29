/* eslint-disable @typescript-eslint/no-require-imports -- Offline fiscal fixtures, no database or network. */
const test = require('node:test'), assert = require('node:assert/strict')
const fs = require('node:fs'), ts = require('typescript')
const { SaxesParser } = require('saxes')
// DOM adapter backed by a real namespace-aware XML parser, not regex extraction.
class XmlNode {
  constructor(name = '') { this.localName = name; this.children = []; this.parts = [] }
  get textContent() { return this.parts.map(p => typeof p === 'string' ? p : p.textContent).join('') }
  getElementsByTagNameNS(ns, name) { return this.children.flatMap(c => [...(c.localName === name ? [c] : []), ...c.getElementsByTagNameNS(ns, name)]) }
}
global.DOMParser = class {
  parseFromString(raw) {
    const doc = new XmlNode(), stack = [doc], parser = new SaxesParser({ xmlns: true })
    parser.on('opentag', tag => { const n = new XmlNode(tag.local); stack.at(-1).children.push(n); stack.at(-1).parts.push(n); stack.push(n) })
    parser.on('closetag', () => stack.pop())
    for (const event of ['text', 'cdata']) parser.on(event, text => stack.at(-1).parts.push(text))
    try { parser.write(raw).close(); return doc } catch { const bad = new XmlNode(); bad.children.push(new XmlNode('parsererror')); return bad }
  }
}
require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, file)
const { preparaArchivioIva, costruisciProspettoIva } = require('./prospettoIva.ts')
const { fontiInCaricamento } = require('./riepilogo.ts')
const periodo = { da: '2026-01-01', a: '2026-03-31' }
const gruppo = ({ base = '100.00', iva = '22.00', rate = '22.00', extra = '' } = {}) => `<DatiRiepilogo><AliquotaIVA>${rate}</AliquotaIVA><ImponibileImporto>${base}</ImponibileImporto><Imposta>${iva}</Imposta>${extra}</DatiRiepilogo>`
const xml = ({ tipo = 'TD01', valuta = 'EUR', numero = '1', data = '2026-01-12', gruppi = gruppo() } = {}) => `<p:FatturaElettronica xmlns:p="urn:fixture"><FatturaElettronicaHeader><CedentePrestatore><DatiAnagrafici><IdFiscaleIVA><IdPaese>IT</IdPaese><IdCodice>fixture</IdCodice></IdFiscaleIVA></DatiAnagrafici></CedentePrestatore></FatturaElettronicaHeader><FatturaElettronicaBody><DatiGenerali><DatiGeneraliDocumento><TipoDocumento>${tipo}</TipoDocumento><Divisa>${valuta}</Divisa><Numero>${numero}</Numero><Data>${data}</Data></DatiGeneraliDocumento></DatiGenerali><DatiBeniServizi>${gruppi}</DatiBeniServizi></FatturaElettronicaBody></p:FatturaElettronica>`
const ricevuta = (overrides = {}) => ({ id: 'r1', numero_fattura: '1', data_fattura: '2026-01-12', xml_testo: xml(), ...overrides })
const {fotografiaFonteIva}=require('./fonteIva.ts')
const manuale = (overrides = {}) => { const r = { id: 'e1', numero_fattura: '1', cliente: 'Cliente fixture', data_fattura: '2026-01-12', imponibile: '100.00', iva: '22', totale: '122.00', ...overrides };return {...r,fonte_iva_verificata:{semantica:'aliquota',documento_verificato:true,riferimento:'Documento sintetico verificato',fotografia:fotografiaFonteIva(r)}} }
function fonti(emesse = [], ricevute = []) { return { ...fontiInCaricamento(), fatture_emesse: { stato: 'pronta', righe: emesse }, fatture_fornitori: { stato: 'pronta', righe: ricevute } } }
const calcola = (f, p = periodo) => costruisciProspettoIva(preparaArchivioIva(f), p)
const doc = (r, fonte = 'fatture_fornitori') => preparaArchivioIva(fonti(fonte === 'fatture_emesse' ? [r] : [], fonte === 'fatture_fornitori' ? [r] : [])).documenti[0]

test('private validated XML summary retains documentary VAT availability and exact snapshot identity',()=>{
 const r=manuale({bluenext_impronta:'a'.repeat(64)});r.fonte_fiscale_impresa={id:r.id,numero:r.numero_fattura,data:r.data_fattura,totale_originale:r.totale,imponibile:100,iva_importo:22,tipo:'TD01',emittente:'IT:fixture',xml_sha:'a'.repeat(64),valida:true,limitato:false,motivo:'XML originale protetto'}
 const d=doc(r,'fatture_emesse');assert.equal(d.iva,2200);assert.equal(d.limitato,false)
 for(const changed of [{imponibile:90},{xml_sha:'b'.repeat(64)},{numero:'ALTRA'},{valida:false}])assert.equal(doc({...r,fonte_fiscale_impresa:{...r.fonte_fiscale_impresa,...changed}},'fatture_emesse').iva,null)
})
test('private TD04 normalizes sign once, without inferring any refund or fiscal settlement',()=>{
 for(const totale of [122,-122]){const r=manuale({totale,bluenext_tipo:'TD04',bluenext_impronta:'a'.repeat(64)});r.fonte_fiscale_impresa={id:r.id,numero:r.numero_fattura,data:r.data_fattura,totale_originale:totale,imponibile:-100,iva_importo:-22,tipo:'TD04',emittente:'IT:fixture',xml_sha:'a'.repeat(64),valida:true,limitato:false};assert.equal(doc(r,'fatture_emesse').iva,-2200)}
})
test('an existing public XML snapshot remains independently verifiable when private source is unavailable',()=>{
 const r=manuale({xml_testo:xml(),fonte_fiscale_impresa:{valida:false}});assert.equal(doc(r,'fatture_emesse').iva,2200)
})

test('multiple XML tax summaries are summed once, never only the first rate', () => {
  const d = doc(ricevuta({ xml_testo: xml({ gruppi: gruppo() + gruppo({ base: '50', iva: '5', rate: '10' }) }) }))
  assert.equal(d.iva, 2700); assert.equal(d.limitato, false)
})
test('manual rate is a percentage only with explicit coherent base and total; coverage stays limited', () => {
  const p = calcola(fonti([manuale()], [ricevuta()]))
  assert.equal(p.totale.emesse.valore, 2200); assert.equal(p.totale.ricevute.valore, 2200)
  assert.equal(p.totale.differenza, 0); assert.equal(p.totale.stato, 'Limitato')
})
test('historical arithmetic alone cannot establish VAT semantics', () => {
  const r=manuale();delete r.fonte_iva_verificata
  assert.equal(doc(r,'fatture_emesse').iva,null)
})
test('persisted XML conflicting with original monetary fields is blocked', () => {
  assert.equal(doc(manuale({xml_testo:xml(),iva:23}),'fatture_emesse').iva,null)
})
for (const overrides of [{ xml_url: 'https://example.invalid/xml' }, { note: 'Import XML Bluenext' }, { tipo_file: 'xml' }]) test('ambiguous issued XML field is excluded ' + JSON.stringify(overrides), () => {
  const d = doc(manuale(overrides), 'fatture_emesse'); assert.equal(d.iva, null); assert.match(d.motivo, /Import XML|storico|verificare/i)
})
for (const overrides of [{ iva: null }, { iva: '' }, { imponibile: null }, { totale: '100' }, { iva: '22,00' }, { iva: '22.123' }, { imponibile: '-100', totale: '-122' }, { cliente: '' }]) test('unverifiable manual inputs never fabricate VAT ' + JSON.stringify(overrides), () => assert.equal(doc(manuale(overrides), 'fatture_emesse').iva, null))
test('PDF/OCR and total-only supplier records are excluded, not divided by 1.22', () => {
  const d = doc(ricevuta({ xml_testo: null, pdf_testo: 'IVA 22%', importo_totale: '122' }))
  assert.equal(d.iva, null); assert.match(d.motivo, /PDF, OCR/)
})
test('explicit XML exemption is zero, missing tax field is not zero', () => {
  assert.equal(doc(ricevuta({ xml_testo: xml({ gruppi: gruppo({ rate: '0', iva: '0', extra: '<Natura>N4</Natura>' }) }) })).iva, 0)
  assert.equal(doc(ricevuta({ xml_testo: xml().replace('<Imposta>22.00</Imposta>', '') })).iva, null)
})
for (const tipo of ['TD04']) for (const sign of ['', '-']) test('credit document sign is applied once ' + sign, () => {
  assert.equal(doc(ricevuta({ xml_testo: xml({ tipo, gruppi: gruppo({ base: sign + '100', iva: sign + '22' }) }) })).iva, -2200)
})
for (const [name, raw] of [
  ['foreign currency', xml({ valuta: 'USD' })], ['special type', xml({ tipo: 'TD17' })],
  ['date mismatch', xml({ data: '2026-02-01' })], ['number mismatch', xml({ numero: '2' })],
  ['missing summary', xml({ gruppi: '' })], ['arithmetic mismatch', xml({ gruppi: gruppo({ iva: '23' }) })],
  ['mixed signs', xml({ tipo: 'TD04', gruppi: gruppo() + gruppo({ base: '-100', iva: '-22' }) })],
  ['ordinary negative', xml({ gruppi: gruppo({ base: '-100', iva: '-22' }) })],
  ['missing nature', xml({ gruppi: gruppo({ rate: '0', iva: '0' }) })],
  ['broken XML', xml().slice(0, -5)], ['multiple bodies', xml().replace('</p:FatturaElettronica>', '<FatturaElettronicaBody/></p:FatturaElettronica>')],
  ['entity declaration', '<!DOCTYPE x [<!ENTITY x "secret">]>' + xml()],
]) test('XML fails closed: ' + name, () => assert.equal(doc(ricevuta({ xml_testo: raw })).iva, null))
test('split/deferred VAT is document-only and explicitly limited', () => {
  const d = doc(ricevuta({ xml_testo: xml({ gruppi: gruppo({ extra: '<EsigibilitaIVA>S</EsigibilitaIVA>' }) }) }))
  assert.equal(d.iva, 2200); assert(d.limitato)
})
test('duplicate IDs and duplicate fiscal identities are excluded rather than silently chosen', () => {
  for (const records of [[ricevuta(), ricevuta()], [ricevuta(), ricevuta({ id: 'r2' })]]) {
    const p = calcola(fonti([], records)); assert.equal(p.totale.ricevute.valore, null); assert.equal(p.totale.ricevute.esclusi, 2)
  }
})
test('ready empty sources mean document zero; unavailable sources never do', () => {
  assert.equal(calcola(fonti()).totale.differenza, 0)
  for (const stato of ['errore', 'caricamento', 'parziale']) { const f = fonti(); f.fatture_fornitori.stato = stato; assert.equal(calcola(f).totale.differenza, null) }
})
test('partial valid totals retain counts and limited state', () => {
  const f = fonti([], [ricevuta(), ricevuta({ id: 'bad', numero_fattura: 'bad', xml_testo: null })]); f.fatture_fornitori.stato = 'parziale'
  const t = calcola(f).totale; assert.equal(t.ricevute.valore, 2200); assert.equal(t.ricevute.esclusi, 1); assert.equal(t.stato, 'Limitato')
})
test('undated documents prevent false complete zero in every month', () => {
  const p = calcola(fonti([], [ricevuta({ data_fattura: '' })]))
  assert(p.righe.every(r => r.differenza === null && r.ricevute.nonDatati === 1))
})
test('monthly chain and quarterly subtotal do not double-count; period starts cumulative at zero', () => {
  const f = fonti([manuale(), manuale({ id: 'feb', numero_fattura: '2', data_fattura: '2026-02-01', imponibile: '200', totale: '244' })])
  const p = calcola(f); assert.deepEqual(p.righe.map(r => r.accumulata), [2200, 6600, 6600, 6600]); assert.equal(p.totale.differenza, 6600)
  assert.equal(calcola(f, { da: '2026-02-01', a: '2026-02-28' }).totale.accumulata, 4400)
})
test('null month breaks cumulative permanently, even when following month is available', () => {
  const p = calcola(fonti([], [ricevuta({ xml_testo: null })]))
  assert.equal(p.righe[1].differenza, 0); assert(p.righe.every(r => r.accumulata === null))
})
test('year view has 12 months and 4 quarter subtotals; clipped dates stay exact', () => {
  const p = calcola(fonti(), { da: '2026-01-01', a: '2026-12-31' }); assert.equal(p.righe.length, 16)
  const partial = calcola(fonti([manuale()]), { da: '2026-01-15', a: '2026-02-10' }); assert.equal(partial.totale.differenza, 0)
  assert.equal(partial.righe.at(-1).periodo.da, '2026-01-15'); assert.equal(partial.righe.at(-1).periodo.a, '2026-02-10')
})
test('invalid ranges and unsafe monetary precision are non determinable', () => {
  assert.equal(calcola(fonti(), { da: '2026-02-30', a: '2026-03-01' }).totale, null)
  assert.equal(calcola(fonti(), { da: '2026-04-01', a: '2026-03-01' }).totale, null)
  assert.equal(doc(manuale({ imponibile: '9999999999999999', totale: '9999999999999999' }), 'fatture_emesse').iva, null)
})
test('calculation leaves all source rows and reader snapshot unchanged', () => { const f = fonti([manuale()], [ricevuta()]); const before = JSON.stringify(f); calcola(f); assert.equal(JSON.stringify(f), before) })

module.exports = { fonti, manuale, ricevuta, periodo }

for (const rate of [4, 5, 10, 22]) for (const delta of [-2, -1, 0, 1, 2]) {
  test(`received XML rounding boundary: rate ${rate}, delta ${delta} cents`, () => {
    const iva = (rate + delta / 100).toFixed(2)
    const r = ricevuta({ xml_testo: xml({ gruppi: gruppo({ rate: String(rate), iva }) }) })
    const before = JSON.stringify(r)
    assert.equal(doc(r).iva, Math.abs(delta) <= 1 ? rate * 100 + delta : null)
    assert.equal(JSON.stringify(r), before)
  })
}

test('received rounding retains each original mixed-rate tax and rejects any group beyond tolerance', () => {
  const raw = xml({ gruppi: gruppo({ iva: '21.99' }) + gruppo({ rate: '5', iva: '5.01' }) })
  assert.equal(doc(ricevuta({ xml_testo: raw })).iva, 2700)
  assert.equal(doc(ricevuta({ xml_testo: raw.replace('5.01', '5.02') })).iva, null)
})

test('received credit rounding preserves the negative sign exactly once', () => {
  for (const sign of ['', '-']) for (const iva of ['21.99', '22.01']) {
    const raw = xml({ tipo: 'TD04', gruppi: gruppo({ base: sign + '100', iva: sign + iva }) })
    assert.equal(doc(ricevuta({ xml_testo: raw })).iva, -Math.round(Number(iva) * 100))
  }
})

test('rounding never legitimizes nonzero exempt tax, absent XML fields or missing Natura', () => {
  for (const iva of ['-0.01', '0.01']) assert.equal(doc(ricevuta({ xml_testo: xml({ gruppi: gruppo({ rate: '0', iva, extra: '<Natura>N4</Natura>' }) }) })).iva, null)
  assert.equal(doc(ricevuta({ xml_testo: xml({ gruppi: gruppo({ iva: '21.99' }) }).replace('<Imposta>21.99</Imposta>', '') })).iva, null)
  assert.equal(doc(ricevuta({ xml_testo: xml({ gruppi: gruppo({ rate: '0', iva: '0' }) }) })).iva, null)
})

test('received-only fix leaves issued XML validation unchanged', () => {
  assert.equal(doc(ricevuta({ xml_testo: xml({ gruppi: gruppo({ iva: '22.01' }) }) }), 'fatture_emesse').iva, null)
})

test('documentary debt, credit and balanced classifications require complete source coverage',()=>{
  const {posizioneDocumentale}=require('./prospettoIva.ts')
  const issued=ricevuta({id:'e1'})
  assert.equal(posizioneDocumentale(calcola(fonti([issued],[])).totale),'A debito documentale')
  assert.equal(posizioneDocumentale(calcola(fonti([],[ricevuta()])).totale),'A credito documentale')
  assert.equal(posizioneDocumentale(calcola(fonti([issued],[ricevuta()])).totale),'In pareggio documentale')
  assert.equal(posizioneDocumentale(calcola(fonti([manuale()],[])).totale),'Non determinabile')
  assert.equal(posizioneDocumentale(null),'Non determinabile')
  for(const stato of ['parziale','errore','caricamento']) {const f=fonti([issued]);f.fatture_emesse.stato=stato;assert.equal(posizioneDocumentale(calcola(f).totale),'Non determinabile')}
})
test('credit notes correct document VAT once and preserve signed cent arithmetic',()=>{
  const ordinary=ricevuta({id:'e1'}),credit=ricevuta({id:'credit',numero_fattura:'NC1',xml_testo:xml({tipo:'TD04',numero:'NC1',gruppi:gruppo({base:'50',iva:'11'})})})
  const p=calcola(fonti([ordinary,credit],[]));assert.equal(p.totale.emesse.valore,1100);assert.equal(p.totale.differenza,1100);assert.equal(p.totale.accumulata,1100)
})
test('special VAT remains documentary only and missing fiscal components are never default zero',()=>{
  const {posizioneDocumentale,FONTI_LIQUIDAZIONE_MANCANTI}=require('./prospettoIva.ts')
  for(const regime of ['S','D']) {const special=ricevuta({xml_testo:xml({gruppi:gruppo({extra:`<EsigibilitaIVA>${regime}</EsigibilitaIVA>`})})});assert.equal(posizioneDocumentale(calcola(fonti([special])).totale),'Non determinabile')}
  assert.equal(FONTI_LIQUIDAZIONE_MANCANTI.length,8)
})
test('unknown fiscal document types and conflicting duplicates never yield a certain position',()=>{
  const {posizioneDocumentale}=require('./prospettoIva.ts')
  for(const tipo of ['TD16','TD17','TD18','TD19']) assert.equal(posizioneDocumentale(calcola(fonti([ricevuta({xml_testo:xml({tipo})})])).totale),'Non determinabile')
  assert.equal(posizioneDocumentale(calcola(fonti([ricevuta(),ricevuta({id:'duplicate'})])).totale),'Non determinabile')
})

test('manual and XML issued copies with distinct UUIDs require reconciliation rather than double VAT',()=>{
  const f=fonti([manuale(),ricevuta({id:'xml-copy'})]);const p=calcola(f)
  assert.equal(p.totale.emesse.valore,null);assert.equal(p.totale.emesse.esclusi,2)
  assert(preparaArchivioIva(f).documenti.every(d=>d.motivo.includes('manuale/XML')))
})

test('manual issued copies with changed customer labels cannot double-count the same number/date',()=>{
  const f=fonti([manuale(),manuale({id:'second',cliente:'Cliente con denominazione differente'})]);const p=calcola(f)
  assert.equal(p.totale.emesse.valore,null);assert.equal(p.totale.emesse.esclusi,2)
})

test('Home e registro: sintesi PostgreSQL in sola lettura, RLS e parità con gli originali', async t => {
  const { PGlite } = require('@electric-sql/pglite')
  const { quadroFornitori } = require('./pagamentiSemplici.ts')
  const { tipoFiscaleDocumento } = require('../fatture/documento-fiscale.ts')
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table public.fatture_fornitori (
      id text primary key, fornitore text, numero_fattura text, data_fattura date,
      tipo_documento text, importo_totale numeric, nome_file text, stato text,
      created_at timestamptz, xml_testo text, pdf_testo text, impresa text
    );
    alter table public.fatture_fornitori enable row level security;
    create policy lettura on public.fatture_fornitori for select to authenticated
      using (impresa = current_setting('app.impresa'));
    grant select on public.fatture_fornitori to authenticated;
    insert into public.fatture_fornitori(id, impresa) values ('altrui','B');
  `)
  const sql = fs.readFileSync(require('node:path').join(__dirname, '../../../supabase/traffico/fatture.sql'), 'utf8')
  await db.exec(sql)
  const pieno = xml().replace('<DatiBeniServizi>', '<DatiBeniServizi><DettaglioLinee><Descrizione>' + 'privato'.repeat(5000) + '</Descrizione></DettaglioLinee>')
  const esempi = [
    pieno, xml({tipo:'TD04'}), xml({tipo:'TD04',gruppi:gruppo({base:'-100',iva:'-22'})}),
    xml({gruppi:gruppo({iva:'21.99'}) + gruppo({iva:'0',rate:'0',extra:'<Natura>N2.2</Natura>'})}),
    xml({gruppi:gruppo({extra:'<EsigibilitaIVA>S</EsigibilitaIVA>'})}),
    xml().replace(/<IdFiscaleIVA>.*<\/IdFiscaleIVA>/, '<CodiceFiscale>CF&amp;1</CodiceFiscale>'),
    xml().replaceAll('TipoDocumento','p:TipoDocumento'), xml({tipo:'sconosciuto'}),
    xml().replace('<Numero>','<Numero>1</Numero><Numero>'), xml().replace('<Imposta>', '<Imposta><n/>'),
    xml().replace('<DatiGenerali>', '<DatiGeneraliDocumento/><DatiGenerali>'),
    xml().replace('</FatturaElettronicaBody>', '</FatturaElettronicaBody><FatturaElettronicaBody/>'),
    xml({valuta:'USD'}), xml({gruppi:''}), '<incompleto>', '<!DOCTYPE p:FatturaElettronica>' + xml(), '', null,
  ]
  for (const [i, raw] of esempi.entries()) {
    await db.query("insert into public.fatture_fornitori(id, impresa, xml_testo, pdf_testo) values ($1,'A',$2,'privato')", [String(i), raw])
  }
  await db.exec("set role authenticated; set app.impresa = 'A'")
  const vista = 'public.artecna_fornitori_sintesi_v1'
  const { rows } = await db.query('select * from ' + vista)
  assert.equal(rows.length, esempi.length)
  assert.ok(!JSON.stringify(rows).includes('privato'))
  assert.ok(!('xml_testo' in rows[0]) && !('pdf_testo' in rows[0]))
  assert.ok(JSON.stringify(rows.find(r => r.id === '0')).length < pieno.length / 20)
  const tipo = f => { try { return tipoFiscaleDocumento(f) } catch { return 'errore' } }
  for (const { id, tipo_xml, estratto_iva } of rows) {
    const dati = ricevuta({ id, tipo_documento: esempi[id] ? 'xml' : 'TD04', importo_totale: 122, xml_testo: undefined })
    const intero = { ...dati, xml_testo: esempi[id] }, home = { ...dati, estratto_iva }
    assert.deepEqual(doc(home), doc(intero), 'IVA ' + id)
    assert.equal(tipo(home), tipo(intero), 'Home ' + id)
    assert.equal(tipo({ ...dati, tipo_xml }), tipo(intero), 'Registro ' + id)
    const debiti = [{ fattura_id: id, importo_totale: 122, importo_pagato: 22 }]
    const pagamenti = f => {
      const q = quadroFornitori([f], debiti)
      return [q.pagato, q.residuo, q.daVerificare, q.righe[0].problema, q.righe[0].idonea]
    }
    assert.deepEqual(pagamenti(home), pagamenti(intero), 'Pagamenti ' + id)
  }
  assert.equal(rows.find(r => r.id === '1').tipo_xml, 'TD04')
  assert.equal((await db.query("select is_updatable from information_schema.views where table_name='artecna_fornitori_sintesi_v1'")).rows[0].is_updatable, 'NO')
  await assert.rejects(db.exec('delete from ' + vista))
  await db.exec("set app.impresa = 'B'")
  assert.deepEqual((await db.query('select id from ' + vista)).rows, [{id:'altrui'}])
  await db.exec('set role anon')
  await assert.rejects(db.exec('select * from ' + vista))
})
