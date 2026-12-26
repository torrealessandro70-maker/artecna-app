import { normalizePriceDescription, normalizeUnitOfMeasure } from '../price-resolution/normalizer'
import { incompatibilitaDettagli, operaPrincipale } from '../price-resolution/profilo-edile'

type Voce = {
  descrizione: string; descrizioneFonte?: string; unita_misura: string; quantita: number
  operazione?: string; riferimento_preventivo_lavorazione_id?: string | null
  priceResolutionInvalidated?: boolean
}
type Riscontro = { tipo: 'presente' | 'possibile'; numero: number }

const accessorie = new Set('del della delle degli sul sulle sulla sui alle alla con per dei solo applicazione esecuzione'.split(' '))
const normalizza = (testo: string) => normalizePriceDescription(testo.normalize('NFKC').replace(/^(?:[-•*]|\d{1,3}[.)])\s+/, ''))
  .replace(/\b(?:pitturazion[ei]|pittur[ae]|tinteggiatur[ae]|imbiancatur[ae])\b/g, 'pittura')
  .replace(/\b(?:paret[ei]|mur[oi])\b/g, 'pareti').replace(/\b(?:soffitt[oi]|plafon[ei])\b/g, 'soffitto')
  .replace(/\b(?:infiss[oi]|serrament[oi])\b/g, 'infissi').replace(/\bringhier[ae]\b/g, 'ringhiera')
  .replace(/\b(?:fissativ[oi]|primer)\b/g, 'fissativo')
  .replace(/\blavabil[ei]\b/g, 'lavabile').replace(/\btraspirant[ei]\b/g, 'traspirante')

function prepara(v: Voce) {
  const testo = normalizza(v.descrizione || '')
  const fonte = v.descrizioneFonte && !v.priceResolutionInvalidated ? normalizza(v.descrizioneFonte) : ''
  const termini = new Set(testo.split(' ').filter(t => t.length > 2 && !accessorie.has(t)))
  const finitura = testo.match(/\b(?:lavabile|traspirante)\b/)?.[0]
  const opera = finitura && !/\b(?:rasatura|fissativo)\b/.test(testo.split(finitura)[0])
    ? 'tinteggiatura' : operaPrincipale(testo)
  const superfici: string[] = testo.match(/\b(?:pareti|soffitto|infissi|ringhiera|paviment[oi]|port[ae]|facciat[ae]|balcon[ei])\b/g) ?? []
  const luoghi = testo.match(/\b(?:bagno|cucina|salone|soggiorno|camera|disimpegno|corridoio|garage|cantina|ingresso|terrazzo|scala|vano|stanza|piano|locale|pareti|lato)(?:\s+(?:n )?(?:\d+|[a-z]|nord|sud|est|ovest|terra|primo|secondo|terzo|un[oa]|due|tre))?\b/g) ?? []
  // La lettera "e" fra due superfici non identifica un ambiente.
  const luoghiEspliciti = luoghi.filter(l => l !== 'pareti' && l !== 'lato' && !l.endsWith(' e') && (!l.endsWith(' a') || testo.endsWith(l)))
  const azione = testo.match(/\b(?:posa|fornitura|verniciatura|smaltatura|rimozione|demolizione|sostituzione|pittura|installazione)\b/)?.[0]
  const formato = testo.match(/\b\d+\s*[x×]\s*\d+(?:\s*[x×]\s*\d+)?\s*(?:cm|mm)\b/)?.[0].replace(/\s/g, '').replaceAll('×', 'x')
  return { testo, fonte, termini, opera, superfici, luoghi: luoghiEspliciti, finitura, azione, formato,
    um: normalizeUnitOfMeasure(v.unita_misura), q: Number(v.quantita), op: v.operazione ?? 'nuova',
    riferimento: v.riferimento_preventivo_lavorazione_id ?? null }
}

type Profilo = ReturnType<typeof prepara>
const disgiunti = (a: readonly string[], b: readonly string[]) => !!a.length && !!b.length && !a.some(x => b.includes(x))

