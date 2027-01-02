'use client'

import { useEffect, useRef, type CSSProperties } from 'react'
import ScheduleExplorer from '../../schedule/ScheduleExplorer'
import { agendaItems } from '../../schedule/presentation'

import AgendaAttivitaCard from './AgendaAttivitaCard'
import { aggiungiGiorni, dataLocale, type AttivitaAgenda } from './utils'

type Props = {
  attivitaDaNotifica?: string
  attivita: AttivitaAgenda[]
  onApriAttivita?: (id:string)=>void
  onApriIntervento?: (id:string)=>void
  onApriManutenzione?: (id:string, scadenza?:string)=>void
  onModifica: (attivita: AttivitaAgenda) => void
  onCambiaStato: (id: string) => void
  onElimina: (id: string) => void
  buttonSecondary: CSSProperties
}

export default function AgendaTimeline({
  attivitaDaNotifica,
  attivita,
  onApriAttivita, onApriIntervento, onApriManutenzione,
  onModifica,
  onCambiaStato,
  onElimina,
  buttonSecondary,
}: Props) {
  const timeline = useRef<HTMLDivElement>(null)
  const destinazionePresente = attivita.some(item => item.id === attivitaDaNotifica)
  useEffect(() => {
    if (!destinazionePresente || !attivitaDaNotifica) return
    const riga = timeline.current?.querySelector<HTMLElement>(`#agenda-riga-${CSS.escape(attivitaDaNotifica)}`)
    riga?.focus()
  }, [attivitaDaNotifica, destinazionePresente])
  const oggi = dataLocale()
  const domani = aggiungiGiorni(oggi, 1)
  const ordinate = [...attivita].sort((prima, seconda) =>
    `${prima.data}T${prima.ora || '23:59'}`.localeCompare(
      `${seconda.data}T${seconda.ora || '23:59'}`
    )
  )
  const gruppi = [
    {
      titolo: 'Fino a oggi',
      elementi: ordinate.filter((item) => item.data <= oggi),
    },
    {
      titolo: 'Domani',
      elementi: ordinate.filter((item) => item.data === domani),
    },
    {
      titolo: 'Prossimi giorni',
      elementi: ordinate.filter((item) => item.data > domani),
    },
  ]

  return (
    <div ref={timeline} style={{ display: 'grid', gap: 24 }}>
      {attivitaDaNotifica && !destinazionePresente && <p role="status">Attività non disponibile in Agenda.</p>}
      <ScheduleExplorer items={agendaItems(attivita, oggi)} today={oggi} kind="agenda" focusId={attivitaDaNotifica}>{visibleIds => <>{gruppi.map((gruppo) => (
        <section key={gruppo.titolo} aria-labelledby={`agenda-${gruppo.titolo.toLowerCase().replaceAll(' ', '-')}`}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              marginBottom: 10,
            }}
          >
            <span
              aria-hidden="true"
              style={{ width: 11, height: 11, borderRadius: '50%', background: '#2563eb' }}
            />
            <h2 id={`agenda-${gruppo.titolo.toLowerCase().replaceAll(' ', '-')}`} style={{ margin: 0, fontSize: 20 }}>
              {gruppo.titolo}
            </h2>
            <span style={{ color: 'var(--ao-muted)', fontSize: 13 }}>{gruppo.elementi.filter(item => visibleIds.has(item.id)).length}</span>
          </div>

          {gruppo.elementi.filter(item => visibleIds.has(item.id)).length === 0 ? (
            <div
              style={{
                marginLeft: 5,
                padding: '12px 16px 12px 22px',
                borderLeft: '2px solid var(--ao-divider)',
                color: 'var(--ao-muted)',
              }}
            >
              Nessuna attività
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gap: 10,
                marginLeft: 5,
                paddingLeft: 22,
                borderLeft: '2px solid #bfdbfe',
              }}
            >
              {gruppo.elementi.filter(item => visibleIds.has(item.id)).map((item) => (
                <AgendaAttivitaCard
                  key={item.id}
                  attivita={item}
                  onApriAttivita={onApriAttivita}
                  onApriIntervento={onApriIntervento}
                  onApriManutenzione={onApriManutenzione}
                  onModifica={onModifica}
                  onCambiaStato={onCambiaStato}
                  onElimina={onElimina}
                  buttonSecondary={buttonSecondary}
                />
              ))}
            </div>
          )}
        </section>
      ))}</>}</ScheduleExplorer>
    </div>
  )
}
