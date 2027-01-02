export const TIPI_ATTIVITA = [
  'Sopralluogo',
  'Cantiere',
  'Preventivo',
  'Telefonata',
  'Intervento su chiamata',
  'Manutenzione',
  'Materiali',
  'Pagamento',
  'Altro',
] as const

export type TipoAttivita = (typeof TIPI_ATTIVITA)[number]
export type StatoAttivita = 'da_fare' | 'completata'
export type TipoCollegamento =
  | 'sopralluogo'
  | 'cantiere'
  | 'cliente'
  | 'intervento'
  | 'manutenzione'
  | 'preventivo'

export type CollegamentoAgenda = {
  tipo: TipoCollegamento
  id?: string
  etichetta: string
  ciclo?: string
  scadenza?: string
}

export type VoceChecklistAttivita = {
  id: string
  testo: string
  completata: boolean
}

export type AttivitaAgenda = {
  id: string
  titolo: string
  descrizione: string
  data: string
  ora: string
  oraFine?: string
  tipo: TipoAttivita
  stato: StatoAttivita
  checklist?: VoceChecklistAttivita[]
  collegamento?: CollegamentoAgenda
  createdAt: string
  revisione?: string | null
  piano?: { livello: number; priorita: number; operaio: string; squadra?: string[]; indisponibile?: boolean }
  responsabile?: string
  collaboratori?: string[]
  sovrapposizioni?: string[]
}

export type OpzioneCollegamento = CollegamentoAgenda & {
  valore: string
}

export const AGENDA_STORAGE_KEY = 'artecna_agenda_attivita_v1'

export function dataLocale(date = new Date()) {
  const anno = date.getFullYear()
  const mese = String(date.getMonth() + 1).padStart(2, '0')
  const giorno = String(date.getDate()).padStart(2, '0')
  return `${anno}-${mese}-${giorno}`
}

export function aggiungiGiorni(data: string, giorni: number) {
  const date = new Date(`${data}T12:00:00`)
  date.setDate(date.getDate() + giorni)
  return dataLocale(date)
}

export function formattaData(data: string) {
  const date = new Date(`${data}T12:00:00`)
  if (Number.isNaN(date.getTime())) return data
  return new Intl.DateTimeFormat('it-IT', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(date)
}

function escapeIcs(testo: string) {
  return testo
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
}

function dataOraIcs(data: string, ora: string) {
  return `${data.replace(/-/g, '')}T${(ora || '09:00').replace(':', '')}00`
}

function descrizioneCalendario(attivita: AttivitaAgenda) {
  return [
    attivita.descrizione,
    attivita.checklist?.length
      ? `Checklist:\n${attivita.checklist
          .map((voce) => `${voce.completata ? '[x]' : '[ ]'} ${voce.testo}`)
          .join('\n')}`
      : '',
    attivita.collegamento
      ? `Fascicolo collegato: ${attivita.collegamento.etichetta}`
      : '',
    `Tipo: ${attivita.tipo}`,
  ]
    .filter(Boolean)
    .join('\n')
}

function intervalloCalendario(attivita: AttivitaAgenda) {
  const oraInizio = attivita.ora || '09:00'
  return {
    oraInizio,
    oraFine: attivita.oraFine || aggiungiUnOra(oraInizio),
  }
}

function dataOraIsoLocale(data: string, ora: string) {
  return `${data}T${ora}:00`
}

export function urlGoogleCalendar(attivita: AttivitaAgenda) {
  const { oraInizio, oraFine } = intervalloCalendario(attivita)
  const parametri = new URLSearchParams({
    action: 'TEMPLATE',
    text: attivita.titolo,
    dates: `${dataOraIcs(attivita.data, oraInizio)}/${dataOraIcs(
      attivita.data,
      oraFine
    )}`,
    details: descrizioneCalendario(attivita),
  })

  return `https://calendar.google.com/calendar/render?${parametri.toString()}`
}

export function urlOutlookCalendar(attivita: AttivitaAgenda) {
  const { oraInizio, oraFine } = intervalloCalendario(attivita)
  const parametri = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: attivita.titolo,
    startdt: dataOraIsoLocale(attivita.data, oraInizio),
    enddt: dataOraIsoLocale(attivita.data, oraFine),
    body: descrizioneCalendario(attivita),
  })

  return `https://outlook.live.com/calendar/0/deeplink/compose?${parametri.toString()}`
}

export function aggiungiUnOra(ora: string) {
  const [ore, minuti] = (ora || '09:00').split(':').map(Number)
  const totaleMinuti = ore * 60 + minuti + 60

  if (totaleMinuti >= 24 * 60) return '23:59'

  return `${String(Math.floor(totaleMinuti / 60)).padStart(2, '0')}:${String(
    totaleMinuti % 60
  ).padStart(2, '0')}`
}

export function esportaAttivitaIcs(attivita: AttivitaAgenda) {
  const { oraInizio, oraFine } = intervalloCalendario(attivita)
  const descrizione = descrizioneCalendario(attivita)

  const contenuto = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ARTECNA OS//Agenda//IT',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${attivita.id}@artecna-os`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`,
    `DTSTART:${dataOraIcs(attivita.data, oraInizio)}`,
    `DTEND:${dataOraIcs(attivita.data, oraFine)}`,
    `SUMMARY:${escapeIcs(attivita.titolo)}`,
    `DESCRIPTION:${escapeIcs(descrizione)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')

  const blob = new Blob([contenuto], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${attivita.titolo.replace(/[^a-zA-Z0-9_-]/g, '_') || 'attivita'}.ics`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
