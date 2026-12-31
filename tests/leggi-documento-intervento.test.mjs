import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { buildSync } from 'esbuild'
import { SaxesParser } from 'saxes'

// Stesso adattatore XML con spazi dei nomi dei test sul prospetto IVA, senza una connessione.
class Nodo {
  constructor(localName) { this.localName = localName; this.parts = []; this.children = [] }
  get textContent() { return this.parts.map(p => typeof p === 'string' ? p : p.textContent).join('') }
  getElementsByTagNameNS(ns, nome) {
    return this.children.flatMap(n => [...(n.localName === nome ? [n] : []), ...n.getElementsByTagNameNS(ns, nome)])
  }
}
class LettoreXml {
  parseFromString(raw) {
    const doc = new Nodo(), stack = [doc], parser = new SaxesParser({ xmlns: true })
    parser.on('opentag', tag => {
      const n = new Nodo(tag.local)
      stack.at(-1).parts.push(n)
      stack.at(-1).children.push(n)
      stack.push(n)
    })
    parser.on('closetag', () => stack.pop())
    for (const e of ['text', 'cdata']) parser.on(e, text => stack.at(-1).parts.push(text))
    try { parser.write(raw).close() } catch { doc.children.push(new Nodo('parsererror')) }
    doc.documentElement = doc.children[0]
    return doc
  }
}
const js = buildSync({
  entryPoints: [fileURLToPath(new URL('../app/engines/interventi/leggiDocumento.ts', import.meta.url))],
  write: false, bundle: true, platform: 'node', format: 'cjs', packages: 'external',
})
const modulo = { exports: {} }
new Function('module', 'require', 'DOMParser', js.outputFiles[0].text)(modulo, createRequire(import.meta.url), LettoreXml)
const { leggiDocumento, daTesto } = modulo.exports
const importa = (testo, nome='materiali.xml', signal = new AbortController().signal) =>
  leggiDocumento(new File([testo], nome), signal)
const fattura = (righe, tipo = 'TD01', divisa = 'EUR') =>
  '<p:FatturaElettronica xmlns:p="urn:demo"><FatturaElettronicaHeader><CedentePrestatore>' +
  '<Denominazione>Fornitore di prova</Denominazione></CedentePrestatore></FatturaElettronicaHeader>' +
  '<FatturaElettronicaBody><DatiGeneraliDocumento><TipoDocumento>' + tipo + '</TipoDocumento>' +
  '<Divisa>' + divisa + '</Divisa><Numero>17/B</Numero><Data>2026-12-29</Data></DatiGeneraliDocumento>' +
  '<DatiBeniServizi>' + righe + '</DatiBeniServizi></FatturaElettronicaBody></p:FatturaElettronica>'
const riga = (id, prezzo = '5.00500000', nome = 'Curva Ø 40', altre = '') =>
  '<DettaglioLinee><NumeroLinea>' + id + '</NumeroLinea><Descrizione>' + nome + '</Descrizione>' +
  '<Quantita>2.50000000</Quantita><UnitaMisura>ML</UnitaMisura><PrezzoTotale>' + prezzo +
  '</PrezzoTotale><AliquotaIVA>22.00</AliquotaIVA>' + altre + '</DettaglioLinee>'

