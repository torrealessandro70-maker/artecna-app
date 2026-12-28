'use client'
import { IconaApp, type NomeIcona } from '../design/IconaApp'
import DateLabel from '../design/final/DateLabel';
import RuntimeInspector from './RuntimeInspector'
import { ArrowLeft, ChartColumn, ChevronDown, ClipboardList, History, Wrench, type LucideIcon } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import FascicoloCockpit from './FascicoloCockpit'


import {
  createDocumentRuntimeFeed,
  createPhotoRuntimeFeed,
  createReportRuntimeFeed,
  createRuntimeFeedSnapshot,
  createSalRuntimeFeed,
} from '../runtime/feed'


import {
  buildTimelineEvents,
  type TimelineEvent as EventEngineTimelineEvent,
} from '../engines/event'
import { buildConstructionContext } from '../engines/context'
import { buildDecisionsFromContextSuggestions } from '../engines/decision'
import { runActionEngineSmokeTest } from '../engines/action'
import {
  buildPhotoWorkflow,
  runWorkflowEngineSmokeTest,
} from '../engines/workflow'

export type FascicoloCantiereTab =
  | 'panoramica'
  | 'foto'
  | 'documenti'
  | 'rapportini'
  | 'economia'
  | 'sal'
  | 'operai'
  | 'attivita'
  | 'ai'

type FascicoloCantiereContainerProps = {
  cantiere?: {
    id?: string | number | null
    nome?: string | null
  }
  nomeCantiere: string
  nomeCantiereVisualizzato: string
  cliente?: string
  statoLavori?: string
  ultimoAggiornamento?: string
  numeroFoto?: number
  numeroDocumenti?: number
  numeroRapportini?: number
  numeroSal?: number
  riepilogoEconomia?: string
  numeroOperai?: number
  numeroAttivita?: number
  vociPreventivoQualita?: PreventivoQualityVoice[]
  eventiTimeline?: TimelineEvent[]
  fotoCantiere?: TimelineFoto[]
  rapportiniCantiere?: TimelineRapportino[]

  panoramica?: ReactNode
  azioniOperative?: ReactNode
  foto?: ReactNode
  documenti?: ReactNode
  rapportini?: ReactNode
  economia?: ReactNode
  sal?: ReactNode
  operai?: ReactNode
  ai?: ReactNode
  attivita?: ReactNode
  apriAttivita?: (posizione: number) => void
  ritornoAttivita?: () => number | null
  tabAttiva?: FascicoloCantiereTab
  onTabChange?: (tab: FascicoloCantiereTab) => void
  children?: ReactNode
}

type TimelineEvent = EventEngineTimelineEvent

type TimelineFoto = {
  id?: string
  cantiere?: string
  nota?: string
  data_foto?: string
  created_at?: string
}

type TimelineRapportino = {
  id?: string
  cantiere?: string
  data?: string
  note?: string
  created_at?: string
}

type PreventivoQualityVoice = {
  priceResolution?: {
    confidence?: number
  }
}

function GruppoFascicolo({ 'data-guida': guida, titolo, icona: Icona, avvisi = 0, children }: {
  'data-guida': string
  titolo: string
  icona: LucideIcon
  avvisi?: number
  children: ReactNode
}) {
  return (
    <details className="fascicolo-gruppo" onToggle={evento => {
      const gruppo = evento.currentTarget
      const area = gruppo.closest('main')
      if (!gruppo.open || !area) return
      const limiti = area.getBoundingClientRect()
      const posizione = gruppo.getBoundingClientRect()
      if (posizione.bottom > limiti.bottom && posizione.top > limiti.top + limiti.height / 2) {
        gruppo.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'instant' })
      }
    }}>
      <summary data-guida={guida}>
        <Icona size={20} aria-hidden="true" />
        <span>{titolo}</span>
        {avvisi > 0 && <span className="fascicolo-avvisi">{avvisi} {avvisi === 1 ? 'avviso' : 'avvisi'}</span>}
        <ChevronDown size={20} aria-hidden="true" />
      </summary>
      <div className="fascicolo-contenuto">{children}</div>
    </details>
  )
}

