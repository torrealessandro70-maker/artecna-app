/* eslint-disable @typescript-eslint/no-require-imports -- Offline layout regression, no network or storage. */
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),cp=require('node:child_process')
const file='app/components/SopralluoghiList.tsx',read=()=>fs.readFileSync(file,'utf8'),old=()=>cp.execFileSync('git',['show','HEAD:'+file],{encoding:'utf8'}),jsx=(type,props)=>({type,props}),nodes=x=>Array.isArray(x)?x.flatMap(nodes):x?.props?[x,...nodes(x.props.children)]:[],text=x=>Array.isArray(x)?x.map(text).join(''):x?.props?text(x.props.children):typeof x==='string'||typeof x==='number'?String(x):''
function render(stato='da_preventivare'){let i=0;const row={id:'fixture-long',data_sopralluogo:'2026-11-05',cliente:'SMOKE TESTA GIANFRANCO E BARBARA BALCONI',indirizzo:'Via Esempio della Costruzione 125, piano secondo',tipo_lavoro:'Ristrutturazione e manutenzione',note:'Descrizione lunga completa. '.repeat(35),stato},p={sopralluoghi:[row],mostraElencoSopralluoghi:true,buttonPrimary:{},buttonSecondary:{},supabase:new Proxy({},{get(){throw Error('Nessuna query permessa')}})},snapshot=JSON.stringify(row),exports={};vm.runInNewContext(ts.transpileModule(read(),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,require:n=>n==='react'?{useState:v=>{const at=i++;return[at===1?['fixture-long']:v,()=>{}]},useEffect:()=>{},useMemo:f=>f()}:n==='react/jsx-runtime'?{jsx,jsxs:jsx}:{}});const tree=exports.default(p);return{tree,row,snapshot,active:nodes(tree).find(n=>n.type==='table'),tables:nodes(tree).filter(n=>n.type==='table')}}
test('solo attivi: table-layout fixed e sei colonne proporzionate',()=>{const {active,tables}=render();a.equal(active.props.style.tableLayout,'fixed');const widths=nodes(active).filter(n=>n.type==='col').map(n=>parseInt(n.props.style.width));a.deepEqual(widths,[9,16,18,29,12,16]);a.equal(widths.reduce((x,y)=>x+y),100);a(widths[3]>widths[1]&&widths[3]>widths[2]&&widths[3]<35);a.equal(tables[1].props.style.tableLayout,'auto');a(!tables[1].props.className.includes('attivi'))})
test('label e badge leggibili senza cambiare il valore server',()=>{const {active,row,snapshot}=render();const badge=nodes(active).find(n=>n.props.className==='sopralluoghi-attivi-stato');a.equal(text(badge),'Da preventivare');a.equal(row.stato,'da_preventivare');a.equal(JSON.stringify(row),snapshot);a(read().includes('.sopralluoghi-attivi-stato { white-space: nowrap; }'));a(!read().includes('break-all'))})
test('altri stati noti hanno label UI e stati sconosciuti restano consultabili',()=>{for(const [state,label]of [['preventivo_creato','Preventivo creato'],['convertito_in_cantiere','Convertito in cantiere'],['futuro','futuro'],[null,'-']]){const {active,row}=render(state);a.equal(text(nodes(active).find(n=>n.props.className==='sopralluoghi-attivi-stato')),label);a.equal(row.stato,state)}})
test('cliente, indirizzo e note lunghi completi, quantità record e dati invariati',()=>{const {active,row,snapshot}=render();for(const s of [row.cliente,row.indirizzo,row.tipo_lavoro,row.note])a(text(active).includes(s));a.equal(nodes(active).filter(n=>n.type==='tr').length,2);a.equal(JSON.stringify(row),snapshot)})
test('mobile resta impilato alla soglia esistente e colgroup non occupa spazio',()=>{const s=read(),before=old(),start='@container sopralluoghi-lista (max-width: 1100px) {\n        .sopralluoghi-tabella thead';const block=x=>{x=x.replace(/\r/g,'');const p=x.indexOf(start);return x.slice(p,x.indexOf('      }',p)+7)};a.equal(block(s),block(before));a(s.includes('.sopralluoghi-attivi-tabella colgroup { display: none; }'));a(s.includes('min-width: 1100.01px'));a(!s.includes('innerWidth'))})
// L'apertura della riga delega la lettura al medesimo gestore di Home e Notifiche.
// Il test di interazione in fondo controlla sia la delega sia la query effettiva.
const atteso = () => old().replace('  supabase: any','  caricaFotoSopralluoghi: (id: string) => Promise<void>')
  .replace('  supabase,','  caricaFotoSopralluoghi,')
  .replace(/const \{ data \} = await supabase[\s\S]*?(?=\n                    \}\})/,'setFotoSopralluoghi([])\n                      await caricaFotoSopralluoghi(s.id)')
