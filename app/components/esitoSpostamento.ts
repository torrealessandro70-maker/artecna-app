import type { EsitoRimozione } from '../engines/photo-storage/spostamento'

// Il browser può accettare la rimozione e poi impedire la rilettura.
// In quel caso il file non è né un errore né una cancellazione verificata.
export function esitoSpostamento(
  riepilogo: string, nomi: readonly string[], totale: number, daCartella: boolean,
  { eliminati, daVerificare = [], motivo }: EsitoRimozione
) {
  const verificati = totale - nomi.length + eliminati.length
  const distinti = new Set([...eliminati, ...daVerificare])
  const restanti = nomi.filter(nome => !distinti.has(nome))
  const conteggio = daVerificare.length
    ? verificati > 0 && 'File eliminati e verificati · ' + verificati
    : 'File eliminati e verificati · ' + verificati + ' su ' + totale
  const testo = [riepilogo, conteggio, motivo].filter(Boolean).join(' · ')
  const interrotto = Boolean(motivo || restanti.length)
  const singolo = daVerificare.length === 1
  const istruzioni = daVerificare.length ? [
    'Il browser ha eseguito il comando di eliminazione senza segnalare errori.',
    singolo ? 'ARTECNA non ha potuto verificare se il file è ancora presente.'
      : 'ARTECNA non ha potuto verificare se i file sono ancora presenti.',
    daCartella ? 'Apri la cartella di origine in Esplora file,' : 'Apri la Galleria,',
    singolo ? 'premi F5 e cerca il file per nome.' : 'premi F5 e cerca i file per nome.',
  ].join(' ') : ''
  return { testo, interrotto, istruzioni, restanti, daVerificare }
}

export type RiepilogoSpostamento = ReturnType<typeof esitoSpostamento>
