import type { ClientLettura } from './lettura'
import { creaArchivioScadenziario } from './scadenziarioPersistenza'
import { FONTI_M1, type ExtraM1, type FonteM1 } from './contabilitaGenerale'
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
/** Riusa esclusivamente SELECT e la RPC di elenco già autorizzata. Letture frazionate, non snapshot atomico. */
export async function leggiExtraM1(client: ClientLettura): Promise<ExtraM1> {
  const [fonti, scadenze, personale, spese] = await Promise.all([
    Promise.all(FONTI_M1.filter((f): f is Exclude<FonteM1, 'rapportini' | 'rapportino_prestazioni'> => f !== 'rapportini' && f !== 'rapportino_prestazioni').map(async f => [f, await leggiFonteM1(client, f)] as const)),
    (async () => { try { if (!client.rpc) throw Error('Scadenziario non disponibile'); return { righe: await creaArchivioScadenziario({ rpc: client.rpc.bind(client) }).elenco(true), errore: '' } } catch { return { righe: [], errore: 'Scadenziario non disponibile o non autorizzato. Apri lo scadenziario per verificare la fonte.' } } })(),
    leggiPersonaleProtetto(client),
    archivioSpese(client).elenco().then(archivio => ({ archivio, errore: '' })).catch(() => ({ archivio: null, errore: 'Registro spese autonome non disponibile o non autorizzato; nessun importo sostitutivo zero.' })),
  ])
  return { ...Object.fromEntries(fonti) as Record<FonteM1, Lettura>, rapportino_prestazioni: personale.prestazioni, rapportini: personale.rapporti, scadenze, spese }
}
