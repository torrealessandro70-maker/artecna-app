// Il campo stato della testata si riferisce ai movimenti di materiale.
// Nel Registro contiamo a parte le classificazioni documentali salvate.
export type ClassificazioneFattura = {
  voci: Set<string>
  righe: number
  storni: number
  totale?: number
}

export function contaClassificazione(
  elenco: Map<string, ClassificazioneFattura>, fatturaId: string,
  categoria: string | null | undefined, voce?: string
) {
  if (categoria !== 'spesa_generale' && categoria !== 'storno_escluso') return
  const f = elenco.get(fatturaId) ?? { voci: new Set<string>(), righe: 0, storni: 0 }
  f.righe++
  if (categoria === 'storno_escluso') {
    f.storni++
    f.voci.add('Storni esclusi')
  } else {
    f.voci.add(voce || 'Spese generali')
  }
  elenco.set(fatturaId, f)
}

export function statoClassificazione(f: ClassificazioneFattura) {
  const totale = f.totale
  const titolo = f.storni ? 'Righe classificate' : 'Spese classificate'
  if (totale == null || !Number.isSafeInteger(totale) || totale < f.righe || !f.righe) {
    return { titolo: 'Classificazione da verificare', completo: false }
  }
  return {
    titolo: titolo + ' · ' + f.righe + ' su ' + totale,
    completo: f.righe === totale,
  }
}
