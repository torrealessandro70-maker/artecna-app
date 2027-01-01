import type { RigaApertura } from './aperturaFornitore'
import { attiva, coerente, salvaPersonale, type AttesaPersonale, type SceltaPersonale, type SpesaPersonale } from './spesePersonali'
import { uuidFattura, type DisponibilitaMateriale } from '../economia/fattureMateriali'

export type VoceSelezione = { numero: number; descrizione: string; attesa: AttesaPersonale }
export type AnteprimaPersonale = {
  voci: VoceSelezione[]
  escluse: string[]
  totale: number
}

export function suggerimentiPrivati(cantieri: {nome?: string; destinazione_amministrativa?: string | null}[],
  registro?: ReadonlyMap<string,SpesaPersonale>) {
  const nomi = new Map<string,string>()
  function aggiungi(nome?: string) {
    const n = nome?.trim()
    if (n && n.length <= 100) nomi.set(n.toLocaleLowerCase('it-IT'), n)
  }
  for (const c of cantieri) if (c.destinazione_amministrativa === 'archivio_acquisti_personali') aggiungi(c.nome)
  const archivi = nomi.size
  if (!archivi && registro) for (const v of registro.values()) if (v.tipo === 'personale') aggiungi(v.riferimento)
  const elenco = Array.from(nomi.values())
  return { elenco, suggerimento: elenco.length === 1 ? elenco[0] : '' }
}

export function anteprimaPersonale(fattura: string, righe: RigaApertura[], ids: string[],
  disponibilita: Record<string, DisponibilitaMateriale>, personali: ReadonlyMap<string,SpesaPersonale>,
  bloccata: (id:string) => string | undefined): AnteprimaPersonale {
  const richieste = new Set(ids)
  if (new Set(righe.map(r => r.id)).size !== righe.length || richieste.size !== ids.length)
    throw Error('Selezione cambiata. Riapri la fattura.')
  const voci: VoceSelezione[] = [], escluse: string[] = []
  let totale = 0
  for (const [indice, r] of righe.entries()) {
    if (!richieste.delete(r.id)) continue
    const id = r.id, d = disponibilita[id], voce = personali.get(id)
    if (voce && (voce.fattura_id !== fattura || voce.riga_id !== id))
      throw Error('Storico non coerente. Riapri la fattura.')
    const importo = Number(r.totale_riga)
    const numero = indice + 1
    const motivo = r.fattura_id !== fattura || !d || d.fattura_riga_id !== id ? 'Dati da verificare' :
      attiva(voce) ? 'Già in archivio personale' :
      Number(d.quantita_assegnata) !== 0 ? 'Già assegnata in tutto o in parte' :
      !Number.isFinite(importo) || importo <= 0 || !(Number(r.quantita) > 0) || !(Number(r.prezzo_unitario) >= 0)
        ? 'Importo o quantità non validi' :
      r.categoria_economica || r.cantiere_id || r.cantiere?.trim() ? 'Già classificata o collegata' : bloccata(id)
    if (motivo) {
      escluse.push('Riga ' + numero + ' · ' + motivo)
      continue
    }
    voci.push({ numero, descrizione: r.descrizione || 'Riga fattura',
      attesa: { fattura, id, revisione: voce?.revisione ?? 0, totale: importo, assegnata: 0, categoria: r.categoria_economica ?? null } })
    totale += importo
  }
  if (richieste.size) throw Error('Selezione cambiata. Riapri la fattura.')
  return { voci, escluse, totale }
}

// Il registro ha una transazione per riga. Non reinviare una richiesta con esito incerto.
export async function salvaSelezionePrivata(client: Parameters<typeof salvaPersonale>[0],
  voci: VoceSelezione[], scelta: SceltaPersonale, corrente: () => boolean) {
  if (!voci.length || !coerente(scelta) || scelta.tipo === 'ripristina' || (voci.length > 1 && scelta.uscita !== null) ||
    !uuidFattura(voci[0].attesa.fattura) || voci.some(({attesa:a}) => !uuidFattura(a.id) ||
      !Number.isSafeInteger(a.revisione) || a.revisione < 0 || !Number.isFinite(a.totale) || a.totale <= 0) ||
    new Set(voci.map(v => v.attesa.id)).size !== voci.length || voci.some(v => v.attesa.fattura !== voci[0].attesa.fattura ||
      v.attesa.assegnata !== 0 || (v.attesa.categoria !== null && v.attesa.categoria !== ''))) throw Error('Controlla le righe prima di salvare.')
  const salvate: SpesaPersonale[] = []
  for (const voce of voci) {
    if (!corrente()) return {salvate, errore: 'Scheda chiusa. Verifica le registrazioni.'}
    try {
      salvate.push(await salvaPersonale(client, voce.attesa, scelta))
    } catch (e) {
      return {salvate, errore: 'Verifica la riga ' + voce.numero + '. ' +
        (e instanceof Error ? e.message : 'Esito non verificato.') +
        ' Le righe successive non sono state inviate.'}
    }
  }
  return {salvate, errore: ''}
}
