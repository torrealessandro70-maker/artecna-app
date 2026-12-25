import { createPriceResolver } from './resolver'
import { creaRicercaEdile } from './ricerca-edile'
import { creaIndiceVariantiSic24 } from './varianti-sic24'
import { analizzaAmbitoPrezzoSic24 } from './descrizione-semantica'
import { normalizePriceCode, normalizeUnitOfMeasure } from './normalizer'
import { memoriaAmmessa, sic24Completo } from './politica-prezzi'
import { risolviPrezzoRevisioneAi } from './revisione-ai'
import type { QuotaManodoperaSic24 } from './sic24-manodopera'
import type { PriceKnowledgeItem, PriceResolutionInput, PriceResolutionResult } from './types'

type RichiestaPrezzo = PriceResolutionInput & { prezzoAi?: number; prezzoDocumento?: number }
type Fonte = 'Storico ARTECNA' | 'Listino ARTECNA' | 'SIC24' | 'Memoria prezzi ARTECNA' | 'Altro listino'
export type AlternativaPrezzo = {
  motivo?: string; fonte: string; codice?: string; descrizione: string; unita: string; prezzo: number; sic24Completo: boolean
}
export type EsitoPrezzo = {
  prezzo_unitario: number
  fonte_prezzo: string
  priceResolution: {
    status: 'resolved' | 'suggested' | 'unresolved' | 'documento'
    matched: boolean; strategy: string; confidence: number; reasons: string[]
    codiceRisolto?: string; descrizioneRisolta?: string; unitaMisuraRisolta?: string
    prezzoBase?: number; prezzoUnitarioRisolto?: number; prezzoDocumento?: number
    sic24Completo?: boolean; ricaricoPercentuale?: number; manodoperaSic24?: QuotaManodoperaSic24
    confrontoFonti?: boolean; alternative?: AlternativaPrezzo[]; valutazioneAi?: number
  }
}
const validi = (righe: readonly PriceKnowledgeItem[]) => righe
  .filter(p => p.descrizione?.trim() && p.unita_misura?.trim() &&
    Number.isFinite(Number(p.prezzo_unitario)) && Number(p.prezzo_unitario) > 0)
  .map(p => ({ ...p, prezzo_unitario: Number(p.prezzo_unitario) }))

const regionale = (p: PriceKnowledgeItem) => /^SIC24_/.test(normalizePriceCode(p.codice))
function riferimento(p: PriceKnowledgeItem, gruppo: Fonte): AlternativaPrezzo {
  const etichetta = p.fonte?.trim()
  return {
    fonte: !etichetta ? gruppo : etichetta.startsWith(gruppo) ? etichetta : gruppo + ' · ' + etichetta,
    descrizione: p.descrizione, codice: p.codice || undefined, unita: p.unita_misura!,
    prezzo: p.prezzo_unitario, sic24Completo: gruppo === 'SIC24' && sic24Completo(p),
  }
}

