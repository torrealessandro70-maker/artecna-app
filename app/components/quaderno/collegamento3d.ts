import type { SupabaseClient } from '@supabase/supabase-js'
import { leggiListinoManuale } from '../../engines/price-import/listino-manuale'
import { leggiRegionale } from '../../engines/price-resolution/catalogo'

export type Collegamento3D = {
  utente: string
  nota: string
  nome: string
  cantiere?: { id: string; nome: string }
  db: SupabaseClient
  modello?: unknown
  leggiDisegno?: (id: string, base: string) => Promise<string>
  salvaModello?: (json: string, base?: string, disegno?: string) => Promise<string>
  inserisci: (testo: string) => void
}

export const chiaveVariante = (utente: string, cantiere: string) => 'artecna:computo3d:'+utente+':'+cantiere

export async function eseguiRichiesta(c: Collegamento3D, r: Record<string, unknown>, attivo: () => boolean) {
  const {data} = await c.db.auth.getUser()
  if (!attivo() || data.user?.id !== c.utente) throw Error('Riapri il sopralluogo per continuare.')
  if (r.azione === 'apri3d') {
    if (!c.leggiDisegno || r.nota !== c.nota || r.utente !== c.utente ||
        typeof r.disegno !== 'string' || typeof r.base !== 'string')
      throw Error('Riapri il sopralluogo per leggere il disegno.')
    return c.leggiDisegno(r.disegno, r.base)
  }
  if (r.azione === 'salva3d') {
    if (typeof r.json !== 'string' || !c.salvaModello || r.nota !== c.nota || r.utente !== c.utente)
      throw Error('Riapri il sopralluogo per salvare.')
    if (r.base !== undefined && typeof r.base !== 'string') throw Error('Versione del modello non valida.')
    if (r.disegno !== undefined && typeof r.disegno !== 'string') throw Error('Disegno non valido.')
    return c.salvaModello(r.json, r.base, r.disegno)
  }
  if (r.azione === 'prezzi' && typeof r.testo === 'string' && r.testo.length <= 180) {
    const termini = r.testo.toLowerCase().trim().split(/\s+/)
    const voci = r.fonte === 'SIC24' ? await leggiRegionale(c.db) : await leggiListinoManuale(c.db)
    if (!attivo() || (await c.db.auth.getSession()).data.session?.user.id !== c.utente)
      throw Error('Riapri il sopralluogo per continuare.')
    return voci.filter(v => termini.every(t => ((v.codice || '')+' '+v.descrizione).toLowerCase().includes(t)))
      .slice(0,80).map(({codice,descrizione,unita_misura,prezzo_unitario}) => ({codice,descrizione,unita_misura,prezzo_unitario}))
  }
  if (r.azione !== 'trasferisci' || typeof r.testo !== 'string' || !r.testo.trim() || r.testo.length > 90000)
    throw Error('Testo del computo assente o troppo lungo.')
  if (r.destinazione === 'variante') {
    if (!c.cantiere?.id) throw Error('Apri il Quaderno dal cantiere per preparare una variante collegata.')
    const key = chiaveVariante(c.utente,c.cantiere.id)
    if (!window.confirm('Preparo il computo per la variante di '+c.cantiere.nome+' in questa scheda. '+(sessionStorage.getItem(key) ? 'Sostituire il trasferimento precedente?' : 'Continuare?'))) throw Error('Invio annullato.')
    sessionStorage.setItem(key,r.testo)
    return true
  }
  if (r.destinazione !== 'preventivo' || !window.confirm('Aggiungere il computo agli appunti di '+c.nome+' per il preventivo? Gli importi del cantiere resteranno invariati.')) throw Error('Invio annullato.')
  c.inserisci(r.testo)
  return true
}
