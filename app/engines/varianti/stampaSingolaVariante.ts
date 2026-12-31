import type { PreventivoCantiere } from '../../types'
import { pngLogo } from '../../modello/tipi'
import { centesimiVariante } from '../preventivo/excel-layout'
import type { preparaEsportazioneVariante } from './esportaVariante'

type Documento = ReturnType<typeof preparaEsportazioneVariante>
export type DatiStampaVariante = {
  cliente?: string
  indirizzo?: string
  intervento?: string
  includiIntervento?: boolean
}

const testo = (s?: string) => (s || '').replace(/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/gi, '').trim()
const html = (s?: string) => testo(s).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
const numero = (n: number, precisione = 6) => n.toLocaleString('it-IT', {
  minimumFractionDigits: 2, maximumFractionDigits: precisione, useGrouping: true
})

// Solo documenti già caricati per questo cantiere. Non usare appunti, note o fonti della variante.
export function datiStampaVariante(preventivi: readonly PreventivoCantiere[] = [], cantiereId?: string | null,
  varianteId?: string, preventivoId?: string | null): DatiStampaVariante {
  if (!cantiereId || !varianteId || !preventivoId) return {}
  const delCantiere = preventivi.filter(p => p.cantiere_id === cantiereId)
  const base = delCantiere.find(p => p.id === preventivoId && p.natura !== 'integrativo')
  const collegati = delCantiere.filter(p => p.natura === 'integrativo' && p.variante_id === varianteId &&
    p.preventivo_contrattuale_id === preventivoId)
  const integrativo = collegati.length === 1 ? collegati[0] : undefined
  return {
    cliente: testo(integrativo?.cliente_ai) || testo(base?.cliente_ai),
    indirizzo: testo(integrativo?.indirizzo_ai) || testo(base?.indirizzo_ai),
    intervento: testo(integrativo?.descrizione_ai)
  }
}

// Il documento viene aperto direttamente dal click. I test confrontano questi dati con
// le celle A4:A7 di public/templates/preventivo-template.xlsx senza caricare ExcelJS per stampare.
const originale = ['ARTECNA - Impresa Edile', 'Via F.lli Bandiera, 14 – 95122 Catania', 'P.IVA 06218050877', 'Cell. 3495268537']

// Una misura esplicita nella descrizione può spiegare la quantità, mai determinarla.
function misure(s: string, superficie: number) {
  const match = s.match(/\(\s*(\d+(?:[,.]\d+)?)\s*m\s*[x×]\s*(\d+(?:[,.]\d+)?)\s*m(?:\s*\+\s*(\d+(?:[,.]\d+)?)\s*m[²2])?\s*\)/i)
  if (!match) return ''
  const [a, b, extra] = match.slice(1).map(v => Number((v || '0').replace(',', '.')))
  if (!(a > 0 && b > 0 && Math.abs(a * b + extra - superficie) < 1e-8)) return ''
  return `${numero(a)} m × ${numero(b)} m${extra ? ' + ' + numero(extra) + ' m²' : ''}`
}

function dettaglio(s: string) {
  if (!s || /^preventivo integrativo( manuale)?$/i.test(s)) return ''
  const inizio = s.search(/(?:^|(?<=[.!?\n])\s*)Esclus(?:[ie]\b|ioni\b)/i)
  const corpo = (inizio < 0 ? s : s.slice(0, inizio)).trim()
  const esclusioni = inizio < 0 ? '' : s.slice(inizio).trim()
  return (corpo ? `<section><h3>Descrizione dell’intervento</h3><p>${html(corpo)}</p></section>` : '') +
    (esclusioni ? `<section><h3>Esclusioni dalla variante</h3><p>${html(esclusioni)}</p></section>` : '')
}