// Un indice per ogni fonte, costruito una volta per tutto il preventivo.
// I codici di un computo privato non identificano righe dello storico o della memoria.
export function creaMotorePrezzi(prezzi: readonly PriceKnowledgeItem[], memoria: readonly PriceKnowledgeItem[], storico: readonly PriceKnowledgeItem[]) {
  const listino = validi(prezzi)
  const azienda = (p: PriceKnowledgeItem) => p.tipo_prezzo === 'artecna' || /^artecna$/i.test(p.fonte?.trim() || '')
  const codiciLocali = new Set(listino.filter(p => !regionale(p)).map(p => normalizePriceCode(p.codice)))
  const sicilia = listino.filter(p => !azienda(p) && regionale(p))
  const varianti = creaIndiceVariantiSic24(sicilia)
  const cercaSicilia = createPriceResolver(sicilia)
  const passati = validi(storico)
  const impresa = listino.filter(azienda)
  const edili = [
    { fonte: 'Storico ARTECNA' as const, cerca: creaRicercaEdile(passati) },
    { fonte: 'Listino ARTECNA' as const, cerca: creaRicercaEdile(impresa) },
  ]
  const gruppi: [Fonte, ReturnType<typeof createPriceResolver>][] = [
    ['Storico ARTECNA', createPriceResolver(passati)],
    ['Listino ARTECNA', createPriceResolver(impresa)],
    ['SIC24', cercaSicilia],
    ['Memoria prezzi ARTECNA', createPriceResolver(validi(memoria.filter(memoriaAmmessa)))],
    ['Altro listino', createPriceResolver(listino.filter(p => !azienda(p) && !regionale(p)))],
  ]

  return (input: RichiestaPrezzo): EsitoPrezzo => {
    const originale = Number(input.prezzoDocumento)
    const daFile = Number.isFinite(originale) && originale !== 0
    const ai = Number(input.prezzoAi)
    const ambito = analizzaAmbitoPrezzoSic24(input.descrizione)
    const codice = normalizePriceCode(input.codice)
    const um = normalizeUnitOfMeasure(input.unitaMisura)
    const confronti: AlternativaPrezzo[] = []
    let selezione: { fonte: Fonte; ref: AlternativaPrezzo; esito: PriceResolutionResult; quota?: QuotaManodoperaSic24 } | undefined
    const motivi = new Set<string>()
    let collegate: PriceKnowledgeItem[] | undefined
    const regionaliCompatibili = () => collegate ??= varianti(input)
    let conflitto = false
    for (const [fonte, cerca] of gruppi) {
      if (!input.descrizione?.trim() || !um || ambito.tipo === 'ambiguo') break
      const usaCodice = fonte === 'SIC24' ? /^SIC24_/.test(codice)
        : !/^SIC24_/.test(codice) && (!/^\d+(?:[./-]\d+)*$/.test(codice) || codiciLocali.has(codice)) &&
          (fonte === 'Listino ARTECNA' || fonte === 'Altro listino')
      const query = { ...input, codice: usaCodice ? input.codice : undefined }
      if (fonte === 'SIC24' && /^SIC\d{2}/.test(codice) && !usaCodice) continue
      const esito = cerca(query)
      if (esito.matched && esito.matchedItem) {
        const ref = riferimento(esito.matchedItem, fonte)
        selezione = { fonte, ref, esito }
        confronti.unshift(ref)
        break
      }
      if (fonte === 'SIC24' && ambito.tipo === 'sola_posa' && esito.status !== 'suggested') {
        const righe = sicilia.filter(p => (!usaCodice || normalizePriceCode(p.codice) === codice) &&
          normalizeUnitOfMeasure(p.unita_misura) === um)
        const r = risolviPrezzoRevisioneAi(query, righe, [])
        const quota = r.priceResolution.manodoperaSic24
        if (quota && r.priceResolution.matched) {
          const ref: AlternativaPrezzo = { fonte: r.fonte_prezzo, prezzo: quota.prezzoManodopera,
            codice: r.priceResolution.codiceRisolto ?? undefined, unita: quota.unitaMisura,
            descrizione: input.descrizione, sic24Completo: false }
          selezione = { fonte, ref, quota, esito: { ...esito, strategy: 'description_unit',
            confidence: r.priceResolution.confidence, reasons: r.priceResolution.reasons } }
          confronti.unshift(ref)
          break
        }
      }
      if (esito.status === 'suggested') {
        const equivalenti = esito.candidates.filter(c => c.confidence >= 0.95)
        if (equivalenti.length) {
          confronti.unshift(...equivalenti.map(c => riferimento(c.item, fonte)))
        } else {
          for (const c of esito.candidates) {
            if (fonte === 'SIC24' && usaCodice && !regionaliCompatibili().includes(c.item)) continue
            confronti.push(riferimento(c.item, fonte))
          }
        }
        for (const motivo of esito.reasons) motivi.add(motivo)
        // Un pareggio fra tariffe equivalenti non si risolve scegliendo una fonte inferiore.
        if (equivalenti.length) { conflitto = true; break }
      } else if (usaCodice && codice) {
        for (const m of esito.reasons) motivi.add(m)
      }
    }

    // Le proposte non sostituiscono il prezzo del documento o una scelta
    // certa. Una diversa base regionale resta visibile accanto al listino.
    const primaria = selezione?.ref
    const locale = selezione?.fonte === 'Listino ARTECNA' || selezione?.fonte === 'Storico ARTECNA'
    if (!daFile && !conflitto && !selezione?.quota && um && input.descrizione?.trim() && ambito.tipo !== 'ambiguo') {
      if (!selezione || locale) {
        const ufficiale = /^SIC24_/.test(codice)
        const extra = ufficiale ? regionaliCompatibili()
          : locale && !/^SIC\d{2}/.test(codice) ? cercaSicilia({ ...input, codice: undefined }).candidates
              .filter(c => c.confidence >= 0.95).map(c => c.item) : []
        for (const item of extra) {
          const ref = riferimento(item, 'SIC24')
          if (primaria && primaria.prezzo === ref.prezzo) continue
          confronti.push({ ...ref, motivo: normalizePriceCode(item.codice) !== codice && ufficiale
            ? 'Variante della tariffa nel computo. Controlla la specifica prima di applicarla.'
            : 'Riferimento regionale. Verifica le condizioni della tariffa.' })
        }
      }
      if (!selezione || selezione.fonte === 'SIC24') {
        for (const gruppo of edili) {
          for (const { item, motivo } of gruppo.cerca(input)) {
            if (primaria && primaria.prezzo === item.prezzo_unitario) continue
            confronti.push({ ...riferimento(item, gruppo.fonte), motivo })
          }
        }
      }
    }
    const distinti = new Map<string, AlternativaPrezzo>()
    for (const a of confronti) {
      const chiave = JSON.stringify([a.fonte, a.codice, a.descrizione, a.prezzo, a.unita])
      const esistente = distinti.get(chiave)
      if (esistente && (esistente.motivo || !a.motivo)) continue
      if (a !== primaria && /\banti[ -]?umid[oaie]\b/i.test(input.descrizione) &&
          !/\banti[ -]?umid[oaie]\b/i.test(a.descrizione)) {
        distinti.set(chiave, { ...a, motivo: 'La tariffa non specifica il trattamento antiumido richiesto. Verifica prima di applicarla.' })
      } else distinti.set(chiave, a)
    }
    const tutte = [...distinti.values()]
    const alternative = tutte.slice(0, 5)
    // Anche se lo storico è lungo, lascia spazio alla seconda fonte nella revisione.
    if (!selezione && !conflitto && !daFile && tutte.length > alternative.length) {
      for (const prefisso of ['Listino ARTECNA', 'SIC24']) {
        const altro = tutte.find(a => a.fonte.startsWith(prefisso))
        if (altro && !alternative.includes(altro)) {
          const salva = ['Listino ARTECNA', 'SIC24'].map(f => alternative.find(a => a.fonte.startsWith(f)))
          const sostituisci = [...alternative].reverse().find(a => !salva.includes(a))
          if (sostituisci) alternative[alternative.indexOf(sostituisci)] = altro
        }
      }
    }
    if (daFile) {
      const differenza = selezione && Math.abs(selezione.ref.prezzo - originale) > 0.005
      return { prezzo_unitario: originale, fonte_prezzo: 'Documento originale', priceResolution: {
        status: 'documento', matched: false, strategy: 'documento', confidence: 0,
        prezzoDocumento: originale, codiceRisolto: input.codice || undefined, alternative,
        reasons: [differenza ? 'Prezzo del documento conservato. Il riferimento locale è diverso.'
          : 'Prezzo letto dal documento e conservato senza ricarico.'],
      } }
    }
    if (selezione) {
      const { ref, esito, quota } = selezione
      const confrontabili = !quota && (locale || selezione.fonte === 'SIC24')
        ? tutte.filter(a => a === ref || (a.prezzo !== ref.prezzo &&
          (locale ? a.fonte.startsWith('SIC24') : /^(?:Listino|Storico) ARTECNA/.test(a.fonte)))).slice(0, 5) : []
      return { prezzo_unitario: ref.prezzo, fonte_prezzo: ref.fonte, priceResolution: {
        status: 'resolved', matched: true, strategy: esito.strategy, confidence: esito.confidence,
        prezzoBase: ref.prezzo, prezzoUnitarioRisolto: ref.prezzo, ricaricoPercentuale: 0,
        codiceRisolto: ref.codice, descrizioneRisolta: ref.descrizione, unitaMisuraRisolta: ref.unita,
        sic24Completo: ref.sic24Completo, manodoperaSic24: quota, reasons: esito.reasons,
        ...(confrontabili.length > 1 ? { confrontoFonti: true, alternative: confrontabili } : {}),
      } }
    }
    if (!um) motivi.add('Manca l’unità di misura.')
    if (ambito.tipo === 'ambiguo') motivi.add('Verifica se la fornitura è compresa nella posa.')
    const suggerito = alternative.length > 0
    if (suggerito && !conflitto) {
      motivi.clear()
      motivi.add('Confronta la lavorazione e scegli il prezzo da applicare.')
    }
    const stima = !suggerito && Number.isFinite(ai) && ai > 0 && !!um && !!input.descrizione.trim() && ambito.tipo !== 'ambiguo'
    if (conflitto) motivi.add('Confronta i prezzi e scegli quello da applicare.')
    return { prezzo_unitario: 0, fonte_prezzo: suggerito ? 'Tariffe da confrontare' : 'Prezzo da verificare',
      priceResolution: {
        status: suggerito ? 'suggested' : 'unresolved', matched: false,
        strategy: suggerito ? 'similarity' : stima ? 'ai_fallback' : 'no_match',
        confidence: 0, alternative, valutazioneAi: stima ? ai : undefined,
        reasons: motivi.size ? [...motivi] : ['Nessun prezzo univoco. Verifica la lavorazione e le fonti.'],
      } }
  }
}

