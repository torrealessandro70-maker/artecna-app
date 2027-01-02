'use client'

import {useFestivi} from '../../schedule/Festivi'
import {statusOf} from './bridge'
import {statuses,priorities} from '../attivitaModel'
import {CollisionWarning} from '../CrewFields'
import { italianDate } from '../../schedule/presentation'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  aggiungiUnOra,
  esportaAttivitaIcs,
  type AttivitaAgenda,
  urlGoogleCalendar,
  urlOutlookCalendar,
} from './utils'

type Props = {
  attivita: AttivitaAgenda
  onApriAttivita?: (id:string)=>void
  onApriIntervento?: (id:string)=>void
  onApriManutenzione?: (id:string, scadenza?:string)=>void
  onModifica: (attivita: AttivitaAgenda) => void
  onCambiaStato: (id: string) => void
  onElimina: (id: string) => void
  buttonSecondary: CSSProperties
}

export default function AgendaAttivitaCard({
  attivita,
  onApriAttivita, onApriIntervento, onApriManutenzione,
  onModifica,
  onCambiaStato,
  onElimina,
  buttonSecondary,
}: Props) {
  const {festa} = useFestivi(attivita.collegamento?.tipo === 'cantiere' ? attivita.collegamento.id : undefined)
  const festivo = festa(attivita.data)
  const [menuCalendarioAperto, setMenuCalendarioAperto] = useState(false)
  const [dispositivoApple, setDispositivoApple] = useState<boolean | null>(null)
  const menuCalendarioRef = useRef<HTMLDivElement>(null)
  const intervento = attivita.collegamento?.tipo==='intervento' ? attivita.collegamento.id : undefined
  const manutenzione = attivita.collegamento?.tipo==='manutenzione' ? attivita.collegamento.id : undefined
  const assenza = !!attivita.piano?.indisponibile
  const completata = !assenza&&attivita.stato === 'completata'
  const totaleChecklist = attivita.checklist?.length || 0
  const checklistCompletate =
    attivita.checklist?.filter((voce) => voce.completata).length || 0
  const anteprimaChecklist = attivita.checklist?.slice(0, 3) || []
  const altreVociChecklist = Math.max(totaleChecklist - anteprimaChecklist.length, 0)
  const checklistCompletata =
    totaleChecklist > 0 && checklistCompletate === totaleChecklist
  const intervalloOrario = attivita.ora
    ? `${attivita.ora}\u2013${attivita.oraFine || aggiungiUnOra(attivita.ora)}`
    : 'Ora da definire'

  useEffect(() => {
    if (!menuCalendarioAperto) return

    const chiudiMenu = (evento: PointerEvent) => {
      if (!menuCalendarioRef.current?.contains(evento.target as Node)) {
        setMenuCalendarioAperto(false)
      }
    }

    document.addEventListener('pointerdown', chiudiMenu)
    return () => document.removeEventListener('pointerdown', chiudiMenu)
  }, [menuCalendarioAperto])

  const stileVoceCalendario: CSSProperties = {
    display: 'block',
    width: '100%',
    padding: '10px 12px',
    border: 0,
    borderRadius: 8,
    background: 'transparent',
    color: '#0f172a',
    cursor: 'pointer',
    font: 'inherit',
    fontWeight: 700,
    textAlign: 'left',
    textDecoration: 'none',
  }

  const voceGoogle = (
    <a
      key="google"
      data-guida="ag-calendario-esterno"
      href={urlGoogleCalendar(attivita)}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => setMenuCalendarioAperto(false)}
      style={stileVoceCalendario}
    >
      Google Calendar
    </a>
  )

  const voceApple = (
    <button
      key="apple" data-guida="ag-ics"
      type="button"
      onClick={() => {
        esportaAttivitaIcs(attivita)
        setMenuCalendarioAperto(false)
      }}
      style={stileVoceCalendario}
    >
      Apple Calendar / file .ics
    </button>
  )

  return (
    <article className="ao-agenda-card" data-completed={completata} data-absence={assenza} id={`agenda-riga-${attivita.id}`} tabIndex={-1}
      style={{
        minWidth:0,overflowWrap:'anywhere',
        padding: 16,
        border: completata ? '1px solid var(--ao-positive)' : '1px solid var(--ao-divider)',
        borderRadius: 14,
        background: completata ? 'var(--ao-positive-bg)' : 'var(--ao-surface)',
        boxShadow: '0 5px 16px rgba(15,23,42,0.06)',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap:'wrap',
          gap: 12,
        }}
      >
        <div>
          <h3
            style={{
              margin: 0,
              fontSize: 18,
              textDecoration: completata ? 'line-through' : 'none',
            }}
          >
            {attivita.titolo}
          </h3>
          <div data-guida="ag-orario" style={{ marginTop: 5, color: 'var(--ao-muted)', fontWeight: 700 }}>
            <time dateTime={attivita.data} className={festivo ? 'ao-festivo' : undefined} title={festivo || undefined}>{italianDate(attivita.data)}{festivo && ' · ' + festivo}</time> · {intervalloOrario}
            {attivita.responsabile&&' · '+(!assenza&&attivita.collaboratori?.length?'Responsabile ':'')+attivita.responsabile}
            {!!attivita.piano?.priorita&&' · '+priorities[attivita.piano.priorita]}
          </div>
          {!!attivita.collaboratori?.length&&<div data-guida="ag-lavoro" className="a4-names">
            <b>Altri operai</b> {attivita.collaboratori.join(' · ')}
          </div>}
        </div>
        <span
          style={{
            padding: '6px 9px',
            borderRadius: 999,
            background: completata ? 'var(--ao-positive-bg)' : 'var(--ao-soft)',
            color: completata ? 'var(--ao-positive)' : 'var(--ao-action)',
            fontSize: 12,
            fontWeight: 800,
            whiteSpace: 'nowrap',
          }}
        >
          {assenza?'Indisponibilità':statuses[statusOf(attivita)]}
        </span>
      </div>

      <CollisionWarning notes={attivita.sovrapposizioni}/>
      {!assenza&&<div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginTop: 12 }}>
        <span
          style={{
            padding: '5px 9px',
            borderRadius: 999,
            background: 'var(--ao-soft)',
            color: 'var(--ao-text)',
            fontSize: 12,
            fontWeight: 700,
          }}
        >
          {attivita.tipo}
        </span>
        {attivita.collegamento && (
          <span
            data-guida="ag-link"
            style={{
              padding: '5px 9px',
              borderRadius: 999,
              background: 'var(--ao-warning-bg)',
              color: 'var(--ao-warning)',
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            {manutenzione ? 'Scadenza ' + (attivita.collegamento.scadenza?.split('-').reverse().join('/') || 'nel registro')
              : 'Fascicolo: '+attivita.collegamento.etichetta}
          </span>
        )}
      </div>}

      {!assenza&&totaleChecklist > 0 && (
        <div
          style={{
            marginTop: 12,
            padding: '11px 12px',
            borderRadius: 9,
            background: 'var(--ao-soft)',
            color: 'var(--ao-muted)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
              fontSize: 13,
              fontWeight: 800,
            }}
          >
            <span>{checklistCompletate}/{totaleChecklist} completate</span>
            {checklistCompletata && (
              <span
                style={{
                  padding: '4px 8px',
                  borderRadius: 999,
                  background: 'var(--ao-positive-bg)',
                  color: 'var(--ao-positive)',
                  fontSize: 12,
                }}
              >
                Checklist completata
              </span>
            )}
          </div>

          <div style={{ display: 'grid', gap: 7, marginTop: 9 }}>
            {anteprimaChecklist.map((voce) => (
              <div
                key={voce.id}
                style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}
              >
                <input
                  type="checkbox"
                  data-guida="ag-anteprima" checked={voce.completata}
                  readOnly
                  tabIndex={-1}
                  aria-label={`${voce.testo}: ${
                    voce.completata ? 'completata' : 'da completare'
                  }`}
                  style={{ width: 18, height: 18, margin: 0, flex: '0 0 18px' }}
                />
                <span
                  style={{
                    fontSize: 14,
                    lineHeight: 1.3,
                    textDecoration: voce.completata ? 'line-through' : 'none',
                    color: voce.completata ? 'var(--ao-muted)' : 'var(--ao-text)',
                  }}
                >
                  {voce.testo}
                </span>
              </div>
            ))}
          </div>

          {altreVociChecklist > 0 && (
            <div style={{ marginTop: 8, color: 'var(--ao-muted)', fontSize: 13, fontWeight: 700 }}>
              + {altreVociChecklist} altre voci
            </div>
          )}
        </div>
      )}

      {attivita.descrizione && (
        <p style={{ margin: '12px 0 0', color: 'var(--ao-muted)', whiteSpace: 'pre-wrap' }}>
          {attivita.descrizione}
        </p>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
        {assenza ?
          (onApriAttivita
            ? <button type="button" data-guida="ag-assenza" onClick={()=>onApriAttivita(attivita.id)} style={buttonSecondary}>Modifica in Attività</button>
            : <small>Per modificare l’indisponibilità apri Attività.</small>)
          : <>
        <button
          type="button"
          data-guida="ag-modifica"
          onClick={() => onModifica(attivita)}
          style={{ ...buttonSecondary, minHeight: 44, padding: '9px 14px', fontWeight: 800 }}
        >
          Modifica
        </button>
        {intervento && onApriIntervento && <button type="button" onClick={()=>onApriIntervento(intervento)} style={buttonSecondary}>Apri intervento</button>}
        {manutenzione && onApriManutenzione && <button type="button" onClick={()=>onApriManutenzione(manutenzione,attivita.collegamento?.scadenza)} style={buttonSecondary}>Apri manutenzione</button>}
        {onApriAttivita&&<button type="button" data-guida="ag-apri" onClick={()=>onApriAttivita(attivita.id)} style={buttonSecondary}>Apri in Attività</button>}
        <div ref={menuCalendarioRef} style={{ position: 'relative' }}>
          <button
            type="button"
            data-guida="ag-calendario"
            aria-haspopup="menu"
            aria-expanded={menuCalendarioAperto}
            onClick={() => {
              if (dispositivoApple === null) {
                const piattaforma = navigator.userAgent || navigator.platform || ''
                setDispositivoApple(
                  /iPad|iPhone|iPod|Macintosh|Mac OS X/i.test(piattaforma)
                )
              }
              setMenuCalendarioAperto((aperto) => !aperto)
            }}
            style={{ ...buttonSecondary, minHeight: 44, padding: '9px 12px' }}
          >
            Aggiungi al calendario
          </button>

          {menuCalendarioAperto && (
            <div
              role="menu"
              style={{
                position: 'absolute',
                zIndex: 20,
                left: 0,
                bottom: 'calc(100% + 7px)',
                width: 245,
                padding: 6,
                border: '1px solid var(--ao-border)',
                borderRadius: 11,
                background: 'var(--ao-surface)',
                boxShadow: '0 12px 28px rgba(15,23,42,0.18)',
              }}
            >
              {dispositivoApple ? [voceApple, voceGoogle] : [voceGoogle, voceApple]}
              <a
                data-guida="ag-calendario-esterno"
                href={urlOutlookCalendar(attivita)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMenuCalendarioAperto(false)}
                style={stileVoceCalendario}
              >
                Outlook Calendar
              </a>
              <button
                type="button" data-guida="ag-ics"
                onClick={() => {
                  esportaAttivitaIcs(attivita)
                  setMenuCalendarioAperto(false)
                }}
                style={stileVoceCalendario}
              >
                Scarica file .ics
              </button>
            </div>
          )}
        </div>
        <button
          type="button"
          data-guida="ag-completa"
          onClick={() => onCambiaStato(attivita.id)}
          style={{ ...buttonSecondary, minHeight: 44, padding: '9px 12px' }}
        >
          {completata ? 'Riapri' : 'Completa'}
        </button>
        <button
          type="button"
          data-guida="ag-elimina"
          onClick={() => onElimina(attivita.id)}
          style={{
            ...buttonSecondary,
            minHeight: 44,
            padding: '9px 12px',
            color: 'var(--ao-negative)',
            borderColor: 'var(--ao-negative)',
          }}
        >
          Elimina
        </button>
        </>}
      </div>
    </article>
  )
}