export function IntestazioneSezioneFascicolo({ titolo, cantiere, torna, icona }: {
  icona?: NomeIcona
  titolo?: string
  cantiere: string
  torna: () => void
}) {
  const intestazione = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const nodo = intestazione.current
    nodo?.querySelector('h2')?.focus({ preventScroll: true })
    nodo?.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'instant' })
  }, [titolo, cantiere])

  return (
    <header ref={intestazione} className="fascicolo-testata" style={{
      display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px 20px',
      borderBottom: '1px solid var(--ao-border)', paddingBottom: 14, marginBottom: titolo ? 0 : 16, minWidth: 0,
    }}>
      <button type="button" data-guida="ca-ritorno-fascicolo" onClick={torna} style={{
        display: 'inline-flex', gap: 8, alignItems: 'center', minHeight: 44,
        padding: '9px 14px', color: 'var(--ao-text)', background: 'var(--ao-surface)',
        border: '1px solid var(--ao-border)', borderRadius: 10, cursor: 'pointer', fontWeight: 600,
      }}>
        <ArrowLeft size={18} aria-hidden="true" /> Torna al fascicolo
      </button>
      <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
        <h2 tabIndex={-1} style={{ margin: 0, fontSize: 22 }}>{icona && <><IconaApp nome={icona} /> </>}{titolo ?? cantiere}</h2>
        {titolo && <div style={{ color: 'var(--ao-muted)', fontSize: 14, marginTop: 3 }}>{cantiere}</div>}
      </div>
    </header>
  )
}

