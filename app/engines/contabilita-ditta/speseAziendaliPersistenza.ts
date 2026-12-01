import type { ClientLettura } from './lettura'
import { uuidSpesa, validaSpesa, type ArchivioSpese, type SpesaAziendale, type CategoriaSpesa } from './speseAziendali'

function jsonCanonico(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(jsonCanonico).join(',') + ']'
  if (value !== null && typeof value === 'object') return '{' + Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([k, v]) => JSON.stringify(k) + ':' + jsonCanonico(v)).join(',') + '}'
  return JSON.stringify(value)
}

export function archivioSpese(client: ClientLettura) {
  async function rpc(operazione: string, id: string | null = null, revisione: number | null = null, dati: unknown = null) {
    if (!client.rpc) throw Error('Percorso protetto spese non disponibile. Nessun fallback alle tabelle.')
    let response
    try { response = await client.rpc('gestisci_spese_aziendali', { p_operazione: operazione, p_id: id, p_revisione: revisione, p_dati: dati }) }
    catch { throw Error('Esito non determinabile. Nessun reinvio automatico: aggiorna e controlla lo stesso riferimento.') }
    if (response.error) {
      const azioni: Record<string, string> = {
        '40001': 'La voce è cambiata: aggiorna il registro e riaprila prima di modificarla.',
        '23505': 'Questa fonte o categoria è già registrata: apri la voce esistente, senza crearne una seconda.',
        '42501': 'Verifica titolare, impresa e appartenenza della fonte. I registri legacy senza impresa non sono collegabili in un contesto aziendale ambiguo: non registrarli nuovamente come spese autonome.',
        '22023': 'Verifica categoria, importi, stato del pagamento, periodo e collegamenti. Le componenti di una spesa vanno archiviate prima della voce principale.',
        '23503': 'Originale collegato: preserva lo storico e verifica i riferimenti prima di procedere.',
      }
      throw Error(`Operazione non riuscita (${response.error.code}). ${azioni[response.error.code] || 'Aggiorna e verifica la voce prima di procedere.'} Nessun reinvio automatico.`)
    }
    return response.data as unknown
  }
  async function elenco(): Promise<ArchivioSpese> {
    const raw = await rpc('elenco') as Record<string, unknown>
    if (!raw || raw.versione !== 1 || !uuidSpesa(raw.impresa) || !Array.isArray(raw.spese) || !Array.isArray(raw.categorie) || raw.spese.length > 5000 || raw.categorie.length > 500) throw Error('Risposta incompleta: registro non determinabile, mai zero.')
    const spese = raw.spese as SpesaAziendale[], categorie = raw.categorie as CategoriaSpesa[]
    const ids = new Set<string>()
    for (const s of spese) {
      validaSpesa(s)
      if (typeof s.archiviata !== 'boolean' || ids.has(s.id)) throw Error('Identità duplicate o stato incompleto.')
      ids.add(s.id)
    }
    ids.clear()
    for (const c of categorie) { if (!uuidSpesa(c.id) || !c.nome?.trim() || c.nome.length > 100 || typeof c.archiviata !== 'boolean' || c.personalizzata !== true || !Number.isSafeInteger(c.revisione) || c.revisione < 0 || ids.has(c.id)) throw Error('Categorie incomplete.'); ids.add(c.id) }
    if (!Array.isArray(raw.storico) || raw.storico.length > 10000) throw Error('Storico incompleto.')
    return { impresa: raw.impresa, spese, categorie, storico: raw.storico }
  }
  async function scrivi(op: string, id: string, revisione: number, dati: unknown, verifica: (a: ArchivioSpese) => boolean) {
    const r = await rpc(op, id, revisione, dati) as { id?: string }
    if (r?.id !== id) throw Error('Conferma non verificabile: aggiorna il registro, senza reinviare.')
    // Rilettura obbligatoria: non dichiarare successo su un acknowledgement parziale.
    const a = await elenco()
    if (!verifica(a)) throw Error('Scrittura non confermata dalla rilettura. Nessun reinvio: controlla lo stesso riferimento.')
    return a
  }
  return {
    elenco,
    salva(s: SpesaAziendale) {
      validaSpesa(s); const { id, revisione, archiviata: _archiviata, ...dati } = s; void _archiviata
      return scrivi('salva', id, revisione, dati, a => {
        const r = a.spese.find(r => r.id === id)
        return !!r && !r.archiviata && r.revisione >= revisione && r.revisione <= revisione + 1 && (Object.keys(dati) as (keyof typeof dati)[]).every(k => jsonCanonico(r[k]) === jsonCanonico(dati[k]))
      })
    },
    archivia(s: SpesaAziendale) { return scrivi('archivia', s.id, s.revisione, null, a => a.spese.some(r => r.id === s.id && r.archiviata && r.revisione === s.revisione + 1)) },
    categoria(c: CategoriaSpesa) { return scrivi('categoria', c.id, c.revisione, { nome: c.nome.trim(), archiviata: c.archiviata }, a => a.categorie.some(r => r.id === c.id && r.nome === c.nome.trim() && r.archiviata === c.archiviata && r.revisione >= c.revisione && r.revisione <= c.revisione + 1)) },
  }
}
