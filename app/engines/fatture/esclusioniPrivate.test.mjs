import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { buildSync } from 'esbuild'
import { SaxesParser } from 'saxes'

const { outputFiles } = buildSync({
  entryPoints: [fileURLToPath(new URL('./esclusioniPrivate.ts', import.meta.url))],
  bundle: true, write: false, platform: 'node', format: 'esm',
})
const { esclusioniPrivate } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

// Adattatore DOM per il parser XML usato nei test del prospetto IVA.
class Nodo {
  constructor(nome) { this.nome = nome; this.figli = []; this.children = this.figli; this.textContent = '' }
  getElementsByTagNameNS(ns, nome) {
    return this.figli.flatMap(n => [...(n.nome === nome ? [n] : []), ...n.getElementsByTagNameNS(ns, nome)])
  }
}
globalThis.DOMParser = class {
  parseFromString(raw) {
    const doc = new Nodo(), stack = [doc], parser = new SaxesParser({ xmlns: true })
    parser.on('opentag', tag => {
      const nodo = new Nodo(tag.local)
      stack.at(-1).figli.push(nodo)
      stack.push(nodo)
    })
    parser.on('closetag', () => stack.pop())
    for (const evento of ['text', 'cdata']) parser.on(evento, testo => { stack.at(-1).textContent += testo })
    parser.write(raw).close()
    return doc
  }
}

const xml = (...linee) => '<FatturaElettronica xmlns="urn:prova"><FatturaElettronicaBody><DatiBeniServizi>' +
  linee.map(([id, netto, iva = 22]) => '<DettaglioLinee><NumeroLinea>' + id + '</NumeroLinea><PrezzoTotale>' +
    netto + '</PrezzoTotale><AliquotaIVA>' + iva + '</AliquotaIVA></DettaglioLinee>').join('') +
  '</DatiBeniServizi></FatturaElettronicaBody></FatturaElettronica>'
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
const fattura = id(100)
const riga = (n, totale_riga) => ({ id: id(n), fattura_id: fattura, numero_riga: n, totale_riga, quantita: 10 })
const voce = (r, modifiche = {}) => [r.id, {
  riga_id: r.id, fattura_id: fattura, totale: Number(r.totale_riga), tipo: 'personale', quota: 0, iva: 0, costo: 0,
  riferimento: 'Casa', motivo: 'Privato', uscita: null, revisione: 1, data: '2027-01-01', descrizione: '', ...modifiche,
}]
const sospesa = { tipo: 'da_verificare', iva: null, costo: null }
const uso = (n, usata, costo, origine = 'personale') =>
  [id(n), { fattura, usata, originale: 10, costo, origine, voci: [] }]
const tutte = righe => new Map(righe.map(r => voce(r)))

test('fattura interamente privata: prevalgono totale e IVA documentali entro il centesimo', () => {
  const netta = [riga(1, '14.66')]
  assert.deepEqual(esclusioniPrivate(netta, tutte(netta), new Map(), 1788, 322, xml([1, 14.66])),
    { lordo: 1788, iva: 322, sospese: 0, righe: 1 })
  const arrotondata = [riga(1, '17.88')]
  assert.deepEqual(esclusioniPrivate(arrotondata, tutte(arrotondata), new Map(), 1788, 322, xml([1, 14.66])),
    { lordo: 1788, iva: 322, sospese: 0, righe: 1 })
  const lorda = [riga(2, 61.2318)]
  assert.deepEqual(esclusioniPrivate(lorda, tutte(lorda), new Map(), 6123, 1104, xml([2, 50.19])),
    { lordo: 6123, iva: 1104, sospese: 0, righe: 1 })
  const diverse = [riga(2, 11), riga(1, 122), riga(3, 4)]
  assert.deepEqual(esclusioniPrivate(diverse, tutte(diverse), new Map(), 13700, 2300,
    xml([1, 100], [2, 10, 10], [3, 4, 0])), { lordo: 13700, iva: 2300, sospese: 0, righe: 3 })
})

test('fatture miste: scorpora una sola volta e arrotonda soltanto la somma delle quote', () => {
  const a = [riga(1, 47.2628), riga(3, 47.275), riga(2, 47.275), riga(4, 25.5956)]
  const doc = xml([1, 38.74], [2, 38.75], [3, 38.75], [4, 20.98])
  assert.deepEqual(esclusioniPrivate(a, tutte(a.slice(0, 3)), new Map(), 16741, 3019, doc),
    { lordo: 14181, iva: 2557, sospese: 0, righe: 3 })
  const b = [riga(1, 4.1), riga(2, 78.61)]
  assert.deepEqual(esclusioniPrivate(b, tutte([b[0]]), new Map(), 10091, 1820, xml([2, 78.61], [1, 4.1])),
    { lordo: 500, iva: 90, sospese: 0, righe: 1 })
})