export default function FascicoloCantiereContainer({
  cantiere,
  nomeCantiere,
  nomeCantiereVisualizzato,
  cliente,
  statoLavori,
  ultimoAggiornamento,
  numeroFoto,
  numeroDocumenti,
  numeroRapportini,
  numeroSal,
  riepilogoEconomia,
  numeroOperai,
  numeroAttivita,
  vociPreventivoQualita = [],
  eventiTimeline: _eventiTimeline = [],
  fotoCantiere = [],
  rapportiniCantiere = [],
  panoramica,
  azioniOperative,
  foto,
  documenti,
  rapportini,
  economia,
  sal,
  operai,
  ai,
  attivita,
  apriAttivita,
  ritornoAttivita,
  tabAttiva,
  onTabChange,
  children,
}: FascicoloCantiereContainerProps) {
  const [tabInterna, setTabInterna] =
    useState<FascicoloCantiereTab>('panoramica')
  const [actionSmokeTestResult, setActionSmokeTestResult] = useState<Awaited<
    ReturnType<typeof runActionEngineSmokeTest>
  > | null>(null)
  const [workflowSmokeTestResult, setWorkflowSmokeTestResult] = useState<
    ReturnType<typeof runWorkflowEngineSmokeTest> | null
  >(null)
  const tabCorrente = tabAttiva || tabInterna

  const contenuti: Record<FascicoloCantiereTab, ReactNode> = {
    panoramica,
    foto,
    documenti,
    rapportini,
    economia,
    sal,
    operai,
    ai,
    attivita,
  }
  const inPanoramica = tabCorrente === 'panoramica'
  const origine = useRef<{ pulsante: HTMLButtonElement; posizione: number } | null>(null)
  const pulsanteAttivita = useRef<HTMLButtonElement>(null)
  const panoramicaRef = useRef<HTMLDivElement>(null)
  const precedente = useRef(tabCorrente)

  useLayoutEffect(() => {
    const prima = precedente.current
    precedente.current = tabCorrente
    if (tabCorrente !== 'panoramica') return
    const daAttivita = ritornoAttivita?.()
    const ritorno = daAttivita != null
      ? { pulsante: pulsanteAttivita.current, posizione: daAttivita }
      : origine.current
    origine.current = null
    if (!ritorno && prima === 'panoramica') return
    const pulsante = ritorno?.pulsante ?? panoramicaRef.current?.querySelector<HTMLButtonElement>(
      'button[data-sezione="' + prima + '"]'
    )
    if (!pulsante) return
    pulsante.focus({ preventScroll: true })
    const area = pulsante.closest('main')
    if (area && ritorno) {
      area.scrollTop = ritorno.posizione
      const { top, bottom } = pulsante.getBoundingClientRect()
      const limiti = area.getBoundingClientRect()
      if (top >= limiti.top && bottom <= limiti.bottom) return
    }
    pulsante.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
  }, [tabCorrente, ritornoAttivita])

  const cambiaTab = (tab: FascicoloCantiereTab, pulsante?: HTMLButtonElement) => {
    if (pulsante && inPanoramica) {
      const posizione = pulsante.closest('main')?.scrollTop ?? 0
      if (tab === 'attivita' && apriAttivita) {
        apriAttivita(posizione)
        return
      }
      if (tab !== 'panoramica') origine.current = { pulsante, posizione }
    }
    setTabInterna(tab)
    onTabChange?.(tab)
  }
  const cards: Array<{
    icon: NomeIcona
    titolo: string
    numero: string
    descrizione: string
    tab: FascicoloCantiereTab
    guida: string
  }> = [
    {
      icon: 'Camera',
      titolo: 'Foto',
      numero: formatDashboardValue(numeroFoto),
      descrizione: 'Memoria fotografica del cantiere.',
      tab: 'foto', guida:'ca-foto',
    },
    {
      icon: 'Files',
      titolo: 'Documenti',
      numero: formatDashboardValue(numeroDocumenti),
      descrizione: 'File, preventivi e allegati collegati.',
      tab: 'documenti', guida:'ca-fascicolo-documenti',
    },
    {
      icon: 'ClipboardList',
      titolo: 'Rapportini',
      numero: formatDashboardValue(numeroRapportini),
      descrizione: 'Giornate e lavorazioni registrate.',
      tab: 'rapportini', guida:'ca-rapportini',
    },
    {
      icon: 'ChartColumn',
      titolo: 'SAL',
      numero: formatDashboardValue(numeroSal),
      descrizione: 'Stato avanzamento lavori.',
      tab: 'sal', guida:'ca-sal',
    },
    {
      icon: 'ChartNoAxesCombined',
      titolo: 'Economia',
      numero: riepilogoEconomia || '-',
      descrizione: 'Sintesi economica del cantiere.',
      tab: 'economia', guida:'ca-fascicolo-economia',
    },
    {
      icon: 'Users',
      titolo: 'Operai',
      numero: formatDashboardValue(numeroOperai),
      descrizione: 'Presenze e persone associate.',
      tab: 'operai', guida:'ca-operai',
    },
    {
      icon: 'ListTodo',
      titolo: 'Attività',
      numero: formatDashboardValue(numeroAttivita),
      descrizione: 'Azioni e promemoria operativi.',
      tab: 'attivita', guida:'ca-attivita',
    },
  ]
  const timelineEvents = buildTimelineEvents({
    photos: fotoCantiere,
    dailyReports: rapportiniCantiere,
  })
  const context = buildConstructionContext({
    cantiereId: String(cantiere?.id ?? ''),
    timeline: timelineEvents,
  })
  const decisionPlan = buildDecisionsFromContextSuggestions(context.suggestions)
  const eventiOggi = context.timeline.filter(
    (evento) => gruppoDaData(evento.date) === 'oggi'
  )
  const eventiRecenti = context.timeline.filter(
    (evento) => gruppoDaData(evento.date) !== 'oggi'
  )
const assistantObservations = buildAssistantObservations(context)

  const contextCards = [
    {
      label: 'Ultima attivita',
      value: context.lastActivity?.title || 'Nessuna attivita recente',
    },
    { label: 'Foto', value: String(context.statistics.photos) },
    { label: 'Rapportini', value: String(context.statistics.reports) },
    { label: 'Documenti', value: String(context.statistics.documents) },
    { label: 'SAL', value: String(context.statistics.sal) },
    { label: 'Operai', value: String(context.statistics.workers) },
  ]
  const contextLastUpdated = formatContextDate(context.lastUpdated)
  const mostraDevSmokeTest = process.env.NODE_ENV === 'development'
  const photoWorkflowInput = {
    type: 'photo' as const,
    cantiereId: cantiere?.id == null ? undefined : String(cantiere.id),
    cantiereName: cantiere?.nome,
    photoCount: context.statistics.photos,
    lastActivityTitle: context.lastActivity?.title,
  }
  const photoWorkflowPreview = mostraDevSmokeTest
    ? buildPhotoWorkflow(photoWorkflowInput)
    : null

  return (
    <section
      aria-label={`Fascicolo cantiere ${nomeCantiereVisualizzato || ''}`}
      style={{
        display: 'grid',
        gap: 16,
        minWidth: 0,
        gridTemplateColumns: 'minmax(0, 1fr)',
        gridTemplateRows: inPanoramica ? undefined : 'auto 1fr',
        minHeight: inPanoramica ? undefined : 'calc(100dvh - var(--ao-header-height, 58px) - 42px)',
      }}
    >
      <div ref={panoramicaRef} style={{ display: inPanoramica ? 'contents' : 'none' }}>
      <header
        style={{
          padding: 16,
          border: '1px solid var(--ao-divider)',
          borderRadius: 10,
          background: 'var(--ao-surface)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 16,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <div
              style={{
                color: 'var(--ao-muted)',
                fontSize: 13,
                fontWeight: 700,
                marginBottom: 4,
              }}
            >
              Fascicolo Cantiere
            </div>

            <h2 style={{ margin: 0 }}><IconaApp nome="Folders" /> {nomeCantiereVisualizzato || 'Cantiere'}</h2>

            <div
              style={{
                display: 'flex',
                gap: 12,
                flexWrap: 'wrap',
                marginTop: 10,
                color: 'var(--ao-muted)',
                fontSize: 14,
              }}
            >
              <span>Cliente: {cliente || '-'}</span>
              <span>Stato lavori: {statoLavori || '-'}</span>
              <span>Ultimo aggiornamento: {ultimoAggiornamento || '-'}</span>
            </div>
          </div>

          <div
            style={{
              minWidth: 220,
              padding: 12,
              border: '1px solid var(--ao-divider)',
              borderRadius: 8,
              background: 'var(--ao-soft)',
              color: 'var(--ao-muted)',
            }}
          >
            <button type="button" data-guida="ca-ai" data-sezione="ai" data-visual-action="secondary"
              onClick={evento => cambiaTab('ai', evento.currentTarget)}
              style={{ minHeight: 44, padding: '8px 14px', cursor: 'pointer', font: 'inherit', fontWeight: 700, width: '100%' }}>
              Analisi e revisione AI
            </button>
          </div>
        </div>
      </header>

      <section
        aria-label="Panoramica del Cantiere"
        style={{
          display: 'grid',
          gap: 14,
        }}
      >
        <div>
         <h3 style={{ margin: 0 }}>Panoramica del Cantiere</h3>

<div style={{ marginTop: 4, color: 'var(--ao-muted)', fontSize: 13 }}>
  Stato sintetico del Fascicolo e dei suoi contenuti principali.
</div>

<FascicoloCockpit
  cantiereName={cantiere?.nome || nomeCantiere}
  nomeCantiereVisualizzato={nomeCantiereVisualizzato}
  subtitle={cliente ? `Cliente: ${cliente}` : 'Fascicolo di Cantiere · ARTECNA OS'}
  focus={statoLavori || 'Stato lavori da aggiornare'}
  vociPreventivoQualita={vociPreventivoQualita}
 feed={createRuntimeFeedSnapshot([
  ...createPhotoRuntimeFeed(fotoCantiere),
  ...createReportRuntimeFeed(rapportiniCantiere),
  ...createDocumentRuntimeFeed({
    count: numeroDocumenti,
    cantiere: cantiere?.nome || nomeCantiere,
    updatedAt: ultimoAggiornamento,
  }),
  ...createSalRuntimeFeed({
    count: numeroSal,
    cantiere: cantiere?.nome || nomeCantiere,
    updatedAt: ultimoAggiornamento,
  }),
])}
/>
        </div>

        <nav aria-label="Sezioni Fascicolo Cantiere"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))',
            gap: 12,
          }}
        >
          {cards.map((card) => (
            <button
              key={card.titolo}
              type="button"
              data-guida={card.guida} data-sezione={card.tab}
              ref={card.tab === 'attivita' ? pulsanteAttivita : undefined}
              onClick={evento => cambiaTab(card.tab, evento.currentTarget)}
              style={{
                textAlign: 'left',
                padding: 14,
                border: '1px solid var(--ao-divider)',
                borderRadius: 8,
                background: 'var(--ao-surface)',
                color: 'var(--ao-text)',
                cursor: 'pointer',
                minHeight: 132,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <span className="ao-icona-area"><IconaApp nome={card.icon} /></span>
                <strong style={{ fontSize: 22, fontVariantNumeric: 'tabular-nums' }}>{card.numero}</strong>
              </div>

              <div style={{ marginTop: 12, fontWeight: 800, color: 'var(--ao-text)' }}>
                {card.titolo}
              </div>
              <div style={{ marginTop: 5, color: 'var(--ao-muted)', fontSize: 13 }}>
                {card.descrizione}
              </div>
            </button>
          ))}
        </nav>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
            gap: 12,
          }}
        >
          <section
            aria-label="Assistente ARTECNA"
            style={{
              padding: 14,
              border: '1px solid #ddd6fe',
              borderRadius: 8,
              background: '#faf5ff',
            }}
          >
            <h4 style={{ margin: 0 }}><IconaApp nome="Bot" /> Assistente ARTECNA</h4>

