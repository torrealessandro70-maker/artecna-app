import type { PriceKnowledgeItem } from '../price-resolution/types'
import { normalizePriceCode, normalizePriceDescription, normalizeUnitOfMeasure } from '../price-resolution/normalizer'
import { memoriaAmmessa, prezzoListino, sic24Completo } from '../price-resolution/politica-prezzi'

export type VoceManuale = {
  descrizione: string; unita_misura: string; quantita: number; prezzo_unitario: number
  fonte_prezzo: string; origine_documento: 'manuale'; note: string
  riferimento_scelto?: PriceKnowledgeItem
  quaderno_preventivo_id?: string
  daQuadernoAi?: boolean
  operazione: 'nuova'; riferimento_preventivo_lavorazione_id: null
  da_verificare: boolean; revisione_confermata: boolean
}
export function voceLibera(): VoceManuale {
  return { descrizione: '', unita_misura: 'a corpo', quantita: 1, prezzo_unitario: 0,
    fonte_prezzo: 'Inserito manualmente', origine_documento: 'manuale', note: '',
    operazione: 'nuova', riferimento_preventivo_lavorazione_id: null, da_verificare: true, revisione_confermata: false }
}

export const fontiManuali = {
  storico: 'Storico ARTECNA',
  azienda: 'Listino ARTECNA',
  regione: 'Prezzario regionale',
  memoria: 'Memoria prezzi',
  altro: 'Altri listini',
}
export type FonteManuale = keyof typeof fontiManuali

function fonteListino(r: PriceKnowledgeItem): FonteManuale {
  if (r.tipo_prezzo === 'artecna' || /^artecna$/i.test(r.fonte || '')) return 'azienda'
  if (r.tipo_prezzo === 'regional_price_list' || /^SIC\d{2}[_.]/i.test(r.codice || '') ||
    /regione sicilia/i.test(r.fonte || '')) return 'regione'
  if (/^storico artecna/i.test(r.fonte || '')) return 'storico'
  if (/memoria|web|fallback|da verificare|stima ai|preventivo ai/i.test(r.fonte || '')) return 'memoria'
  return 'altro'
}

const ordineFonte = Object.keys(fontiManuali) as FonteManuale[]
const confronto = new Intl.Collator('it', { numeric: true, sensitivity: 'base' })
const preposizioni = new Set('il lo la le i gli del dei della delle degli dello di da al per in una un e'.split(' '))
const vocabolo = (parola: string) => {
  if (/^(?:zoccolin[oi]|zoccolett[oi]|battiscopa)$/.test(parola)) return 'battiscopa'
  if (/^(?:serrament[oi]|infiss[oi])$/.test(parola)) return 'infissi'
  if (/^(?:tinteggiatur[ae]|pittur[ae])$/.test(parola)) return 'pittura'
  return parola
}
const parole = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/\d+(?:[.,]\d+)?|\p{L}+/gu)?.map(p => vocabolo(p.replace(',', '.'))) ?? []
const codiceBreve = (codice: string) => codice.replace(/^SIC\d{2}_/, '')
const valido = (r: PriceKnowledgeItem, fonte: FonteManuale) =>
  !!r.descrizione?.trim() && !!normalizeUnitOfMeasure(r.unita_misura) &&
  Number.isFinite(Number(r.prezzo_unitario)) && Number(r.prezzo_unitario) > 0 &&
  (fonte !== 'memoria' || (!!r.fonte?.trim() && memoriaAmmessa(r)))

