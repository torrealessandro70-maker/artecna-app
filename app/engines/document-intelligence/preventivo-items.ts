import { righeScansione, type RigaScansione } from './righe-scansione'
import type { ContestoTecnicoDocumento } from '../document-parser/types'
import { leggiQuantitaComputo, numeroComputo } from '../document-parser/numeri-computo'

export type VoceAnalizzata = {
  codice?: string
  descrizione: string
  quantita?: number
  unita?: string
  prezzo?: number
  totale?: number
  importoCoerente?: boolean
  testoOrigine?: string
  contestoTecnicoDocumento?: ContestoTecnicoDocumento
}

const unita = String.raw`(?:mq\/cm|mq|mc|m[23²³]?|ml|cm|mm|kg|g|t|lt|l|cad\.?|c\.u\.?|pz|nr\.?|n\.|h|ora|ore|a\s+corpo|a\.c\.|corpo)`
const numero = String.raw`[+\-−]?(?:\d+(?:[.,]\d+)*|[.,]\d+)`
const quantita = String.raw`(?:${numero}(?:\s*[x×*+/]\s*${numero}){0,3}|[-—–?]|n\.?d\.?)`
const importo = String.raw`(?:€\s*)?${numero}`
const progressivo = String.raw`(\d{1,6}(?:\s*\/\s*\d{1,6})?)[.)]?\s+(?=[\p{L}])`
const inizioVoce = new RegExp('^' + progressivo, 'u')
const metadato = /^(?:totale\b|subtotale\b|parziale\b|iva\b|acconto\b|saldo\b|stato avanzamento|sal\b|imponibile\b|a riportare|riporto\b|pagamenti\b|pagina\b|pag\.)/i
const intestazione = /^(?:computo metrico|preventivo\b|artecna\b|offerta economica|(?:n\b|nr\b|num\b|codice|tariffa|descrizione|voce).*\b(?:descrizione|quantit[àa]|q\.?\s*t[àa]|prezzo unitario|importo))/i
const riferimento = /^(SIC\d{2}[_.][\dA-Z.]+)\s*(?:[|–-]\s*)?/i
const sommano = /\bSOMMANO[.:\s]*$/i
const fineRiga = String.raw`(?=$|\s+(?:${progressivo}|€|(?:${numero}\s+)?totale\b|iva\b|artecna\b|sommano\b|acconto\b|saldo\b|pag\.))`
// Anche un PDF senza ritorni a capo può contenere più voci consecutive.
// Il numero della voce successiva non è una colonna economica della precedente.
const fineVoce = new RegExp(
  String.raw`(?:^|\s)(${unita})\s*(${quantita})(?:\s+(${importo})(?:\s+(${importo}))?)?(?:\s*€)?${fineRiga}`, 'giu',
)
const senzaQuantita = new RegExp(String.raw`(?:^|\s)(${unita})\s+(€\s*${numero}|${numero}\s*€(?=\s+\S+\s*€$|$))(?:\s+(${importo}))?(?:\s*€)?$`, 'iu')
const unitaIsolata = new RegExp('^' + unita + '$', 'i')
const unitaFinale = new RegExp(String.raw`(?:^|\s)(${unita})$`, 'i')
const quantitaFinale = new RegExp(String.raw`(?:^|\s)${unita}\s+${quantita}$`, 'i')
const valoriSeparati = new RegExp(String.raw`^${quantita}(?:\s+${importo}){1,2}\s*€?$`, 'i')
const soloNumero = /^\d+(?:\s*\/\s*\d+)?$/
const dimensione = /(?:\bspessore|\bsp\.|larghezza|lunghezza|altezza|dimensioni|diametro)\s*(?:di)?$/i
const rigaDiMisura = /^(?:misure?\b|dimensioni\b|\d+(?:[.,]\d+)?\s*[x×*]\s*\d)|\s[+\-]?\d+[.,]\d+\s+[+\-]?\d+[.,]\d+$/i

type Campi = { descrizione: string; um: string; q: string; prezzo?: string; totale?: string }