test('azioni desktop adattive e touch target; handler invariati rispetto al parent',()=>{a(read().includes('grid-template-columns: repeat(2, minmax(0, 1fr))'));a(read().includes('min-height: 44px'));const handlers=s=>{const ast=ts.createSourceFile(file,s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),out=[];function walk(n){if(ts.isJsxAttribute(n)&&/^on/.test(n.name.getText(ast))){const h=n.getText(ast).replace(/\s/g,'');if(!h.includes('onApriPdf')&&!h.includes('PDFsopralluogo:azioneinarrivo')&&!h.includes('onApriPreventivo')&&!h.includes('PreventivoAI:azioneinarrivo'))out.push(h)};ts.forEachChild(n,walk)}walk(ast);return out.sort()};a.deepEqual(handlers(read()),handlers(atteso()))})
test('logica della lista e Archivio invariati rispetto alla versione locale', () => {
  const parti = input => {
    const s = input.replace(/\r/g, '')
    const ast = ts.createSourceFile(file, s, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
    const lista = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === 'SopralluoghiList')
    const render = lista.body.statements.find(ts.isReturnStatement)
    const archivio = s.indexOf('<h3>Archivio sopralluoghi</h3>')
    a(archivio > render.getStart(ast))
    return [s.slice(0, render.getStart(ast)), s.slice(archivio)]
  }
  a.deepEqual(parti(read()), parti(atteso()))
  const percorsi = ['supabase', 'lib', 'app/engines',
    ':(exclude)supabase/migrations/20261106_preflight_eliminazione_readonly.sql',
    ':(exclude)supabase/validators/preflight-eliminazione/**',
    // La verifica del perimetro di queste funzionalità è in EconomiaGeneraleVista.
    ':(exclude)app/engines/interventi/chiamate.ts',
    ':(exclude)app/engines/rapportini/f3c3LegacyViews.test.cjs',
    ':(exclude)supabase/migrations/20261231000500_diritto_interventi.sql',
    ':(exclude)supabase/migrations/20261231000600_anteprime_sopralluoghi.sql',
    ':(exclude)supabase/migrations/20261231000700_sincronizza_avvio.sql',
    ':(exclude)supabase/migrations/20270101000100_timbra_privata.sql',
    ':(exclude)supabase/migrations/20270101000200_portale_legacy_privato.sql',
    ':(exclude)supabase/migrations/20270101000300_protezione_aziendale.sql',
    ':(exclude)app/engines/contabilita-ditta/riconciliazioneUnificata.test.cjs',
    ':(exclude)app/engines/price-resolution/perimetro-contatori.cjs',
    ':(exclude)app/engines/rapportini/adapterPortalePostgres.server.ts',
    ':(exclude)app/engines/rapportini/materialiLettura.test.cjs',
    ':(exclude)app/engines/rapportini/servizioHttpStep3.test.cjs',
    ':(exclude)app/engines/rapportini/servizioStep3.test.cjs',
    ':(exclude)supabase/migrations/20261231000800_protezione_sopralluoghi.sql']
  const git = (...args) => cp.execFileSync('git', [...args, '--', ...percorsi], { encoding: 'utf8' })
  a.equal(git('diff', '--name-only', 'HEAD'), '')
  a.equal(git('ls-files', '--others', '--exclude-standard'), '')
})

