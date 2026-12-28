import {collaborators,priorities,statuses} from '../attivitaModel'
import {workerLabel,type WorkerOption} from '../CrewFields'
import {statusOf} from './bridge'
import {duplicateItem,duplicateNotice} from './absence'
import {formattaData,type AttivitaAgenda} from './utils'
import type {useAgendaSync} from './useAgendaSync'

type SyncProps={sync:ReturnType<typeof useAgendaSync>; workers?:WorkerOption[]}

function summary(a:AttivitaAgenda,workers:WorkerOption[]){
  const p=a.piano
  const team=collaborators(p?.operaio||'',p?.squadra).map(id=>workerLabel(id,workers))
  return {
    Titolo:a.titolo,
    Orario:[formattaData(a.data)+' '+a.data.slice(0,4),[a.ora,a.oraFine].filter(Boolean).join('–')].join(' · '),
    Note:a.descrizione||'Nessuna nota',
    Stato:p?.indisponibile?'Indisponibilità':statuses[statusOf(a)],
    Priorità:priorities[p?.priorita??0],
    Responsabile:workerLabel(p?.operaio||'',workers),
    Collaboratori:team.join(', ')||'Nessuno',
    Tipo:a.tipo,
    Collegamento:a.collegamento?.etichetta||'Generale',
    Passaggi:(a.checklist||[]).map(s=>(s.completata?'✓ ':'○ ')+s.testo).join('\n')||'Nessun passaggio'
  }
}

export default function SyncBar({sync:s, workers=[]}:SyncProps){
  // When offline the hook can display a local overlay, not a server response.
  const verified=!s.blocked&&(s.message.startsWith('Conflitto tra dispositivi')||s.message.startsWith('Dati letti dal server'))
  return <div className="a4-sync">
    <div className="a4-sync-row">
      <span data-guida="ag-sync" role="status">{s.message}</span>
      <button type="button" disabled={s.busy} data-guida="ag-aggiorna" onClick={()=>void s.refresh()}>Aggiorna</button>
    </div>
    {s.legacy&&<p role="alert">Ci sono dati della precedente Agenda da verificare su questo dispositivo. Sono conservati separatamente e non sono stati caricati.</p>}
    {s.issue&&<p role="alert">{s.issue}</p>}
    {s.conflicts.map(c=>{
      const duplicate=verified&&!c.remove?duplicateItem(c.item,s.items):undefined
      const remote=verified?(duplicate??s.items.find(a=>a.id===c.item.id)):undefined
      const local=summary(c.item,workers)
      const server=remote?summary(remote,workers):undefined
      const keys=Object.keys(local) as (keyof typeof local)[]
      const differences=keys.filter(k=>server&&server[k]!==local[k])
      const rows=duplicate?(['Responsabile','Orario','Titolo','Note'] as const):!server?keys: differences.length?differences:['Orario','Note','Stato'] as const
      return <section className="a4-conflict" key={c.item.id} aria-label="Conflitto da risolvere">
        <h3>{duplicate?duplicateNotice:(c.remove?'Eliminazione':'Modifica')+' in conflitto · '+c.item.titolo}</h3>
        {!verified ? <p>Riconnettiti e premi Aggiorna per confrontare le versioni.</p> : <>
          {duplicate&&<p>Un altro permesso copre già la stessa fascia per questo operaio. Nessuna seconda copia è stata salvata sul server. Controlla le note prima di archiviare la modifica locale.</p>}
          {c.remove&&<p>Su questo dispositivo hai chiesto di eliminare la scheda.</p>}
          {!server&&<p>La scheda non è più disponibile sul server. L’archiviazione conserva la copia su questo dispositivo senza ricreare la scheda.</p>}
          {!duplicate&&server&&!differences.length&&<p>I dati mostrati coincidono, ma la versione del server è cambiata.</p>}
          {!duplicate&&server&&!!differences.length&&<p>Controlla i campi modificati prima di confermare.</p>}
          <div className="a4-comparison">
            {rows.map(k=><div key={k}>
              <b>{k}</b>
              <div><small>Su questo dispositivo</small><span>{local[k]}</span></div>
              {server&&<div><small>Sul server</small><span>{server[k]}</span></div>}
            </div>)}
          </div>
          <button type="button" data-guida="ag-archivia" className="a4-keep" disabled={s.busy} onClick={()=>s.resolve(c)}>
            {server?'Conserva versione server e archivia copia locale':'Archivia copia locale senza ripristinare la scheda'}
          </button>
          {server&&<small>La versione del server rimane in Agenda. La copia archiviata resta solo su questo dispositivo.</small>}
        </>}
      </section>
    })}
  </div>
}
