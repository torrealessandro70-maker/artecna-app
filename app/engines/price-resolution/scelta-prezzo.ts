import { normalizePriceDescription, normalizeUnitOfMeasure } from './normalizer'
import type { AlternativaPrezzo, EsitoPrezzo } from './motore-prezzi'
import { prezzoConRicarico } from './politica-prezzi'

export type VocePrezzo = {
  descrizione?: string
  codice?: string
  unita_misura?: string
  quantita?: number
  riferimento_scelto?: { codice?: string | null }
  prezzo_unitario?: number
  fonte_prezzo?: string
  operazione?: string
  priceResolutionInvalidated?: boolean
  priceResolution?: Partial<EsitoPrezzo['priceResolution']>
  propostaPrezzoDocumento?: { prezzo_base?: number; ricarico?: number; sic24Completo?: boolean }
  stimaPrezzoArtecna?: unknown
  webPriceApplied?: boolean
}

export function ricaricoSic24(v: VocePrezzo) {
  const r = v.priceResolution
  const p = r?.strategy === 'stima_scelta' ? undefined : v.propostaPrezzoDocumento
  if (v.priceResolutionInvalidated || r?.prezzoDocumento != null || r?.manodoperaSic24 ||
      v.stimaPrezzoArtecna || v.webPriceApplied || (v.operazione && v.operazione !== 'nuova') ||
      v.fonte_prezzo === 'Documento originale' || !(p?.sic24Completo ?? r?.sic24Completo)) return null
  const base = Number(p?.prezzo_base ?? r?.prezzoBase)
  const percentuale = p?.ricarico ?? r?.ricaricoPercentuale
  if (!Number.isFinite(base) || base <= 0 || (percentuale !== 0 && percentuale !== 25)) return null
  const conRicarico = prezzoConRicarico(base)
  const attivo = percentuale === 25
  if (Number(v.prezzo_unitario) !== (attivo ? conRicarico : base)) return null
  return { base, conRicarico, attivo }
}

export function impostaRicarico<T extends VocePrezzo>(v: T, attivo: boolean): T {
  const dato = ricaricoSic24(v)
  if (!dato || dato.attivo === attivo) return v
  const prezzo = attivo ? dato.conRicarico : dato.base
  const percentuale = attivo ? 25 : 0
  return {
    ...v, prezzo_unitario: prezzo,
    priceResolution: { ...v.priceResolution, prezzoBase: dato.base, ricaricoPercentuale: percentuale,
      prezzoUnitarioRisolto: prezzo },
    ...(v.propostaPrezzoDocumento && v.priceResolution?.strategy !== 'stima_scelta' ? { propostaPrezzoDocumento: { ...v.propostaPrezzoDocumento, ricarico: percentuale } } : {}),
  }
}

export function scegliPrezzo<T extends VocePrezzo>(v: T, scelta: AlternativaPrezzo, stima = false): T {
  const um = normalizeUnitOfMeasure(v.unita_misura)
  const r = v.priceResolution
  const proposte = r?.alternative ?? []
  const presente = proposte.some(a => a.codice === scelta.codice && a.fonte === scelta.fonte &&
    a.prezzo === scelta.prezzo && a.unita === scelta.unita && a.descrizione === scelta.descrizione &&
    a.sic24Completo === scelta.sic24Completo)
  const cambio = !stima && r?.confrontoFonti && r.matched && presente && !r.manodoperaSic24 &&
    !v.stimaPrezzoArtecna && !v.propostaPrezzoDocumento && !v.webPriceApplied &&
    Number(v.prezzo_unitario) === r.prezzoUnitarioRisolto && r.prezzoDocumento == null &&
    proposte.some(a => a.codice === r.codiceRisolto && a.fonte === v.fonte_prezzo && a.prezzo === r.prezzoBase &&
      (!r.descrizioneRisolta || r.descrizioneRisolta === a.descrizione) && (!r.unitaMisuraRisolta || r.unitaMisuraRisolta === a.unita))
  if (stima ? !r?.valutazioneAi || scelta.prezzo !== r.valutazioneAi : !presente) return v
  if (!um || um !== normalizeUnitOfMeasure(scelta.unita) || !Number.isFinite(scelta.prezzo) || scelta.prezzo <= 0 ||
      (v.operazione && v.operazione !== 'nuova') || v.priceResolution?.status === 'documento' || v.priceResolutionInvalidated ||
      (Number(v.prezzo_unitario) !== 0 && !cambio)) return v
  return { ...v, prezzo_unitario: scelta.prezzo, fonte_prezzo: scelta.fonte, erroreStimaDocumento: undefined,
    ...(v.riferimento_scelto && cambio ? { riferimento_scelto: {
      descrizione: scelta.descrizione, codice: scelta.codice, unita_misura: scelta.unita,
      prezzo_unitario: scelta.prezzo, fonte: scelta.fonte,
    } } : {}),
    priceResolution: {
      status: stima ? 'suggested' : 'resolved', matched: !stima, strategy: stima ? 'stima_scelta' : 'selezione_manuale', confidence: stima ? 0 : 1,
      codiceRisolto: scelta.codice, descrizioneRisolta: scelta.descrizione, unitaMisuraRisolta: scelta.unita,
      prezzoBase: scelta.prezzo, prezzoUnitarioRisolto: scelta.prezzo,
      sic24Completo: !stima && scelta.sic24Completo, ricaricoPercentuale: 0,
      ...(presente && !stima && proposte.length > 1 ? { confrontoFonti: true, alternative: proposte } : {}),
      reasons: ['Prezzo scelto in revisione da ' + scelta.fonte + '.'],
    },
  }
}

export function verificaRipetizioni(voci: readonly VocePrezzo[]) {
  const prime = new Map<string, number>()
  return voci.map((v, i) => {
    if (!v.descrizione?.trim() || !v.unita_misura || !Number.isFinite(v.quantita)) return
    const chiave = JSON.stringify([normalizePriceDescription(v.descrizione), normalizeUnitOfMeasure(v.unita_misura), v.quantita, v.operazione])
    const prima = prime.get(chiave)
    if (prima !== undefined) return prima + 1
    prime.set(chiave, i)
  })
}
