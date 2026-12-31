export type EsitoCondivisione = 'condiviso' | 'scaricato' | 'annullato' | 'riprova'

// Il dispositivo riceve il solo allegato. La destinazione si sceglie nel menu di sistema.
export async function condividiVariante(file: File, sistema: Pick<Navigator, 'share' | 'canShare'>,
  scarica: (file: File) => void): Promise<EsitoCondivisione> {
  const files = [file]
  if (!sistema.share || !sistema.canShare?.({ files })) {
    scarica(file)
    return 'scaricato'
  }
  try {
    await sistema.share({ files, title: file.name.startsWith('ARTECNA_') ? 'Preventivo di variante ARTECNA' : 'Preventivo di variante' })
    return 'condiviso'
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') return 'annullato'
    // Alcuni dispositivi chiedono un nuovo tocco dopo la preparazione del PDF.
    if (e instanceof Error && e.name === 'NotAllowedError') return 'riprova'
    throw e
  }
}