test('l’uso promiscuo limita il lordo e pone un tetto all’IVA detraibile, indipendentemente dal costo fiscale', () => {
  const r = riga(1, 122)
  for (const [iva, costo, esclusa] of [[25, 100, 1650], [75, 0, 1100], [50, 25.5, 1100]]) {
    const dati = new Map([voce(r, { tipo: 'promiscuo', quota: 50, iva, costo })])
    assert.deepEqual(esclusioniPrivate([r], dati, new Map(), 12200, 2200, xml([1, 100])),
      { lordo: 6100, iva: esclusa, sospese: 0, righe: 1 })
  }
})

test('una quota trasferita all’intervento torna ditta, il residuo libero riservato resta sospeso', () => {
  const righe = [riga(1, 100), riga(2, 110), riga(3, 122), riga(4, 50)]
  const voci = new Map([voce(righe[0]), voce(righe[1], sospesa), voce(righe[2]),
    voce(righe[3], { tipo: 'ripristina', quota: null, iva: null, costo: null })])
  const usi = new Map([uso(1, 2, 20), uso(2, 7, 77, 'libera'), uso(3, 10, 122)])
  const doc = xml([1, 100], [2, 100, 10], [3, 100], [4, 50, 0])
  assert.deepEqual(esclusioniPrivate(righe, voci, usi, 40400, 5400, doc),
    { lordo: 13060, iva: 2060, sospese: 3300, righe: 2 })
  assert.equal(voci.get(id(1)).totale, 100)
  assert.deepEqual(esclusioniPrivate([righe[2]], new Map([voce(righe[2])]), new Map([uso(3, 10, 122)]),
    12200, 2200, xml([3, 100])), { lordo: 0, iva: 0, sospese: 0, righe: 0 })
})

test('senza XML serve la quadratura dei lordi, senza IVA verificata non si stima un’imposta', () => {
  const r = riga(1, 122), v = new Map([voce(r, sospesa)])
  const atteso = { lordo: 12200, iva: null, sospese: 12200, righe: 1 }
  assert.deepEqual(esclusioniPrivate([r], v, new Map(), 12200, null, null), atteso)
  assert.deepEqual(esclusioniPrivate([r], v, new Map(), 12200, null, xml([1, 100])), atteso)
  assert.equal(esclusioniPrivate([r], v, new Map(), 15500, null, null), null)
})

test('rifiuta dati incompleti, importi discordanti, riga duplicata, XML ambiguo e trasferimenti incoerenti', () => {
  const r = riga(1, 122), v = tutte([r]), doc = xml([1, 100])
  const calcola = (righe = [r], dati = v, usi = new Map(), totale = 12200, iva = 2200, originale = doc) =>
    esclusioniPrivate(righe, dati, usi, totale, iva, originale)
  for (const testo of ['', '<nonValido>', xml([2, 100]), xml([1, 100], [1, 100]), xml([1, 95]),
    xml([1, 100, -22]), xml([1, 100, '']), xml([1, '1e2']), '<!DOCTYPE xml>' + doc,
    doc.replace('<PrezzoTotale>', '<PrezzoTotale>100</PrezzoTotale><PrezzoTotale>')]) {
    assert.equal(calcola([r], v, new Map(), 12200, 2200, testo), null)
  }
  for (const [lordo, iva] of [[12202, 2200], [12200, 2198], [12200, NaN], [12200, -1], [1.01, 0], [null, 0]]) {
    assert.equal(calcola([r], v, new Map(), lordo, iva), null)
  }
  assert.equal(calcola([]), null)
  assert.equal(calcola([r, r]), null)
  assert.equal(calcola([{ ...r, numero_riga: null }]), null)
  assert.equal(calcola([riga(1, 121)], tutte([riga(1, 121)])), null)
  assert.equal(calcola([r], new Map([voce(r, { totale: 100 })])), null)
  assert.equal(calcola([r], new Map([voce(r, { fattura_id: id(101) })])), null)
  assert.equal(calcola([r], new Map([voce(r), voce(riga(2, 30))])), null)
  assert.equal(calcola([r], v, new Map([uso(1, 11, 130)])), null)
})

// Prova completa dal lettore della dashboard alla simulazione. Due aliquote,
// una fattura pagata a metà, una senza pagato e nessun dato di produzione.
const bundle = buildSync({
  stdin: { contents: "export * from './leggiEsclusioni'; export * from './risultatoImpresa'; export * from '../engines/contabilita-ditta/prospettoIva'",
    resolveDir: fileURLToPath(new URL('../../design-system/', import.meta.url)) },
  bundle: true, write: false, platform: 'node', format: 'esm',
})
const { leggiEsclusioni, preparaArchivioIva, baseRisultato, calcolaScenario, utileRettificato } =
  await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

