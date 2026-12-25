import type { VoceAnalizzata } from '../document-intelligence/preventivo-items'
import type { ContestoTecnicoDocumento, DocumentRow } from './types'
import { totaleVoceAnalizzata } from './voci-analizzate'

export function origineComputo(c?: ContestoTecnicoDocumento): string {
  return [
    c?.foglioExcel && 'Foglio «' + c.foglioExcel + '»',
    c?.rigaExcel && 'Riga ' + c.rigaExcel,
    c?.paginaPdf && 'Pagina ' + c.paginaPdf,
    c?.numeroVoce && 'Voce ' + c.numeroVoce,
  ].filter(Boolean).join(' · ')
}

export function controlloRichiesto(v: VoceAnalizzata): boolean {
  if (v.contestoTecnicoDocumento?.daScansione && !v.contestoTecnicoDocumento.quantitaConfermata) return true
  if (!Number.isFinite(v.quantita) || !v.unita?.trim() || v.contestoTecnicoDocumento?.avvisoQuantita) return true
  if (v.quantita! <= 0 && !v.contestoTecnicoDocumento?.quantitaConfermata) return true
  return v.totale != null && v.prezzo != null &&
    Math.abs(v.quantita! * v.prezzo - v.totale) > 0.010001
}

export function quantitaInserita(valore: string): number | undefined {
  const testo = valore.trim()
  if (!/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(testo)) return undefined
  const n = Number(testo.replace(',', '.'))
  return Number.isFinite(n) ? n : undefined
}

export type CorrezioneScansione = Pick<VoceAnalizzata, 'codice' | 'descrizione' | 'prezzo'>

export function segnalaScansione(v: VoceAnalizzata): VoceAnalizzata {
  const contesto = v.contestoTecnicoDocumento
  return { ...v, contestoTecnicoDocumento: {
    ...contesto, daScansione: true, quantitaConfermata: false,
    avvisoQuantita: contesto?.avvisoQuantita || 'Verifica i dati letti dalla scansione sul documento originale.',
  } }
}

export function confermaMisura(v: VoceAnalizzata, quantita: number, unita: string, correzione?: CorrezioneScansione) {
  const contesto = v.contestoTecnicoDocumento
  if (contesto?.daScansione) {
    if (!correzione?.descrizione.trim() || (correzione.prezzo != null && !Number.isFinite(correzione.prezzo))) {
      throw new Error('Verifica descrizione e prezzo della riga scansionata.')
    }
    v = { ...v, codice: correzione.codice?.trim() || undefined, descrizione: correzione.descrizione.trim(), prezzo: correzione.prezzo }
  }
  const um = unita.trim()
  const totale = v.prezzo == null ? undefined : quantita * v.prezzo
  if (!um || !Number.isFinite(quantita) || (totale != null && !Number.isFinite(totale))) {
    throw new Error('Verifica la quantità e l’unità di misura.')
  }
  return {
    ...v, quantita, unita: um, unita_misura: um, totale, importoCoerente: undefined,
    contestoTecnicoDocumento: {
      ...contesto, avvisoQuantita: undefined, quantitaConfermata: true,
      quantitaOriginale: contesto?.quantitaOriginale ?? String(v.quantita ?? ''),
      totaleDocumento: contesto?.totaleDocumento ?? v.totale,
    },
  }
}

export function sommaComputo(voci: readonly VoceAnalizzata[]) {
  return voci.reduce((somma, v) => somma + totaleVoceAnalizzata(v), 0)
}

// L'archivio semplice registra il solo importo. Un foglio incompleto non deve
// produrre un totale parziale, né prevalere sul totale degli altri fogli scelti.
export function totaleFogliComputo(rows: readonly DocumentRow[], fogli: readonly string[],
  leggiTotale: (righe: (string | number)[][]) => number | null): number | null {
  let totale = 0
  for (const foglio of fogli) {
    const righe = rows.filter(r => r.contestoTecnicoDocumento?.foglioExcel === foglio)
    const voci = righe.filter(r => r.rowType === 'voce')
    if (!voci.length && fogli.length > 1) return null
    if (voci.some(v => v.contestoTecnicoDocumento?.avvisoQuantita)) return null
    const dichiarato = leggiTotale(righe.filter(r => r.rowType === 'altro').map(r => [
      r.codice ?? '', r.descrizione, r.unitaMisura ?? '', r.quantita ?? '', r.prezzoUnitario ?? '', r.totale ?? '',
    ]))
    if (dichiarato !== null) {
      totale += dichiarato
      continue
    }
    if (!voci.length) return null
    for (const v of voci) {
      if (v.quantita == null || (v.totale == null && v.prezzoUnitario == null)) return null
      totale += v.totale ?? v.quantita * v.prezzoUnitario!
    }
  }
  return totale > 0 && Number.isFinite(totale) ? totale : null
}

// Due piani possono legittimamente avere gli stessi lavori. Segnalare le copie
// complete, senza scartare voci ripetute o decidere quale prezzo usare.
export function fogliRipetuti(righe: readonly DocumentRow[]): string[] {
  const gruppi = new Map<string, string[]>()
  for (const r of righe) {
    const nome = r.contestoTecnicoDocumento?.foglioExcel
    if (!nome || r.rowType !== 'voce') continue
    const voci = gruppi.get(nome) ?? []
    voci.push(JSON.stringify([r.descrizione.trim().toLowerCase(), r.unitaMisura?.toLowerCase(), r.quantita]))
    gruppi.set(nome, voci)
  }
  const primi = new Map<string, string>()
  const avvisi: string[] = []
  for (const [nome, voci] of gruppi) {
    const chiave = voci.join('\n')
    const primo = primi.get(chiave)
    if (primo) avvisi.push('«' + primo + '» e «' + nome + '» hanno le stesse lavorazioni e quantità (' + voci.length + ').')
    else primi.set(chiave, nome)
  }
  return avvisi
}
