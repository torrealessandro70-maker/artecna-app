import { analizzaAmbitoPrezzoSic24, confrontaDescrizioniEdilizie, specializzazioniTecnicheNonRichieste } from '../descrizione-semantica'
import { normalizePriceDescription, tokenizePriceDescription } from '../normalizer'
import { famigliaTecnica } from '../validazione-tecnica-stime'

function prestazione(testo: string) {
  const principale = testo.split(/\b(?:compres[oaie]|inclus[oaie]|esclus[oaie]|comprendente)\b/)[0]
  const azione = principale.match(/\b(?:demolizion\w*|rimozion\w*|dismission\w*|smontaggio|svellimento|posa|collocazione|montaggio|installazione|esecuzione|realizzazione|fornitura|ripristino)\b/)?.[0]
  if (azione && /^(?:demolizion|rimozion|dismission|smontaggio|svellimento)/.test(azione)) return 'rimozione'
  const posa = /\b(?:posa|collocazione|montaggio|installazione)\b/.test(principale)
  const materiale = /\bfornitura\b/.test(principale) || /\b(?:materiali inclusi|inclusi i materiali)\b/.test(testo)
  if (materiale) return posa ? 'completa' : 'fornitura'
  return posa ? 'posa' : undefined
}

// Le misure tecniche qualificano la tariffa, non sostituiscono la quantità contabile.
function misure(testo: string) {
  const valori = new Map<string, Set<number>>()
  const numeri = testo.toLowerCase().replace(/(\d),(?=\d)/g, '$1.')
    .replace(/\b(?:spessore|sp\.?|altezza|diametro)\s+(?:di\s+)?(mm|cm|m)\s*(\d+(?:\.\d+)?)/g, '$2 $1')
  for (const m of numeri.matchAll(/\b(\d+(?:\.\d+)?)\s*(mm|cm|m|mani|strati|giorni|ore|kw|kwp|kg)\b/g)) {
    const scala = m[2] === 'm' ? 1000 : m[2] === 'cm' ? 10 : 1
    const chiave = scala > 1 ? 'mm' : m[2]
    const gruppo = valori.get(chiave) ?? new Set<number>()
    gruppo.add(Number((Number(m[1]) * scala).toFixed(6)))
    valori.set(chiave, gruppo)
  }
  return valori
}

function esclusioni(testo: string) {
  return new Set(Array.from(testo.matchAll(/\b(?:esclus[oaie]|senza|non compres[oaie])\s+(?:(?:il|lo|la)\s+)?(trasporto|smaltimento|ponteggio|posa|montaggio)\b|\b(trasporto|smaltimento|ponteggio|posa|montaggio)\s+(?:esclus[oaie]|non compres[oaie])\b/g),
    m => m[1] || m[2]))
}

// Un esito nullo esclude soltanto i conflitti espliciti. U.M., tariffa,
// copertura della prestazione e ambiguità dei prezzi si verificano a parte.
export function incompatibilitaPrestazione(richiesta: string, riferimento: string): string | null {
  const a = analizzaAmbitoPrezzoSic24(richiesta), b = analizzaAmbitoPrezzoSic24(riferimento)
  if (a.tipo === 'ambiguo' || b.tipo === 'ambiguo') return 'Fornitura e posa indicate in modo contraddittorio.'
  if (richiesta === riferimento) return null
  const q = normalizePriceDescription(a.descrizioneMatching), r = normalizePriceDescription(b.descrizioneMatching)
  const aq = prestazione(q), ar = prestazione(r)
  if ((aq === 'rimozione') !== (ar === 'rimozione')) return 'Demolizione o rimozione diversa dalla lavorazione richiesta.'
  if (aq && ar && aq !== ar) return 'Fornitura e posa non equivalenti.'
  const fq = famigliaTecnica(q), fr = famigliaTecnica(r)
  if (fq !== 'non_identificata' && fr !== 'non_identificata' && fq !== fr) return 'Lavorazioni di famiglie tecniche diverse.'
  if (!confrontaDescrizioniEdilizie(q, r, tokenizePriceDescription(q)).compatibile)
    return 'Oggetto, materiale o modalità di esecuzione incompatibili.'
  const materiali = /\b(?:eps|xps|pvc|alluminio|acciaio|legno|gesso|cemento|cementizi[oaie])\b/g
  const estrai = (testo: string) => testo.match(materiali)?.map(v => v.replace(/^cementizi.$/, 'cemento'))
  const mq = estrai(q), mr = estrai(r)
  if (mq && mr && !mq.some(m => mr.includes(m))) return 'Materiali diversi.'
  const misureQ = misure(richiesta), misureR = misure(riferimento)
  for (const [tipo, valori] of misureQ) {
    const altri = misureR.get(tipo)
    if (altri && ![...valori].some(v => altri.has(v))) return 'Misure o durata incompatibili.'
  }
  // Un formato specificato su un solo lato richiede revisione. Quando i
  // formati o le classi sono presenti e diversi non proporre la tariffa.
  const specifica = /\d\s*[x×]\s*\d|\b(?:classe|spessore)\b|\b(?:REI|EI|R)\s*\d/i
  if (specifica.test(richiesta) && specifica.test(riferimento)) {
    const qr = specializzazioniTecnicheNonRichieste(richiesta, riferimento)
    const rq = specializzazioniTecnicheNonRichieste(riferimento, richiesta)
    if (qr.some(m => /^(?:formati|classi|spessori):/.test(m) && rq.includes(m)))
      return 'Formato, classe o spessore incompatibile.'
  }
  const eq = esclusioni(q), er = esclusioni(r)
  for (const voce of [...eq, ...er]) {
    if (eq.has(voce) !== er.has(voce) && q.includes(voce) && r.includes(voce))
      return 'Inclusioni ed esclusioni diverse per ' + voce + '.'
  }
  return null
}