function prova() {
  const x = xml([1, 100, 10], [2, 200]).replace('<FatturaElettronicaBody>', `
    <CedentePrestatore><CodiceFiscale>TEST</CodiceFiscale></CedentePrestatore>
    <FatturaElettronicaBody><DatiGeneraliDocumento><TipoDocumento>TD01</TipoDocumento>
    <Divisa>EUR</Divisa><Numero>1</Numero><Data>2026-03-05</Data></DatiGeneraliDocumento>`)
    .replace('</DatiBeniServizi>', [10, 22].map((a, i) =>
      `<DatiRiepilogo><Imposta>${(i+1)*a}</Imposta><AliquotaIVA>${a}</AliquotaIVA>
      <ImponibileImporto>${(i+1)*100}</ImponibileImporto></DatiRiepilogo>`).join('') + '</DatiBeniServizi>')
  const doc = { id: fattura, data_fattura:'2026-03-05', numero_fattura:'1', xml_testo:x }
  const iva = preparaArchivioIva({fatture_emesse:{stato:'pronta',righe:[]},fatture_fornitori:{stato:'pronta',righe:[doc]}})
  assert.equal(iva.documenti[0].iva, 5400,iva.documenti[0].motivo)
  const righe = [riga(1,110), riga(2,244)]
  const dati = { xml:x, righe, personali:[voce(righe[0])[1]], conto:2 }
  const richieste = []
  const db = {
    rpc(nome) {
      richieste.push(nome)
      if (nome === 'leggi_spese_personali') return {data:dati.personali}
      assert.equal(nome, 'leggi_interventi_chiamata')
      return {data:{interventi:[],materiali:[]}}
    },
    from(nome) {
      richieste.push(nome)
      return {
        select(){ return this },
        in(campo, ids){ assert.deepEqual(ids, [fattura]); return this },
        order(){ return this },
        range(da){ this.da = da; return this },
        abortSignal() {
          if (nome === 'fatture_fornitori') return {data:[{id:fattura,xml_testo:dati.xml}]}
          assert.equal(nome, 'fatture_fornitori_righe')
          return {data:dati.righe.slice(this.da, this.da+1),count:dati.conto}
        },
      }
    },
  }
  const fornitori = {righe:[{fattura:{...doc,xml_testo:null},pagato:17700,totale:35400},
    {fattura:{id:id(101)},pagato:null,totale:5000}]}
  const modello = {fornitori, gestione:{documenti:[], righe:[], incassato:100000}, movimenti:[],
    senzaData:[], disponibilita:{usciteSpese:true}, somma:()=>({importo:0,incompleti:0})}
  const cassa = {personale:0, fornitori:17700, spesePagate:0}
  const base = e => baseRisultato(modello, {spese:{archivio:{spese:[]}}}, cassa, iva, e)
  const leggi = (signal=new AbortController().signal) => leggiEsclusioni(db, fornitori, iva, signal)
  return {dati, richieste, fornitori, leggi, base, cassa, iva}
}

test('solo la quota privata pagata esce dal costo e dall’IVA senza cambiare la cassa', async () => {
  const {leggi,base,cassa,iva} = prova()
  const e = await leggi(), b = base(e)
  assert.deepEqual(e.get(fattura),{lordo:11000,iva:1000,sospese:0,righe:1})
  assert.deepEqual([b.fornitori, b.ivaDocumento, b.ivaEsclusa, b.riparto.parziali], [12200,-2200,500,1])
  const lordo = utileRettificato(b,0,b.ivaDocumento,0)
  assert.equal(lordo,90000)
  assert.equal(calcolaScenario(lordo,0).utile,69300)
  assert.equal(cassa.fornitori,17700)
  assert.equal(iva.documenti[0].iva,5400)
  assert.equal(base(null),null)
  assert.equal(base(new Map()).fornitori,17700)
})
test('un pagato ignoto e le fatture ripristinate non richiedono XML', async () => {
  const {leggi, dati, fornitori, richieste} = prova()
  dati.personali[0] = {...dati.personali[0], tipo:'ripristina',quota:null,iva:null,costo:null}
  assert.equal((await leggi()).size,0)
  fornitori.righe[0].pagato = null
  assert.equal((await leggi()).size,0)
  assert.deepEqual(richieste,['leggi_spese_personali'])
})
test('nessun risultato parziale con numero XML cambiato, riga duplicata, lettura tronca o richiesta scaduta', async () => {
  for (const cambia of [
    d=>{ d.xml=d.xml.replace('<Numero>1','<Numero>2') },
    d=>{ d.righe[1]=d.righe[0] },
    d=>{ d.conto=3 },
    d=>{ d.xml=null },
  ]) {
    const {dati,leggi} = prova()
    cambia(dati)
    await assert.rejects(leggi(),/non verificabili/)
  }
  await assert.rejects(prova().leggi(AbortSignal.abort()),/non verificabili/)
})
test('il centesimo di arrotondamento tra quota privata e sospesa non genera costi ditta', () => {
  const a = riga(1,1.005)
  assert.deepEqual(esclusioniPrivate([a], tutte([a]), new Map(), 101, null, null),
    {lordo:101,iva:null,sospese:0,righe:1})
  const b = [riga(1,1.006),riga(2,2.006)]
  assert.deepEqual(esclusioniPrivate(b, new Map([voce(b[0]),voce(b[1],sospesa)]), new Map(),301,null,null),
    {lordo:301,iva:null,sospese:201,righe:2})
})
