/* eslint-disable @typescript-eslint/no-require-imports -- Offline presentation harness with synthetic data; database IO is forbidden. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript'), cp = require('node:child_process')
const caricaVistaEconomia = require('./caricaVistaEconomia.cjs')
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8').replace(/\r/g, '')
const jsx = (type, props) => ({ type, props })
const nodes = x => !x ? [] : Array.isArray(x) ? x.flatMap(nodes) : typeof x === 'object' ? [x, ...nodes(x.props?.children)] : []
const text = x => x == null ? '' : Array.isArray(x) ? x.map(text).join('') : typeof x === 'object' ? text(x.props?.children) : String(x)
const button = (tree, label) => nodes(tree).find(n => n.type === 'button' && text(n) === label)
const details = tree => nodes(tree).filter(n => n.type === 'details')
const visibleText = x => x == null ? '' : Array.isArray(x) ? x.map(visibleText).join('') : typeof x !== 'object' ? String(x) : x.type === 'details' && !x.props.open ? [].concat(x.props.children).filter(c => c?.type === 'summary').map(visibleText).join('') : visibleText(x.props.children)
function hooks(onPeriodo) {
  const slots = []; let cursor = 0
  return { react: {
    useState(init) { const i = cursor++; if (!(i in slots)) slots[i] = typeof init === 'function' ? init() : init; return [slots[i], v => { slots[i] = typeof v === 'function' ? v(slots[i]) : v }] },
    useMemo(fn) { cursor++; return fn() },
    useRef(value) { const i = cursor++; return slots[i] ?? (slots[i] = { current: value }) },
    useEffect(fn, deps) {
      cursor++
      if (!onPeriodo || deps?.[0] !== onPeriodo) throw Error('Unexpected effect / IO in presentation test')
      assert.equal(fn(), undefined)
    },
  }, start() { cursor = 0 } }
}
class FixedDate extends Date { constructor(value) { super(value ?? '2026-11-10T12:00:00Z') } }
function loader(h, overrides = {}) {
  // Only render the panels under test. Adjacent dashboards have their own readers.
  const siblings = ['ContiDaVerificarePanel', 'ProspettoIvaPanel', 'PagamentiFornitoriSemplici',
    'ContabilitaGeneralePanel', 'RiepilogoExcelPanel', 'QuadraturaContabilePanel', 'CostiAutomezzi', 'BluenextIntegrato']
  return caricaVistaEconomia({ react: h.react, jsx, globals: { Date: FixedDate }, overrides: {
    ...Object.fromEntries(siblings.map(name => ['./' + name, { default: name }])),
    './CollegaIncassoPanel': { default: 'CollegaPanel', CollegaIncassoAzione: 'CollegaAzione' },
    '../engines/contabilita-ditta/attribuzioni': { cantiereDocumento: () => 'cantiere-test' },
    '../engines/contabilita-ditta/lettura': { leggiFontiDitta() { throw Error('DB reads forbidden') } },
    '../engines/contabilita-ditta/modificaFattura': { EVENTO_FATTURE_AGGIORNATE: 'evento-test' },
    '../design-system/DashboardEconomia': { SezioneAutomezzi: { Provider: 'SezioneAutomezzi' } },
    '../design-system/useGestione': { CantieriGestione: { Provider: 'CantieriGestione' } },
    '../hooks/useSpeseFattura': { useSpeseFattura(righe) {
      assert.equal(righe, null, 'No invoice detail reads for a closed table')
      return { perRiga: new Map(), errore: false, caricamento: false }
    } },
    ...overrides,
  } })
}
const engine = loader(hooks())('../engines/contabilita-ditta/riepilogo.ts')
function sources() {
  const fonti = Object.fromEntries(engine.FONTI.map(f => [f, { stato: 'pronta', righe: [] }]))
  fonti.fatture_emesse.righe.push({ id: 'f1', numero_fattura: 'F1', totale: '120.00', importo_incassato: '30.00', data_fattura: '2026-10-05' })
  fonti.acconti_cantiere.righe.push({ id: 'a1', importo: '10.00', data_incasso: '2026-10-06' }, { id: 'escluso', importo: '20.00', data_incasso: '' })
  fonti.pagamenti_operai = { stato: 'parziale', righe: [{ id: 'p1', importo: '25.00', data_pagamento: '2026-10-07' }] }
  return fonti
}
function view() {
  const periodi = [], onPeriodo = p => periodi.push({ ...p })
  const h = hooks(onPeriodo), load = loader(h), component = load('RiepilogoDittaPanel.tsx').RiepilogoDittaVista
  const calls = [], props = { onPeriodo, fonti: sources(), fotografia: '10/11/2026 12:00', onApri: d => calls.push(d) }
  return { props, calls, periodi, render() { h.start(); return expand(component(props)) } }
}
const row = (tree, name) => nodes(tree).find(n => n.type === 'tr' && n.props['aria-label'] === name)
const operation = tree => nodes(tree).find(n => n.type === 'VistaOperativa')
const euro = n => (n / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })

test('compact table keeps every existing indicator value/state identical to the calculator', () => {
  const m = view()
  m.props.fonti.fatture_emesse.righe.push({ id: 'f2', numero_fattura: 'F2', totale: '70.00', importo_incassato: '0.00', data_fattura: '2026-09-30' })
  const before = JSON.stringify(m.props.fonti)
  const tree = m.render()
  function verify(t, da, totale) {
    const periodo = { da, a: '2026-12-31' }
    assert.deepEqual(m.periodi.at(-1), periodo)
    const expected = engine.costruisciRiepilogo(m.props.fonti, periodo)
    for (const i of expected) {
      const r = row(t, i.nome)
      assert(r, i.nome)
      assert(text(r).includes(i.stato))
      assert(text(r).includes(i.centesimi === null ? 'Non determinabile' : euro(i.centesimi)))
    }
    assert.equal(nodes(t).filter(n => n.type === 'tr' && n.props['aria-label']).length, expected.length)
    assert(text(row(t, 'Documenti emessi registrati')).includes(euro(totale)))
  }
  verify(tree, '2026-01-01', 19000)
  nodes(tree).find(n => n.type === 'select').props.onChange({ target: { value: 'trimestre' } })
  verify(m.render(), '2026-10-01', 12000)
  assert.equal(JSON.stringify(m.props.fonti), before)
  assert(text(tree).includes('Disponibile')); assert(text(tree).includes('Limitato')); assert(text(tree).includes('Non calcolabile'))
})
test('progressive and reference figures retain their scope; missing history is never zero', () => {
  const m = view(), tree = m.render()
  assert(text(row(tree, 'Incassato cumulativo dichiarato sulle fatture')).includes('non filtrato per periodo'))
  for (const name of ['Residui alla data di riferimento', 'Scaduti alla data di riferimento']) {
    assert(text(row(tree, name)).includes('Non determinabile')); assert(text(row(tree, name)).includes('Non calcolabile'))
  }
  assert(text(tree).includes('10/11/2026 12:00'))
})
test('data-quality warnings remain complete under one default-closed disclosure', () => {
  const tree = view().render(), quality = details(tree).filter(d => text(d).startsWith('Fonti, limiti e qualità dei dati'))
  assert.equal(quality.length, 1); assert.equal(quality[0].props.open, undefined)
  for (const warning of ['non una liquidazione IVA', 'non che tutte le fatture esterne siano state importate', 'Nessun utile definitivo', 'possono rappresentare lo stesso denaro', 'Nessun consolidamento arbitrario', 'Materiali, assegnazioni, SAL', 'consultazione separata, non utile contabile o fiscale']) {
    assert(text(quality[0]).includes(warning), warning); assert(!visibleText(tree).includes(warning), warning)
  }
})
test('Mostra dettaglio opens the existing operational view with closed contracts/sources and all excluded records', () => {
  const m = view(); let tree = m.render()
  button(row(tree, 'Acconti registrati'), 'Mostra dettaglio').props.onClick({ currentTarget: {} })
  tree = m.render(); const op = operation(tree); assert(op); assert.equal(op.props.titolo, 'Acconti registrati')
  for (const d of details(op)) assert.equal(d.props.open, undefined)
  assert(text(op).includes('Contratto indicatore')); assert(text(op).includes('Dettaglio delle fonti (2)'))
  assert(text(op).includes('escluso')); assert(text(op).includes('Escluso / non sommato'))
  assert(text(op).includes('Data mancante')); assert(text(op).includes('Scadenza mancante'))
  op.props.onChiudi(); assert.equal(operation(m.render()), undefined)
})
test('contextual actions navigate only to existing destinations without invoking writers', () => {
  const m = view(), tree = m.render()
  button(row(tree, 'Documenti emessi registrati'), 'Apri fatture emesse').props.onClick()
  button(row(tree, 'Documenti ricevuti registrati'), 'Apri fatture ricevute').props.onClick()
  button(row(tree, 'Pagamenti operai registrati'), 'Apri pagamenti operai').props.onClick()
  assert.deepEqual(m.calls, ['fatture-emesse', 'fatture-fornitori', 'pagamenti-operai'])
  assert.equal(operation(m.render()), undefined)
})
test('period, date and snapshot survive opening/closing an operational detail', () => {
  const m = view(); let tree = m.render()
  nodes(tree).find(n => n.type === 'select').props.onChange({ target: { value: 'personalizzato' } })
  tree = m.render(); const inputs = nodes(tree).filter(n => n.type === 'input' && n.props.type === 'date')
  inputs[0].props.onChange({ target: { value: '2026-10-04' } }); inputs[1].props.onChange({ target: { value: '2026-10-08' } })
  tree = m.render(); button(row(tree, 'Documenti emessi registrati'), 'Mostra dettaglio').props.onClick({ currentTarget: {} })
  operation(m.render()).props.onChiudi(); tree = m.render()
  assert.deepEqual(m.periodi.at(-1), { da: '2026-10-04', a: '2026-10-08' })
  for (const [iso, label] of [['2026-10-04', '04/10/2026'], ['2026-10-08', '08/10/2026']]) {
    assert(nodes(tree).some(n => n.type === 'time' && n.props.dateTime === iso && text(n) === label))
  }
  assert(text(tree).includes(m.props.fotografia))
})

function expand(x) {
  if (Array.isArray(x)) return x.map(expand)
  if (!x || typeof x !== 'object') return x
  if (typeof x.type === 'function') return expand(x.type(x.props))
  return { ...x, props: { ...x.props, children: expand(x.props?.children) } }
}
function costs() {
  const h = hooks(), load = loader(h, { './RiepilogoDittaPanel': { default: 'Riepilogo' }, './CostiFornitoriRettificati': { default: 'CostiFornitori' }, './IncassiFatturazionePanel': { default: 'IncassiFatturazione' }, './ScadenziarioPersistentePanel': { default: 'Scadenziario' } })
  const component = load('EconomiaGeneralePanel.tsx').default
  const props = { client: {}, cantieri: [], fattureEmesse: [], fattureFornitori: [], accontiCantiere: [], cardStyle: {}, speseImpresa: [{ categoria: 'attrezzo_ditta', importo: 10 }, { categoria: 'magazzino', importo: 20 }, { categoria: 'spesa_generale', importo: 30 }, { categoria: 'altra', importo: 7 }], formatMoney: n => n.toFixed(2), filtroSpeseImpresa: '', tabellaSpeseImpresaAperta: false, ordineSpeseCampo: 'categoria', ordineSpeseDirezione: 'asc', buttonSecondary: {}, inputStyle: {}, excelTable: {}, excelTh: {}, excelTd: {}, setFiltroSpeseImpresa() {}, setTabellaSpeseImpresaAperta() {}, ordinaSpeseImpresa() {} }
  return { props, render() { h.start(); return component(props) } }
}
test('general costs have a single total, calculated exactly as before and clearly not period-filtered', () => {
  const m = costs(), tree = m.render(), summary = nodes(tree).find(n => n.type === 'Riepilogo')
  const costRow = expand(summary.props.rigaCostiGenerali)
  assert.equal(costRow.type, 'tr'); assert(text(costRow).includes('67.00')); assert(text(costRow).includes('Limitato'))
  assert(text(costRow).includes('non filtrato per periodo')); assert.equal(operation(tree), undefined)
  button(costRow, 'Mostra dettaglio').props.onClick({ currentTarget: {} })
  const op = expand(operation(m.render())); assert(op); assert.equal(op.props.titolo, 'Costi generali impresa')
  assert(text(op).includes('Attrezzi / beni ditta')); assert(text(op).includes('Magazzino')); assert(text(op).includes('Spese generali'))
  assert(!text(op).includes('Totale costi generali')); assert(!text(op).includes('67.00'))
  assert.equal(nodes(op).filter(n => n.type === 'button' && text(n).includes('Mostra dettaglio spese')).length, 1)
  const classification = details(op).find(d => text(d).includes('Classificazioni gestionali preesistenti'))
  assert.equal(classification.props.open, undefined)
  op.props.onChiudi(); assert.equal(operation(m.render()), undefined)
})
test('non-finite legacy cost value is labelled non determinable, never replaced with zero', () => {
  const m = costs(); m.props.speseImpresa = [{ importo: 'invalid' }]
  const r = expand(nodes(m.render()).find(n => n.type === 'Riepilogo').props.rigaCostiGenerali)
  assert(text(r).includes('Non determinabile')); assert(text(r).includes('Non calcolabile')); assert(!text(r).includes('0.00'))
})
test('unrelated economic calculators/readers/writers/schema remain unchanged; cost formulas retain original expressions', () => {
  const root = path.resolve(__dirname, '../..')
  const scope = ['app/engines', 'supabase', 'lib']
  const changed = [['diff', '--name-only', 'HEAD'], ['ls-files', '--others', '--exclude-standard']]
    .flatMap(args => cp.execFileSync('git', [...args, '--', ...scope], { cwd: root, encoding: 'utf8' }).trim().split(/\r?\n/).filter(Boolean))
  const migrations = new Set([
    'supabase/migrations/20261111000100_documenti_fiscali_privati.sql',
    'supabase/migrations/20261112000300_notifiche_agenda.sql',
    'supabase/migrations/20261112000400_notifiche_sopralluoghi.sql',
  ])
  const validators = new Set(['browser-fixture.cjs', 'struttura-readonly.sql', 'documenti-fiscali-static.test.cjs',
    'documenti-runtime.test.cjs', 'notifiche-runtime.test.cjs', 'notifiche-agenda-readonly.sql', 'notifiche-sopralluoghi-readonly.sql', 'documenti-storage-emulator.cjs', 'documenti-storage-fixture.sql', 'documenti-struttura-readonly.sql']
    .map(file => 'supabase/validators/scadenziario/' + file))
  migrations.add('supabase/migrations/20261115000400_incassi_lordi_clienti.sql')
  migrations.add('supabase/migrations/20261115000500_rettifica_riferimento_incasso.sql')
  migrations.add('supabase/migrations/20261122000100_incassi_fatturazione_lettura.sql')
  // Il registro degli interventi ha conti separati. Restano esclusi i writer della contabilità.
  migrations.add('supabase/migrations/20261231000200_interventi_chiamata.sql')
  validators.add('app/engines/interventi/chiamate.ts')
  const chiamate = fs.readFileSync(path.join(root, 'supabase/migrations/20261231000200_interventi_chiamata.sql'), 'utf8')
  assert.doesNotMatch(chiamate, /(?:INSERT\s+INTO|DELETE\s+FROM|UPDATE|ALTER\s+TABLE)\s+public\./i)
  assert.doesNotMatch(chiamate, /CREATE\s+OR\s+REPLACE|DROP\s+(?:FUNCTION|TABLE|TRIGGER)/i)
  // L'estensione documenti tocca esclusivamente il registro privato delle chiamate.
  const documenti = 'supabase/migrations/20261231000300_documenti_interventi.sql'
  migrations.add(documenti)
  validators.add('app/engines/interventi/leggiDocumento.ts')
  const estensione = fs.readFileSync(path.join(root, documenti), 'utf8')
  assert.deepEqual([...estensione.matchAll(/ALTER\s+TABLE\s+(\S+)/gi)].map(m=>m[1]), ['artecna_contabilita.interventi_chiamata'])
  assert.deepEqual([...estensione.matchAll(/INSERT\s+INTO\s+(\S+)/gi)].map(m=>m[1]), Array(2).fill('artecna_contabilita.interventi_chiamata'))
  assert.deepEqual([...estensione.matchAll(/CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+([^(]+)/gi)].map(m=>m[1]),
    ['public.salva_intervento_chiamata','public.collega_materiale_chiamata'])
  assert.doesNotMatch(estensione, /\b(?:DROP|DELETE|TRUNCATE|UPDATE|DISABLE|MERGE)\b/i)

  // La tariffa base ha una tabella separata e non riscrive contabilità o interventi.
  const tariffa = 'supabase/migrations/20261231000400_tariffa_interventi.sql'
  migrations.add(tariffa)
  const preferenza = fs.readFileSync(path.join(root, tariffa), 'utf8')
  assert.deepEqual([...preferenza.matchAll(/(?:CREATE\s+TABLE|ALTER\s+TABLE|INSERT\s+INTO)\s+(\S+)/gi)].map(m=>m[1]),
    Array(3).fill('artecna_contabilita.tariffe_interventi'))
  assert.deepEqual([...preferenza.matchAll(/CREATE\s+FUNCTION\s+([^(]+)/gi)].map(m=>m[1]),
    ['public.leggi_tariffa_interventi','public.salva_tariffa_interventi'])
  assert.doesNotMatch(preferenza.replace('BEFORE UPDATE OR DELETE OR TRUNCATE',''), /\b(?:DROP|DELETE|TRUNCATE|UPDATE|DISABLE|MERGE|REPLACE)\b/i)

  const diritto = 'supabase/migrations/20261231000500_diritto_interventi.sql'
  const foto = 'supabase/migrations/20261231000600_anteprime_sopralluoghi.sql'
  const avvio = 'supabase/migrations/20261231000700_sincronizza_avvio.sql'
  const nuovi = [diritto, foto, avvio].map(file => {
    migrations.add(file)
    return fs.readFileSync(path.join(root, file), 'utf8')
  })
  const scritture = sql => [...sql.matchAll(/(?:CREATE\s+TABLE|ALTER\s+TABLE|INSERT\s+INTO|DELETE\s+FROM|UPDATE)\s+([\w.]+)/gi)]
    .map(m => m[1]).filter(nome => nome !== 'SET' && nome !== 'OR')
  assert.deepEqual(scritture(nuovi[0]), Array(3).fill('artecna_contabilita.diritti_interventi'))
  assert.deepEqual(scritture(nuovi[1]), Array(4).fill('artecna_anteprime.foto'))
  assert.deepEqual(scritture(nuovi[2]), [])
  assert.match(nuovi[2], /STABLE SECURITY INVOKER/)
  assert.doesNotMatch(nuovi.join('\n'), /\b(?:DROP|DISABLE|MERGE|OR REPLACE|TRUNCATE TABLE|ALTER FUNCTION)\b/i)
  const archivio = 'supabase/migrations/20261231000800_protezione_sopralluoghi.sql'
  migrations.add(archivio)
  const protezione = fs.readFileSync(path.join(root, archivio), 'utf8')
  assert.deepEqual(scritture(protezione), ['public.sopralluoghi', 'public.foto_sopralluogo'])
  assert.deepEqual([...protezione.matchAll(/CREATE OR REPLACE FUNCTION ([\w.]+)/gi)].map(m => m[1]),
    ['public.quaderno_target_accessibile', 'artecna_notifiche.puo_ricevere_sopralluoghi'])
  assert.doesNotMatch(protezione, /\b(?:GRANT|DROP|DISABLE|MERGE|TRUNCATE TABLE|ALTER FUNCTION|SECURITY DEFINER|CREATE TABLE|INSERT INTO|DELETE FROM)\b/i)
  assert.equal((protezione.match(/ENABLE ROW LEVEL SECURITY/gi) || []).length, 2)
  // Permessi di impresa e portale. Non sono ammesse modifiche ai registri economici.
  const accessi = [
    'supabase/migrations/20270101000100_timbra_privata.sql',
    'supabase/migrations/20270101000200_portale_legacy_privato.sql',
    'supabase/migrations/20270101000300_protezione_aziendale.sql',
  ].map(file => {
    migrations.add(file)
    return fs.readFileSync(path.join(root, file), 'utf8')
  })
  for (const [i, sql] of accessi.entries()) {
    assert.match(sql, /SET LOCAL lock_timeout='3s'/)
    assert.doesNotMatch(sql, /(?:DROP TABLE|DROP FUNCTION|DISABLE ROW LEVEL SECURITY|GRANT ALL|ALTER ROLE|CREATE ROLE|ALTER DEFAULT PRIVILEGES)/i)
    assert.doesNotMatch(sql, /(?:INSERT INTO|UPDATE|DELETE FROM|ALTER TABLE)\s+(?:artecna_contabilita|artecna_distruzione)\./i)
    const modifiche = [...sql.matchAll(/(?:INSERT INTO|UPDATE|DELETE FROM|ALTER TABLE)\s+public\.(\w+)/gi)].map(m => m[1])
    const previste = [['timbrature'], ['rapportini','timbrature','foto_cantiere'], []][i]
    assert.deepEqual([...new Set(modifiche)].sort(), previste.sort())
  }
  assert.match(accessi[2], /REVOKE ALL ON TABLE public\.%I FROM PUBLIC,anon/)
  assert.match(accessi[2], /ALTER TABLE public\.%I ENABLE ROW LEVEL SECURITY/)
  validators.add('app/engines/contabilita-ditta/riconciliazioneUnificata.test.cjs')
  validators.add('app/engines/price-resolution/perimetro-contatori.cjs')
  validators.add('app/engines/rapportini/adapterPortalePostgres.server.ts')
  validators.add('app/engines/rapportini/materialiLettura.test.cjs')
  validators.add('app/engines/rapportini/servizioHttpStep3.test.cjs')
  validators.add('app/engines/rapportini/servizioStep3.test.cjs')
  validators.add('app/engines/rapportini/f3c3LegacyViews.test.cjs')
  validators.add('supabase/diagnostics/test-incassi-fatturazione.cjs')
  validators.add('app/engines/contabilita-ditta/incassiFatturazione.ts')
  validators.add('app/engines/contabilita-ditta/incassiFatturazione.test.cjs')
  // Perimetro del prospetto IVA documentale; lettori, writer e schema invariati.
  validators.add('app/engines/contabilita-ditta/prospettoIva.ts')
  validators.add('app/engines/contabilita-ditta/prospettoIva.test.cjs')
  validators.add('app/engines/contabilita-ditta/contiDaVerificare.ts')
  validators.add('app/engines/contabilita-ditta/contiDaVerificare.test.cjs')
  validators.add('supabase/validators/cantiere-prerequisiti/contratto-acconti-sdi.test.cjs')
  validators.add('supabase/validators/cantiere-prerequisiti/browser/contratto-sdi-entry.mjs')
  // Il lettore Varianti e i controlli diagnostici sono parte del nuovo perimetro.
  const diagnosticaVarianti = new Set([
    'app/engines/economia/contrattiAggiornati.ts',
    'app/engines/economia/contrattiAggiornati.test.mjs',
    'app/engines/economia/riepilogoEconomico.ts',
    'app/engines/economia/riepilogoEconomico.test.mjs',
    'supabase/diagnostics/.gitattributes',
    'supabase/diagnostics/varianti_approvate_readonly.sql',
    'supabase/diagnostics/RUN-varianti-readonly.ps1',
    'supabase/diagnostics/varianti_snapshot_puntuale_readonly.sql',
    'supabase/diagnostics/RUN-varianti-snapshot-puntuale.ps1',
    'supabase/diagnostics/materiali_dedup_readonly.sql',
    'supabase/diagnostics/RUN-materiali-dedup-readonly.ps1',
    'supabase/validators/cantiere-prerequisiti/economia-varianti-browser.test.cjs',
    'supabase/validators/cantiere-prerequisiti/browser/economia-varianti-entry.mjs',
    'supabase/validators/cantiere-prerequisiti/browser/contratti-dashboard-entry.mjs',
  ])
  assert.equal(fs.readFileSync(path.join(root, 'supabase/diagnostics/.gitattributes'), 'utf8')
    .split(/\r?\n/).filter(line => line && !line.startsWith('#')).join('\n'),
    'varianti_approvate_readonly.sql text eol=lf\nvarianti_snapshot_puntuale_readonly.sql text eol=lf\nmateriali_dedup_readonly.sql text eol=lf')
  const sqlMateriali = fs.readFileSync(path.join(root, 'supabase/diagnostics/materiali_dedup_readonly.sql'), 'utf8')
  assert.match(sqlMateriali, /BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;/)
  assert.match(sqlMateriali, /^ROLLBACK;\r?$/m)
  assert.match(sqlMateriali, /SET LOCAL ROLE authenticated;/)
  assert.doesNotMatch(sqlMateriali, /^\s*(?:INSERT|UPDATE|DELETE|MERGE|TRUNCATE|COMMIT|CALL|CREATE|ALTER|DROP)\b/im)
  const sqlPuntuale = fs.readFileSync(path.join(root, 'supabase/diagnostics/varianti_snapshot_puntuale_readonly.sql'), 'utf8')
  assert.match(sqlPuntuale, /BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;/)
  assert.match(sqlPuntuale, /^ROLLBACK;\r?$/m)
  assert.match(sqlPuntuale, /SET LOCAL ROLE authenticated;/)
  assert.doesNotMatch(sqlPuntuale, /^\s*(?:INSERT|UPDATE|DELETE|MERGE|TRUNCATE|COMMIT|CALL|CREATE|ALTER|DROP)\b/im)
  const sqlDiagnostica = fs.readFileSync(path.join(root, 'supabase/diagnostics/varianti_approvate_readonly.sql'), 'utf8')
  assert.match(sqlDiagnostica, /BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;/)
  assert.match(sqlDiagnostica, /^ROLLBACK;\r?$/m)
  assert.match(sqlDiagnostica, /SET LOCAL ROLE authenticated;/)
  assert.doesNotMatch(sqlDiagnostica, /^\s*(?:INSERT|UPDATE|DELETE|MERGE|TRUNCATE|COMMIT|CALL|CREATE|ALTER|DROP)\b/im)
  const riepilogo = 'app/engines/contabilita-ditta/riepilogo.ts'
  const baseRiepilogo = cp.execFileSync('git', ['show','HEAD:' + riepilogo], { cwd: root, encoding: 'utf8' }).replace(/\r/g, '')
  assert.equal(require('node:fs').readFileSync(path.join(root, riepilogo), 'utf8').replace(/\r/g, ''), baseRiepilogo)
  assert(changed.every(file => file === riepilogo || migrations.has(file) || validators.has(file) || diagnosticaVarianti.has(file) || /^app\/engines\/contabilita-ditta\/(?:scadenziario(?:Persistenza)?|documentiFiscali)(?:\.test)?\.(ts|cjs)$/.test(file)),
    'Only explicitly listed migrations, adapters and validators may change')
  // Espressioni estratte da 44d95773, disponibili anche nei checkout con un solo commit.
  const perCategoria = categoria => `speseImpresa
    .filter((s) => s.categoria === '${categoria}')
    .reduce((tot, s) => tot + Number(s.importo || 0), 0)`
  function formulas(s) { const out = {}, ast = ts.createSourceFile('costs.tsx', s, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); function visit(n) { if (ts.isVariableDeclaration(n) && n.name.getText(ast).startsWith('totale')) out[n.name.getText(ast)] = n.initializer.getText(ast); ts.forEachChild(n, visit) } visit(ast); return out }
  assert.deepEqual(formulas(read('CostiGeneraliImpresaSummary.tsx')), {
    totaleAttrezzi: perCategoria('attrezzo_ditta'),
    totaleMagazzino: perCategoria('magazzino'),
    totaleSpeseGenerali: perCategoria('spesa_generale'),
    totaleCostiGenerali: `speseImpresa.reduce(
    (tot, s) => tot + Number(s.importo || 0),
    0
  )`,
  })
})


test('existing page writers/readers and period/source hooks are byte-equivalent apart from native line endings', () => {
  // Le impronte sono ricavate dai sorgenti pubblicati, con gli stessi selettori AST
  // del test. read() normalizza CRLF. Non dipendono dalla cronologia Git locale.
  const digest = value => require('node:crypto').createHash('sha256').update(JSON.stringify(value)).digest('hex')
  function handlers(s) {
    const result = {}, ast = ts.createSourceFile('source.tsx', s, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
    function visit(n) {
      if (ts.isVariableDeclaration(n) && /^(salva|elimina|carica|calcola|prepara)/.test(n.name.getText(ast))
          && n.initializer && (ts.isArrowFunction(n.initializer) || ts.isFunctionExpression(n.initializer))) {
        const name = n.name.getText(ast)
        assert(!Object.hasOwn(result, name), 'Gestore duplicato: ' + name)
        result[name] = n.initializer.getText(ast)
      }
      ts.forEachChild(n, visit)
    }
    visit(ast); return result
  }
  const page = read('../page.tsx')
  const current = handlers(page)
  // La nuova derivata viene creata solo dopo l'inserimento dell'originale.
  // L'impronta continua a proteggere l'intero gestore di salvataggio preesistente.
  const anteprima = '\n  void preparaAnteprimeSopralluogo(supabase, nuoveFoto, utente.id)'
  assert.ok(current.salvaFotoSopralluogo.includes('...nuoveFoto.reverse(), ...correnti])' + anteprima))
  current.salvaFotoSopralluogo = current.salvaFotoSopralluogo.replace(anteprima, '')
  // I 98 gestori sono stati confrontati uno per uno con la versione pubblicata
  // ee75e8a0 prima di introdurre le quote personali. Manteniamo distinti i due gruppi.
  assert.equal(Object.keys(current).length, 98)
  const updated = new Set([
    'caricaFattureFornitori', 'caricaFileAnalisiDocumento', 'caricaFotoDaInput',
    'caricaPrezziarioSicilia', 'caricaSopralluoghi', 'eliminaFotoCantiere', 'eliminaFotoRapportino',
    'salvaBozzaCorrente', 'salvaFotoCantiere', 'salvaFotoRapportinoInStorage',
    'salvaModificaRegistroPreventivo', 'salvaModificheFatturaAperta', 'salvaRapportino', 'salvaRevisionePreventivoAi',
  ])
  // Confrontati con d2f478f0. Isoliamo le tre letture ottimizzate mantenendo
  // le impronte dei 95 gestori rimasti identici alla versione pubblicata.
  const trasferimenti = new Set(['caricaFattureFornitori', 'caricaRapportini', 'salvaFatturaFornitore'])
  const tutti = Object.entries(current).sort()
  const entries = tutti.filter(([name]) => !trasferimenti.has(name))
  assert.equal(entries.length, 95)
  assert.equal(digest(entries.filter(([name]) => !updated.has(name))),
    'a66d18acc0433784da83f2bfcd195aa3184bb186924eb562cf85cc7eae036bb1', 'Gestori storici di app/page.tsx')
  assert.equal(digest(entries.filter(([name]) => updated.has(name))),
    'e57eff3a69946b0853d19cb3a32d66c2e0f14aeb03131e371ae0e30171925ea9', 'Gestori aggiornati di app/page.tsx')
  assert.equal(digest(tutti.filter(([name]) => trasferimenti.has(name))),
    'e04948e1fe13d648759f29413ce63b7d742ad57596158c1122fbfb069ed5efdb', 'Letture mirate di fatture e rapportini')
  // Due funzioni di 2a80aeb5 ora sono fornite da hook.
  assert.match(page, /const calcolaMediaPrezziSimili = useMemo\(\(\) => creaConfrontoMemoria\(memoriaPrezziValidi\), \[memoriaPrezziValidi\]\)/)
  assert.match(page, /const \{[^}]*\bcaricaFotoCantiere\b[^}]*\} = useFotoCantiere\(\s*sezioneAttiva === 'rapportini',\s*sitoFoto\?\.id,\s*nomeUnivocoFoto\s*\)/)
  assert.match(current.caricaFotoSopralluoghi, /caricaFotoSopralluoghiPerId\(id\)/)
  function calls(s, match) { const result = [], ast = ts.createSourceFile('source.tsx', s, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); function visit(n) { if (ts.isCallExpression(n) && match(n.expression.getText(ast))) result.push(n.getText(ast)); ts.forEachChild(n, visit) } visit(ast); return result }
  const from = "supabase\n    .from('foto_sopralluogo')"
  const select = from + "\n    .select('id,sopralluogo_id,nota,tag,includi_preventivo,created_at')"
  const letturaFotoPerId = page.slice(page.indexOf('const caricaFotoSopralluoghiPerId ='), page.indexOf('const caricaFotoSopralluoghi ='))
  assert.deepEqual(calls(letturaFotoPerId, x => /\.(from|select|eq)$/.test(x)),
    [select + "\n    .eq('sopralluogo_id', id)", select, from])
  const currentHooks = calls(read('RiepilogoDittaPanel.tsx'), x => ['useEffect', 'useMemo'].includes(x))
  const authorizationHooks = currentHooks.filter(x => x.includes('client.auth?.onAuthStateChange'))
  assert.equal(authorizationHooks.length, 1)
  assert.match(authorizationHooks[0], /setRichiesta/)
  assert.match(authorizationHooks[0], /subscription.unsubscribe/)
  assert.doesNotMatch(authorizationHooks[0], /\.(insert|update|delete|rpc)\s*\(/)
  // b7c13898 include periodo condiviso, aggiornamenti fatture e filtri per mezzo.
  assert.equal(digest(currentHooks.filter(x => !authorizationHooks.includes(x))),
    'c0940b7a8d90da245596eeed75c9ef11a0c9662aee1b3e51c48f360d3c62435b', 'Hook del riepilogo ditta')
  const spese = calls(read('TabellaSpeseImpresaPanel.tsx'), x => /\.(reduce|filter|sort)$/.test(x))
  assert.equal(digest(spese), '0ce95d6810c924c33a1b19c14fe505d48f1d525ff401d31346652b00f76f6b26', 'Calcoli e filtri spese')
})
