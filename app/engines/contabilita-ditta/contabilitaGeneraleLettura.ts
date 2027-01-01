import type { ClientLettura } from './lettura'
import { creaArchivioScadenziario } from './scadenziarioPersistenza'
import type { ExtraM1, FonteM1 } from './contabilitaGenerale'
import { testo, type Lettura, type Riga } from './riepilogo'
import { leggiPersonaleProtetto } from './personaleProtetto'
import { archivioSpese } from './speseAziendaliPersistenza'

// Proiezioni minime: niente PIN operai, note dei rapportini o fotografie.
export const COLONNE_M1: Record<Exclude<FonteM1, 'rapportino_prestazioni'>, string> = {
  spese_impresa: 'id,categoria,descrizione,importo,data_documento,fattura_id,riga_fattura_id',
  fatture_fornitori_righe: 'id,fattura_id',
  rapportini: 'id,data,versione_prestazioni,stato_operativo',
  timbrature: 'id,data,rapportino_id,prestazione_rapportino_id',
}
export async function leggiFonteM1(client: ClientLettura, fonte: Exclude<FonteM1, 'rapportino_prestazioni'>): Promise<Lettura> {
  if (!Object.hasOwn(COLONNE_M1, fonte)) return { stato: 'errore', righe: [], limite: 'Fonte diretta non consentita: usare il lettore personale protetto.' }
  const righe: Riga[] = [], ids = new Set<string>(); let attese: number | null = null
  try {
    for (let offset = 0; ; offset += 250) {
      const { data, count, error } = await client.from(fonte).select(COLONNE_M1[fonte], { count: 'exact' }).order('id', { ascending: true }).range(offset, offset + 249)
      if (error || !Array.isArray(data)) throw Error('Lettura non disponibile o non autorizzata; nessun ampliamento dei permessi.')
      if (!Number.isSafeInteger(count) || count === null || count < 0 || (attese !== null && count !== attese)) throw Error('Conteggio assente o variato durante la paginazione: aggiorna la fonte.')
      attese = count
      for (const r of data as unknown as Riga[]) { const id = testo(r.id); if (!id || ids.has(id)) throw Error('Identità assente o duplicata: lettura incompleta.'); ids.add(id); righe.push(r) }
      if (data.length < 250) { if (righe.length !== attese) throw Error('Copertura della lettura incompleta.'); return { stato: 'pronta', righe } }
    }
  } catch (e) { return { stato: righe.length ? 'parziale' : 'errore', righe, limite: e instanceof Error ? e.message : 'Lettura fallita.' } }
}
// Il quadro M1 controlla il nesso spesa → riga → fattura. Gli altri articoli
// non entrano nel calcolo. Ogni aggiornamento riparte dalle spese autorizzate.
async function collegamentiSpese(client: ClientLettura, spese: Lettura): Promise<Lettura> {
  const chiavi = [...new Set(spese.righe.map(r => testo(r.riga_fattura_id)).filter(Boolean))]
  const righe: Riga[] = []
  const letti = new Set<string>()
  const fonte = 'fatture_fornitori_righe'
  try {
    // Colonna UUID. Limita la lunghezza dell'URL anche per imprese con molte fatture.
    const passo = 60
    for (let i = 0; i < chiavi.length; i += passo) {
      const gruppo = chiavi.slice(i, i + passo)
      if (!gruppo.every(id => /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)))
        throw Error('Riferimento alla riga di acquisto non valido.')
      const { data, error, count } = await client.from(fonte)
        .select(COLONNE_M1[fonte], { count: 'exact' }).in('id', gruppo)
      if (error || !Array.isArray(data) || count !== data.length || count > gruppo.length)
        throw Error('Collegamenti delle spese non verificabili.')
      for (const r of data as unknown as Riga[]) {
        const id = testo(r.id)
        if (!gruppo.includes(id) || letti.has(id)) throw Error('Riga di acquisto inattesa o duplicata.')
        letti.add(id)
        righe.push(r)
      }
    }
    // Un riferimento mancante resta tale: il calcolo segnala la spesa da verificare.
    if (spese.stato !== 'pronta' || spese.limite) throw Error('Elenco delle spese incompleto.')
    return { stato: 'pronta', righe }
  } catch (e) {
    return { stato: righe.length ? 'parziale' : 'errore', righe,
      limite: e instanceof Error ? e.message : 'Lettura dei collegamenti non riuscita.' }
  }
}

/** Riusa esclusivamente SELECT e la RPC di elenco già autorizzata. Letture frazionate, non snapshot atomico. */
export async function leggiExtraM1(client: ClientLettura): Promise<ExtraM1> {
  const [speseImpresa, timbrature, scadenze, personale, spese] = await Promise.all([
    leggiFonteM1(client, 'spese_impresa').then(async elenco => ({
      spese_impresa: elenco, fatture_fornitori_righe: await collegamentiSpese(client, elenco),
    })),
    leggiFonteM1(client, 'timbrature'),
    (async () => { try { if (!client.rpc) throw Error('Scadenziario non disponibile'); return { righe: await creaArchivioScadenziario({ rpc: client.rpc.bind(client) }).elenco(true), errore: '' } } catch { return { righe: [], errore: 'Scadenziario non disponibile o non autorizzato. Apri lo scadenziario per verificare la fonte.' } } })(),
    leggiPersonaleProtetto(client),
    archivioSpese(client).elenco().then(archivio => ({ archivio, errore: '' })).catch(() => ({ archivio: null, errore: 'Registro spese autonome non disponibile o non autorizzato; nessun importo sostitutivo zero.' })),
  ])
  return { ...speseImpresa, timbrature, rapportino_prestazioni: personale.prestazioni, rapportini: personale.rapporti, scadenze, spese }
}
