import { esitoDiagnosticaVoce } from './diagnostica-voce'
import { normalizePriceDescription, tokenizePriceDescription } from './normalizer'
import { analizzaAmbitoPrezzoSic24, confrontaDescrizioniEdilizie, specializzazioniTecnicheNonRichieste } from './descrizione-semantica'
import type { AlternativaPrezzo } from './motore-prezzi'
import { prezzoConRicarico, prezzoListino } from './politica-prezzi'
import { candidatiLocali, creaIndiceRiferimentiLocali, riferimentiLocaliDaVerificare, type OrigineLocale } from './riferimenti-locali'
import type { PriceKnowledgeItem, PriceResolutionInput } from './types'
import type { StimaApplicata } from './stima-documento-ai'

export type StatoPrezzoDocumento = 'prezzo_documento' | 'prezzo_affidabile' | 'da_confrontare' | 'proposta_locale' | 'stima_ai_supportata' | 'stima_ai_da_controllare' | 'astensione_ai' | 'batch_identity_invalid' | 'stima_ai_sospesa' | 'stima_ai_scartata' | 'prezzo_non_determinabile' | 'modificato_utente'
export type PropostaPrezzoDocumento = {
  prezzo_proposto: number
  prezzo_base?: number
  ricarico?: number
  sic24Completo?: boolean
  fonte_proposta: string
  codice_riferimento: string | null
  confidence: 'media'
  metodo_proposta: string
  motivazione: string
  avvisi: string[]
  descrizione: string
  unita_misura: string
}
type VoceDocumento = {
  codice?: string | null; descrizione?: string; unita_misura?: string; quantita?: number; prezzo_unitario?: number
  bozzaDocumento?: boolean; propostaPrezzoDocumento?: PropostaPrezzoDocumento
  diagnosticaStimaDocumento?: { motivo: string }
  stimaPrezzoArtecna?: StimaApplicata
  priceResolutionInvalidated?: boolean; fonte_prezzo?: string
  priceResolution?: { alternative?: readonly unknown[]; status?: string; reasons?: string[]; matched?: boolean; strategy?: string; confidence?: number; prezzoUnitarioRisolto?: number }
}
export const prestazioneComposita = (descrizione: string) =>
  /facciat|impianto|fotovoltaic|fossa.*imhoff|apertura.*muratura portante|copertura|tetto|ripristino scala|muro di confine|vespaio/.test(normalizePriceDescription(descrizione))

// Selection for an explicitly provisional draft, never a replacement for resolvePrice.
function riferimentoProponibile(query: PriceResolutionInput, item: PriceKnowledgeItem): string | null {
  const q = normalizePriceDescription(query.descrizione), c = normalizePriceDescription(item.descrizione)
  const ambitoQ = analizzaAmbitoPrezzoSic24(query.descrizione), ambitoC = analizzaAmbitoPrezzoSic24(item.descrizione)
  if (ambitoQ.tipo === 'ambiguo' || ambitoC.tipo === 'ambiguo') return null
  const solaPosa = ambitoQ.tipo === 'sola_posa' || (/^posa\b/.test(q) && !/fornitur/.test(q))
  if (solaPosa && (ambitoC.tipo === 'completa' || /fornitur|fornit[oaie]/.test(c))) return null
  if (/trasporto/.test(q) && !/esclus[oaie] (?:il )?trasporto/.test(q) && /esclus[oaie] (?:il )?trasporto/.test(c)) return null
  if (/cementizi|cemento/.test(q) && /\bgesso\b/.test(c)) return null
  if (specializzazioniTecnicheNonRichieste(query.descrizione, item.descrizione).length ||
      specializzazioniTecnicheNonRichieste(item.descrizione, query.descrizione).length) return null
  const oggetto = c.split(/\b(?:compres[oaie]|esclus[oaie])\b/)[0]
  if (/ponteggi/.test(q)) {
    if (!/^(?:montaggio(?: e smontaggio)?|approntamento)\b.*ponteggi/.test(oggetto)) return null
    if (/tutto il tempo|durata/.test(q) &&
        /\b(?:primo mese|mesi successivi|successivi mesi|mensile|al mese|(?:primi )?\d+ (?:giorni|mesi)|(?:esclus[oa]|senza) (?:il )?nolo)\b/.test(c)) return null
    return 'riferimento_tecnico_ponteggio'
  }
  if (/impermeabil/.test(q) && /malta/.test(q) && /rete/.test(q)) {
    const cicloPrincipale = /^(?:fornitura(?: trasporto)? e (?:posa|collocazione)(?: in opera)? (?:di )?)?(?:malta|impermeabilizzazione)\b/.test(oggetto)
    if (!cicloPrincipale || !/impermeabil/.test(c) || !/malta cementizia bicomponente/.test(c) || !/rete/.test(c) ||
        !/due mani|due strati/.test(c) || /bitum|asfalt|rinforzo strutturale/.test(c)) return null
    return 'riferimento_tecnico_impermeabilizzazione'
  }
  // Un confronto per affinità è utile nella ricerca, ma la bozza richiede
  // equivalenza di numeri, qualificatori ed esclusioni in entrambe le direzioni.
  const numeri = (s: string) => s.match(/\d+(?:[.,]\d+)?/g)?.map(n => n.replace(',', '.')).join('|')
  if (numeri(query.descrizione) !== numeri(item.descrizione)) return null
  if (q === c) return 'riferimento_locale_validato'
  const confronta = (a: string, b: string) => confrontaDescrizioniEdilizie(a, b, tokenizePriceDescription(a)).score
  if (confronta(query.descrizione, item.descrizione) < 0.8 || confronta(item.descrizione, query.descrizione) < 0.8) return null
  return 'riferimento_locale_validato'
}

