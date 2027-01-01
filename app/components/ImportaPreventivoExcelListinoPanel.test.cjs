/* eslint-disable @typescript-eslint/no-require-imports -- Offline UI harness, no real database writes. */
const { test } = require('node:test'), assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript')
const nodes = x => x == null ? [] : Array.isArray(x) ? x.flatMap(nodes) : typeof x === 'object' ? [x, ...nodes(x.props?.children)] : []
const text = x => x == null ? '' : Array.isArray(x) ? x.map(text).join('') : typeof x === 'object' ? text(x.props?.children) : String(x)
const jsx = { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }), Fragment: 'fragment' }
function hooks() {
  const slots = []; let cursor = 0
  return { begin() { cursor = 0 }, api: {
    useState(init) { const i = cursor++; if (!(i in slots)) slots[i] = init; return [slots[i], v => { slots[i] = typeof v === 'function' ? v(slots[i]) : v }] },
    useRef(init) { const i = cursor++; return slots[i] ?? (slots[i] = { current: init }) },
    useEffect() {},
  } }
}
const fixture = () => [
  { id: '0:2', foglio: 'Opere', riga: 2, codiceOriginale: 'A', prezzoDocumentale: 12.345, quantita: 4, testoOriginale: 'A | Opera completa | m² | 12.345', avvisi: [], form: { codice: 'A', descrizione: 'Opera completa', unita_misura: 'm²', prezzo_unitario: '12.345', categoria: '', zona: '', regione: '', note: '' } },
  { id: '0:3', foglio: 'Opere', riga: 3, codiceOriginale: 'B', testoOriginale: 'B | Opera incompleta', avvisi: [], form: { codice: 'B', descrizione: 'Opera incompleta', unita_misura: 'cad', prezzo_unitario: '', categoria: '', zona: '', regione: '', note: '' } },
  { id: '1:2', foglio: 'Impianti', riga: 2, codiceOriginale: 'C', prezzoDocumentale: 50, testoOriginale: 'C | Duplicato | cad | 50', avvisi: [], form: { codice: 'C', descrizione: 'Duplicato', unita_misura: 'cad', prezzo_unitario: '50', categoria: '', zona: '', regione: '', note: '' } },
]
function mount(options = {}) {
  const h = hooks(), reads = [], writes = [], confirms = [], busy = [], saved = []
  const db = {}, ex = {}, file = path.join(__dirname, 'ImportaPreventivoExcelListinoPanel.tsx')
  const compare = rows => rows.map(riga => ({ riga, errori: Number(riga.form.prezzo_unitario) > 0 ? [] : ['Prezzo mancante'], matches: riga.form.codice === 'C' ? [{ id: 'actual-C', codice: 'C', descrizione: 'Voce esistente', unita_misura: 'cad', prezzo_unitario: 60 }] : [], duplicatiFile: [] }))
  const mocks = {
    leggiPreventivoListino: async f => { reads.push(f.name); return { righe: options.rows || fixture(), avvisi: ['Avviso fixture'] } },
    rigaCandidataPreventivo: r => !r.classificazione || ['voce_listino','incompleta_reale'].includes(r.classificazione),
    classeCampiVoce: r => Number(r.form.prezzo_unitario)>0?'voce_listino':'incompleta_reale',
    confrontaPreventivoListino: compare, haConflittoPreventivo: p => p.matches.length > 0,
    codiceNuovaVocePreventivo: r => r.form.codice,
    ...options.lettura,
    importaPreventivoListino: async (...args) => { writes.push(args); return options.import ? options.import(...args) : { salvate: args[2].map(s => s.id) } },
  }
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText,
    { exports: ex, window: { confirm: message => { confirms.push(message); return options.confirm ?? false } }, require: id => id === 'react' ? h.api : id === 'react/jsx-runtime' ? jsx : id === './VistaOperativa' ? { default: 'VistaOperativa' } : id.endsWith('/listino-manuale') ? { leggiListinoManuale: async () => { reads.push('listino'); return [] } } : mocks })
  const render = () => { h.begin(); return ex.default({ supabase: db, disabled: false, manodoperaDisponibile: false, onBusyChange: b => busy.push(b), onSaved: async count => { saved.push(count); if (options.refreshError) throw Error('refresh failed') } }) }
  return { render, reads, writes, confirms, busy, saved }
}
const importButton = t => { const b=nodes(t).find(n=>n.type==='button' && /^Importa \d+ voci selezionate$/.test(text(n))); assert(b); return b };
const confirmImport = async m => { importButton(m.render()).props.onClick(); return button(m.render(),'Conferma importazione').props.onClick() };
const button = (t, label) => { const b = nodes(t).find(n => n.type === 'button' && text(n) === label); assert(b, label); return b }
const field = (t, label) => { const f = nodes(t).find(n => n.props['aria-label'] === label); assert(f, label); return f }
function open(m) { button(m.render(), 'Importa da preventivo Excel').props.onClick(); return m.render() }
async function upload(m) { await field(open(m), 'Preventivo Excel per Listino').props.onChange({ target: { files: [{ name: 'attendibile.xlsx' }], value: 'x' } }); return m.render() }
const select = (m, label = 'Importa Opere riga 2') => { field(m.render(), label).props.onChange({ target: { checked: true } }); return m.render() }
test('separate entry opens isolated VistaOperativa and returns locally without reads or writes', () => {
  const m = mount(), t = open(m), vista = nodes(t).find(n => n.type === 'VistaOperativa')
  assert.equal(vista.props.titolo, 'Importa voci da preventivo Excel'); assert.equal(vista.props.etichettaRitorno, '← Torna al Listino ARTECNA')
  assert.equal(nodes(vista).filter(n => n.type === 'article').length, 0)
  vista.props.onChiudi(); assert(!nodes(m.render()).some(n => n.type === 'VistaOperativa')); assert.equal(m.reads.length, 0); assert.equal(m.writes.length, 0)
})
test('upload is read only, all rows visible, initial selection empty and incomplete/duplicate checkboxes disabled', async () => {
  const m = mount(), t = await upload(m)
  assert.equal(nodes(t).filter(n => n.type === 'article').length, 3)
  assert(text(t).includes('Voci candidate: 3 · Selezionate: 0 · Da completare realmente: 1 · Possibili duplicati: 1'))
  assert.equal(field(t, 'Importa Opere riga 3').props.disabled, true); assert.equal(field(t, 'Importa Impianti riga 2').props.disabled, true)
  assert.equal(field(t, 'Prezzo unitario € Opere riga 2').props.readOnly, true)
  assert.equal(field(t, 'Prezzo unitario € Opere riga 3').props.readOnly, false)
  assert.equal(m.writes.length, 0); assert.deepEqual(m.reads, ['attendibile.xlsx', 'listino']); assert.deepEqual(m.busy, [true, false])
})
test('select/deselect all only selects valid resolved rows; manual completion unlocks incomplete row', async () => {
  const m = mount(); let t = await upload(m)
  button(t, 'Seleziona tutto').props.onClick(); t = m.render(); assert(text(t).includes('Selezionate: 1'))
  button(t, 'Deseleziona tutto').props.onClick(); assert(text(m.render()).includes('Selezionate: 0'))
  field(m.render(), 'Prezzo unitario € Opere riga 3').props.onChange({ target: { value: '90' } }); t = m.render()
  assert.equal(field(t, 'Importa Opere riga 3').props.disabled, false); button(t, 'Seleziona tutto').props.onClick(); assert(text(m.render()).includes('Selezionate: 2'))
  assert.equal(m.writes.length, 0)
})
test('conflict defaults to skip, offers only add-new, never update; changing decision clears selection', async () => {
  const m = mount(); let t = await upload(m), f = field(t, 'Gestione conflitto Impianti riga 2')
  assert.equal(f.props.value, 'salta'); assert.equal(nodes(f).filter(n => n.type === 'option').length, 2); assert(!text(f).includes('Aggiorna'))
  f.props.onChange({ target: { value: 'nuova' } }); t = select(m, 'Importa Impianti riga 2'); assert(text(t).includes('Selezionate: 1'))
  field(t, 'Gestione conflitto Impianti riga 2').props.onChange({ target: { value: 'salta' } }); assert(text(m.render()).includes('Selezionate: 0')); assert.equal(m.writes.length, 0)
})
test('confirmation cancellation never invokes writer and retains preview + selection', async () => {
  const m = mount(); await upload(m); const t = select(m)
  importButton(t).props.onClick(); assert(text(m.render()).includes('Stai per aggiungere 1 voci al Listino ARTECNA. Continuare?'))
  assert.equal(m.writes.length, 0); button(m.render(), 'Annulla').props.onClick()
  assert.deepEqual(m.confirms, []); assert(!nodes(m.render()).some(n => n.type === 'dialog')); assert.equal(m.writes.length, 0)
  assert(text(m.render()).includes('Selezionate: 1')); assert(nodes(m.render()).some(n => n.type === 'VistaOperativa'))
})
test('confirmed import sends only selected rows, refreshes Listino and returns after success', async () => {
  const m = mount({ confirm: true }); await upload(m); select(m)
  await confirmImport(m)
  assert.equal(m.writes.length, 1); assert.equal(m.writes[0][2].length, 1); assert.equal(m.writes[0][2][0].id, '0:2'); assert.equal(m.writes[0][5], true)
  assert.deepEqual(m.saved, [1]); assert(!nodes(m.render()).some(n => n.type === 'VistaOperativa'))
})