// L'indice conserva la riga originale: l'ordinamento facilita la ricerca,
// mentre il prezzo proviene solo dalla riga scelta dall'utente.
export function indicizzaRiferimenti(prezzi: readonly PriceKnowledgeItem[], memoria: readonly PriceKnowledgeItem[] = [],
  storico: readonly PriceKnowledgeItem[] = []) {
  const visti = new Set<string>()
  const indicizza = (righe: readonly PriceKnowledgeItem[], gruppo?: FonteManuale) => righe.flatMap(r => {
    const fonte = gruppo ?? fonteListino(r)
    if (!valido(r, fonte)) return []
    const um = normalizeUnitOfMeasure(r.unita_misura)
    const codice = normalizePriceCode(r.codice)
    const testo = normalizePriceDescription(r.descrizione)
    const chiave = JSON.stringify([fonte, r.fonte, r.anno, r.versione, r.regione, codice,
      r.descrizione.trim().toLowerCase().replace(/\s+/g, ' '), um, Number(r.prezzo_unitario)])
    if (visti.has(chiave)) return []
    visti.add(chiave)
    const termini = new Set(parole(r.descrizione))
    return [{ r, fonte, um, codice, testo, termini }]
  })
  return [...indicizza(storico, 'storico'), ...indicizza(prezzi), ...indicizza(memoria, 'memoria')]
}

type Indice = ReturnType<typeof indicizzaRiferimenti>
export function cercaNellIndice(query: string, indice: Indice, fonte: FonteManuale | '' = '', um = '') {
  const q = normalizePriceDescription(query)
  if (!q) return []
  const codice = normalizePriceCode(query)
  const prefisso = codice.match(/^(?:SIC\d{2}_\d+[.\d]*|\d+(?:\.\d+){2,}|[A-Z]+[_-][A-Z\d._-]+)(?=\s|$)/)?.[0]
  const termini = parole(prefisso ? codice.slice(prefisso.length) : query)
    .filter(p => !preposizioni.has(p))
  const unita = normalizeUnitOfMeasure(um)
  return indice.flatMap(voce => {
    if ((fonte && fonte !== voce.fonte) || (unita && unita !== voce.um)) return []
    const breve = codiceBreve(voce.codice)
    let priorita = 0
    if (codice === voce.codice || codice === breve) priorita = 5
    else if (q === voce.testo) priorita = 4
    else if (voce.codice.startsWith(codice) || breve.startsWith(codice)) priorita = 3
    else {
      if (!termini.length || (prefisso && !voce.codice.startsWith(prefisso) && !breve.startsWith(prefisso))) return []
      for (const termine of termini) {
        if (voce.termini.has(termine)) continue
        if (!/^\p{L}{3,}$/u.test(termine)) return []
        const radice = termine.length >= 6 ? termine.replace(/[aeio]$/, '') : termine
        let trovata = false
        for (const t of voce.termini) {
          if (t.startsWith(radice)) { trovata = true; break }
        }
        if (!trovata) return []
      }
      priorita = voce.testo.startsWith(q) ? 2 : 1
    }
    return [{ voce, priorita }]
  }).sort((a, b) => b.priorita - a.priorita ||
    ordineFonte.indexOf(a.voce.fonte) - ordineFonte.indexOf(b.voce.fonte) ||
    Number(b.voce.r.anno ?? 0) - Number(a.voce.r.anno ?? 0) ||
    confronto.compare(a.voce.codice, b.voce.codice) || confronto.compare(a.voce.testo, b.voce.testo) ||
    confronto.compare(a.voce.um, b.voce.um) || a.voce.r.prezzo_unitario - b.voce.r.prezzo_unitario ||
    confronto.compare(a.voce.r.id || '', b.voce.r.id || ''))
    .map(x => x.voce)
}

export function cercaRiferimenti(query: string, riferimenti: readonly PriceKnowledgeItem[]) {
  return cercaNellIndice(query, indicizzaRiferimenti(riferimenti)).map(x => x.r)
}

export function prezzoManuale(r: PriceKnowledgeItem, fonte: FonteManuale) {
  const base = Number(r.prezzo_unitario)
  return fonte === 'storico' || fonte === 'memoria' ? { base, prezzo: base, ricarico: 0 } : prezzoListino(r)
}