const ordineFonti: OrigineLocale[] = ['storico', 'azienda', 'regionale', 'memoria']

// Solo per la ricerca in bozza. La rete annegata nella malta impermeabilizzante
// è un accessorio del ciclo. Un rinforzo strutturale resta una lavorazione distinta.
function testoPerConfronto(testo: string) {
  if (/\bponteggi[oi]\b/i.test(testo)) return testo.replace(/\bmetallici\b/gi, 'metallico')
  if (/\bimpermeabilizzazion[ei]\b/i.test(testo) && /\bmalta\b/i.test(testo) &&
      !/\b(?:consolidament\w*|struttural\w*|frcm)\b/i.test(testo)) {
    return testo.replace(/\barmatura\s+di\s+rinforzo\s+(?=(?:una\s+)?rete\s+in\s+fibra\s+di\s+vetro\b)/gi, 'armatura ')
  }
  return testo
}

export function indiceProposte(prezzi: readonly PriceKnowledgeItem[], storico: readonly PriceKnowledgeItem[], memoria: readonly PriceKnowledgeItem[]) {
  let ordinario: ReturnType<typeof creaIndiceRiferimentiLocali> | undefined
  let tecnico: ReturnType<typeof creaIndiceRiferimentiLocali> | undefined
  const indiceOrdinario = () => ordinario ??= creaIndiceRiferimentiLocali(prezzi, storico, memoria)
  const casoTecnico = (testo: string) => /ponteggi/i.test(testo) ||
    (/impermeabil/i.test(testo) && /malta/i.test(testo) && /rete/i.test(testo))
  const originali = new Map<PriceKnowledgeItem, PriceKnowledgeItem>()
  const perRicerca = (fonte: readonly PriceKnowledgeItem[]) => fonte.filter(item => casoTecnico(item.descrizione)).map(item => {
    const descrizione = testoPerConfronto(item.descrizione)
    if (descrizione === item.descrizione) return item
    const copia = { ...item, descrizione }
    originali.set(copia, item)
    return copia
  })
  function candidati(voce: VoceDocumento) {
    if (!voce.descrizione || !casoTecnico(voce.descrizione)) return candidatiLocali(voce, indiceOrdinario())
    tecnico ??= creaIndiceRiferimentiLocali(perRicerca(prezzi), perRicerca(storico), perRicerca(memoria))
    const descrizione = testoPerConfronto(voce.descrizione)
    return candidatiLocali({ ...voce, descrizione }, tecnico).map(c => {
      // Valutazione finale e alternative in interfaccia usano il testo integrale del listino.
      const item = originali.get(c.item)
      return item ? { ...c, item, riferimento: { ...c.riferimento, descrizione: item.descrizione } } : c
    })
  }
  function riferimenti(voce: VoceDocumento) {
    const proposta = voce.propostaPrezzoDocumento
    if (!proposta?.metodo_proposta?.startsWith('riferimento_tecnico_')) {
      return riferimentiLocaliDaVerificare(voce, indiceOrdinario())
    }
    // Anche quando il testo della tariffa a tempo è più simile, mostra prima
    // la voce effettivamente proposta, se ancora presente nel listino.
    const elenco = candidati(voce).map(c => c.riferimento)
    const i = elenco.findIndex(r => r.fonte === proposta.fonte_proposta &&
      r.codice === proposta.codice_riferimento && r.prezzo === (proposta.prezzo_base ?? proposta.prezzo_proposto))
    if (i > 0) elenco.unshift(...elenco.splice(i, 1))
    return elenco.slice(0, 5)
  }
  return { candidati, riferimenti }
}