test('Reset file clears the real input, preview, edits, selections, conflicts, warnings and confirmation without reads or writes; same file reloads', async () => {
  const m=mount(); let t=await upload(m)
  const input=field(t,'Preventivo Excel per Listino'); input.props.ref.current={value:'attendibile.xlsx'}
  field(t,'Descrizione Opere riga 2').props.onChange({target:{value:'Correzione locale'}})
  select(m); importButton(m.render()).props.onClick(); assert(nodes(m.render()).some(n=>n.type==='dialog'))
  const reads=m.reads.length
  button(m.render(),'Reset file').props.onClick();t=m.render()
  assert.equal(input.props.ref.current.value,''); assert.equal(m.reads.length,reads);assert.equal(m.writes.length,0)
  assert(text(t).includes('Nessun file scelto')); assert(!text(t).includes('attendibile.xlsx'));assert(!text(t).includes('Correzione locale'));assert(!text(t).includes('Avviso fixture'));assert(!text(t).includes('Voci candidate:'))
  assert.equal(nodes(t).filter(n=>n.type==='article'||n.type==='dialog'||n.type==='select').length,0)
  await field(t,'Preventivo Excel per Listino').props.onChange({target:{files:[{name:'attendibile.xlsx'}],value:'attendibile.xlsx'}});t=m.render()
  assert.equal(m.reads.filter(r=>r==='attendibile.xlsx').length,2);assert.equal(nodes(t).filter(n=>n.type==='article').length,3)
  assert(text(t).includes('Selezionate: 0'));assert.equal(field(t,'Descrizione Opere riga 2').props.value,'Opera completa')
})

