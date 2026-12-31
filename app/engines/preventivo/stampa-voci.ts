import type { VoceManuale } from '../preventivo-generation/manuale'
import { neutra, testataHtml, type Intestazione } from '../../modello/tipi'
import { inCentesimi, totaleVociExcel } from './excel-layout'

type DocumentoStampa = {
  nome: string
  titolo: string
  intestazione: string
  destinatario: 'Cliente' | 'Cantiere'
  etichettaTotale: string
  totale: number
  nota?: string
  voci: {
    numero: number
    descrizione: string
    um: string
    quantita: number
    prezzo: number
    importo: number
  }[]
}

export type BozzaPreventivo = { nome: string; titolo: string; data: string; voci: readonly VoceManuale[] }
const pulisci = (s?: string) => (s || '').replace(/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/gi, '').trim()

// Considera solo i campi visibili al cliente. Note e fonti restano nell'editor.
export function preparaStampaBozza(d: BozzaPreventivo): DocumentoStampa | string {
  const nome = pulisci(d.nome), titolo = pulisci(d.titolo)
  if (!nome || !titolo) return 'Per stampare completa cliente e titolo.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.data) || !Number.isFinite(Date.parse(d.data)) ||
    new Date(d.data).toISOString().slice(0, 10) !== d.data) return 'Verifica la data del preventivo.'
  if (!d.voci.length) return 'Per stampare aggiungi almeno una lavorazione.'

  const voci: DocumentoStampa['voci'] = []
  let sommaRighe = 0
  for (const [i, v] of d.voci.entries()) {
    const numero = i + 1
    const descrizione = pulisci(v.descrizione), um = pulisci(v.unita_misura)
    const quantita = Number(v.quantita), prezzo = Number(v.prezzo_unitario)
    if (!descrizione || !um) return `Completa descrizione e unità di misura della voce ${numero}.`
    if (!(quantita > 0) || !Number.isFinite(quantita)) return `Verifica la quantità della voce ${numero}.`
    if (!(prezzo > 0) || !Number.isFinite(prezzo)) return `Completa il prezzo della voce ${numero}.`
    const cent = inCentesimi(quantita * prezzo)
    if (!Number.isSafeInteger(cent) || cent < 1) return `Verifica l’importo della voce ${numero}.`
    sommaRighe += cent
    voci.push({ numero, descrizione, um, quantita, prezzo, importo: cent / 100 })
  }

  // Il Registro ed Excel arrotondano la somma dei prodotti a precisione piena.
  const totale = totaleVociExcel(d.voci, false)
  if (!Number.isSafeInteger(inCentesimi(totale))) return 'Verifica il totale delle lavorazioni.'
  return {
    nome, titolo, destinatario: 'Cliente', voci, totale, etichettaTotale: 'Totale offerta IVA esclusa',
    intestazione: 'Preventivo · Bozza · ' + d.data.split('-').reverse().join('/'),
    nota: inCentesimi(totale) !== sommaRighe
      ? 'Il totale è calcolato prima di arrotondare i singoli importi ai centesimi.' : undefined,
  }
}

const html = (s: string) => s.replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]!))
const euro = (n: number, precisione = 2) => n.toLocaleString('it-IT', {
  style: 'currency', currency: 'EUR', useGrouping: true, minimumFractionDigits: 2, maximumFractionDigits: precisione
})
export const colonneLavorazioni = ['N.', 'Lavorazione', 'U.M.', 'Quantità', 'Prezzo unitario', 'Importo']

export function stampaLavorazioni(d: DocumentoStampa, azienda: Intestazione = neutra) {
  const testata = azienda.originale ? '<strong>ARTECNA Lavori edili</strong>' : ''
  const righe = d.voci.map(v => `<tr><td>${v.numero}</td><td>${html(v.descrizione)}</td><td>${html(v.um)}</td>
    <td>${v.quantita.toLocaleString('it-IT', { maximumFractionDigits: 6 })}</td>
    <td>${euro(v.prezzo, 6)}</td><td><strong>${euro(v.importo)}</strong></td></tr>`).join('')
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><title>${html(d.intestazione)} - ${html(d.nome)}</title>
    <style>
      @page{size:A4;margin:15mm}body{font:12px/1.45 Arial,sans-serif;color:#142e48;overflow-wrap:anywhere}
      header{display:flex;justify-content:space-between;border-bottom:2px solid #ed771a;padding-bottom:10px}
      header strong{font-size:15px}h1{font-size:21px;margin:20px 0 6px}p{margin:0 0 20px}
      table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
      thead{display:table-header-group}tr{break-inside:avoid}th,td{padding:9px 5px;text-align:right;vertical-align:top;border-bottom:1px solid #bfceda}
      th{border-block:1px solid #14385b}th:nth-child(2),td:nth-child(2){text-align:left;white-space:pre-wrap;width:46%}
      td:nth-child(3){max-width:70px}td:nth-child(n+4){white-space:nowrap}tbody tr:nth-child(even){background:#f4f8fc}
      .totale th{font-size:14px;text-align:right}.totale th:last-child{width:auto;white-space:nowrap}
    </style></head><body>${testataHtml(azienda)}<header>${testata}<b>${html(d.intestazione)}</b></header>
    <h1>${html(d.titolo)}</h1><p>${html(d.destinatario)} <strong>${html(d.nome)}</strong></p>
    <table><thead><tr>${colonneLavorazioni.map(t => `<th scope="col">${t}</th>`).join('')}</tr></thead>
    <tbody>${righe}<tr class="totale"><th colspan="5">${html(d.etichettaTotale)}</th><th>${euro(d.totale)}</th></tr></tbody></table>
    ${d.nota ? `<small>${html(d.nota)}</small>` : ''}</body></html>`
}

export function apriStampa(pagina: string) {
  const finestra = window.open('', '_blank')
  if (!finestra) return false
  try {
    finestra.opener = null
    finestra.document.open()
    finestra.document.write(pagina)
    finestra.document.close()
    finestra.focus()
    finestra.print()
    return true
  } catch (e) {
    finestra.close()
    throw e
  }
}
