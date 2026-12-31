import { aiutiHome } from './home'
import { aiutiAgenda } from './agenda'
import { aiutiRapportini } from './rapportini'
import { aiutiSopralluoghi, passiSopralluoghi } from './sopralluoghi'
import { aiutiQuaderno, passiQuaderno } from './quaderno'
import { aiutiPreventivi, passiPreventivi } from './preventivi'
import { aiutiCantieri, passiCantieri } from './cantieri'
import { aiutiVarianti, passiVarianti } from './varianti'
import { aiutiSal, passiSal } from './sal'
import { aiutiPiani, passiPiani } from './pianiSicurezza'
import { aiutiFatture, passiFatture } from './fattureFornitori'
import type { Area } from './PulsanteGuida'

export const aiuti = { ...aiutiHome, ...aiutiAgenda, ...aiutiRapportini, ...aiutiSopralluoghi, ...aiutiQuaderno, ...aiutiPreventivi,
  ...aiutiCantieri, ...aiutiVarianti, ...aiutiSal, ...aiutiPiani, ...aiutiFatture }
export const sezioni: Record<Area, [string, string]> = {
  fattureFornitori: ['Fatture fornitori', 'Classifica e assegna le righe della fattura'],
  agenda: ['Agenda', 'Dall’Agenda al rapportino'],
  attivita: ['Attività', 'Pianifica il lavoro della squadra'],
  rapportini: ['Rapportini', 'Registra la giornata in cantiere'],
  sopralluoghi: ['Sopralluoghi', 'Fissa un sopralluogo'],
  quaderno: ['Quaderno', 'Raccogli lavori e misure'],
  preventivi: ['Preventivi', 'Dagli appunti al preventivo'],
  cantieri: ['Cantieri', 'Crea e ritrova un cantiere'],
  varianti: ['Varianti', 'Prepara una variante in bozza'],
  sal: ['SAL', 'Registra l’avanzamento dei lavori'],
  pos: ['POS', 'Prepara la bozza del POS'],
  pimus: ['PiMUS', 'Prepara la bozza del PiMUS'],
}

export const prefissi: Record<Area, string> = {
  agenda: 'ag-', attivita: 'at-', rapportini: 'ra-',
  sopralluoghi: 'so-', quaderno: 'qu-', preventivi: 'pr-',
  cantieri: 'ca-', varianti: 'va-', sal: 'sa-',
  pos: 'po-', pimus: 'pi-', fattureFornitori: 'ff-',
}

export function areaAmbito(ambito?: HTMLElement | null) {
  const chiave = ambito?.dataset.guidaScope
  return chiave && (Object.keys(sezioni) as Area[]).find(k => k === chiave || chiave.startsWith(prefissi[k]))
}

export function percorsoMenu(area: Area) {
  if (area === 'pos' || area === 'pimus') return 'Strumenti → Crea ' + sezioni[area][0]
  if (area === 'fattureFornitori') return 'Registro → Fatture fornitori → Fatture salvate → Apri'
  if (area === 'cantieri') return 'Cantieri → Elenco'
  if (area === 'varianti') return 'Cantieri → Scheda cantiere → Varianti'
  if (area === 'sal') return 'Cantieri → Fascicolo cantiere → SAL'
  if (area === 'preventivi') return 'Strumenti → Crea preventivo'
  if (area === 'quaderno') return 'Strumenti → Quaderno'
  return sezioni[area][0]
}

// Le finestre hanno la precedenza sugli elenchi che rimangono montati sotto.
const finestre = [
  'ff-righe',
  'qu-anteprima', 'qu-richiamo', 'qu-disegno', 'so-foto', 'pr-calcolo', 'ra-editor', 'ra-scelta', 'at-form', 'ag-form',
  'so-pdf', 'so-documento', 'qu-archivio', 'qu-editor', 'pr-revisione', 'pr-manuale',
  'pr-registro', 'pr-sopralluogo', 'so-form', 'so-dettaglio',
  'sa-anteprima', 'sa-tabella', 'sa-acconto', 'sa-acconti', 'sa-preparazione', 'sal',
  'va-revisione', 'va-prepara', 'va-appunti', 'va-nuova', 'va-raccolta-nuova', 'va-raccolta',
  'va-prestazioni', 'va-raccolte', 'va-dettaglio', 'va-gruppo', 'va-sorgente', 'va-economia', 'varianti',
  'pr-variante', 'ca-nuovo', 'ca-modifica', 'ca-documento', 'ca-analisi', 'ca-fascicolo', 'ca-scheda',
]
export const passi: Record<string, string[]> = {
  'ff-righe': passiFatture,
  ...passiSopralluoghi, ...passiQuaderno, ...passiPreventivi,
  ...passiCantieri, ...passiVarianti, ...passiSal, ...passiPiani,
  agenda: ['ag-apri', 'ag-nuova', 'ag-filtro-cantiere'],
  'ag-form': ['ag-titolo', 'ag-testo', 'ag-note', 'ag-data', 'ag-inizio', 'ag-fine', 'ag-tipo', 'ag-stato', 'ag-priorita', 'at-responsabile', 'ag-collega', 'ag-fascicolo', 'ag-salva'],
  attivita: ['at-nuova', 'at-cerca', 'at-scheda'],
  'at-form': ['at-titolo', 'at-cantiere', 'at-stato', 'at-priorita', 'at-responsabile', 'at-data', 'at-intera', 'at-inizio', 'at-fine', 'at-durata', 'at-note', 'at-testo', 'at-salva', 'at-rapportino'],
  rapportini: ['ra-nuovo', 'ra-cerca', 'ra-filtro-cantiere', 'ra-modifica'],
  'ra-scelta': ['ra-cantiere', 'ra-data', 'ra-apri'],
  'ra-editor': ['ra-esistente', 'ra-aggiungi', 'ra-operaio', 'ra-inizio', 'ra-fine', 'ra-pausa', 'ra-ore', 'ra-note', 'ra-salva', 'ra-altro'],
}