test('filtri, ordinamento e toggle lavorano sui dati locali, Archivio carica solo le foto della riga scelta', async () => {
  const ordine = 'artecna:sopralluoghi:ordine', attivi = 'artecna:sopralluoghi:in-lavorazione'
  const storage = new Map([[ordine, '["C","A","B"]'], [attivi, '["A","B"]']])
  const localStorage = { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v) }
  const slots = [], effects = [], queries = []
  let cursor = 0
  const hooks = {
    useState(initial) {
      const i = cursor++
      if (!(i in slots)) slots[i] = initial
      return [slots[i], next => { slots[i] = typeof next === 'function' ? next(slots[i]) : next }]
    },
    useMemo: fn => fn(),
    useEffect(fn, deps) {
      const i = cursor++, old = slots[i]
      if (!old || deps.some((v, j) => !Object.is(v, old[j]))) effects.push(fn)
      slots[i] = deps
    },
  }
  const exports = {}
  vm.runInNewContext(ts.transpileModule(read(), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { exports, localStorage, require: n => n === 'react' ? hooks : n === 'react/jsx-runtime' ? { jsx, jsxs: jsx } : {} })
  const sopralluoghi = [
    { id: 'A', cliente: 'Zeta', data_sopralluogo: '2026-11-07' },
    { id: 'B', cliente: 'Alfa', data_sopralluogo: '2026-11-05', note: 'Infissi' },
    { id: 'C', cliente: 'Beta', data_sopralluogo: '2026-11-06', tipo_lavoro: 'Infissi' },
  ]
  const snapshot = JSON.stringify(sopralluoghi), state = {}
  const props = {
    sopralluoghi, buttonPrimary: {}, buttonSecondary: {}, mostraElencoSopralluoghi: true,
    supabase: { from: table => ({ select: columns => ({ eq: async (key, id) => {
      queries.push({ table, columns, key, id })
      return { data: [{ id: 'prima', created_at: '2026-11-01' }, { id: 'ultima', created_at: '2026-11-02' }] }
    } }) }) },
  }
  for (const k of ['UltimoSopralluogo', 'SopralluogoAperto', 'MostraElencoSopralluoghi', 'FirmaCliente',
    'MostraGestioneFotoSopralluogo', 'MostraFotoPreventivoSopralluogo', 'FotoSopralluoghi']) props['set' + k] = v => { state[k] = v }
  const pagina = fs.readFileSync('app/page.tsx','utf8')
  const caricatori = pagina.slice(pagina.indexOf('const sequenzaFotoSopralluogo ='),pagina.indexOf('const eliminaSopralluogo ='))
  const js = ts.transpileModule(caricatori+';exports.leggi=caricaFotoSopralluoghi', {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText
  vm.runInNewContext(js, { exports, useRef: current => ({current}), useCallback: f => f,
    supabase: props.supabase, setFotoSopralluoghi: props.setFotoSopralluoghi })
  props.caricaFotoSopralluoghi = exports.leggi
  function mostra() {
    cursor = 0
    const tree = exports.default(props)
    effects.splice(0).forEach(fn => fn())
    return tree
  }
  const tables = () => nodes(mostra()).filter(n => n.type === 'table')
  const clienti = () => tables().map(t => nodes(t).filter(n => n.type === 'tr').slice(1)
    .map(r => text(nodes(r).filter(n => n.type === 'td')[1])))
  const click = (tree, label) => nodes(tree).find(n => n.type === 'button' && text(n).trim() === label).props.onClick()
  const filtra = (type, value) => nodes(mostra()).find(n => n.type === 'input' && n.props.type === type).props.onChange({ target: { value } })
  mostra() // Applica le preferenze lette al montaggio.
  a.deepEqual(clienti(), [['Zeta', 'Alfa'], ['Zeta', 'Beta', 'Alfa']])
  click(tables()[0], 'Cliente')
  a.deepEqual(clienti(), [['Alfa', 'Zeta'], ['Alfa', 'Beta', 'Zeta']])
  filtra('search', ' INFISSI ')
  a.deepEqual(clienti(), [['Alfa'], ['Alfa', 'Beta']])
  filtra('date', '2026-11-06')
  a(text(mostra()).includes('Nessun lavoro attivo trovato'))
  a.deepEqual(clienti(), [['Beta']])
  click(mostra(), 'Reset filtri')
  click(tables()[1], 'Metti in lavorazione')
  a.deepEqual(clienti(), [['Alfa', 'Beta', 'Zeta'], ['Alfa', 'Beta', 'Zeta']])
  a.deepEqual(JSON.parse(storage.get(attivi)), ['A', 'B', 'C'])
  a.deepEqual(JSON.parse(storage.get(ordine)), ['C', 'A', 'B'])
  a.deepEqual(queries, [])
  await click(tables()[1], 'Apri sopralluogo')
  a.strictEqual(state.SopralluogoAperto, sopralluoghi[1])
  a.strictEqual(state.UltimoSopralluogo, sopralluoghi[1])
  a.equal(state.MostraElencoSopralluoghi, false)
  a.deepEqual(queries, [{ table: 'foto_sopralluogo', columns: 'id,sopralluogo_id,nota,tag,includi_preventivo,created_at', key: 'sopralluogo_id', id: 'B' }])
  a.deepEqual(Array.from(state.FotoSopralluoghi, f => f.id), ['ultima', 'prima'])
  a(state.FotoSopralluoghi.every(f => f.immagine_base64 === ''))
  let prima
  props.supabase.from = () => ({ select: () => ({ eq: async (_, id) => {
    if (id === 'A') return new Promise(ok => { prima = ok })
    return {data:[{id:'foto B', sopralluogo_id:id}]}
  } }) })
  const apertaA = props.caricaFotoSopralluoghi('A')
  await props.caricaFotoSopralluoghi('B')
  prima({data:[{id:'foto A', sopralluogo_id:'A'}]})
  await apertaA
  a.equal(state.FotoSopralluoghi[0].id,'foto B')
  a.equal(JSON.stringify(sopralluoghi), snapshot)
})
