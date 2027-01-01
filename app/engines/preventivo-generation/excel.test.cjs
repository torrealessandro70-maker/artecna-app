/* eslint-disable @typescript-eslint/no-require-imports -- ExcelJS e moduli del test CommonJS. */
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path'),ts=require('typescript'),vm=require('vm'),{execFileSync}=require('child_process'),ExcelJS=require('exceljs')
const root=path.resolve(__dirname,'../../..'),template=fs.readFileSync(path.join(root,'public/templates/preventivo-template.xlsx'))
require('./supporto-tsx.cjs')
const { verificaImporto, numeroRevisione } = require('../preventivo/salvataggio')
const { compilaVociExcelPreventivo } = require('../preventivo/excel-layout')

const esportatori = new Map()
function compilaEsportatore(source) {
  const sf = ts.createSourceFile('page.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const functions = {}
  function visit(n) {
    if (ts.isVariableDeclaration(n) && ['generaExcelDaPreventivoAi', 'scaricaExcelSalvato'].includes(n.name.getText(sf))) {
      functions[n.name.getText(sf)] = n.initializer.getText(sf)
    }
    ts.forEachChild(n, visit)
  }
  visit(sf)
  // Prima del Registro, la funzione pubblica conteneva anche la compilazione del file.
  const fn = functions.scaricaExcelSalvato || functions.generaExcelDaPreventivoAi
  a(fn)
  const code = ts.transpileModule('module.exports=' + fn, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText
  return code
}
function exporter(source, capture) {
  if (!esportatori.has(source)) esportatori.set(source, compilaEsportatore(source))
  const code = esportatori.get(source)
  const m = { exports: null }
  vm.runInNewContext(code, {
    module: m, ExcelJS, Blob, verificaImporto, numeroRevisione, compilaVociExcelPreventivo,
    modelloDocumenti: { originale: true },
    fetch: async path => {
      a.equal(path, '/templates/preventivo-template.xlsx')
      return new Response(template)
    },
    saveAs: (blob, name) => capture.push({blob, name}),
    alert: message => { throw Error(message) }, console: { warn() {}, error() {} },
  })
  return m.exports
}
test('il totale discordante dal Registro blocca Excel prima del download', async () => {
  const out = [], source = fs.readFileSync(path.join(root, 'app/page.tsx'), 'utf8')
  await a.rejects(exporter(source, out)({
    importo_totale: 9.99, json_voci_ai: [{ quantita: 1, prezzo_unitario: 10 }],
  }), /totale del Registro non coincidono/)
  a.equal(out.length, 0)
})
async function book(item){const b=new ExcelJS.Workbook();await b.xlsx.load(await item.blob.arrayBuffer());return b.getWorksheet(1)}
// I file storici usavano SUM e percentuali non arrotondate. Il Registro
// arrotonda a centesimi e il saldo compensa le prime due rate.
async function verificaModello(ws, baseline, testata) {
  const originale = await book({blob: new Blob([template])})
  const formule = {
    F48: 'ROUND(SUM(F22:F22),2)',
    F59: 'ROUND(F48*0.30,2)',
    F60: 'ROUND(F48*0.65,2)',
    F61: 'ROUND(F48-F59-F60,2)',
  }
  baseline.eachRow({includeEmpty: true}, row => row.eachCell({includeEmpty: true}, cell => {
    const indirizzo = cell.address
    const corrente = ws.getCell(indirizzo)
    const base = originale.getCell(indirizzo)
    let valore = cell.value, stile = cell.style
    if (indirizzo in testata) {
      valore = testata[indirizzo]
      stile = base.style
    }
    if (indirizzo in formule) valore = {formula: formule[indirizzo], result: cell.result}
    if (indirizzo === 'E22') stile = {...stile, numFmt: '0.00#### "€"'}
    if (indirizzo === 'F22' || indirizzo in formule) stile = {...stile, numFmt: '#,##0.00 "€"'}
    if (row.number >= 23 && row.number <= 45 && /^[EF]/.test(indirizzo)) {
      a.equal(ws.getRow(row.number).hidden, true)
      stile = base.style
    }
    if (/^[BCDE](59|60|61|63)$/.test(indirizzo)) {
      const origine = baseline.getCell('A' + row.number)
      a.equal(corrente.master.address, origine.address)
      valore = origine.value
      stile = origine.style
    }
    a.deepEqual(corrente.value, valore, indirizzo)
    a.deepEqual(corrente.style, stile, indirizzo + ' style')
  }))
}
test('manuale: testata compilata e file reale riletto, valori storici e formule arrotondate del Registro',async()=>{
 const source=fs.readFileSync(path.join(root,'app/page.tsx'),'utf8'),parent=execFileSync('git',['show','0defc02f8295802858e823bed6fe1ba3aeec186a:app/page.tsx'],{cwd:root,encoding:'utf8',maxBuffer:3e6}),out=[],old=[]
 const doc={importo_totale:250,origine_ai:false,cliente_ai:'Cliente Test',cantiere:'Cantiere Test',indirizzo_ai:'Via Test 10',telefono_ai:'Telefono test',nome_file:'Offerta Test',data_preventivo:'2026-11-05',descrizione_ai:'Oggetto dei lavori',json_voci_ai:[{descrizione:'Lavorazione manuale di prova',unita_misura:'mq',quantita:10,prezzo_unitario:25,origine_documento:'manuale'}]}
 const snapshot=structuredClone(doc);a.equal(await exporter(source,out)(doc),true);a.equal(await exporter(parent,old)(doc),true);a.deepEqual(doc,snapshot)
 const ws=await book(out[0]),baseline=await book(old[0]);
 for(const [cell,value] of Object.entries({B10:'Cliente Test',B11:'Via Test 10',E10:'Telefono test',E11:'05/11/2026',B12:'Offerta Test — Cantiere Test',A15:'DESCRIZIONE INTERVENTO\n\nOggetto dei lavori',B22:'Lavorazione manuale di prova',C22:'mq',D22:10,E22:25}))a.equal(ws.getCell(cell).value,value,cell)
 await verificaModello(ws, baseline, { B10: 'Cliente Test', B11: 'Via Test 10', E10: 'Telefono test', E11: '05/11/2026', B12: 'Offerta Test — Cantiere Test' })
 a.equal(ws.getCell('F22').formula,'D22*E22');a.equal(ws.getCell('F48').value.result,250)
})
test('descrizioni manuale/prezzario/documento/AI indipendenti dall’origine; nessun dato di testata inventato',async()=>{
 const source=fs.readFileSync(path.join(root,'app/page.tsx'),'utf8'),out=[]
 for(const origine of ['manuale','prezzario','documento','ai']){
  const descrizione=origine==='manuale'?'Fornitura e posa di elemento prova ARTECNA':`Descrizione da ${origine}`
  const doc={importo_totale:25,origine_ai:false,json_voci_ai:[{descrizione,origine_documento:origine,quantita:1,prezzo_unitario:25,unita_misura:'mq'}]};a.equal(await exporter(source,out)(doc),true);const ws=await book(out.at(-1));a.equal(ws.getCell('B22').value,descrizione);a.equal(doc.json_voci_ai[0].origine_documento,origine);for(const cell of ['B10','B11','E10','E11','B12'])a.equal(ws.getCell(cell).value,'')
 }
})
test('export documento AI con testata compilata e importi storici invariati',async()=>{
 const source=fs.readFileSync(path.join(root,'app/page.tsx'),'utf8'),parent=execFileSync('git',['show','0defc02f8295802858e823bed6fe1ba3aeec186a:app/page.tsx'],{cwd:root,encoding:'utf8',maxBuffer:3e6}),out=[],old=[],doc={importo_totale:10,origine_ai:true,cliente_ai:'Cliente AI',cantiere:'Cantiere AI',indirizzo_ai:'Indirizzo AI',data_preventivo:'2026-11-05',json_voci_ai:[{descrizione:'Voce documento',quantita:1,prezzo_unitario:10,unita_misura:'mq'}]}
 await exporter(source,out)(doc);await exporter(parent,old)(doc);const ws=await book(out[0]),baseline=await book(old[0])
 await verificaModello(ws, baseline, { B10: 'Cliente AI', B11: 'Indirizzo AI', E10: '', E11: '05/11/2026', B12: 'Cantiere AI' })
})
test('ExcelJS reale/template comune: valori legacy identici alla baseline; integrativo con delta, riferimenti e nessuna condizione inventata',async()=>{
 const before=execFileSync('git',['show','1f65385315059275f01f7d622b72ed4054a7565b:app/page.tsx'],{cwd:root,encoding:'utf8',maxBuffer:2e6}),after=fs.readFileSync(path.join(root,'app/page.tsx'),'utf8'),old=[],current=[]
 const voce={descrizione:'Lavorazione sintetica',quantita:2,prezzo_unitario:20,unita_misura:'m²'},legacy={importo_totale:40,cliente_ai:'Cliente sintetico',descrizione_ai:'Descrizione',json_voci_ai:[voce]}
 a.equal(await exporter(before,old)(legacy),true);a.equal(await exporter(after,current)(legacy),true);const b=await book(old[0]),n=await book(current[0])
 await verificaModello(n, b, { B10: 'Cliente sintetico', B11: '', E10: '', E11: '', B12: '' })
 const integrativo={...legacy,importo_totale:-40,natura:'integrativo',variante_id:'variante-sintetica',preventivo_contrattuale_id:'contratto-sintetico',json_voci_ai:[{...voce,quantita:-2,operazione:'riduzione',riferimento_preventivo_lavorazione_id:'1'}]};a.equal(await exporter(after,current)(integrativo),true);const i=await book(current[1]);a.equal(i.getCell('D22').value,-2);a.equal(i.getCell('F22').value.result,-40);a.equal(i.getCell('F48').value.result,-40);a(i.getCell('B22').value.includes('[riduzione] Rif. contratto #1'));a(i.getCell('A15').value.includes('PREVENTIVO INTEGRATIVO'));a.equal(i.getCell('F59').value,null);a.equal(i.getCell('F60').value,null);a.equal(i.getCell('F61').value,null);a(!i.getCell('A53').value.includes('preparazione e protezione'));a.equal(i.getCell('A65').value,'Garanzia: da definire.')
})

 test('manuale: ExcelJS reale dallo stesso esportatore, quantità/prezzi modificati e totale coerente',async()=>{
  const out=[],source=fs.readFileSync(path.join(root,'app/page.tsx'),'utf8'),doc={importo_totale:43,origine_ai:false,cliente_ai:'Cliente sintetico manuale',nome_file:'Manuale test',descrizione_ai:'Computo manuale',json_voci_ai:[{origine_documento:'manuale',descrizione:'Voce scelta',quantita:3,prezzo_unitario:12,unita_misura:'m²',fonte_prezzo:'Prezzo manuale'},{origine_documento:'manuale',descrizione:'Libera',quantita:1,prezzo_unitario:7,unita_misura:'a corpo',fonte_prezzo:'Inserito manualmente'}]};a.equal(await exporter(source,out)(doc),true);const b=await book(out[0]);a.equal(b.getCell('D22').value,3);a.equal(b.getCell('E22').value,12);a.equal(b.getCell('F22').value.result,36);a.equal(b.getCell('F48').value.result,43)
 })