export function preparaBozzaDocumento<T extends VoceDocumento>(
  voci: readonly T[], prezzi: readonly PriceKnowledgeItem[], memoria: readonly PriceKnowledgeItem[] = [],
  storico: readonly PriceKnowledgeItem[] = [],
) {
  let cerca: ReturnType<typeof indiceProposte> | undefined
  return voci.map(voce => {
    const base = { ...voce, bozzaDocumento: true }
    if (voce.priceResolutionInvalidated || voce.propostaPrezzoDocumento || voce.stimaPrezzoArtecna ||
        voce.fonte_prezzo === 'Documento originale') return base
    if (Number(voce.prezzo_unitario) > 0) {
      if (esitoDiagnosticaVoce(voce) === 'resolved') return base
      return { ...base, propostaPrezzoDocumento: {
        prezzo_proposto: Number(voce.prezzo_unitario), fonte_proposta: voce.fonte_prezzo || (voce.priceResolution?.matched ? 'Riferimento originale' : 'Documento analizzato'),
        codice_riferimento: null, confidence: 'media' as const, metodo_proposta: 'prezzo_originale_da_verificare',
        motivazione: 'Prezzo già presente, conservato senza sostituzione; il matching non lo certifica come affidabile.',
        avvisi: ['Verificare prezzo e inclusioni/esclusioni'], descrizione: voce.descrizione || '', unita_misura: voce.unita_misura || '',
      } }
    }
    if (!Number.isFinite(voce.quantita) || Number(voce.quantita) <= 0 ||
        voce.priceResolution?.strategy !== 'no_match' || voce.priceResolution.matched !== false ||
        voce.priceResolution.status === 'suggested' || !voce.descrizione || prestazioneComposita(voce.descrizione)) return base
    const query = { descrizione: voce.descrizione, unitaMisura: voce.unita_misura, quantita: voce.quantita }
    cerca ??= indiceProposte(prezzi, storico, memoria)
    const candidati = cerca.candidati(voce)
    for (const origine of ordineFonti) {
      const validi = candidati.flatMap(c => {
        if (c.origine !== origine) return []
        const metodo = riferimentoProponibile(query, c.item)
        return metodo ? [{ ...c, metodo }] : []
      })
      if (!validi.length) continue
      // I cinque riferimenti dell'interfaccia non sono il campione su cui
      // determinare un prezzo. Anche una discordanza oltre quel limite conta.
      if (new Set(validi.map(c => c.riferimento.prezzo)).size > 1) {
        const alternative: AlternativaPrezzo[] = []
        const importi = new Set<number>()
        for (const { riferimento: r } of validi) {
          if (importi.has(r.prezzo)) continue
          importi.add(r.prezzo)
          alternative.push({ fonte: r.fonte, codice: r.codice || undefined, descrizione: r.descrizione,
            unita: r.unitaMisura!, prezzo: r.prezzo, sic24Completo: r.sic24Completo === true })
          if (alternative.length === 5) break
        }
        return { ...base, fonte_prezzo: 'Tariffe da confrontare',
          priceResolution: { ...voce.priceResolution, status: 'suggested' as const, alternative,
            reasons: ['Prezzi diversi per riferimenti compatibili. Scegli il prezzo da applicare.'] } }
      }
      const { riferimento: r, item, metodo } = validi[0]
      const { prezzo, base: prezzoBase, ricarico } = origine === 'regionale' ? prezzoListino(item)
        : { prezzo: r.prezzo, base: r.prezzo, ricarico: 0 }
      const proposta: PropostaPrezzoDocumento = {
        prezzo_proposto: prezzo, prezzo_base: prezzoBase, ricarico,
        sic24Completo: r.sic24Completo,
        fonte_proposta: r.fonte, codice_riferimento: r.codice, confidence: 'media', metodo_proposta: metodo,
        motivazione: 'Prezzo proposto per unità di misura e prestazione compatibili. Controlla la voce prima di confermare.',
        avvisi: [...r.avvisi, ...(metodo === 'riferimento_tecnico_ponteggio' ? ['Verificare durata del nolo e condizioni del ponteggio'] : [])],
        descrizione: voce.descrizione, unita_misura: voce.unita_misura || '',
      }
      return { ...base, prezzo_unitario: prezzo, fonte_prezzo: r.fonte, propostaPrezzoDocumento: proposta }
    }
    return base
  })
}

