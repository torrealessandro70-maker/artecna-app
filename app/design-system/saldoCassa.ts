import { centesimi, dataValida, type Fonti, type Periodo } from '../engines/contabilita-ditta/riepilogo'
import type { ExtraM1 } from '../engines/contabilita-ditta/contabilitaGenerale'
import { pagamentoDocumentatoSpesa } from '../engines/contabilita-ditta/speseAziendali'
import { contanti } from '../home/prospettoIncassi'
import { seleziona, type Modello } from './contratti'
import { pagamentiPersonale, usciteAziendali } from './indicatoriDirezionali'

const categorieFiscali = new Set([
  'INPS titolare', 'INPS dipendenti', 'INAIL', 'Cassa Edile', 'Altri contributi del personale',
  'IVA', 'IRPEF', 'Ritenute', 'F24', 'Imposte e tributi',
])

function somma(...valori: (number | null)[]) {
  let n = 0
  for (const valore of valori) {
    if (valore === null || !Number.isSafeInteger(valore) || !Number.isSafeInteger(n + valore)) return null
    n += valore
  }
  return n
}

// Tutte le categorie, indipendentemente dal filtro del registro spese.
// Il modello contiene già i singoli versamenti al netto delle compensazioni.
export function saldoCassa(d: Modello, fonti: Fonti, extra: ExtraM1, periodo: Periodo, autore?: string) {
  const nelPeriodo = (data: string) => data >= periodo.da && data <= periodo.a
  const entrate = d.incassiClienti?.totale ?? null
  const operai = seleziona(d, pagamentiPersonale)
  const personale = operai.righe.some(r => r.importo === null || r.importo <= 0) ? null : operai.centesimi
  const pagamenti = seleziona(d, usciteAziendali)
  const archivio = extra.spese?.archivio
  const spese = new Map(archivio?.spese.map(s => [s.id, s]))
  const documenti = new Set<string>()
  let duplicati = false, f24 = 0, altriTributi = 0, numeroF24 = 0
  for (const r of pagamenti.righe) {
    const s = spese.get(r.id)
    if (!s || r.importo === null) return null
    const chiavi = [s.id, s.documentale?.sha256, s.documentale?.identita].filter(Boolean) as string[]
    if (chiavi.some(k => documenti.has(k))) duplicati = true
    chiavi.forEach(k => documenti.add(k))
    if (s.documentale?.f24?.tipo === 'quietanza') {
      f24 += r.importo
      numeroF24++
    } else if (s.trattamento === 'tributo' || categorieFiscali.has(s.categoria)) {
      altriTributi += r.importo
    }
  }
  const spesePagate = duplicati ? null : pagamenti.centesimi
  const altreSpese = somma(spesePagate, -f24, -altriTributi)
  const daControllare = [...spese.values()].filter(s => {
    if (s.archiviata || s.fonte !== 'autonoma') return false
    const { nonDatato } = pagamentoDocumentatoSpesa(s)
    if (nonDatato === null) return s.dal <= periodo.a && s.al >= periodo.da
    return nonDatato > 0 && (!s.dataPagamento || nelPeriodo(s.dataPagamento))
  })
  const scadenze = extra.scadenze.righe.filter(s => !s.archiviataAt && s.includiNeiTotali &&
    (s.stato === 'Pagato' || (centesimi(s.importoPagato) ?? 0) > 0) &&
    (!s.dataPagamento || nelPeriodo(s.dataPagamento)))
  const registro = fonti.fatture_emesse.rimborsi
  const ids = new Set(d.incassiClienti?.righe.map(r => r.id))
  const rimborsiValidi = registro && registro.autore === autore && registro.impresa === archivio?.impresa &&
    registro.movimenti.every(m => {
      if (!dataValida(m.data) || !Number.isSafeInteger(m.centesimi) || m.centesimi <= 0 || ids.has(m.id)) return false
      ids.add(m.id)
      return true
    })
  const resi = rimborsiValidi ? registro.movimenti.filter(m => nelPeriodo(m.data)) : null
  const rimborsi = resi && somma(...resi.map(m => m.centesimi))
  const uscite = somma(personale, spesePagate, rimborsi)
  const saldo = uscite === null ? null : somma(entrate, -uscite)
  // Scenario separato. Non attribuire a un giorno di cassa il cumulativo di una fattura.
  const fornitori = d.fornitoriCompleti ? somma(d.fornitori.pagato) : null
  const stima = fornitori === null ? null : somma(saldo, -fornitori)
  const acconti = contanti(fonti.acconti_cantiere, periodo, d.incassiClienti ?? null)
  const storici = fonti.incassi_non_fatturati.righe.filter(r => dataValida(r.data_incasso) && nelPeriodo(r.data_incasso))
  return {
    entrate, uscite, saldo, personale, spesePagate, rimborsi, resi, altreSpese,
    f24: spesePagate === null ? null : f24, numeroF24,
    altriTributi: spesePagate === null ? null : altriTributi,
    fornitori, stima, duplicati, operaiSenzaData: operai.nonDatati.length,
    speseDaControllare: daControllare.length, scadenzePagate: scadenze.length,
    accontiEsclusi: acconti?.length, storiciEsclusi: storici.length,
  }
}