// Il computista ha già scelto la provenienza. Per le righe identiche nelle
// due fonti conserviamo la sua scelta e mostriamo anche l'altra tariffa.
function confrontaManuale(r: PriceKnowledgeItem, fonte: FonteManuale, prezzi: readonly PriceKnowledgeItem[]) {
  if (fonte !== 'azienda' && fonte !== 'regione') return
  const sicilia = (v: PriceKnowledgeItem) => fonteListino(v) === 'regione' && /^SIC24_/.test(normalizePriceCode(v.codice))
  if (fonte === 'regione' && !sicilia(r)) return
  const testo = (s: string) => s.trim().toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ')
  const chiave = testo(r.descrizione), um = normalizeUnitOfMeasure(r.unita_misura)
  const altre = prezzi.filter(v => (fonte === 'azienda' ? sicilia(v) : fonteListino(v) === 'azienda') &&
    valido(v, fonteListino(v)) && Number(v.prezzo_unitario) !== Number(r.prezzo_unitario) &&
    normalizeUnitOfMeasure(v.unita_misura) === um && testo(v.descrizione) === chiave)
  if (!altre.length) return
  const alternative = [r, ...altre.slice(0, 4)].map(v => ({
    codice: v.codice || undefined, descrizione: v.descrizione, unita: v.unita_misura!, prezzo: Number(v.prezzo_unitario),
    fonte: v.fonte?.trim() || fontiManuali[fonteListino(v)], sic24Completo: sicilia(v) && sic24Completo(v),
  }))
  return { confrontoFonti: true, alternative }
}

export function voceDaRiferimento(r: PriceKnowledgeItem, prezzi: readonly PriceKnowledgeItem[], memoria: readonly PriceKnowledgeItem[], storico: readonly PriceKnowledgeItem[]) {
  const fonte = storico.includes(r) ? 'storico' : !prezzi.includes(r) && memoria.includes(r) ? 'memoria' : fonteListino(r)
  if (!valido(r, fonte)) throw Error('Scegli un riferimento con prezzo, unità e provenienza verificabili.')
  const { prezzo, base, ricarico } = prezzoManuale(r, fonte)
  const provenienza = r.fonte?.trim() || fontiManuali[fonte]
  return { ...voceLibera(), descrizione: r.descrizione, unita_misura: r.unita_misura!, prezzo_unitario: prezzo,
    fonte_prezzo: provenienza, riferimento_scelto: { ...r },
    priceResolution: {
      ...confrontaManuale(r, fonte, prezzi),
      matched: true, strategy: 'selezione_manuale', confidence: 1,
      descrizioneRisolta: r.descrizione, unitaMisuraRisolta: r.unita_misura ?? undefined,
      codiceRisolto: r.codice || undefined, prezzoUnitarioRisolto: prezzo,
      prezzoBase: base, ricaricoPercentuale: ricarico, sic24Completo: fonte === 'regione' && sic24Completo(r),
      reasons: ['Riferimento scelto manualmente da ' + provenienza + (ricarico ? ' con ricarico del ' + ricarico + '%.' : '.')],
    } }
}
export function totaleManuale(voci: readonly Pick<VoceManuale, 'quantita' | 'prezzo_unitario'>[]) {
  return Math.round(voci.reduce((s, v) => s + Number(v.quantita) * Number(v.prezzo_unitario), 0) * 100) / 100
}
export function validaManuale(voci: readonly VoceManuale[]) {
  if (!voci.length) throw Error('Aggiungi almeno una voce')
  for (const v of voci) if (!v.descrizione.trim() || !v.unita_misura.trim() || !Number.isFinite(Number(v.quantita)) ||
    Number(v.quantita) <= 0 || !Number.isFinite(Number(v.prezzo_unitario)) || Number(v.prezzo_unitario) <= 0)
    throw Error('Completa descrizione, unità di misura, quantità e prezzo positivo di ogni voce')
}