test('49-row preview has one sticky action bar, dynamic 0/14 import count and an explicit modal gate', async () => {
  const rows=Array.from({length:49},(_,i)=>({...fixture()[0],id:'row-'+i,riga:i+2,form:{...fixture()[0].form,codice:'TEST_'+i,prezzo_unitario:i<14?'12.345':''}}))
  const m=mount({rows});let t=await upload(m)
  const bar=field(t,'Azioni importazione Excel');assert.equal(bar.props.style.position,'sticky');assert.equal(bar.props.style.top,64)
  assert.equal(nodes(bar).filter(n=>n.type==='button').length,4);assert.equal(importButton(t).props.disabled,true);assert.equal(text(importButton(t)),'Importa 0 voci selezionate')
  button(t,'Seleziona tutto').props.onClick();t=m.render();assert.equal(text(importButton(t)),'Importa 14 voci selezionate');assert.equal(importButton(t).props.disabled,false)
  importButton(t).props.onClick();t=m.render();assert(text(t).includes('Stai per aggiungere 14 voci al Listino ARTECNA. Continuare?'));assert.equal(m.writes.length,0)
  const dialog=nodes(t).find(n=>n.type==='dialog');assert(dialog.props['aria-labelledby']);assert(dialog.props.onCancel)
  dialog.props.onCancel({preventDefault(){}});assert(!nodes(m.render()).some(n=>n.type==='dialog'));assert.equal(m.writes.length,0)
  button(m.render(),'Deseleziona tutto').props.onClick();assert.equal(text(importButton(m.render())),'Importa 0 voci selezionate')
})

