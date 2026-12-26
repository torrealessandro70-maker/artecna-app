import { creaMotorePrezzi, type EsitoPrezzo } from '../price-resolution/motore-prezzi'
import { normalizePriceDescription, normalizeUnitOfMeasure } from '../price-resolution/normalizer'
import type { PriceKnowledgeItem } from '../price-resolution/types'
import type { PacchettoOsservatore } from '../variante-fonti/contratto'
import { prestazione } from '../price-resolution/strategies/compatibilita'
import { leggiRigheAppunti, type RigaAppunti } from './righe-appunti'
import { creaIndiceLavorazioni } from './doppioni'

type RigaFonte = RigaAppunti & { fonte: string }
type EsitoAppunti = EsitoPrezzo & { descrizioneFonte?: string }

function daTesto(testo: string, fonte: string) {
  const righe = leggiRigheAppunti(testo).map(r => ({ ...r, fonte }))
  const lette = new Set(righe.map(r => r.riga))
  const elenco = testo.split(/\r?\n/).every((s, i) => !s.trim() || lette.has(i + 1) ||
    /^\s*(?:prepara|segnala|rispetta|usa|riporta|verifica|non inventare)\b/i.test(s))
  return { righe, elenco }
}

function finitura(s: string) {
  const lavabile = /\blavabil[ei]\b/i.test(s)
  const traspirante = /\btraspirant[ei]\b/i.test(s)
  return lavabile && traspirante ? 'ambigua' : lavabile ? 'lavabile' : traspirante ? 'traspirante' : ''
}

function verifica(motivo: string): EsitoPrezzo {
  return { prezzo_unitario: 0, fonte_prezzo: 'Prezzo da verificare', priceResolution: {
    status: 'unresolved', matched: false, strategy: 'no_match', confidence: 0, reasons: [motivo],
  } }
}

function tariffeDalleFonti(fonti?: PacchettoOsservatore) {
  const fontiLette = daTesto(fonti?.variante.descrizione ?? '', 'nella variante')
  fonti?.quaderni.forEach((q, i) => {
    if (!q.disponibile || !fonti.manifesto.quaderni.some(m => m.source_id === q.id && m.source_version === q.updated_at)) return
    const altre = daTesto(q.testo, 'nel Quaderno collegato ' + (i + 1))
    fontiLette.righe.push(...altre.righe)
    fontiLette.elenco &&= altre.elenco
  })
  return fontiLette
}

// Solo le fonti salvate possono confermare il contenuto e il prezzo della voce.
// Una seconda copia identica in un'altra fonte è ammessa, due righe nella
// stessa fonte o prezzi discordanti richiedono il confronto dell'utente.
function individua(righe: RigaFonte[], descrizioni: string[]) {
  const cerca = creaIndiceLavorazioni(righe.map(r => r.descrizione))
  const abbinate = new Map<string, RigaFonte>()
  const conflitti = new Set<string>()
  const occorrenze = new Map<RigaFonte, number>()
  for (const descrizione of descrizioni) {
    const azione = prestazione(normalizePriceDescription(descrizione))
    const candidate = cerca(descrizione).map(i => righe[i]).filter(r =>
      prestazione(normalizePriceDescription(r.descrizione)) === azione)
    const prima = candidate[0]
    if (!prima) continue
    const diverse = candidate.some(r => r.incerta || r.quantita !== prima.quantita || r.unita !== prima.unita ||
      r.prezzo !== prima.prezzo || r.codice !== prima.codice ||
      normalizePriceDescription(r.descrizione) !== normalizePriceDescription(prima.descrizione))
    const ripetute = new Set(candidate.map(r => r.fonte)).size !== candidate.length
    if (diverse || ripetute) conflitti.add(descrizione)
    if (candidate.every(r => r.descrizione === prima.descrizione)) abbinate.set(descrizione, prima)
    occorrenze.set(prima, (occorrenze.get(prima) ?? 0) + 1)
  }
  return { abbinate, occorrenze, conflitti }
}

