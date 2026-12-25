import { normalizePriceDescription } from './normalizer'

// Solo l'opera principale può essere una chiave di ricerca. Un impianto citato
// come destinazione delle tracce o un pavimento sotto il battiscopa non lo sono.
const opere: [string, RegExp][] = [
  ['battiscopa', /\b(?:battiscopa|zoccolin[oi]|zoccolett[oi])\b/],
  ['pavimento', /\bpaviment(?:[oi]|azion[ei])\b/],
  ['rivestimento', /\brivestiment[oi]\b/],
  ['massetto', /\bmassett[oi]\b/],
  ['tramezzo', /\b(?:tramezz(?:[oi]|atur[ae])|paret[ei] divisori[oaie]|mur[oi] divisori[oi]|tavolat[oi])\b/],
  ['muratura', /\bmuratur[ae]\b/],
  ['controsoffitto', /\bcontrosoffitt(?:[oi]|atur[ae])\b/],
  ['controparete', /\b(?:controparet[ei]|controfoder[ae])\b/],
  ['intonaco', /\b(?:intonac[oi]|intonacatur[ae])\b/],
  ['rasatura', /\b(?:rasatur[ae]|rasant[ei])\b/],
  ['tinteggiatura', /\b(?:tinteggiatur[ae]|pittur[ae]|pitturazion[ei]|idropittur[ae]|imbiancatur[ae])\b/],
  ['fissativo', /\b(?:fissativ[oi]|primer|aggrappant[ei])\b/],
  ['cappotto', /\b(?:cappott[oi]|isolamento a cappotto)\b/],
  ['impermeabilizzazione', /\b(?:impermeabilizzazion[ei]|guain[ae] impermeabil[ei])\b/],
  ['controtelaio', /\bcontrotelai[oi]\b/],
  ['infissi', /\b(?:infiss[oi]|serrament[oi])\b/],
  ['porta', /\bport[ae]\b/],
  ['ponteggio', /\b(?:ponteggio?|impalcatur[ae])\b/],
  ['tracce', /\b(?:tracc(?:ia|e)|scanalatur[ae])\b/],
  ['punto acqua', /\bpunt[oi] (?:di )?acqua\b/],
  ['punto di scarico', /\bpunt[oi] (?:di )?scarico\b/],
  ['tubazione', /\btub(?:[oi]|azion[ei])\b/],
  ['ringhiera', /\bringhier[ae]\b/],
  ['facciata', /\b(?:facciat[ae]|prospett[oi])\b/],
  ['soglia', /\bsogli[ae]\b/],
  ['frontalino', /\bfrontalin[oi]\b/],
]

export function operaPrincipale(testo: string) {
  const frase = normalizePriceDescription(testo)
    .split(/\b(?:compres[oaie](?! tra)|inclus[oaie]|esclus[oaie]|comprendente|per|su|sul|sulla|sulle|sui|mediante|previa)\b/)[0]
  let opera: string | undefined
  let inizio = frase.length
  for (const [nome, re] of opere) {
    const posizione = frase.search(re)
    if (posizione >= 0 && posizione < inizio) {
      opera = nome
      inizio = posizione
    }
  }
  return opera
}

// Qualificatori distinti anche quando due descrizioni condividono altre
// misure o materiali (ad es. la stessa colla o il medesimo spessore di posa).
const varianti: [string, RegExp][] = [
  ['Isolanti', /\b(?:xps|eps|lana di (?:vetro|roccia)|sughero|fibra di legno|poliuretan[oa])\b/g],
  ['Supporti', /\b(?:cartongesso|laterizi[oi]|mattoni pieni|mattoni forati|tufo|calcestruzzo cellulare)\b/g],
  ['Tipi di mattone', /\b(?:pieni|forati|semipieni)\b/g],
  ['Finiture', /\b(?:gres|maiolica|marmo|granito|porfido|basalto|pietra lavica|parquet|laminato|pvc|spc|cotto)\b/g],
  ['Malte', /\b(?:malta bastarda|malta premiscelata cementizia|malta di calce)\b/g],
  ['Leganti', /\b(?:acrilic[oa]|silossanic[oa]|silicati)\b/g],
  ['Scarichi', /\bacque (?:bianche|nere)\b/g],
  ['Tubazioni', /\b(?:rame|multistrato|polietilene|pvc|polipropilene)\b/g],
  ['Materiali', /\b(?:alluminio|pvc|acciaio|legno)\b/g],
  ['Classi di calcestruzzo', /\bc\s*\d+\s*\/\s*\d+\b/g],
  ['Classi di resistenza', /\b(?:rei|ei)\s*\d+\b/g],
  ['Lastre', /\b(?:doppia lastra|singola lastra)\b/g],
  ['Tipi di parete', /\b(?:non portante|portante)\b/g],
  ['Punti di applicazione', /\b(?:interno|esterno)\b/g],
  ['Numero di mani', /\b\d+ mani\b/g],
]

function semplifica(testo: string) {
  return normalizePriceDescription(testo)
    .replace(/\bintern[aei]\b/g, 'interno').replace(/\bestern[aei]\b/g, 'esterno')
    .replace(/\blaterizi\b/g, 'laterizio').replace(/\bportanti\b/g, 'portante')
    .replace(/\b(?:doppie lastre|lastre doppie|due lastre|2 lastre|lastra doppia)\b/g, 'doppia lastra')
    .replace(/\b(?:lastra singola|lastre singole|singole lastre|una lastra|1 lastra)\b/g, 'singola lastra')
    .replace(/\b(?:una|1) mano\b/g, '1 mani').replace(/\bdue mani\b/g, '2 mani').replace(/\btre mani\b/g, '3 mani')
    .replace(/\b(acrilic|silossanic)a\b/g, '$1o')
    .replace(/\b(?:calcestruzzo|cls)\s+(?=\d+\/\d+)/g, 'c')
}

export function incompatibilitaDettagli(richiesta: string, riferimento: string) {
  const a = semplifica(richiesta), b = semplifica(riferimento)
  const operaA = operaPrincipale(a), operaB = operaPrincipale(b)
  if (operaA && operaB && operaA !== operaB) return 'Opere principali diverse.'
  for (const [nome, re] of varianti) {
    const q = a.match(re), r = b.match(re)
    if (!q || !r) continue
    const valori = new Set(q.map(t => t.replace(/ /g, '')))
    if (!r.some(v => valori.has(v.replace(/ /g, '')))) return 'Differenza tecnica nel confronto delle voci (' + nome.toLowerCase() + ').'
  }
  return null
}