test('XML conserva il totale netto, arrotonda al centesimo e identifica le righe per impronta e numero', async () => {
  const xml = fattura(riga(1) + riga(3) + riga(4, '-1.23') + riga(5, '0.01', 'Arrotondamento IVA') +
    riga(6, '5.00', 'Condizioni', '<TipoCessionePrestazione>SC</TipoCessionePrestazione>'))
  const a = await importa(xml)
  const b = await importa(xml, 'altronome.XML')
  assert.equal(a.impronta, createHash('sha256').update(xml).digest('hex'))
  assert.deepEqual(a, b)
  assert.equal(a.tipo, 'fattura')
  assert.match(a.riferimento, /17\/B.*29\/12\/2026.*Fornitore di prova/)
  assert.match(a.avviso, /netto dell’IVA/)
  assert.deepEqual(a.righe, [1,3].map(riga => ({riga, descrizione:'Curva Ø 40', quantita:2.5, unita:'ML', costo:5.01})))
  assert.doesNotMatch(a.testo, /<|Fornitore di prova/)
})
test('XML esclude documenti di credito, valuta diversa, ambiguità e dichiarazioni esterne', async () => {
  await assert.rejects(importa(fattura(riga(1),'TD04')), /credito/)
  await assert.rejects(importa(fattura(riga(1),'TD08')), /credito/)
  await assert.rejects(importa(fattura(riga(1),'TD01','USD')), /euro/)
  await assert.rejects(importa(fattura(riga(1)+riga(1))), /ambigua/)
  await assert.rejects(importa('<!DOCTYPE doc>'+fattura(riga(1))), /non ammessi/)
  await assert.rejects(importa('<?xml-stylesheet href="esempio"?>'+fattura(riga(1))), /non ammessi/)
  await assert.rejects(importa('<xm>'), /non valido/)
})
test('Scontrino e PDF conservano il totale e scartano subtotali, IVA, sconti e righe incoerenti', () => {
  const s = daTesto([
    'Documento commerciale del 31/12/26', '2 x 3,50 RACCORDO 7,00', 'TUBO PVC 22,00% 8,50 A',
    'Sconto 2,10','Arrotondamento IVA 0,02', 'Contanti 20,00', 'TOTALE 15,50','Resto 4,50',
    'Tubo 2 x 6,00 10,00','Storno 1,00','Valvola -2,50','IVA 1,00', 'Pagamento elettronico 23,50',
  ].join('\n'), 'foto.jpg')
  assert.equal(s.tipo, 'scontrino')
  assert.equal(s.riferimento, '31/12/26 · foto.jpg')
  assert.deepEqual(s.righe, [
    {riga:2, descrizione:'RACCORDO',quantita:2,unita:'PZ',costo:7},
    {riga:3, descrizione:'TUBO PVC',quantita:1,unita:'PZ',costo:8.5},
  ])
  assert.deepEqual(daTesto('CARTA ABRASIVA 3,00\nCARTA 30,00\nCARTA DI CREDITO 30,00\nRaccordo - € 5,00','s.jpg').righe.map(r => r.descrizione), ['CARTA ABRASIVA'])
  const f = daTesto('Fattura 17\nTubo | PZ | 3 | 2,50 | 7,50\nValvola | 1.234,56 €\nViti | 0,50 kg | 6,00 | 3,00', 'prova.pdf')
  assert.equal(f.tipo, 'fattura')
  assert.deepEqual(f.righe.map(r=>[r.quantita,r.unita,r.costo]), [[3,'PZ',7.5],[1,'PZ',1234.56],[0.5,'KG',3]])
  assert.throws(()=>daTesto('NOTA DI CREDITO\nRaccordo 2,50', 'prova.pdf'),/credito/)
})
test('Testo incerto sempre disponibile e segnalazione del limite di righe', () => {
  const s = daTesto('Testo poco leggibile','foto.webp')
  assert.deepEqual(s.righe, [])
  assert.equal(s.testo, 'Testo poco leggibile')
  assert.match(s.avviso,/a mano/)
  const f = daTesto('Tubo 1,20\n'.repeat(101), 'foto.jpg')
  assert.equal(f.righe.length, 100)
  assert.match(f.avviso, /100 righe/)
})
test('Formato, dimensione e annullamento dopo selezione file', async () => {
  await assert.rejects(importa(''), /vuoto/)
  await assert.rejects(importa('x', 'esempio.txt'), /JPG/)
  await assert.rejects(importa('x', 'esempio.pdf'), /non valido/)
  await assert.rejects(importa('x', 'esempio.jpg'), /formato/)
  await assert.rejects(importa(new Uint8Array(12 * 1024 * 1024 + 1)), /12 MB/)
  const controller = new AbortController()
  const lettura = importa(fattura(riga(1)), 'test.xml', controller.signal)
  controller.abort()
  await assert.rejects(lettura, { name:'AbortError' })
})
