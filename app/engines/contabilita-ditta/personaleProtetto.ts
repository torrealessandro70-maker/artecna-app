import type { ClientLettura } from './lettura'
import { centesimi, dataValida, type Lettura, type Riga } from './riepilogo'
import { costoStoricoRapporto } from './costoPersonale'

const uuid = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(v)
const oggetto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const intero = (v: unknown): v is number => Number.isSafeInteger(v) && Number(v) >= 0
const decimale = (v: unknown): v is string => typeof v === 'string' && /^\d{1,20}(?:\.\d{1,24})?$/.test(v)
const campi = ['id', 'rapportino_id', 'cantiere_id', 'data', 'versione_prestazioni', 'stato_operativo', 'ore', 'costo_orario_interno_storico', 'rimossa_at', 'revisione', 'eleggibile', 'importo_rapporto']
export async function leggiPersonaleProtetto(client: ClientLettura): Promise<{ prestazioni: Lettura; rapporti: Lettura }> {
  const righe: Riga[] = [], rapporti = new Map<string, Riga>()
  let impresa: string | null = null, autore: string | null = null, impronta: string | null = null, cursore: string | null = null
  let totale = -1, attive = 0, rimosse = 0, incomplete = 0, ultima = ''
  try {
    if (!client.rpc) throw Error('RPC personale non disponibile')
    for (;;) {
      const risposta: { data: unknown; error: unknown } = await client.rpc('leggi_maturato_personale_impresa', { p_impresa: impresa, p_cursore: cursore, p_impronta: impronta, p_limite: 250 })
      const v = risposta.data, error = risposta.error
      if (error || !oggetto(v)) throw Error('Lettura personale protetta non disponibile o non autorizzata. Nessun fallback diretto.')
      if (v.versione !== 1 || !uuid(v.impresa) || !uuid(v.autore) || typeof v.impronta !== 'string' || !/^[0-9a-f]{64}$/.test(v.impronta)
        || ![v.totale, v.attive, v.rimosse, v.incomplete].every(intero) || Number(v.totale) > 100000 || Number(v.attive) + Number(v.rimosse) !== v.totale || Number(v.incomplete) > Number(v.attive)
        || !Array.isArray(v.righe) || v.righe.length > 250 || !(v.successivo === null || uuid(v.successivo))) throw Error('Contratto personale incompleto')
      if (impronta !== null && (v.impronta !== impronta || v.impresa !== impresa || v.autore !== autore || v.totale !== totale || v.attive !== attive || v.rimosse !== rimosse || v.incomplete !== incomplete)) throw Error('Fotografia personale cambiata: aggiorna esplicitamente le fonti')
      impresa = v.impresa; autore = v.autore; impronta = v.impronta; totale = Number(v.totale); attive = Number(v.attive); rimosse = Number(v.rimosse); incomplete = Number(v.incomplete)
      for (const r of v.righe) {
        if (!oggetto(r) || Object.keys(r).length !== campi.length || !campi.every(c => Object.hasOwn(r, c))
          || !uuid(r.id) || r.id <= ultima || !uuid(r.rapportino_id) || !uuid(r.cantiere_id) || !dataValida(r.data)
          || ![0, 1].includes(Number(r.versione_prestazioni)) || typeof r.versione_prestazioni !== 'number'
          || !(r.stato_operativo === null || ['bozza', 'chiuso'].includes(String(r.stato_operativo)))
          || !(r.ore === null || decimale(r.ore)) || !(r.costo_orario_interno_storico === null || decimale(r.costo_orario_interno_storico))
          || !(r.rimossa_at === null || typeof r.rimossa_at === 'string' && Number.isFinite(Date.parse(r.rimossa_at)))
          || typeof r.revisione !== 'string' || !/^\d+$/.test(r.revisione) || !Number.isSafeInteger(Number(r.revisione)) || typeof r.eleggibile !== 'boolean'
          || !(r.importo_rapporto === null || centesimi(r.importo_rapporto) !== null && (centesimi(r.importo_rapporto) ?? -1) >= 0)) throw Error('Prestazione personale non verificabile')
        const eleggibile = r.rimossa_at === null && r.versione_prestazioni === 1 && decimale(r.ore) && Number(r.ore) > 0 && decimale(r.costo_orario_interno_storico)
        if (r.eleggibile !== eleggibile) throw Error('Eleggibilità personale incoerente')
        ultima = r.id
        const rapporto = { id: r.rapportino_id, data: r.data, cantiere_id: r.cantiere_id, versione_prestazioni: r.versione_prestazioni, stato_operativo: r.stato_operativo, importo_rapporto: r.importo_rapporto }
        if (rapporti.has(r.rapportino_id) && JSON.stringify(rapporti.get(r.rapportino_id)) !== JSON.stringify(rapporto)) throw Error('Contesto rapportino incoerente')
        rapporti.set(r.rapportino_id, rapporto); righe.push(r)
      }
      if (righe.length > totale || v.successivo !== null && (v.righe.length === 0 || v.successivo !== ultima || righe.length >= totale)) throw Error('Paginazione personale incoerente')
      if (v.successivo === null) break
      cursore = v.successivo
    }
    if (righe.length !== totale || righe.filter(r => r.rimossa_at === null).length !== attive || righe.filter(r => r.rimossa_at !== null).length !== rimosse || righe.filter(r => r.rimossa_at === null && !r.eleggibile).length !== incomplete) throw Error('Copertura personale incompleta')
    for (const r of rapporti.values()) {
      const attiveRapporto = righe.filter(p => p.rapportino_id === r.id && p.rimossa_at === null)
      const atteso = attiveRapporto.length && attiveRapporto.every(p => p.eleggibile) ? costoStoricoRapporto(attiveRapporto) : null
      if (centesimi(r.importo_rapporto) !== atteso) throw Error('Costo storico del rapporto incoerente')
    }
    if (incomplete) throw Error('Prestazioni attive non valorizzabili: costo storico non determinabile')
    return { prestazioni: { stato: 'pronta', righe }, rapporti: { stato: 'pronta', righe: [...rapporti.values()] } }
  } catch (e) {
    const limite = e instanceof Error ? e.message : 'Lettura personale fallita'
    // No partial monetary output after a denied, changed or truncated read.
    return { prestazioni: { stato: 'errore', righe: [], limite }, rapporti: { stato: 'errore', righe: [], limite } }
  }
}
