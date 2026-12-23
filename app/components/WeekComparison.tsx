'use client'

import {ChartNoAxesCombined, ChevronDown, TriangleAlert} from 'lucide-react'
import type {Task} from './attivitaModel'
import {compareWeek, hoursText, type ActualHours} from './planningHours'
import './weekComparison.css'

type Entry = {id?: string; nome: string}
type Props = {
  tasks: Task[]
  days: string[]
  workers: Entry[]
  sites: Entry[]
  actuals?: ActualHours[]
  site: string
  who: string
}

const shortDay = (d: string) => d.slice(8,10) + '/' + d.slice(5,7)

export default function WeekComparison({tasks,days,workers,sites,actuals,site,who}: Props) {
  const people = new Map(workers.map(w => [w.id,w.nome]))
  const places = new Map(sites.map(s => [s.id,s.nome]))
  const person = (id: string) => !id ? 'Da assegnare' : people.get(id) || 'Operaio · ' + id.slice(0,8)
  const place = (id: string) => !id ? 'Generale' : places.get(id) || 'Cantiere · ' + id.slice(0,8)
  const rows = compareWeek(tasks,days,actuals,site,who).sort((a,b) =>
    person(a.worker).localeCompare(person(b.worker),'it') || place(a.site).localeCompare(place(b.site),'it'))
  const range = days.length ? shortDay(days[0]) + ' – ' + shortDay(days[days.length-1]) : ''
  const overlap = rows.some(r => r.overlap)
  return <details className="a4-hours">
    <summary>
      <ChartNoAxesCombined aria-hidden="true"/>
      <b>Confronto con i rapportini</b>
      <span>{range}</span>
      <ChevronDown aria-hidden="true"/>
    </summary>
    <div className="a4-hours-content">
      <p>Ore della settimana per operaio e cantiere. La differenza è calcolata sottraendo le ore previste da quelle registrate. Si applicano i filtri operaio e cantiere.</p>
      {actuals === undefined
        ? <p className="a4-hours-alert">Rapportini non disponibili. Sono visibili solo le ore previste.</p>
        : <p>Il confronto usa le ore nette delle timbrature collegate ai rapportini caricati. Se manca una giornata prevista, la differenza resta in sospeso.</p>}
      {overlap && <p className="a4-hours-alert"><TriangleAlert aria-hidden="true"/>Le ore previste includono i turni sovrapposti. Verifica gli orari delle righe segnalate.</p>}
      {!rows.length ? <p>Nessun turno o rapportino da confrontare per questa selezione.</p> :
        <table aria-label={'Ore settimanali ' + range}>
          <thead><tr>
            <th scope="col">Operaio e cantiere</th>
            <th scope="col">Previste</th>
            <th scope="col">Registrate</th>
            <th scope="col">Differenza</th>
          </tr></thead>
          <tbody>{rows.map(row =>
            <tr key={JSON.stringify([row.worker,row.site])}>
              <th scope="row">
                <strong>{person(row.worker)}</strong>
                <small>{place(row.site)}</small>
                {row.overlap && <small className="a4-hours-warn">Orari sovrapposti</small>}
              </th>
              <td><span aria-hidden="true">Previste</span>{hoursText(row.planned)}
                {row.planned === 0 && <small>Fuori piano</small>}
              </td>
              <td><span aria-hidden="true">Registrate</span>
                {row.actual === null
                  ? <small>{actuals === undefined ? 'Dati assenti' : 'Nessuna rilevazione'}</small>
                  : hoursText(row.actual)}
                {row.actual !== null && row.missingDays.length>0 &&
                  <small className="a4-hours-warn">Dati parziali · mancano {row.missingDays.map(shortDay).join(', ')}</small>}
              </td>
              <td><span aria-hidden="true">Differenza</span>
                {row.delta === null ? <small>Da verificare</small> :
                  <b>{hoursText(row.delta,true)}</b>}
              </td>
            </tr>
          )}</tbody>
        </table>}
    </div>
  </details>
}
