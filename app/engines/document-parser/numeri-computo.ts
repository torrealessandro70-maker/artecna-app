// Sono ammessi solo numeri interi o decimali, eventualmente raggruppati
// a migliaia. Non eliminare caratteri interni: "2 x 3" non è "23".
export function numeroComputo(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value !== 'string') return undefined
  const testo = value.trim().replace(/^€\s*|\s*€$/g, '').replace(/^−/, '-')
    .replace(/[\u00a0\u202f]/g, ' ')
  let numero: string
  if (/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(testo)) {
    numero = testo.replace(',', '.')
  } else if (/^[+-]?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(testo)) {
    numero = testo.replace(/\./g, '').replace(',', '.')
  } else if (/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(testo)) {
    numero = testo.replace(/,/g, '')
  } else if (/^[+-]?\d{1,3}(?: \d{3})+(?:[.,]\d+)?$/.test(testo)) {
    numero = testo.replace(/ /g, '').replace(',', '.')
  } else {
    return undefined
  }
  const valore = Number(numero)
  return Number.isFinite(valore) ? valore : undefined
}

export function leggiQuantitaComputo(value: unknown): { quantita?: number; avvisoQuantita?: string } {
  const testo = String(value ?? '').trim()
  if (!testo) return { avvisoQuantita: 'Quantità mancante. Inseriscila dal computo.' }
  if (!testo.includes('€')) {
    const quantita = numeroComputo(value)
    if (quantita !== undefined) {
      if (typeof value === 'string' && /^[+-]?[1-9]\d{0,2}\.\d{3}$/.test(testo)) {
        return { quantita, avvisoQuantita: 'Punto decimale o separatore delle migliaia? Verifica la quantità.' }
      }
      return { quantita }
    }
    const fattori = testo.split(/[x×*]/i)
    if (fattori.length >= 2 && fattori.length <= 4) {
      let prodotto = 1
      for (const fattore of fattori) {
        const numero = numeroComputo(fattore)
        if (numero === undefined) return { avvisoQuantita: 'Misure non leggibili. Verifica la quantità.' }
        prodotto *= numero
      }
      if (Number.isFinite(prodotto)) {
        return { quantita: prodotto, avvisoQuantita: 'Quantità ricavata da un prodotto di misure. Conferma il risultato.' }
      }
    }
  }
  return { avvisoQuantita: 'Quantità non riconosciuta. Verifica il valore originale.' }
}