export function statoPrezzoDocumento(voce: VoceDocumento): StatoPrezzoDocumento {
  if (voce.priceResolutionInvalidated) return 'modificato_utente'
  if (voce.fonte_prezzo === 'Documento originale' && Number(voce.prezzo_unitario) !== 0) return 'prezzo_documento'
  const s = voce.stimaPrezzoArtecna
  if (s) {
    const stato = s.validazione_tecnica?.stato || 'sospesa_da_verificare'
    const prezzoAtteso = stato === 'accettata' ? s.prezzo_unitario_proposto : 0
    if (voce.descrizione !== s.descrizione || voce.unita_misura !== s.unita_originale || voce.quantita !== s.quantita ||
        voce.prezzo_unitario !== prezzoAtteso) return 'modificato_utente'
    return stato === 'accettata' ? (s.validazione_tecnica.supporto_economico === 'supportato' ? 'stima_ai_supportata' : 'stima_ai_da_controllare') : stato === 'scartata' ? 'stima_ai_scartata' : 'stima_ai_sospesa'
  }
  const motivo = voce.diagnosticaStimaDocumento?.motivo
  if (['astensione_ai', 'batch_identity_invalid', 'stima_ai_scartata'].includes(motivo || '') && !Number(voce.prezzo_unitario)) return motivo as StatoPrezzoDocumento
  const p = voce.propostaPrezzoDocumento
  if (p) {
    const atteso = p.sic24Completo && p.ricarico === 25 ? prezzoConRicarico(p.prezzo_base ?? p.prezzo_proposto) : p.prezzo_proposto
    return voce.descrizione === p.descrizione && voce.unita_misura === p.unita_misura &&
      voce.prezzo_unitario === atteso ? 'proposta_locale' : 'modificato_utente'
  }
  if (Number(voce.prezzo_unitario) > 0) return esitoDiagnosticaVoce(voce) === 'resolved' ? 'prezzo_affidabile' : 'proposta_locale'
  if (voce.priceResolution?.status === 'suggested' && voce.priceResolution.alternative?.length) return 'da_confrontare'
  return 'prezzo_non_determinabile'
}
export function riepilogoPrezziDocumento(voci: readonly VoceDocumento[]) {
  const stats = { prezzo_documento: 0, prezzo_affidabile: 0, da_confrontare: 0, proposta_locale: 0, stima_ai_supportata: 0, stima_ai_da_controllare: 0, astensione_ai: 0, batch_identity_invalid: 0, stima_ai_sospesa: 0, stima_ai_scartata: 0, prezzo_non_determinabile: 0, modificato_utente: 0 }
  for (const voce of voci) stats[statoPrezzoDocumento(voce)]++
  return stats
}
