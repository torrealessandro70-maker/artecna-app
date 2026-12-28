import { aiutiAgenda } from './agenda'
import { aiutiRapportini } from './rapportini'
import type { Area } from './PulsanteGuida'

export const aiuti = { ...aiutiAgenda, ...aiutiRapportini }
export const sezioni: Record<Area, [string, string]> = {
  agenda: ['Agenda', 'Dall’Agenda al rapportino'],
  attivita: ['Attività', 'Pianifica il lavoro della squadra'],
  rapportini: ['Rapportini', 'Registra la giornata in cantiere'],
}

// Le finestre hanno la precedenza sugli elenchi che rimangono montati sotto.
const finestre = ['ra-editor', 'ra-scelta', 'at-form', 'ag-form']
export const passi: Record<string, string[]> = {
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
  const principale = document.getElementById('area-lavoro-principale')
  if (!principale) return
  const area = document.querySelector<HTMLElement>('[data-nav-item][aria-current="page"]')?.dataset.navItem
  for (const id of [...finestre, ...(area && area in sezioni ? [area] : [])]) {
    const nodo = principale.querySelector<HTMLElement>('[data-guida-scope="'+id+'"]')
    if (nodo && presente(nodo)) return nodo
  }
  // Anche quando il menu su mobile è chiuso o la scheda è nel fascicolo.
  return Array.from(principale.querySelectorAll<HTMLElement>('[data-guida-scope]')).find(presente)
}

export function comandi(ambito: HTMLElement) {
  return Array.from(ambito.querySelectorAll<HTMLElement>('[data-guida]')).filter(n =>
    n.closest('[data-guida-scope]') === ambito && !!aiuti[n.dataset.guida!] && presente(n))
}

export function tappe(ambito: HTMLElement) {
  const elenco = comandi(ambito)
  const chiavi = passi[ambito.dataset.guidaScope!] ?? []
  const conRighe = elenco.some(n => n.dataset.guida === 'ra-operaio')
  return chiavi.flatMap(k => {
    if (k === 'ra-aggiungi' && conRighe) return []
    const n = elenco.find(x => x.dataset.guida === k)
    return n ? [n] : []
  })
}

export function mostra(nodo: HTMLElement) {
  nodo.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'nearest' })
}