test('reset and cancellation cannot interrupt an active writer; acknowledged rows still removed on failure', async () => {
  let finish;const m=mount({import:()=>new Promise(resolve=>{finish=resolve})});await upload(m);select(m);const pending=confirmImport(m)
  let t=m.render();assert.equal(button(t,'Reset file').props.disabled,true);assert.equal(button(t,'Annulla').props.disabled,true)
  button(t,'Reset file').props.onClick();assert.equal(nodes(m.render()).filter(n=>n.type==='article').length,3)
  finish({salvate:['0:2'],errore:'Interruzione'});await pending;t=m.render();assert.equal(nodes(t).filter(n=>n.type==='article').length,2);assert(!nodes(t).some(n=>n.type==='dialog'))
  const reads=m.reads.length;button(t,'Reset file').props.onClick();assert.equal(m.reads.length,reads);assert(!text(m.render()).includes('Rileggi Listino e confronta di nuovo'))
})
test('partial failure removes acknowledged rows and blocks retry until fresh comparison', async () => {
  const m = mount({ confirm: true, import: async () => ({ salvate: ['0:2'], errore: 'network failure; rileggi' }) }); await upload(m)
  select(m); await confirmImport(m); let t = m.render()
  assert.equal(nodes(t).filter(n => n.type === 'article').length, 2); assert.equal(importButton(t).props.disabled, true)
  assert.equal(button(t, 'Seleziona tutto').props.disabled, true); await button(t, 'Rileggi Listino e confronta di nuovo').props.onClick(); t = m.render()
  assert.equal(button(t, 'Seleziona tutto').props.disabled, false); assert.equal(m.writes.length, 1)
})
test('failed refresh cannot leave acknowledged rows available for duplicate import', async () => {
  const m = mount({ confirm: true, refreshError: true }); await upload(m)
  select(m); await confirmImport(m); const t = m.render()
  assert(!nodes(t).some(n => n.props['aria-label'] === 'Importa Opere riga 2')); assert.equal(importButton(t).props.disabled, true)
})
test('busy lock prevents concurrent uploads and repeated confirmed writes', async () => {
  let finish
  const m = mount({ confirm: true, import: () => new Promise(resolve => { finish = resolve }) }); await upload(m)
  importButton(select(m)).props.onClick(); const b=button(m.render(),'Conferma importazione'), pending=b.props.onClick()
  await b.props.onClick(); assert.equal(m.writes.length, 1); assert.equal(m.confirms.length, 0)
  assert.equal(field(m.render(), 'Preventivo Excel per Listino').props.disabled, true)
  finish({ salvate: ['0:2'] }); await pending
})
test('mobile cards use wrapping grids and touch controls, parent keeps old Listino state mounted', async () => {
  const m = mount(), t = await upload(m), grid = field(t, 'Voci del preventivo Excel')
  assert.equal(grid.props.style.gridTemplateColumns, 'repeat(auto-fit, minmax(min(340px, 100%), 1fr))')
  assert.equal(field(t, 'Descrizione Opere riga 2').props.rows, 4)
  for (const n of nodes(t).filter(n => n.type === 'article' || n.type === 'input' || n.type === 'textarea')) assert.equal(n.props.style.minWidth ?? 0, 0)
  assert(importButton(t).props.style.minHeight >= 44)
  const parent = fs.readFileSync(path.join(__dirname, 'ListinoArtecnaPanel.tsx'), 'utf8')
  assert(parent.includes('<ImportaFileArtecnaPanel')); assert(parent.includes('<ImportaPreventivoExcelListinoPanel'))
  assert(parent.includes('setRows(await leggiListinoManuale(supabase))')); assert(parent.includes('voci importate nel Listino ARTECNA'))
})

