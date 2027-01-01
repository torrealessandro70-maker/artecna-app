import { useEffect, useState, type ReactNode } from 'react'
import { Clock3, RefreshCw } from 'lucide-react'
import { leggiAnteprimaAggiornamenti, type GruppoInAttesa } from '../engines/economia/anteprimaAggiornamenti'
import css from './AnteprimaAggiornamentiSal.module.css'

type Props = {
  client: Parameters<typeof leggiAnteprimaAggiornamenti>[0]
  cantiereId?: string
  contrattoId?: string
  formatMoney: (n: number) => string
}
type Esito = Awaited<ReturnType<typeof leggiAnteprimaAggiornamenti>>

function ImportiInAttesa({ client, cantiereId, contrattoId, formatMoney }: Required<Props>) {
  const [revisione, aggiorna] = useState(0)
  const [lettura, ricevi] = useState<{ client: Props['client']; revisione: number; dati: Esito }>()
  const dati = lettura?.client === client && lettura.revisione === revisione ? lettura.dati : undefined
  useEffect(() => {
    const controllo = new AbortController()
    const { signal } = controllo
    const mostra = (esito: Esito) => {
      if (!signal.aborted) ricevi({ client, revisione, dati: esito })
    }
    void leggiAnteprimaAggiornamenti(client, cantiereId, contrattoId, signal)
      .then(mostra, () => mostra({ economia: null, varianti: null, totale: null }))
    return () => controllo.abort()
  }, [client, cantiereId, contrattoId, revisione])

  function valore(gruppo: GruppoInAttesa | null) {
    if (!gruppo) return 'Non disponibile'
    if (gruppo.centesimi === null) return 'Da definire'
    return formatMoney(gruppo.centesimi / 100)
  }
  const gruppi = dati ? [
    { nome: 'Raccolte Economia in bozza', tipo: 'Raccolta', gruppo: dati.economia },
    { nome: 'Varianti da approvare', tipo: 'Variante', gruppo: dati.varianti },
  ] : []
  const numero = (dati?.economia?.voci.length ?? 0) + (dati?.varianti?.voci.length ?? 0)
  return <aside className={css.anteprima} aria-label="Anteprima non ufficiale" aria-busy={!dati}>
    <div className={css.intestazione}>
      <h4>In attesa di approvazione</h4>
      <span className={css.avviso}><Clock3 size={15} aria-hidden />Anteprima non ufficiale</span>
      <button type="button" disabled={!dati} onClick={() => aggiorna(n => n + 1)}>
        <RefreshCw size={14} aria-hidden />{dati && !dati.totale ? 'Riprova' : 'Aggiorna'}
      </button>
    </div>
    {!dati ? <p role="status">Lettura di raccolte e varianti…</p> : <>
      <dl className={css.importi}>
        {gruppi.map(({ nome, gruppo }) => <div key={nome}>
          <dt>{nome}{gruppo && ' (' + gruppo.voci.length + ')'}</dt>
          <dd>{valore(gruppo)}{gruppo?.parziale && gruppo.centesimi !== null && <small>Parziale</small>}</dd>
        </div>)}
        <div>
          <dt>{dati.totale?.parziale ? 'Totale parziale in attesa' : 'Totale in attesa'}</dt>
          <dd>{valore(dati.totale)}</dd>
        </div>
      </dl>
      {!dati.totale && <p role="alert">Lettura incompleta. Riprova per verificare il totale.</p>}
      {gruppi.some(g => g.gruppo?.parziale) && <p role="status">La somma include solo le righe con un prezzo. Nel dettaglio trovi le voci da completare.</p>}
      <p>Questi importi sono esclusi dal contratto, dal SAL e dalle relative stampe ed esportazioni.</p>
      {numero > 0 && <details className={css.dettaglio}>
        <summary>Vedi dettaglio ({numero})</summary>
        <ul>{gruppi.map(({ tipo, gruppo }) => gruppo?.voci.map(v =>
          <li key={tipo + v.id}>
            <div><small>{tipo}{v.numero != null && ' n. ' + v.numero} · {v.stato}</small>{v.titolo}</div>
            <div>{v.centesimi === null ? 'Da definire' : formatMoney(v.centesimi / 100)}
              {v.nota && <small>{v.nota}</small>}</div>
          </li>))}
        </ul>
      </details>}
    </>}
  </aside>
}

export default function AnteprimaAggiornamentiSal({ children, client, cantiereId, contrattoId, formatMoney }: Props & { children: ReactNode }) {
  const [aperto, setAperto] = useState(false)
  return <details aria-label="Aggiornamenti contrattuali SAL" onToggle={evento => {
    if (evento.target === evento.currentTarget) setAperto(evento.currentTarget.open)
  }}>
    {children}
    {aperto && cantiereId && contrattoId && <ImportiInAttesa key={cantiereId + ':' + contrattoId}
      client={client} cantiereId={cantiereId} contrattoId={contrattoId} formatMoney={formatMoney} />}
  </details>
}
