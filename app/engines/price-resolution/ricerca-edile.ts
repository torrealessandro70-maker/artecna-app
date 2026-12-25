import { analizzaAmbitoPrezzoSic24 } from './descrizione-semantica'
import { normalizePriceDescription, normalizeUnitOfMeasure, tokenizePriceDescription } from './normalizer'
import { operaPrincipale } from './profilo-edile'
import { incompatibilitaPrestazione, prestazione } from './strategies/compatibilita'
import type { PriceKnowledgeItem, PriceResolutionInput } from './types'

type Proposta = { item: PriceKnowledgeItem; motivo: string }

// Varianti lessicali riservate alla ricerca. Il testo in preventivo e quello
// mostrato a confronto restano quelli originali, comprese misure ed esclusioni.
function sinonimi(testo: string) {
  return testo
    .replace(/\b(?:svellimento|eliminazione|dismissione|asportazione|demolizione|smontaggio)\b/gi, 'rimozione')
    .replace(/\b(?:installazione|montaggio|collocazione)\b/gi, 'posa')
    .replace(/\b(?:zoccolett[oi]|zoccolin[oi])\b/gi, 'battiscopa')
    .replace(/\bpavimentazion[ei]\b/gi, 'pavimento')
    .replace(/\btramezzatur[ae]\b/gi, 'tramezzo')
    .replace(/\bserrament[oi]\b/gi, 'infissi')
    .replace(/\b(?:imbiancatura|pitturazione)\b/gi, 'tinteggiatura')
    .replace(/\b(?:adesiv[oi]|coll[ae])\b/gi, 'collante')
    .replace(/\b(?:sigillatura|suggellatura)\b/gi, 'stuccatura')
    .replace(/\b(?:giunt[oi]|fugh[ei])\b/gi, 'fuga')
}
const generiche = new Set(('opera opere posa rimozione fornitura lavoro lavori esecuzione realizzazione tutto ogni onere compreso compresi ' +
  'compresa inclusa mediante alla dalle della delle dalla dello negli degli nella sulle sulla come sono altro dare arte regola finita ' +
  'finito esterno interno interni esterni superficie superfici genere spessore esistente esistenti preesistente nuova nuovo').split(' '))

function profilo(descrizione: string, unita?: string | null) {
  const um = normalizeUnitOfMeasure(unita)
  if (!um || !descrizione?.trim()) return
  const ambito = analizzaAmbitoPrezzoSic24(descrizione)
  if (ambito.tipo === 'ambiguo') return
  const testo = sinonimi(ambito.descrizioneMatching)
  const normale = normalizePriceDescription(testo)
  const opera = operaPrincipale(normale)
  if (!opera) return

  // Non estendere il costo di un componente a un insieme né quello di un
  // intervento parziale all'opera completa.
  const oggetto = normale.split(/\b(?:compres[oaie](?! tra)|inclus[oaie]|esclus[oaie]|comprendente)\b/)[0]
  const parziale = /\b(?:assistenza|predisposizione|solo nolo|maggior prezzo|sovrapprezzo|accessori|riparazione|manutenzione|revisione|sostituzione|rifacimento|ripristino)\b/
  if (parziale.test(oggetto) || /\b(?:pulizia|lavaggio|levigatura|lucidatura|stuccatura di crepe)\b/.test(oggetto)) return
  const azione = prestazione(normale)
  if (azione === 'rimozione' && /\b(?:posa|fornitura|realizzazione|ricostruzione|applicazione)\b/.test(oggetto)) return
  if (opera === 'pavimento' && /\b(?:e|del|con) (?:il )?massett[oi]\b/.test(oggetto)) return
  const indizi = new Set(tokenizePriceDescription(oggetto).filter(t => t.length >= 4 && !generiche.has(t) && t !== opera))

  // Un supporto già pronto può essere verificato anche quando il listino
  // tace sul sottofondo. La posa in sovrapposizione resta un caso distinto.
  const supporto = opera === 'pavimento' && azione === 'posa' && /\bsu sottofondo (?:pre)?esistente\b/i.test(testo)
  const nuovoSupporto = /\b(?:nuovo sottofondo|sottofondo (?:nuovo|da realizzare))\b/.test(normale)
  const confronto = supporto ? testo.replace(/\bsu sottofondo (?:pre)?esistente\b/gi, 'su sottofondo') : testo
  const sovrapposto = /\bsovrapposizione\b|\bsovrappost[aoie]\b|\bsu paviment[oi] (?:pre)?esistent[ie]\b/.test(oggetto)
  const chiave = [um, opera, azione || 'ordinaria', sovrapposto].join('|')
  return { opera, chiave, confronto, supporto, nuovoSupporto, indizi, azione }
}

type Profilo = NonNullable<ReturnType<typeof profilo>>
type Voce = { item: PriceKnowledgeItem; profilo: Profilo; id: string }

// Solo storico e listino dell'impresa. I codici di un tecnico non sono chiavi
// del listino aziendale. Nessun risultato di questo indice assegna un prezzo.
export function creaRicercaEdile(listino: readonly PriceKnowledgeItem[]) {
  const indice = new Map<string, Voce[]>()
  for (const item of listino) {
    if (!Number.isFinite(item.prezzo_unitario) || item.prezzo_unitario <= 0) continue
    const dati = profilo(item.descrizione, item.unita_misura)
    if (!dati) continue
    const voci = indice.get(dati.chiave) ?? []
    const id = JSON.stringify([item.codice, item.descrizione, item.prezzo_unitario, item.fonte, item.unita_misura])
    voci.push({ item, profilo: dati, id })
    indice.set(dati.chiave, voci)
  }

  return (input: PriceResolutionInput): Proposta[] => {
    const q = profilo(input.descrizione, input.unitaMisura)
    if (!q) return []
    const verifica = q.opera === 'pavimento' ? 'Verifica materiale, formato e sottofondo.'
      : 'Verifica materiali, misure e opere incluse.'
    const motivo = 'Lavorazione simile (' + q.opera + ') con la stessa unità. ' + verifica
    const risultati: (Proposta & { peso: number; id: string })[] = []
    const visti = new Set<string>()
    for (const { item, profilo: p, id } of indice.get(q.chiave) ?? []) {
      if (visti.has(id)) continue
      visti.add(id)
      let comuni = 0
      for (const termine of q.indizi) if (p.indizi.has(termine)) comuni++
      if (!q.azione && !comuni) continue
      if ((q.supporto && p.nuovoSupporto) || (p.supporto && q.nuovoSupporto)) continue
      if (incompatibilitaPrestazione(q.confronto, p.confronto)) continue
      const peso = 2 * comuni / Math.max(1, q.indizi.size + p.indizi.size)
      risultati.push({ item, motivo, id, peso })
    }
    risultati.sort((a, b) => b.peso - a.peso || a.id.localeCompare(b.id))
    return risultati.slice(0, 5).map(({ item, motivo }) => ({ item, motivo }))
  }
}