test('il pannello usa il parser reale per quantità, prezzi e righe escluse anche con una testata prima delle colonne', async () => {
  require('../engines/preventivo-generation/supporto-tsx.cjs')
  const XLSX = require('xlsx')
  const {leggiPreventivoListino, confrontaPreventivoListino, rigaCandidataPreventivo, haConflittoPreventivo} = require('../engines/price-import/preventivo-listino')
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['Preventivo di prova'], [],
    ['N°', 'Tariffa', 'Descrizione lavori', 'U.M.', 'Quantità', 'Prezzo unitario €', 'Totale €'],
    [1, 'PREV.01', 'Rasatura delle pareti', 'm²', 12, 19.123456789, 229.48],
    ['', '', 'Totale generale', '', '', '', 229.48],
  ]), 'Opere')
  const file = new File([XLSX.write(wb, {type: 'buffer', bookType: 'xlsx'})], 'opere.xlsx')
  const m = mount({lettura: {leggiPreventivoListino, confrontaPreventivoListino, rigaCandidataPreventivo, haConflittoPreventivo}})
  await field(open(m), 'Preventivo Excel per Listino').props.onChange({target:{files:[file]}})
  const tree = m.render()
  assert.equal(nodes(tree).filter(n => n.type === 'article').length, 1)
  assert.equal(field(tree, 'Prezzo unitario € Opere riga 4').props.value, '19.123456789')
  button(tree, 'Seleziona tutto').props.onClick()
  assert.equal(text(importButton(m.render())), 'Importa 1 voci selezionate')
  assert.equal(m.writes.length, 0)
  await confirmImport(m)
  assert.equal(m.writes.length, 1)
  const voce = m.writes[0][1].find(p => p.riga.riga === 4).riga
  assert.equal(voce.quantita, 12)
  assert.equal(voce.prezzoDocumentale, 19.123456789)
  assert.equal(voce.form.codice, 'PREV.01')
  assert.deepEqual(Array.from(m.writes[0][2], r => r.id), [voce.id])
})

test('writer e importazione storica sono preservati, con il listino aggiornato al tema corrente', () => {
  require('./verificaPannelliFixture.cjs').verificaPannello('ListinoArtecnaPanel.tsx')
  const {execFileSync}=require('node:child_process'),root=path.resolve(__dirname,'../..')
  for(const p of ['app/engines/price-import/listino-manuale.ts','app/components/ImportaFileArtecnaPanel.tsx'])
    assert.equal(fs.readFileSync(path.join(root,p),'utf8').replace(/\r\n/g,'\n'),execFileSync('git',['show','8f6933be9eb99f3a7e7912516256f0a68765d146:'+p],{cwd:root,encoding:'utf8'}).replace(/\r\n/g,'\n'),p)
})

test('classified support, structural and uncertain rows stay in diagnostic details, never selectable cards or import count',async()=>{
 const extras=['supporto_voce','strutturale','da_verificare'].map((classificazione,i)=>({...fixture()[0],id:'excluded-'+i,foglio:'Supporto',riga:i+1,classificazione,motivoClassificazione:'Motivo verificato',supportoDi:classificazione==='supporto_voce'?{id:'0:2',foglio:'Opere',riga:2}:undefined,datiSupporto:classificazione==='supporto_voce'?{descrizione:'Sintesi',unita:'m2',prezzo:12.345}:undefined}))
 const m=mount({rows:[...fixture(),...extras]});let t=await upload(m)
 assert.equal(nodes(t).filter(n=>n.type==='article').length,3);assert(text(t).includes('Dettagli righe escluse (3)'));assert(text(t).includes('Righe di supporto: 1'));assert(text(t).includes('Righe strutturali escluse: 1'));assert(text(t).includes('Da verificare: 1'));assert(text(t).includes('Supporto della voce: Opere · riga 2'))
 button(t,'Seleziona tutto').props.onClick();t=m.render();assert.equal(text(importButton(t)),'Importa 1 voci selezionate');assert.equal(m.writes.length,0)
})