function corrispondenza(a: Profilo, b: Profilo): Riscontro['tipo'] | undefined {
  if (!a.testo || !b.testo || a.op !== b.op || a.riferimento !== b.riferimento || (a.um && b.um && a.um !== b.um)) return
  const uguali = a.testo === b.testo
  if (!uguali && ((a.finitura && b.finitura && a.finitura !== b.finitura) || disgiunti(a.superfici, b.superfici) ||
      disgiunti(a.luoghi, b.luoghi) || (a.azione && b.azione && a.azione !== b.azione) ||
      (a.formato && b.formato && a.formato !== b.formato))) return
  // Il prezzo può essere stato corretto dall'utente. Non deve rendere "nuova" la stessa lavorazione.
  if (uguali || (a.fonte && (a.fonte === b.testo || a.fonte === b.fonte)) || (b.fonte && b.fonte === a.testo)) {
    return a.um && b.um && a.q > 0 && a.q === b.q ? 'presente' : 'possibile'
  }
  if (a.opera && b.opera && a.opera !== b.opera) return
  let comuni = 0
  for (const termine of a.termini) if (b.termini.has(termine)) comuni++
  const stessaOpera = a.opera && b.opera === a.opera && a.superfici.some(s => b.superfici.includes(s))
  if (!stessaOpera && (comuni < 2 || comuni < Math.min(a.termini.size, b.termini.size) * 0.75)) return
  if (incompatibilitaDettagli(a.testo, b.testo)) return
  // La somiglianza non è mai una prova sufficiente per scartare una riga.
  return 'possibile'
}

function cerca(a: Profilo, righe: readonly Profilo[]): Riscontro | undefined {
  let dubbia: Riscontro | undefined
  for (let i = 0; i < righe.length; i++) {
    const tipo = corrispondenza(a, righe[i])
    if (tipo === 'presente') return { tipo, numero: i + 1 }
    if (tipo && !dubbia) dubbia = { tipo, numero: i + 1 }
  }
  return dubbia
}

export function creaConfrontoBozza(righe: readonly Voce[]) {
  const profili = righe.map(prepara)
  return (v: Voce) => cerca(prepara(v), profili)
}

export function confrontaBozza(v: Voce, righe: readonly Voce[]) {
  return creaConfrontoBozza(righe)(v)
}

// La prima generazione può già contenere duplicati. Lascia i casi da confrontare
// tra i suggerimenti, fuori dal totale e recuperabili anche dopo un annullamento.
export function separaRipetizioni<T extends Voce>(voci: readonly T[]) {
  const profili: Profilo[] = []
  const distinte: T[] = [], daConfrontare: T[] = []
  for (const voce of voci) {
    const profilo = prepara(voce)
    if (cerca(profilo, profili)) daConfrontare.push(voce)
    else { distinte.push(voce); profili.push(profilo) }
  }
  return { distinte, daConfrontare }
}

// Per recuperare una tariffa servono tutti i candidati, non solo il primo.
// Misure, unicità e provenienza vengono controllate da prezzi-variante.
export function creaIndiceLavorazioni(descrizioni: readonly string[]) {
  const profilo = (descrizione: string) => prepara({
    descrizione: descrizione.replace(/^\s*\d{1,3}[.)]\s+/, '').replace(/\bn\.\s*(?=\d)/gi, '').split(/\.\s+|,\s*(?:compres[oaie]|inclus[oaie]|superficie)\b/i)[0]
      .replace(/\bfondo isolante\b/gi, 'fissativo'),
    unita_misura: '', quantita: 0,
  })
  const righe = descrizioni.map(profilo)
  return (descrizione: string) => {
    const voce = profilo(descrizione)
    const candidati: number[] = []
    righe.forEach((r, i) => {
      if (corrispondenza(voce, r)) candidati.push(i)
    })
    return candidati
  }
}