export function risolviPrezzoPrioritario(input: RichiestaPrezzo, prezzi: readonly PriceKnowledgeItem[], memoria: readonly PriceKnowledgeItem[], storico: readonly PriceKnowledgeItem[]) {
  return creaMotorePrezzi(prezzi, memoria, storico)(input)
}

// Il sopralluogo usa un estratto pertinente. Il confronto dei prezzi avviene
// comunque sul catalogo locale completo una volta ricevute le lavorazioni.
export function riferimentiSopralluogo(testo: string, prezzi: readonly PriceKnowledgeItem[]) {
  const chiavi = (s: string) => new Set(s.toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]{4,}/g)?.filter(x =>
      !/^(?:posa|opera|fornitura|ogni|onere|compres[oaie]|lavor[oi]|dell[aoei]|dalla|nella|come|sulla|fare|tutto|arte|regola|material[ei]|esecuzione)$/.test(x)) ?? [])
  const richiesta = chiavi(testo)
  if (!richiesta.size) return []
  return validi(prezzi).flatMap(p => {
    const termini = chiavi(p.descrizione.slice(0, 900))
    const comuni = [...termini].filter(t => richiesta.has(t)).length
    if (!comuni) return []
    return [{ p, peso: comuni / Math.sqrt(termini.size) }]
  }).sort((a, b) => b.peso - a.peso || Number(b.p.tipo_prezzo === 'artecna') - Number(a.p.tipo_prezzo === 'artecna')
    || String(a.p.codice).localeCompare(String(b.p.codice)))
    .slice(0, 40).map(({ p }) => ({
      codice: p.codice, descrizione: p.descrizione.slice(0, 1200), unita_misura: p.unita_misura,
      prezzo_unitario: p.prezzo_unitario, fonte: p.fonte, tipo_prezzo: p.tipo_prezzo, anno: p.anno,
    }))
}
