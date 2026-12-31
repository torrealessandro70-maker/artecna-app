import type { DisponibilitaMateriale } from '../economia/fattureMateriali'

// Il campo stato della testata si riferisce ai movimenti di materiale.
// Nel Registro contiamo a parte le classificazioni documentali salvate.
export type ClassificazioneFattura = {
  voci: Set<string>
  righe: number
  storni: number
  totale?: number
  documentali: Set<string>
  personali?: Set<string>
  sospese?: number
  assegnate?: number | 'verifica' | null
}

export function contaClassificazione(
  elenco: Map<string, ClassificazioneFattura>, fatturaId: string,
  categoria: string | null | undefined, voce?: string, rigaId?: string
) {
  if (categoria !== 'spesa_generale' && categoria !== 'storno_escluso') return
  const f = elenco.get(fatturaId) ?? { voci: new Set<string>(), righe: 0, storni: 0, documentali: new Set<string>() }
  if (rigaId) f.documentali.add(rigaId)
  f.righe++
  if (categoria === 'storno_escluso') {
    f.storni++
    f.voci.add('Storni esclusi')
  } else {
    f.voci.add(voce || 'Spese generali')
  }
  elenco.set(fatturaId, f)
}

// Il lettore delle disponibilità restituisce quantità validate con sei decimali.
// Una riga documentale non può chiudere una seconda posizione come materiale.
export function contaAssegnate(f: ClassificazioneFattura, dati: Record<string, DisponibilitaMateriale>) {
  const righe = Object.values(dati)
  if (righe.length !== f.totale || f.documentali.size !== f.righe) return null
  for (const id of f.documentali) {
    if (!dati[id] || (!f.personali?.has(id) && dati[id].quantita_assegnata !== '0.000000')) return null
  }
  return righe.filter(r => !f.documentali.has(r.fattura_riga_id) && r.quantita_residua === '0.000000').length
}

export function statoClassificazione(f: ClassificazioneFattura) {
  const { totale, assegnate } = f
  if (assegnate === 'verifica') return { titolo: 'Verifica in corso…', completo: false }
  const concluse = f.righe + (assegnate ?? 0)
  if (totale == null || !Number.isSafeInteger(totale) || totale < concluse || !f.righe ||
      assegnate === null || (assegnate !== undefined && (!Number.isSafeInteger(assegnate) || assegnate < 0))) {
    return { titolo: 'Classificazione da verificare', completo: false }
  }
  if (f.sospese) return { titolo: 'Da verificare · ' + f.sospese + ' su ' + totale, completo: false }
  const completo = concluse === totale
  const titolo = completo ? 'Completata' : assegnate !== undefined ? 'In corso'
    : f.storni ? 'Righe classificate' : 'Spese classificate'
  return { titolo: titolo + ' · ' + concluse + ' su ' + totale, completo }
}

export function dettaglioClassificazione(f: ClassificazioneFattura) {
  const parti: string[] = []
  if (typeof f.assegnate === 'number') {
    parti.push(f.assegnate === 1 ? '1 assegnata' : f.assegnate + ' assegnate')
  }
  const spese = f.righe - f.storni - (f.personali?.size ?? 0)
  if (spese && (parti.length || f.storni)) parti.push(spese === 1 ? '1 spesa' : spese + ' spese')
  if (f.storni) parti.push(f.storni === 1 ? '1 esclusa' : f.storni + ' escluse')
  return [...parti, ...f.voci].join(' · ')
}