export function stampaSingolaVariante(d: Documento, info: DatiStampaVariante = {}) {
  // Nella finestra di stampa senza opener il percorso relativo potrebbe non risolversi.
  const logo = '/branding/artecna-original.png'
  const m = d.azienda.modello
  const src = d.azienda.originale
    ? (typeof window === 'undefined' ? logo : new URL(logo, window.location.origin).href)
    : pngLogo(m)
  const azienda = d.azienda.originale ? originale : m ? [
    [m.nome, (!src || m.origine === 'carica') && m.sottotitolo].filter(Boolean).join(' · '),
    m.indirizzo, m.piva && 'P. IVA ' + m.piva, m.telefono && 'Tel. ' + m.telefono, m.email,
  ].filter(Boolean) : []
  const marchio = src
    ? `<img src="${html(src)}" alt="${d.azienda.originale ? 'ARTECNA Lavori edili' : html(m?.nome)}"${d.azienda.originale ? '' : ' style="height:auto"'}>`
    : `<strong>${html(azienda[0])}</strong>`
  const mq = d.voci.every(v => /^(?:m[²2]|mq)$/i.test(v.um))
  const q = d.voci[0].quantita
  const comune = mq && d.voci.every(v => v.quantita === q)
  const descrizione = info.includiIntervento ? testo(info.intervento) : ''
  const dimensioni = comune ? misure(descrizione, q) : ''
  // La tariffa complessiva è solo illustrativa. I centesimi restano quelli delle righe validate.
  const tariffa = Number(d.voci.reduce((s, v) => s + v.prezzo, 0).toFixed(6))
  const formula = comune && centesimiVariante(q, tariffa) / 100 === d.totale
    ? `<span>${numero(q)} m² × ${numero(tariffa)} €/m²</span>` : ''
  const cliente = testo(info.cliente)
  const luogo = testo(info.indirizzo) || (cliente && cliente.toLowerCase() !== d.nome.toLowerCase() ? d.nome : '')
  const righe = d.voci.map(v => `<tr>
    <th scope="row">V${v.numero}</th><td>${html(v.descrizione)}</td>
    <td>${numero(v.quantita)}&nbsp;${html(v.um)}</td><td>${numero(v.prezzo)}&nbsp;€</td>
    <td><strong>${numero(v.importo, 2)}&nbsp;€</strong></td></tr>`)
  return `<!doctype html><html lang="it"><head><meta charset="utf-8">
  <title>${html(d.intestazione)} - ${html(d.nome)}</title><style>${stile}</style></head>
  <body><header>
    ${marchio}
    <div><h3>Preventivo di variante${d.numero ? ' n. ' + d.numero : ''}</h3>
      <b>${html(d.stato)}</b>${d.data ? '<time>' + html(d.data) + '</time>' : ''}</div>
  </header>
  <h1>${html(d.titolo)}</h1>
  <div class="anagrafica"><div><h3>${cliente || luogo ? 'Committente' : 'Committente / Cantiere'}</h3>
    <strong>${html(cliente || d.nome)}</strong></div>
    ${luogo ? '<div><h3>Cantiere</h3>' + html(luogo) + '</div>' : ''}</div>
  ${comune ? `<div class="misura"><h3>Superficie</h3><span>${dimensioni}</span><strong>${numero(q)} m²</strong></div>` : ''}
  <h2>${mq ? 'Lavorazioni a misura' : 'Lavorazioni'}<small>Importi IVA esclusa</small></h2>
  <table><thead><tr><th scope="col">Voce</th><th scope="col">Descrizione</th>
    <th scope="col">Quantità</th><th scope="col">${mq ? 'Prezzo al m²' : 'Prezzo unitario'}</th>
    <th scope="col">Importo</th></tr></thead>
  ${righe.length > 1 ? '<tbody>' + righe.slice(0, -1).join('') + '</tbody>' : ''}
  <tbody class="chiusura">${righe[righe.length - 1]}
  <tr><td class="riepilogo" colspan="5"><div class="totale"><div><strong>Totale aggiuntivo della variante</strong>${formula}</div>
    <div><strong>${numero(d.totale, 2)}&nbsp;€</strong><span>IVA esclusa</span></div></div></td></tr></tbody></table>
  ${dettaglio(descrizione)}
  ${azienda.length ? `<footer><strong>${html(azienda[0])}</strong>${azienda.slice(1).map(s => '<span>' + html(s) + '</span>').join('')}</footer>` : ''}
  </body></html>`
}

const stile = `
@page{size:A4 portrait;margin:12mm 13mm}
*{box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact}
body{margin:0 auto;max-width:184mm;color:#102f50;font:10pt/1.4 Arial,sans-serif;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
header,.misura,.totale,h2,footer{display:flex;justify-content:space-between;align-items:center;gap:4mm}
header,h1,.anagrafica,.misura,h2,thead{break-after:avoid}
header,tr,.anagrafica,.misura,.totale,section,footer{break-inside:avoid}
header,footer{position:relative}
header{border-bottom:2px solid #102f50;padding-bottom:4mm;text-align:right}
header:after,footer:before{content:"";position:absolute;left:0;width:16mm;height:2px;background:#ff902e}
header:after{bottom:-2px}footer:before{top:-1px}
img{display:block;width:54mm;height:17mm;object-fit:contain}
h3{margin:0 0 1.5mm;font-size:8.5pt;letter-spacing:.1em;text-transform:uppercase;color:#08598e}
header h3{color:inherit;font-size:10pt}
header b{display:inline-block;background:#ffead6;color:#9e4000;padding:.6mm 4mm;font-size:9pt;text-transform:uppercase;letter-spacing:.08em}
time{margin-left:7mm;color:#486682}
h1{font-size:21pt;line-height:1.13;margin:4mm 0;text-wrap:balance}
.anagrafica{display:grid;grid-template-columns:1fr 1fr;gap:5mm;font-size:12pt}
.misura{margin-top:5mm;background:#ebf6fc;border-left:4px solid #1391cc;padding:3.2mm 4mm;font-size:11pt}
.misura h3{margin:0}.misura strong{font-size:15pt}
h2{font-size:14pt;margin:6mm 0 2mm;align-items:baseline}small{font-size:9.5pt;font-weight:400;color:#486682}
table{width:100%;border-spacing:0;table-layout:fixed}
thead{display:table-header-group;color:white;background:#102f50;font-size:9pt}
th,td{text-align:right;vertical-align:top;padding:3mm 2.5mm}
thead th{padding-block:2.4mm}
th:first-child,th:nth-child(2),td:nth-child(2){text-align:left}
th:first-child{width:8%}th:nth-child(2){width:45%}th:nth-child(3){width:15%}
tbody th{color:#08598e}td:nth-child(2),p{white-space:pre-wrap}
tbody+tbody tr:first-child>*,tbody:not(.chiusura) tr+tr>*{border-top:1px solid #bed3e2}
.chiusura{break-inside:avoid}
td.riepilogo{padding:0;text-align:left;border-top:2px solid #102f50}
.totale{background:#102f50;color:white;border-left:5px solid #ff902e;padding:5mm;margin-top:6mm;font-size:11pt}
.totale strong{display:block;font-size:14pt;line-height:1.18}
.totale div:last-child{text-align:right}.totale div:last-child strong{font-size:23pt}
.totale span{display:block;margin-top:2mm}
section{margin-top:6mm}p{margin:0;font-size:10.5pt}
footer{border-top:1px solid #bed3e2;margin-top:8mm;padding-top:3mm;font-size:8.5pt;color:#486682;flex-wrap:wrap;gap:2mm}
footer strong{color:#102f50}
@media screen{body{padding-block:10mm}}
`
