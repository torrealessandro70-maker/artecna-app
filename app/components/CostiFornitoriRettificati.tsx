'use client'

import { useAggiornamento } from '../design-system/AggiornamentoEconomia'
import { letturaEntro } from '../design-system/lettureEconomia'
import DateLabel from '../design/final/DateLabel';
import { useEffect, useMemo, useState } from 'react'
import { useQuotePersonali } from '../hooks/useQuotePersonali'
import { costiFornitoriAziendali, ERRORE_QUOTE, type CostiAziendaliFornitori } from '../engines/fatture/quotePersonali'
import { leggiCostiFornitori, riepilogaCostiFornitori, type ClientNoteCredito, type CostoFornitori } from '../engines/fatture/note-credito'

export function useCostiFornitori(client: ClientNoteCredito, cantiereId?: string, da?: string, a?: string) {
  const [versione, setVersione] = useState(0)
  const [stato, setStato] = useState<{ client: ClientNoteCredito; chiave: string; dati: CostoFornitori | null; errore: string } | null>(null)
  const comando = useAggiornamento()
  const { indice, errore } = useQuotePersonali(client)
  const chiave = JSON.stringify([cantiereId, da, a, versione, comando?.revisione])
  useEffect(() => {
    const aggiorna = () => setVersione(n => n + 1)
    window.addEventListener('artecna:rettifiche-fornitori', aggiorna)
    return () => window.removeEventListener('artecna:rettifiche-fornitori', aggiorna)
  }, [])
  useEffect(() => {
    let attivo = true
    const richiesta = leggiCostiFornitori(client, cantiereId, da, a)
    void (comando ? letturaEntro(richiesta) : richiesta).then(dati => {
      riepilogaCostiFornitori(dati)
      if (attivo) setStato({ client, chiave, dati, errore: '' })
    }).catch(e => { if (attivo) setStato({ client, chiave, dati: null, errore: e instanceof Error ? e.message : 'Lettura non disponibile' }) })
    return () => { attivo = false }
  }, [client, cantiereId, da, a, chiave, comando])
  return useMemo(() => {
    if (errore) return { dati: null, errore: ERRORE_QUOTE }
    if (!indice || stato?.client !== client || stato.chiave !== chiave) return { dati: null, errore: '' }
    if (!stato.dati) return stato
    try { return { dati: costiFornitoriAziendali(stato.dati, indice), errore: '' } }
    catch { return { dati: null, errore: ERRORE_QUOTE } }
  }, [stato, client, chiave, indice, errore])
}

export default function CostiFornitoriRettificati({ client, cantiereId, da, a }: {
  client: ClientNoteCredito; cantiereId?: string; da?: string; a?: string
}) {
  const { dati, errore } = useCostiFornitori(client, cantiereId, da, a)
  return <CostiFornitoriVista dati={dati} errore={errore} />
}

export function CostiFornitoriVista({ dati, errore, compatta = false, soloKpi = false }: { dati: CostiAziendaliFornitori | null; errore: string; compatta?: boolean; soloKpi?: boolean }) {
  const euro = (n: number) => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
  const totali = dati ? riepilogaCostiFornitori(dati) : null
  const etichetta = dati?.usoAziendale ? 'Quote aziendali' : 'Quote originali'
  return <section aria-label={soloKpi ? 'KPI costi fornitori' : 'Costi fornitori con rettifiche'} style={{ minWidth: 0, padding: 12, marginBlock: soloKpi ? 0 : 12, border: '1px solid var(--ao-border)', borderRadius: 8 }}>
    {compatta ? <h4 style={{ margin: '0 0 8px', fontSize: 14, color: 'var(--ao-muted)' }}>Costi fornitori rettificati</h4> : <h3>Costi fornitori assegnati e rettifiche</h3>}
    {!compatta && <p>Costi aziendali delle quote registrate e relative rettifiche. Nessuna somma aggiuntiva del totale della nota, nessuna modifica a IVA o pagamenti. Non è l’utile contabile della ditta.</p>}
    {!totali && <p role={errore ? 'alert' : 'status'}>{errore ? `Dato non disponibile: ${errore}` : 'Caricamento costi e rettifiche…'}</p>}
    {totali && dati && <>
      {dati.usoAziendale && <p>Solo la parte aziendale delle righe promiscue entra nei costi. Sono escluse le righe personali e da verificare.</p>}
      {compatta ? <>
        <strong style={{ display: 'block', fontSize: 22 }}>{euro(totali.netto)}</strong>
        <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--ao-muted)' }}>{etichetta}: {euro(totali.originali)}<br />Rettifiche applicate: {euro(totali.rettifiche)}</p>
      </> : <p>{etichetta}: {euro(totali.originali)} · Rettifiche applicate: {euro(totali.rettifiche)} · <strong>Costi fornitori rettificati: {euro(totali.netto)}</strong></p>}
      {compatta ? !soloKpi && <details style={{ marginTop: 12 }}><summary>Dettagli sul calcolo</summary>
        <p>Costi aziendali delle quote registrate e relative rettifiche. Nessuna somma aggiuntiva del totale della nota, nessuna modifica a IVA o pagamenti. Non è l’utile contabile della ditta.</p>
        <p>{dati.perimetro}. Le note non riconciliate non riducono i costi. Il costo conserva la base già usata da ciascuna quota: imponibile per Economia, totale registrato per materiali/spese.</p>
      </details> : <p>{dati.perimetro}. Le note non riconciliate non riducono i costi. Il costo conserva la base già usata da ciascuna quota: imponibile per Economia, totale registrato per materiali/spese.</p>}
      {!soloKpi && <details style={compatta ? { marginTop: 12 } : undefined}><summary>Fonti originali e rettifiche</summary>
        {dati.quote.map(q => <p key={`${q.tipo}:${q.id}`} style={{ overflowWrap: 'anywhere' }}><DateLabel value={q.data}/> · Documento {q.documento_id} · Quota {q.tipo}/{q.id} · {q.cantiere_id || 'Impresa'} / {q.categoria}: {euro(Number(q.costo))}</p>)}
        {dati.rettifiche.map(r => <p key={r.id} style={{ overflowWrap: 'anywhere' }}><DateLabel value={r.data_nota}/> · Nota {r.nota_id} · Origine {r.origine_id}, riga {r.origine_riga_id} · Rettifica {r.id} · {r.cantiere_id || 'Impresa'} / {r.categoria}: {euro(Number(r.importo_costo))}</p>)}
      </details>}
    </>}
  </section>
}