test('hidden badge and explicit enabling protect select-all; disabling and Reset clear local approval',async()=>{
 const rows=fixture();rows[0]={...rows[0],classificazione:'voce_listino',nascosta:true}
 const m=mount({rows});let t=await upload(m);assert(text(t).includes('Riga nascosta nel file'));assert(text(t).includes('Righe nascoste: 1'))
 assert.equal(field(t,'Importa Opere riga 2').props.disabled,true);button(t,'Seleziona tutto').props.onClick();assert.equal(text(importButton(m.render())),'Importa 0 voci selezionate')
 const reads=m.reads.length;field(m.render(),'Abilita riga nascosta Opere riga 2').props.onChange({target:{checked:true}});t=m.render();assert.equal(field(t,'Importa Opere riga 2').props.disabled,false)
 button(t,'Seleziona tutto').props.onClick();assert.equal(text(importButton(m.render())),'Importa 1 voci selezionate');assert.equal(m.reads.length,reads);assert.equal(m.writes.length,0)
 field(m.render(),'Abilita riga nascosta Opere riga 2').props.onChange({target:{checked:false}});assert.equal(text(importButton(m.render())),'Importa 0 voci selezionate')
 button(m.render(),'Reset file').props.onClick();t=await upload(m);assert.equal(field(t,'Abilita riga nascosta Opere riga 2').props.checked,false)
})

test('genuine incomplete row becomes voce_listino after manual completion without reading or writing',async()=>{
 const rows=fixture();rows[1]={...rows[1],classificazione:'incompleta_reale'};const m=mount({rows});let t=await upload(m)
 assert.equal(field(t,'Importa Opere riga 3').props.disabled,true);const reads=m.reads.length
 field(t,'Prezzo unitario € Opere riga 3').props.onChange({target:{value:'15'}});t=m.render();assert.equal(field(t,'Importa Opere riga 3').props.disabled,false)
 button(t,'Seleziona tutto').props.onClick();assert.equal(text(importButton(m.render())),'Importa 2 voci selezionate');assert.equal(m.reads.length,reads);assert.equal(m.writes.length,0)
})

test('Reset, sticky toolbar and final confirmation keep the certified Production implementation',()=>{
 const {execFileSync}=require('node:child_process'),p='app/components/ImportaPreventivoExcelListinoPanel.tsx',root=path.resolve(__dirname,'../..')
 const previous=execFileSync('git',['show','a987ef091aead0687e4abed8513c977dfc9a4298:'+p],{cwd:root,encoding:'utf8'}).replace(/\r\n/g,'\n'),current=fs.readFileSync(path.join(root,p),'utf8').replace(/\r\n/g,'\n')
 const part=(s,start,end)=>{
   const i=s.indexOf(start), j=end?s.indexOf(end,i):s.length
   assert(i>=0 && j>i,start)
   return s.slice(i,j)
 }
 const toolbar=part(previous,'        <div role="region" aria-label="Azioni importazione Excel"','        {avvisi.length')
   .replace("border: '1px solid #cbd5e1', borderRadius: 12, background: '#fff'", "border: '1px solid var(--ao-border)', borderRadius: 'var(--ao-radius)', background: 'var(--ao-surface)'")
   .replace("background: '#1d4ed8', color: '#fff'", "background: 'var(--ao-action)', color: 'var(--ao-on-action)'")
 assert.equal(part(current,'  const resetFile =','  const edita ='),part(previous,'  const resetFile =','  const edita ='))
 assert.equal(part(current,'        <div role="region" aria-label="Azioni importazione Excel"','        {avvisi.length'),toolbar)
 assert.equal(part(current,'        {confermaAperta && <dialog'),part(previous,'        {confermaAperta && <dialog'))
})