export function creaPrezziVariante(fonti: PacchettoOsservatore | undefined, descrizioni: string[], prezzi: readonly PriceKnowledgeItem[],
  memoria: readonly PriceKnowledgeItem[], storico: readonly PriceKnowledgeItem[]) {
  return creaPrezziDaFonti(tariffeDalleFonti(fonti), 'nella variante e nei Quaderni collegati', descrizioni, prezzi, memoria, storico)
}

export function creaPrezziQuaderno(testo: string, descrizioni: string[], prezzi: readonly PriceKnowledgeItem[],
  memoria: readonly PriceKnowledgeItem[], storico: readonly PriceKnowledgeItem[]) {
  return creaPrezziDaFonti(daTesto(testo, 'nel Quaderno'), 'nel Quaderno', descrizioni, prezzi, memoria, storico)
}

function creaPrezziDaFonti(fonti: ReturnType<typeof daTesto>, origine: string, descrizioni: string[],
  prezzi: readonly PriceKnowledgeItem[], memoria: readonly PriceKnowledgeItem[], storico: readonly PriceKnowledgeItem[]) {
  const { abbinate, occorrenze, conflitti } = individua(fonti.righe, descrizioni)
  const soloElenco = fonti.elenco && fonti.righe.length > 0
  // Filtrare prima della ricerca evita che una finitura diversa nasconda
  // quella pertinente nelle fonti successive o nelle alternative.
  const motori = new Map<string, ReturnType<typeof creaMotorePrezzi>>()
  return (descrizione: string, unitaMisura: string, quantita: number, nuova: boolean): EsitoAppunti => {
    const tariffa = nuova ? abbinate.get(descrizione) : undefined
    const controlla = () => verifica('Controlla la corrispondenza tra lavorazione, quantità, unità e prezzo ' + origine + '.')
    if (nuova && !tariffa && (conflitti.has(descrizione) || soloElenco)) {
      return { ...controlla(), descrizioneFonte: 'Lavorazione da verificare negli appunti' }
    }
    const descrizioneFonte = tariffa?.descrizione
    if (tariffa && (conflitti.has(descrizione) || occorrenze.get(tariffa) !== 1 || tariffa.quantita !== quantita ||
        tariffa.unita !== normalizeUnitOfMeasure(unitaMisura))) {
      return { ...controlla(), descrizioneFonte }
    }
    const lavorazione = descrizioneFonte ?? descrizione
    const tipo = finitura(lavorazione)
    if (tipo === 'ambigua') return { ...verifica('Distingui la pittura lavabile da quella traspirante.'), descrizioneFonte }
    let risolvi = motori.get(tipo)
    if (!risolvi) {
      const compatibili = (voci: readonly PriceKnowledgeItem[]) => tipo ? voci.filter(v => finitura(v.descrizione) === tipo) : voci
      risolvi = creaMotorePrezzi(compatibili(prezzi), compatibili(memoria), compatibili(storico))
      motori.set(tipo, risolvi)
    }
    const esito = risolvi({ descrizione: lavorazione, unitaMisura, prezzoDocumento: tariffa?.prezzo, codice: tariffa?.codice })
    if (tariffa?.prezzo) {
      esito.fonte_prezzo = 'Prezzo indicato ' + tariffa.fonte + ' · riga ' + tariffa.riga
      esito.priceResolution.reasons = ['Prezzo unitario riportato senza ricarico. Verifica prima di confermare.']
      esito.priceResolution.confidence = 1
    }
    return { ...esito, descrizioneFonte }
  }
}

export function verificaPreparazione(voci: readonly { descrizione: string; operazione: string }[]) {
  return voci.some(v => v.operazione === 'nuova' &&
    /\b(?:pittur\w*|idropittur\w*|tinteggi\w*|lavabil[ei]|traspirant[ei])\b/i.test(v.descrizione) &&
    /\b(?:paret[ei]|soffitt[oi]|intern[ei]|plafon[ei])\b/i.test(v.descrizione) &&
    !/\bestern[ei]\b/i.test(v.descrizione))
}