<ul style={{ margin: '8px 0 0', paddingLeft: 18, color: 'var(--ao-muted)' }}>
  {assistantObservations.map((observation) => (
    <li key={observation} style={{ marginBottom: 4 }}>
      {observation}
    </li>
  ))}
</ul>
          </section>

          <section
            aria-label="Ultime attività"
            style={{
              padding: 14,
              border: '1px solid var(--ao-divider)',
              borderRadius: 8,
              background: 'var(--ao-surface)',
            }}
          >
            <h4 style={{ margin: 0 }}>Ultime attività</h4>
          <div style={{ marginTop: 8, display: 'grid', gap: 6 }}>
  {context.timeline.slice(0, 5).length > 0 ? (
    context.timeline.slice(0, 5).map((evento) => (
      <div key={evento.id} style={{ color: 'var(--ao-muted)', fontSize: 14 }}>
        <strong>{evento.title}</strong>
        <div style={{ fontSize: 12, color: 'var(--ao-muted)' }}>
          {formatContextDate(new Date(evento.date))}
        </div>
      </div>
    ))
  ) : (
    <div style={{ color: 'var(--ao-muted)' }}>Nessuna attività recente.</div>
  )}
</div>
          </section>
        </div>
      </section>

      <div key={cantiere?.id ?? nomeCantiere} className="fascicolo-gruppi">
        <GruppoFascicolo data-guida="ca-cronologia" titolo="Timeline del Cantiere" icona={History}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
            gap: 12,
            marginTop: 12,
          }}
        >
          <TimelineGroup titolo="Oggi" eventi={eventiOggi} />
          <TimelineGroup titolo="Recenti" eventi={eventiRecenti} />
        </div>
        </GruppoFascicolo>
        <GruppoFascicolo data-guida="ca-situazione" titolo="Situazione del cantiere" icona={ClipboardList} avvisi={context.alerts.length}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))',
            gap: 10,
            marginTop: 12,
          }}
        >
          {contextCards.map((card) => (
            <article
              key={card.label}
              style={{
                padding: 12,
                border: '1px solid var(--ao-divider)',
                borderRadius: 8,
                background: 'var(--ao-soft)',
                minHeight: 74,
              }}
            >
              <div
                style={{
                  color: 'var(--ao-muted)',
                  fontSize: 12,
                  fontWeight: 800,
                  textTransform: 'uppercase',
                }}
              >
                {card.label}
              </div>
              <div style={{ marginTop: 6, color: 'var(--ao-text)', fontWeight: 800 }}>
                {card.value}
              </div>
            </article>
          ))}

          <article
            style={{
              padding: 12,
              border: '1px solid var(--ao-divider)',
              borderRadius: 8,
              background: 'var(--ao-soft)',
              minHeight: 74,
            }}
          >
            <div
              style={{
                color: 'var(--ao-muted)',
                fontSize: 12,
                fontWeight: 800,
                textTransform: 'uppercase',
              }}
            >
              Ultimo aggiornamento
            </div>
            <div
              suppressHydrationWarning
              style={{ marginTop: 6, color: 'var(--ao-text)', fontWeight: 800 }}
            >
              {contextLastUpdated}
            </div>
          </article>
        </div>

        <section
          aria-label="Avvisi"
          style={{
            marginTop: 12,
            padding: 12,
            border: '1px solid var(--ao-divider)',
            borderRadius: 8,
            background: 'var(--ao-soft)',
          }}
        >
          <h4 style={{ margin: 0 }}>Avvisi</h4>
          {context.alerts.length > 0 ? (
            <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
              {context.alerts.map((alert) => (
                <article
                  key={alert.id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '28px 1fr',
                    gap: 8,
                    padding: 10,
                    border: '1px solid var(--ao-divider)',
                    borderRadius: 8,
                    background: 'var(--ao-surface)',
                  }}
                >
                  <div style={{ fontSize: 18, lineHeight: '22px' }}>
                    {alertSeverityIcon(alert.severity)}
                  </div>
                  <div>
                    <div style={{ fontWeight: 800, color: 'var(--ao-text)' }}>
                      {alert.title}
                    </div>
                    {alert.description && (
                      <div
                        style={{ color: 'var(--ao-muted)', fontSize: 13, marginTop: 3 }}
                      >
                        {alert.description}
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p style={{ margin: '8px 0 0', color: 'var(--ao-muted)' }}>
              Nessun avviso.
            </p>
          )}
        </section>

        <section
          aria-label="Suggerimenti"
          style={{
            marginTop: 12,
            padding: 12,
            border: '1px solid var(--ao-divider)',
            borderRadius: 8,
            background: 'var(--ao-soft)',
          }}
        >
          <h4 style={{ margin: 0 }}>Suggerimenti</h4>
          {context.suggestions.length > 0 ? (
            <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
              {context.suggestions.map((suggestion) => (
                <article
                  key={suggestion.id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '28px 1fr',
                    gap: 8,
                    padding: 10,
                    border: '1px solid var(--ao-divider)',
                    borderRadius: 8,
                    background: 'var(--ao-surface)',
                  }}
                >
                  <div style={{ fontSize: 18, lineHeight: '22px' }}><IconaApp nome="Lightbulb" /></div>
                  <div>
                    <div style={{ fontWeight: 800, color: 'var(--ao-text)' }}>
                      {suggestion.title}
                    </div>
                    {suggestion.description && (
                      <div
                        style={{ color: 'var(--ao-muted)', fontSize: 13, marginTop: 3 }}
                      >
                        {suggestion.description}
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p style={{ margin: '8px 0 0', color: 'var(--ao-muted)' }}>
              Nessun suggerimento.
            </p>
          )}
        </section>

        <section
          aria-label="Azioni suggerite"
          style={{
            marginTop: 12,
            padding: 12,
            border: '1px solid var(--ao-divider)',
            borderRadius: 8,
            background: 'var(--ao-soft)',
          }}
        >
          <h4 style={{ margin: 0 }}>Azioni suggerite</h4>
          {decisionPlan.proposals.length > 0 ? (
            <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
              {decisionPlan.proposals.map((proposal) => (
                <article
                  key={proposal.id}
                  style={{
                    padding: 10,
                    border: '1px solid var(--ao-divider)',
                    borderRadius: 8,
                    background: 'var(--ao-surface)',
                  }}
                >
                  <div style={{ fontWeight: 800, color: 'var(--ao-text)' }}>
                    {proposal.title}
                  </div>
                  {proposal.description && (
                    <div
                      style={{ color: 'var(--ao-muted)', fontSize: 13, marginTop: 3 }}
                    >
                      {proposal.description}
                    </div>
                  )}
                  <div
                    style={{
                      color: 'var(--ao-muted)',
                      fontSize: 12,
                      fontWeight: 800,
                      marginTop: 6,
                      textTransform: 'uppercase',
                    }}
                  >
                    {decisionStatusLabel(proposal.status)}
                  </div>
                  {proposal.action?.label && (
                    <div
                      style={{ color: 'var(--ao-muted)', fontSize: 13, marginTop: 4 }}
                    >
                      Azione futura: {proposal.action.label}
                    </div>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <p style={{ margin: '8px 0 0', color: 'var(--ao-muted)' }}>
              Nessuna azione suggerita.
            </p>
          )}
        </section>

        {mostraDevSmokeTest && (
          <section
            aria-label="Dev Engine smoke tests"
            style={{
              marginTop: 12,
              padding: 12,
              border: '1px dashed var(--ao-border)',
              borderRadius: 8,
              background: 'var(--ao-surface)',
            }}
          >
            <div
              style={{
                display: 'flex',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <button
                type="button"
                onClick={async () => {
                  const result = await runActionEngineSmokeTest()
                  setActionSmokeTestResult(result)
                }}
                style={{
                  padding: '8px 10px',
                  border: '1px solid var(--ao-border)',
                  borderRadius: 8,
                  background: 'var(--ao-soft)',
                  color: 'var(--ao-text)',
                  cursor: 'pointer',
                  fontWeight: 800,
                }}
              >
                Dev: test Action Engine
              </button>

              <button
                type="button"
                onClick={() => {
                  const result = runWorkflowEngineSmokeTest()
                  setWorkflowSmokeTestResult(result)
                }}
                style={{
                  padding: '8px 10px',
                  border: '1px solid var(--ao-border)',
                  borderRadius: 8,
                  background: 'var(--ao-soft)',
                  color: 'var(--ao-text)',
                  cursor: 'pointer',
                  fontWeight: 800,
                }}
              >
                Dev: test Workflow Engine
              </button>
            </div>

            {photoWorkflowPreview && (
              <div
                style={{
                  marginTop: 10,
                  padding: 10,
                  border: '1px solid var(--ao-divider)',
                  borderRadius: 8,
                  background: 'var(--ao-soft)',
                  color: 'var(--ao-text)',
                  fontSize: 13,
                }}
              >
                <div style={{ fontWeight: 800 }}>
                  Dev: Photo Workflow Preview
                </div>
<div
  style={{
    marginTop: 6,
    color: 'var(--ao-muted)',
    fontSize: 13,
    fontWeight: 700,
  }}
>
  Stato workflow: {photoWorkflowPreview.state}
</div>
                <dl
                  style={{
                    display: 'grid',
                    gap: 6,
                    margin: '8px 0 0',
                  }}
                >
                  <div>
                    <dt style={{ color: 'var(--ao-muted)' }}>Cantiere</dt>
                    <dd style={{ margin: 0, fontWeight: 700 }}>
                      {cantiere?.nome || nomeCantiere || '-'}
                    </dd>
                  </div>
                  <div>
                    <dt style={{ color: 'var(--ao-muted)' }}>Foto nel contesto</dt>
                    <dd style={{ margin: 0, fontWeight: 700 }}>
                      {context.statistics.photos}
                    </dd>
                  </div>
                  <div>
                    <dt style={{ color: 'var(--ao-muted)' }}>Ultima attività</dt>
                    <dd style={{ margin: 0, fontWeight: 700 }}>
                      {context.lastActivity?.title || '-'}
                    </dd>
                  </div>
                </dl>
              <ol
  style={{
    display: 'grid',
    gap: 8,
    margin: '10px 0 0',
    paddingLeft: 20,
  }}
>
  {photoWorkflowPreview.steps.map((step) => (
    <li key={step.id}>
      <div style={{ fontWeight: 700 }}>{step.title}</div>
      {step.description && (
        <div style={{ color: 'var(--ao-muted)', marginTop: 2 }}>
          {step.description}
        </div>
      )}
    </li>
  ))}
</ol>

<div
  style={{
    marginTop: 14,
    padding: 10,
    border: '1px solid var(--ao-divider)',
    borderRadius: 8,
    background: 'var(--ao-surface)',
  }}
>
  <div style={{ fontWeight: 800, marginBottom: 8 }}>Pipeline</div>

  {photoWorkflowPreview.pipeline ? (
    <div style={{ display: 'grid', gap: 6 }}>
      <div>
        <IconaApp nome="Clock3" /> Event Engine:{' '}
        {photoWorkflowPreview.pipeline.event?.status ?? 'non disponibile'}
      </div>
      <div>
        <IconaApp nome="Clock3" /> Context Engine:{' '}
        {photoWorkflowPreview.pipeline.context?.status ?? 'non disponibile'}
      </div>
      <div>
        <IconaApp nome="Clock3" /> Decision Engine:{' '}
        {photoWorkflowPreview.pipeline.decision?.status ?? 'non disponibile'}
      </div>
      <div>
        <IconaApp nome="Clock3" /> Action Engine:{' '}
        {photoWorkflowPreview.pipeline.action?.status ?? 'non disponibile'}
      </div>
    </div>
  ) : (
    <div style={{ color: 'var(--ao-muted)' }}>Pipeline non disponibile</div>
  )}
</div>

<div
  style={{
    marginTop: 14,
    padding: 10,
    border: '1px solid var(--ao-divider)',
    borderRadius: 8,
    background: 'var(--ao-surface)',
  }}
>
  <div
    style={{
      fontWeight: 800,
      marginBottom: 8,
    }}
  >
    Pipeline
  </div>

  {photoWorkflowPreview.pipeline ? (
    <div
      style={{
        display: 'grid',
        gap: 6,
      }}
    >
      <div>
        <IconaApp nome="Clock3" /> Event Engine:{' '}
        {photoWorkflowPreview.pipeline.event?.status ?? 'non disponibile'}
      </div>

      <div>
        <IconaApp nome="Clock3" /> Context Engine:{' '}
        {photoWorkflowPreview.pipeline.context?.status ?? 'non disponibile'}
      </div>

      <div>
        <IconaApp nome="Clock3" /> Decision Engine:{' '}
        {photoWorkflowPreview.pipeline.decision?.status ?? 'non disponibile'}
      </div>

      <div>
        <IconaApp nome="Clock3" /> Action Engine:{' '}
        {photoWorkflowPreview.pipeline.action?.status ?? 'non disponibile'}
      </div>
    </div>
  ) : (
    <div style={{ color: 'var(--ao-muted)' }}>
      Pipeline non disponibile
    </div>
  )}
</div>
              </div>
            )}

            {actionSmokeTestResult && (
              <div
                style={{
                  marginTop: 10,
                  padding: 10,
                  border: '1px solid var(--ao-divider)',
                  borderRadius: 8,
                  background: 'var(--ao-soft)',
                  color: 'var(--ao-text)',
                  fontSize: 13,
                }}
              >
                <div style={{ fontWeight: 800 }}>
                  success generale:{' '}
                  {actionSmokeTestResult.success ? 'true' : 'false'}
                </div>
                <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
                  {actionSmokeTestResult.checks.map((check) => (
                    <div key={check.name}>
                      <div>
                        {check.name}: {check.passed ? 'passed' : 'failed'}
                      </div>
                      {check.reason && (
                        <div style={{ color: 'var(--ao-muted)', marginTop: 2 }}>
                          reason: {check.reason}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

                    {workflowSmokeTestResult && (
              <div
                style={{
                  marginTop: 10,
                  padding: 10,
                  border: '1px solid var(--ao-divider)',
                  borderRadius: 8,
                  background: 'var(--ao-soft)',
                  color: 'var(--ao-text)',
                  fontSize: 13,
                }}
              >
                <div style={{ fontWeight: 800 }}>
                  Workflow Engine success generale:{' '}
                  {workflowSmokeTestResult.success ? 'true' : 'false'}
                </div>
                <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
                  {workflowSmokeTestResult.checks.map((check) => (
                    <div key={check.name}>
                      <div>
                        {check.name}: {check.passed ? 'passed' : 'failed'}
                      </div>
                      {check.reason && (
                        <div style={{ color: 'var(--ao-muted)', marginTop: 2 }}>
                          reason: {check.reason}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <RuntimeInspector />
          </section>
        )}
        </GruppoFascicolo>
        <GruppoFascicolo data-guida="ca-sintesi" titolo="Riepilogo economico del cantiere" icona={ChartColumn}>
          {panoramica}
        </GruppoFascicolo>
        <GruppoFascicolo data-guida="ca-operazioni" titolo="Azioni operative" icona={Wrench}>
          {azioniOperative}
        </GruppoFascicolo>
      </div>
      </div>
      {!inPanoramica && (
        <IntestazioneSezioneFascicolo
          icona={cards.find(card => card.tab === tabCorrente)?.icon ?? 'Bot'}
          titolo={cards.find(card => card.tab === tabCorrente)?.titolo ?? 'AI'}
          cantiere={nomeCantiereVisualizzato || nomeCantiere}
          torna={() => cambiaTab('panoramica')}
        />
      )}
      {!inPanoramica && (
        <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
          {children || contenuti[tabCorrente] || <p>Nessun contenuto collegato.</p>}
        </div>
      )}
    </section>
  )
}

function formatDashboardValue(value?: number) {
  return typeof value === 'number' ? String(value) : '-'
}

function TimelineGroup({
  titolo,
  eventi,
}: {
  titolo: string
  eventi: TimelineEvent[]
}) {
  return (
    <section>
      <div
        style={{
          color: 'var(--ao-muted)',
          fontSize: 12,
          fontWeight: 800,
          marginBottom: 8,
          textTransform: 'uppercase',
        }}
      >
        {titolo}
      </div>

      {eventi.length > 0 ? (
        <div style={{ display: 'grid', gap: 8 }}>
          {eventi.map((evento, indice) => (
            <TimelineEvent key={`${evento.title}-${indice}`} evento={evento} />
          ))}
        </div>
      ) : (
        <TimelinePlaceholder />
      )}
    </section>
  )
}

function TimelineEvent({ evento }: { evento: TimelineEvent }) {
  return (
    <article
      style={{
        display: 'grid',
        gridTemplateColumns: '32px 1fr',
        gap: 10,
        padding: 10,
        border: '1px solid var(--ao-divider)',
        borderRadius: 8,
        background: 'var(--ao-soft)',
      }}
    >
      <div style={{ fontSize: 20, lineHeight: '24px' }}>
        <IconaApp nome={iconeEventi[evento.source] ?? 'Info'} />
      </div>
      <div>
        <div style={{ fontWeight: 800, color: 'var(--ao-text)' }}>
          {evento.title}
        </div>
        <div style={{ color: 'var(--ao-muted)', fontSize: 13, marginTop: 3 }}>
          {evento.description}
        </div>
        {evento.date && (
          <div style={{ color: 'var(--ao-muted)', fontSize: 12, marginTop: 4 }}>
            <DateLabel value={evento.date}/>
          </div>
        )}
      </div>
    </article>
  )
}

function TimelinePlaceholder() {
  return (
    <article
      style={{
        padding: 10,
        border: '1px dashed var(--ao-border)',
        borderRadius: 8,
        background: 'var(--ao-soft)',
        color: 'var(--ao-muted)',
      }}
    >
      <strong style={{ display: 'block', color: 'var(--ao-muted)' }}>
        Nessun evento recente disponibile.
      </strong>
      <span style={{ display: 'block', marginTop: 4 }}>
        Qui compariranno foto, rapportini, documenti, SAL e decisioni AI del
        cantiere.
      </span>
    </article>
  )
}

function gruppoDaData(dataOra?: string): 'oggi' | 'recenti' {
  const dataEvento = String(dataOra || '').slice(0, 10)
  const oggi = new Date().toISOString().slice(0, 10)

  return dataEvento === oggi ? 'oggi' : 'recenti'
}

function formatContextDate(date: Date) {
  return new Intl.DateTimeFormat('it-IT', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date)
}
function buildAssistantObservations(context: ReturnType<typeof buildConstructionContext>) {
  const observations: string[] = []

  if (context.statistics.photos > 0) {
    observations.push(`Sono presenti ${context.statistics.photos} foto nel fascicolo.`)
  } else {
    observations.push('Non risultano ancora foto collegate al cantiere.')
  }

  if (context.statistics.reports > 0) {
    observations.push(`Sono presenti ${context.statistics.reports} rapportini registrati.`)
  } else {
    observations.push('Non risultano ancora rapportini collegati al cantiere.')
  }

  if (context.statistics.documents > 0) {
    observations.push(`Sono presenti ${context.statistics.documents} documenti collegati.`)
  }

  if (context.statistics.sal > 0) {
    observations.push(`Sono presenti ${context.statistics.sal} SAL da consultare o verificare.`)
  }

  if (context.lastActivity) {
    observations.push(`Ultima attività rilevata: ${context.lastActivity.title}.`)
  }

  return observations.slice(0, 4)
}
const iconeEventi: Record<TimelineEvent['source'], NomeIcona> = {
  photo: 'Camera', daily_report: 'ClipboardList', document: 'Files', sal: 'ChartColumn',
  economy: 'ChartNoAxesCombined', worker: 'Users', ai: 'Bot', system: 'Settings',
}

function alertSeverityIcon(severity: string) {
  if (severity === 'warning') return <IconaApp nome="TriangleAlert" descrizione="Attenzione" />
  if (severity === 'error' || severity === 'critical') return <IconaApp nome="CircleAlert" descrizione="Critico" />

  return <IconaApp nome="Info" descrizione="Informazione" />
}

function decisionStatusLabel(status: string) {
  if (status === 'accepted') return 'Accettata'
  if (status === 'rejected') return 'Rifiutata'
  if (status === 'executed') return 'Eseguita'

  return 'Proposta'
}