function daCelle(riga: string): Campi | undefined {
  // Conservare le celle vuote. Saltarne una sposterebbe il prezzo nella quantità.
  const celle = riga.split('|').map(s => s.trim())
  let i = celle.findIndex((v, j) => j > 0 && unitaIsolata.test(v))
  // La griglia con separatori conserva anche U.M. libere o assenti.
  if (i < 0) {
    const colonna = soloNumero.test(celle[0]) ? 2 : 1
    const coda = celle.slice(colonna + 1)
    if (coda.length >= 2 && coda.length <= 3 && coda.some(v => numeroComputo(v) !== undefined)
        && /^[\p{L}²³./\s-]{0,20}$/u.test(celle[colonna] || '')) i = colonna
  }
  if (i < 1 || i + 1 >= celle.length) return
  const [q, prezzo, totale] = celle.slice(i + 1)
  return { descrizione: celle.slice(0, i).join(' ').trim(), um: celle[i], q, prezzo, totale }
}

function separaDescrizione(testo: string, precedente: number) {
  // Le intestazioni incorporate (es. telefono e partita IVA) possono precedere
  // il progressivo nello stesso frammento di testo restituito da PDF.js.
  const numeri = [...testo.matchAll(new RegExp(String.raw`(?:^|\s)${progressivo}`, 'gu'))]
  const primo = numeri[0]
  const indice = primo?.index === 0 ? primo : !intestazione.test(testo) ? undefined :
    numeri.find(m => Number(m[1]) === precedente + 1) ??
    numeri.find(m => Number(m[1]) > precedente && !/^(?:cm|mm|m|kg|P\.IVA)\b/i.test(testo.slice(m.index! + m[0].length)))
  const numeroVoce = indice?.[1]
  const dopoNumero = indice ? testo.slice(indice.index! + indice[0].length).trim() : testo
  const codice = dopoNumero.match(riferimento)?.[1]
  return { numeroVoce, codice, descrizione: dopoNumero.replace(riferimento, '').trim() }
}

