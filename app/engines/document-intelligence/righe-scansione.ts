// Nei computi scansionati i bordi della griglia diventano spesso |, ] o _.
// Il progressivo e il codice tariffa possono essere allineati su righe diverse.
const chiusura = /^.{0,14}?som\s*mano[. :|_]*/i
const intestazione = /^(?:progettista\b|committente\b|dimensioni\b|num\.?\s*ord|tariffa\b|computo\b|voci a misura\b|lavori a misura\b|riporto\b|a riportare\b|pagina\b|pag\.|totale\b)|(?:tariffa|descrizione).*quantit|^.{0,10}portare\b|^.{0,8}dimensioni\b.{0,8}$|\bpg\.\s*\d+\b|(?:\b\w\s+){4}/i
const regionale = /^[S$]IC(\d{2})[_. ](\d+(?:\.\d+)+)[@)\s|]*/i
const privato = /^(?:(\d{1,5})[’']?\s+)?(\d+(?:\.\d+)+)\s+(?=[^\d])/u
const progressivo = /^(\d{1,5}(?:\s*\/\s*\d+)?)\s+(?=\p{L})/u
const misura = /\d+[.,]\d+\D{1,6}\d+[.,]\d+\D{0,6}$/
const unita = /^(?:mq\/cm|mq|mc|m[23²³]?|ml|cm|mm|kg|g|t|lt|l|cad\.?|c\.?u\.?|pz|nr\.?|n\.|h|ora|ore|a\s*corpo|a\.c\.|corpo)$/i
const numero = /^[+\-−]?\d+(?:[.,]\d+)*$/
const pulisci = (s: string) => s.replace(/[|[\]{}]+/g, ' ').replace(/\s+/g, ' ').trim()

function celle(riga: string) {
  // Se un carattere dell'unità è incerto, lasciarla vuota. Non trasformare
  // ad esempio "ma" o "mf" in m². L'originale resta consultabile integralmente.
  const testo = pulisci(riga.replace(chiusura, '').replace(/_/g, ' '))
  const parti = testo.split(' ')
  const primo = /^a\s+corpo\b/i.test(testo) ? 2 : numero.test(parti[0]) ? 0 : 1
  const prefisso = parti.slice(0, primo).join(' ').replace(/[,:]$/, '')
  const um = unita.test(prefisso) ? prefisso : ''
  // Non cercare il primo numero a destra se la quantità è assente o illeggibile.
  if (!numero.test(parti[primo] ?? '')) return { um, q: '' }
  // Due valori senza un'intestazione affidabile potrebbero essere quantità e
  // totale. Non copiare il secondo come prezzo se la colonna è ambigua.
  const importi = parti.slice(primo + 1).filter(t => t !== '€')
  const completi = importi.length === 2 && importi.every(t => numero.test(t))
  const esplicito = parti[primo + 1] === '€' && importi.length === 1 && numero.test(importi[0])
  return { um, q: parti[primo], prezzo: completi || esplicito ? importi[0] : undefined, totale: completi ? importi[1] : undefined }
}

export type RigaScansione = {
  numeroVoce?: string
  codice?: string
  descrizione: string
  origine: string
  um: string
  q: string
  prezzo?: string
  totale?: string
}

const pulisciInizio = (s: string) => pulisci(s)
  .replace(/^[‘’"“!',:;\s]+|[\s=]+$/g, '')
  .replace(/^[a-zÀ-ÿ]\)?\s+(?=\d+(?:\s+\d+)?(?:\.\d+)+\s)/i, '')
function avvio(riga: string) {
  return regionale.test(riga) || privato.test(riga) || progressivo.test(riga)
}

function voce(righe: string[], sommano: string): RigaScansione | undefined {
  let numeroVoce: string | undefined
  let codice: string | undefined
  const parti: string[] = []
  // Saltare le eventuali intestazioni riconosciute prima della prima tariffa.
  const inizio = righe.slice(0, 12).findIndex(r => avvio(pulisciInizio(r)))
  const dal = inizio > 0 && !regionale.test(pulisciInizio(righe[inizio])) ? inizio : 0
  for (const originale of righe.slice(dal)) {
    let riga = pulisciInizio(originale)
    if (!riga || intestazione.test(riga)) continue
    // Le misure parziali e le annotazioni di cantiere non sono prezzi.
    if (misura.test(riga) && parti.length) break
    if (!parti.length) {
      const inizio = riga.match(privato) ?? riga.match(progressivo)
      if (inizio) {
        numeroVoce = inizio[1] ?? numeroVoce
        codice = inizio[2]
        riga = riga.slice(inizio[0].length)
      } else if (/^\d{1,5}$/.test(riga)) {
        numeroVoce = riga
        continue
      }
    }
    const sic = riga.match(regionale)
    if (sic && parti.length < 3) {
      codice = 'SIC' + sic[1] + '_' + sic[2]
      riga = riga.slice(sic[0].length)
    }
    if (!parti.length && !/\p{L}{3}/u.test(riga)) continue
    if (riga) parti.push(riga)
  }
  if (!parti.length) return
  return { numeroVoce, codice, descrizione: parti.join(' '), origine: [...righe, sommano].join('\n'), ...celle(sommano) }
}

export function righeScansione(pagine: string[], numeri: readonly number[]) {
  const risultato = new Map<number, RigaScansione[]>()
  const ocr = new Set(numeri)
  let precedenti: string[] = []
  for (let i = 0; i < pagine.length; i++) {
    if (!ocr.has(i + 1)) {
      precedenti = []
      continue
    }
    const righe = pagine[i].split(/\r?\n/).map(s => s.trim()).filter(Boolean)
    if (!righe.some(s => chiusura.test(s))) {
      // Anche una pagina senza totali può aprire una voce su due pagine.
      // Evitare di trascinare una copertina o una tabella di righe semplici.
      const prossima = ocr.has(i + 2) ? pagine[i + 1]?.split(/\r?\n/) ?? [] : []
      const chiude = prossima.findIndex(s => chiusura.test(s))
      const ultima = righe.findIndex(r => avvio(pulisciInizio(r)))
      const continua = ultima >= 0 && chiude >= 0 && !prossima.slice(0, chiude).some(r => avvio(pulisciInizio(r)))
      precedenti = continua ? righe.slice(ultima) : []
      if (continua) risultato.set(i, [])
      continue
    }
    const voci: RigaScansione[] = []
    for (const riga of righe) {
      if (!chiusura.test(riga)) {
        precedenti.push(riga)
        continue
      }
      const letta = voce(precedenti, riga)
      if (letta) voci.push(letta)
      precedenti = []
    }
    // Riprendere la descrizione nella pagina successiva solo se è iniziata
    // una nuova voce. In particolare non portare in avanti piè di pagina.
    if (!precedenti.some(r => avvio(pulisciInizio(r)))) precedenti = []
    if (voci.length) risultato.set(i, voci)
  }
  return risultato
}
