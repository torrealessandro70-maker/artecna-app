import type { ClientLettura } from '../engines/contabilita-ditta/lettura'
import { preparaArchivioIva, type ArchivioIva } from '../engines/contabilita-ditta/prospettoIva'
import { uuidFattura } from '../engines/economia/fattureMateriali'
import type { RigaApertura } from '../engines/fatture/aperturaFornitore'
import { esclusioniPrivate } from '../engines/fatture/esclusioniPrivate'
import { attiva, leggiPersonali } from '../engines/fatture/spesePersonali'
import { leggiInterventi, perRiga } from '../engines/interventi/chiamate'
import type { Modello } from './contratti'
import type { Esclusioni } from './risultatoImpresa'

const problema = 'Quote personali non verificabili'
async function dettagli(client: ClientLettura, ids: string[], signal: AbortSignal) {
  const campi = 'id,fattura_id,numero_riga,quantita,totale_riga,categoria_economica'
  const gruppi = new Map(ids.map(id => [id, [] as RigaApertura[]]))
  const viste = new Set<string>()
  let attese: number | undefined
  do {
    const { data, error, count } = await client.from('fatture_fornitori_righe')
      .select(campi, { count: 'exact' }).in('fattura_id', ids).order('id')
      .range(viste.size, viste.size + 499).abortSignal(signal)
    if (signal.aborted || error || !Array.isArray(data) || !data.length || count == null ||
        !Number.isSafeInteger(count) || count < viste.size + data.length ||
        (attese !== undefined && attese !== count)) throw Error(problema)
    attese = count
    for (const r of data) {
      const gruppo = gruppi.get(r.fattura_id)
      if (!gruppo || !uuidFattura(r.id) || viste.has(r.id)) throw Error(problema)
      viste.add(r.id)
      gruppo.push(r)
    }
  } while (viste.size < attese)
  return gruppi
}

// L'archivio documentale resta integro. Si scaricano gli XML solo dei documenti
// con pagato noto e righe private, mai quelli di tutti i fornitori.
export async function leggiEsclusioni(client: ClientLettura | undefined, quadro: Modello['fornitori'],
  iva: ArchivioIva, signal: AbortSignal): Promise<Esclusioni> {
  const esito = new Map<string, NonNullable<ReturnType<typeof esclusioniPrivate>>>()
  const pagate = quadro.righe.filter(r => r.pagato && r.pagato > 0)
  if (!pagate.length) return esito
  if (!client?.rpc || signal.aborted) throw Error(problema)
  const db = { rpc: client.rpc.bind(client) }
  const personali = await leggiPersonali(db)
  const interessate = new Set([...personali.values()].filter(attiva).map(v => v.fattura_id))
  const documenti = new Map(pagate.filter(r => interessate.has(String(r.fattura.id))).map(r => [String(r.fattura.id), r]))
  if (!documenti.size) return esito
  if (signal.aborted) throw Error(problema)
  const impieghi = perRiga((await leggiInterventi(db)).materiali)
  const indice = new Map(iva.documenti.filter(d => d.fonte === 'fatture_fornitori').map(d => [d.id, d]))
  const tutti = [...documenti.keys()]
  for (let i = 0; i < tutti.length; i += 25) {
    if (signal.aborted) throw Error(problema)
    const ids = tutti.slice(i, i + 25)
    const [{ data, error }, gruppi] = await Promise.all([
      client.from('fatture_fornitori').select('id,xml_testo').in('id', ids).abortSignal(signal),
      dettagli(client, ids, signal),
    ])
    if (signal.aborted || error || !Array.isArray(data) || data.length !== ids.length) throw Error(problema)
    for (const { id, xml_testo } of data) {
      const doc = documenti.get(id)
      const originale = indice.get(id)
      const righe = gruppi.get(id)
      if (!doc?.totale || !originale || !righe?.length || esito.has(id) ||
          (xml_testo != null && typeof xml_testo !== 'string')) throw Error(problema)
      const xml = xml_testo?.trim() || null
      if (xml) {
        const [verifica] = preparaArchivioIva({
          fatture_emesse: { stato: 'pronta', righe: [] },
          fatture_fornitori: { stato: 'pronta', righe: [{ ...doc.fattura, xml_testo: xml }] },
        }).documenti
        if (!verifica?.identita || verifica.identita !== originale.identita || verifica.iva !== originale.iva) throw Error(problema)
      } else if (originale.iva !== null) throw Error(problema)
      const q = esclusioniPrivate(righe, personali, impieghi, doc.totale, originale.iva, xml)
      if (!q) throw Error(problema)
      esito.set(id, q)
    }
  }
  for (const [id, q] of esito) if (!q.righe) esito.delete(id)
  return esito
}