// Firma compatibile anche con le varianti. Il convertitore del computo è
// condiviso con Excel per non trasformare testi o quantità mancanti in zero.
export function parsePreventivoItems(text: string, _parseNumero: (value: string) => number, pdf = false, pagineOcr: readonly number[] = []): VoceAnalizzata[] {
  const voci: VoceAnalizzata[] = []
  let precedente = 0
  let tabella = false
  let prevedeTotale = false
  let descrizioneSospesa = ''
  let misure: string[] = []
  const pagine = text.split('\f')
  const scansioni = pagineOcr.length ? righeScansione(pagine, pagineOcr) : undefined
  pagine.forEach((pagina, paginaIndex) => {
    const aggiungi = (campi: Campi, origine: string, scansione?: RigaScansione) => {
      const riepilogo = sommano.test(campi.descrizione)
      const prefisso = campi.descrizione.replace(sommano, '').trim()
      const sospesa = scansione || inizioVoce.test(prefisso) ? '' : descrizioneSospesa
      const testo = [sospesa, prefisso].filter(Boolean).join(' ')
      if (!testo || metadato.test(testo)) return
      const { numeroVoce, codice, descrizione } = scansione ?? separaDescrizione(testo, precedente)
      if (!descrizione || metadato.test(descrizione) || intestazione.test(descrizione)) return
      if (!scansione && !numeroVoce && !codice && !tabella && !origine.includes('|') && !riepilogo) return
      const totale = numeroComputo(campi.totale)
      // Un PDF appiattito può aver perso una cella vuota senza indicarne
      // la posizione. Non trasferire un possibile totale nel prezzo unitario.
      const incompleta = !scansione && prevedeTotale && !origine.includes('|') && campi.prezzo != null && totale === undefined
      const { quantita, avvisoQuantita } = incompleta
        ? { quantita: undefined, avvisoQuantita: 'Colonna mancante. Controlla la riga originale, inserisci la quantità e verifica il prezzo in bozza.' }
        : leggiQuantitaComputo(campi.q)
      const prezzo = incompleta ? undefined : numeroComputo(campi.prezzo)
      const importoCoerente = totale !== undefined && prezzo !== undefined && quantita !== undefined
        ? Math.abs(quantita * prezzo - totale) <= 0.010001 : undefined
      const contesto: ContestoTecnicoDocumento = {}
      if (numeroVoce) {
        precedente = Number(numeroVoce.split('/')[0])
        contesto.numeroVoce = numeroVoce
      }
      if (pdf || pagine.length > 1) contesto.paginaPdf = String(paginaIndex + 1)
      if (sospesa && misure.length) contesto.ubicazioneDimensioni = misure.join(' · ')
      if (totale !== undefined) contesto.totaleDocumento = totale
      if (avvisoQuantita) contesto.avvisoQuantita = avvisoQuantita
      else if (importoCoerente === false)
        contesto.avvisoQuantita = 'Il totale non coincide con quantità per prezzo. Verifica la voce.'
      if (contesto.avvisoQuantita && !incompleta) contesto.quantitaOriginale = campi.q
      voci.push({
        descrizione, unita: campi.um, quantita, prezzo, totale, codice, importoCoerente,
        testoOrigine: [sospesa, contesto.ubicazioneDimensioni, origine].filter(Boolean).join(' '),
        contestoTecnicoDocumento: contesto,
      })
      descrizioneSospesa = ''
      misure = []
    }
    const scansionate = scansioni?.get(paginaIndex)
    if (scansionate) {
      for (const riga of scansionate) aggiungi(riga, riga.origine, riga)
      return
    }
    const righe = pagina.split(/\r?\n/).map(x => x.trim().replace(/\s+/g, ' ').replace(/(\d)€/g, '$1 €')).filter(Boolean)
    // Una serie di misure prima di SOMMANO appartiene alla stessa voce,
    // anche quando il PDF ripete l'unità su ogni singola parete.
    const misureDelGruppo = new Set<number>()
    righe.forEach((riga, i) => {
      if (!/^sommano\b/i.test(riga)) return
      for (let j = i - 1; j >= 0; j--) {
        const prima = righe[j]
        if (inizioVoce.test(prima) || /^sommano\b/i.test(prima) || soloNumero.test(prima)) break
        if (rigaDiMisura.test(prima) || (quantitaFinale.test(prima) && !dimensione.test(prima.replace(quantitaFinale, ''))))
          misureDelGruppo.add(j)
      }
    })
    for (let i = 0; i < righe.length; i++) {
      let riga = righe[i]
      if (descrizioneSospesa && misureDelGruppo.has(i)) {
        misure.push(riga)
        continue
      }
      if (/\b(?:descrizione|lavorazion[ei]|tariffa|voce)\b.*(?:quantit[àa]|q\.?\s*t[àa]|u\.?m\.?)/i.test(riga)) {
        tabella = true
        prevedeTotale = /prezzo.*(?:totale|importo)/i.test(riga)
      }
      if (/^sommano[.:\s]*$/i.test(riga)) continue
      if (riga.includes('|')) {
        const campi = daCelle(riga)
        if (campi) { aggiungi(campi, riga); continue }
      }
      // Alcuni PDF emettono una riga di testo per ciascuna cella numerica.
      if (unitaFinale.test(riga)) {
        if (valoriSeparati.test(righe[i + 1] ?? '')) riga += ' ' + righe[++i]
        else if (numeroComputo(righe[i + 1]) !== undefined) riga += ' ' + righe[++i]
      }
      if (quantitaFinale.test(riga)) {
        for (let k = 0; k < 2 && numeroComputo(righe[i + 1]) !== undefined; k++) {
          if (soloNumero.test(righe[i + 1]) && /^[\p{L}]/u.test(righe[i + 2] ?? '') && !metadato.test(righe[i + 2])) break
          riga += ' ' + righe[++i]
        }
      }
      const mancante = riga.match(senzaQuantita) ??
        (!righe[i + 1] || inizioVoce.test(righe[i + 1]) ? riga.match(unitaFinale) : null)
      if (mancante && !riga.slice(0, mancante.index).match(fineVoce)) {
        aggiungi({ descrizione: riga.slice(0, mancante.index).trim(), um: mancante[1], q: '', prezzo: mancante[2], totale: mancante[3] }, riga)
        continue
      }
      let fine = 0
      for (const voce of riga.matchAll(fineVoce)) {
        const prefisso = riga.slice(fine, voce.index).trim()
        if (!voce[3] && dimensione.test(prefisso)) continue
        const inizio = fine
        fine = voce.index! + voce[0].length
        aggiungi({ descrizione: prefisso, um: voce[1], q: voce[2], prezzo: voce[3], totale: voce[4] },
          riga.slice(inizio, fine).trim())
      }
      if (fine) continue
      if (metadato.test(riga) || intestazione.test(riga)) continue
      if (descrizioneSospesa && rigaDiMisura.test(riga)) {
        misure.push(riga)
      } else if (inizioVoce.test(riga) || (riferimento.test(riga) && !soloNumero.test(descrizioneSospesa)) || soloNumero.test(riga)) {
        descrizioneSospesa = riga
        misure = []
      } else if ((descrizioneSospesa || tabella) && !/^[+\-]?\d/.test(riga))
        descrizioneSospesa = (descrizioneSospesa + ' ' + riga).trim()
    }
  })
  return voci
}