export function presente(n: HTMLElement) {
  // Un <details> chiuso può conservare i rettangoli dei figli. Solo il
  // primo sommario e i suoi controlli rimangono accessibili.
  for (let d = n.parentElement?.closest('details:not([open])'); d; d = d.parentElement?.closest('details:not([open])')) {
    if (!d.querySelector(':scope > summary')?.contains(n)) return false
  }
  return n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden'
}

export function ambitoAttivo() {
  // Richiama dall’archivio è montato fuori dal contenitore principale.
  const visibili = Array.from(document.querySelectorAll<HTMLElement>('[data-guida-scope]'))
    .filter(n => !n.closest('[inert], [hidden]') && presente(n))
  const nav = document.querySelector<HTMLElement>('[data-nav-item][aria-current="page"]')?.dataset.navItem
  const area = nav === 'creaPreventivo' ? 'preventivi' : nav === 'creaPos' ? 'pos' : nav === 'creaPimus' ? 'pimus' : nav
  for (const id of finestre) {
    const nodo = visibili.find(n => n.dataset.guidaScope === id)
    if (nodo) return nodo
  }
  return visibili.find(n => n.dataset.guidaScope === area) ?? visibili[0]
}

export function comandi(ambito: HTMLElement) {
  // Alcuni comandi della scheda e gli acconti SAL vivono accanto al pannello.
  const chiave = ambito.dataset.guidaScope
  const gruppi = [ambito]
  if (chiave === 'ca-scheda' || chiave === 'sal') {
    gruppi.push(...document.querySelectorAll<HTMLElement>('[data-guida-contesto="'+chiave+'"]'))
  }
  // In Economia gli acconti restano visibili anche a «SAL dettagliato» chiuso.
  if (chiave === 'ca-scheda') {
    gruppi.push(...ambito.querySelectorAll<HTMLElement>('[data-guida-contesto="sal"]'))
  }
  return gruppi.flatMap(gruppo => Array.from(gruppo.querySelectorAll<HTMLElement>('[data-guida]')).filter(n =>
    n.closest('[data-guida-scope],[data-guida-contesto]') === gruppo && !!aiuti[n.dataset.guida!] && presente(n)))
}

export function tappe(ambito: HTMLElement, origine?: HTMLElement) {
  const elenco = comandi(ambito)
  const chiavi = passi[ambito.dataset.guidaScope!] ?? []
  // La tappa può esistere una volta per ogni lavorazione o prestazione.
  // Una voce condizionale di un'altra riga non appartiene a quella in modifica.
  const riga = origine?.closest('[data-guida-gruppo]') ??
    origine?.closest(origine.dataset.guida?.startsWith('ra-') ? 'fieldset' : 'tr,li')
  const gruppo = riga && ambito.contains(riga) ? riga : null
  const locali = gruppo ? elenco.filter(n => gruppo.contains(n)) : []
  const conRighe = elenco.some(n => n.dataset.guida === 'ra-operaio')
  const conVoci = elenco.some(n => n.dataset.guida === 'pr-descrizione')
  return chiavi.flatMap(k => {
    if (conVoci && ['pr-cerca', 'pr-aggiungi-prezzo', 'pr-libera'].includes(k)) return []
    if (k === 'ra-aggiungi' && conRighe) return []
    if (origine?.dataset.guida === k && elenco.includes(origine)) return [origine]
    const n = locali.find(x => x.dataset.guida === k) ?? elenco.find(x => {
      if (x.dataset.guida !== k) return false
      if (!gruppo) return true
      const altra = x.closest(gruppo.hasAttribute('data-guida-gruppo') ? '[data-guida-gruppo]' : gruppo.tagName)
      return !altra || altra.parentElement !== gruppo.parentElement
    })
    return n ? [n] : []
  })
}

export function mostra(nodo: HTMLElement) {
  nodo.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'nearest' })
}
