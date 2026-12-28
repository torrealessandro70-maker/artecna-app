import { aiutiAgenda } from './agenda'
import { aiutiRapportini } from './rapportini'
import { aiutiSopralluoghi, passiSopralluoghi } from './sopralluoghi'
import { aiutiQuaderno, passiQuaderno } from './quaderno'
import { aiutiPreventivi, passiPreventivi } from './preventivi'
import type { Area } from './PulsanteGuida'

export const aiuti = { ...aiutiAgenda, ...aiutiRapportini, ...aiutiSopralluoghi, ...aiutiQuaderno, ...aiutiPreventivi }
export const sezioni: Record<Area, [string, string]> = {
  agenda: ['Agenda', 'Dall’Agenda al rapportino'],
  attivita: ['Attività', 'Pianifica il lavoro della squadra'],
  rapportini: ['Rapportini', 'Registra la giornata in cantiere'],
  sopralluoghi: ['Sopralluoghi', 'Fissa un sopralluogo'],
  quaderno: ['Quaderno', 'Raccogli lavori e misure'],
  preventivi: ['Preventivi', 'Dagli appunti al preventivo'],
}

export const prefissi: Record<Area, string> = {
  agenda: 'ag-', attivita: 'at-', rapportini: 'ra-',
  sopralluoghi: 'so-', quaderno: 'qu-', preventivi: 'pr-',
}

export function areaAmbito(ambito?: HTMLElement | null) {
  const chiave = ambito?.dataset.guidaScope
  return chiave && (Object.keys(sezioni) as Area[]).find(k => k === chiave || chiave.startsWith(prefissi[k]))
}

export function percorsoMenu(area: Area) {
  if (area === 'preventivi') return 'Strumenti → Crea preventivo'
  if (area === 'quaderno') return 'Strumenti → Quaderno'
  return sezioni[area][0]
}

// Le finestre hanno la precedenza sugli elenchi che rimangono montati sotto.
const finestre = [
  'qu-anteprima', 'qu-richiamo', 'qu-disegno', 'so-foto', 'pr-calcolo', 'ra-editor', 'ra-scelta', 'at-form', 'ag-form',
  'so-pdf', 'so-documento', 'qu-archivio', 'qu-editor', 'pr-revisione', 'pr-manuale',
  'pr-registro', 'pr-sopralluogo', 'pr-variante', 'so-form', 'so-dettaglio',
]
export const passi: Record<string, string[]> = {
  ...passiSopralluoghi, ...passiQuaderno, ...passiPreventivi,
  agenda: ['ag-apri', 'ag-nuova', 'ag-filtro-cantiere'],
  'ag-form': ['ag-titolo', 'ag-data', 'ag-inizio', 'ag-fine', 'at-responsabile', 'ag-collega', 'ag-fascicolo', 'ag-salva'],
  attivita: ['at-nuova', 'at-cerca', 'at-scheda'],
  'at-form': ['at-titolo', 'at-cantiere', 'at-responsabile', 'at-data', 'at-inizio', 'at-fine', 'at-note', 'at-salva', 'at-rapportino'],
  rapportini: ['ra-nuovo', 'ra-cerca', 'ra-filtro-cantiere', 'ra-modifica'],
  'ra-scelta': ['ra-cantiere', 'ra-data', 'ra-apri'],
  'ra-editor': ['ra-esistente', 'ra-aggiungi', 'ra-operaio', 'ra-inizio', 'ra-fine', 'ra-pausa', 'ra-ore', 'ra-note', 'ra-salva'],
}

export function presente(n: HTMLElement) {
  return n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden'
}

export function ambitoAttivo() {
  // Richiama dall’archivio è montato fuori dal contenitore principale.
  const visibili = Array.from(document.querySelectorAll<HTMLElement>('[data-guida-scope]'))
    .filter(n => !n.closest('[inert], [hidden]') && presente(n))
  const nav = document.querySelector<HTMLElement>('[data-nav-item][aria-current="page"]')?.dataset.navItem
  const area = nav === 'creaPreventivo' ? 'preventivi' : nav
  for (const id of finestre) {
    const nodo = visibili.find(n => n.dataset.guidaScope === id)
    if (nodo) return nodo
  }
  return visibili.find(n => n.dataset.guidaScope === area) ?? visibili[0]
}

export function comandi(ambito: HTMLElement) {
  return Array.from(ambito.querySelectorAll<HTMLElement>('[data-guida]')).filter(n =>
    n.closest('[data-guida-scope]') === ambito && !!aiuti[n.dataset.guida!] && presente(n))
}

export function tappe(ambito: HTMLElement) {
  const elenco = comandi(ambito)
  const chiavi = passi[ambito.dataset.guidaScope!] ?? []
  const conRighe = elenco.some(n => n.dataset.guida === 'ra-operaio')
  const conVoci = elenco.some(n => n.dataset.guida === 'pr-descrizione')
  return chiavi.flatMap(k => {
    if (conVoci && ['pr-cerca', 'pr-aggiungi-prezzo', 'pr-libera'].includes(k)) return []
    if (k === 'ra-aggiungi' && conRighe) return []
    const n = elenco.find(x => x.dataset.guida === k)
    return n ? [n] : []
  })
}

export function mostra(nodo: HTMLElement) {
  nodo.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'nearest' })
}
