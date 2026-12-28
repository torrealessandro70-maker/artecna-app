import type { Punto } from './posizioneAiuto'

export const durataPressione = 500
export function fermo(a: Punto, b: Punto) {
  return Math.hypot(a.x - b.x, a.y - b.y) <= 10
}

type Contatto = {
  nodo: HTMLElement
  punto: Punto
  inizio: number
  letto: boolean
}

// Il browser gestisce i tocchi brevi, lo scorrimento e lo zoom. Una pressione
// riconosciuta appartiene alla guida fino al rilascio, senza generare clic.
export function ascoltaPressione(
  bersaglio: (n: EventTarget | null) => HTMLElement | null,
  mostra: (nodo: HTMLElement, punto: Punto) => void,
  libera: () => void,
) {
  let timer = 0
  let contatto: Contatto | null = null
  let blocco: Contatto | null = null
  let scadenza = 0
  function reset() {
    window.clearTimeout(timer)
    contatto = null
  }
  function leggi() {
    if (!contatto || contatto.letto || !contatto.nodo.isConnected) return
    contatto.letto = true
    mostra(contatto.nodo, contatto.punto)
  }
  function inizia(e: TouchEvent) {
    reset()
    blocco = null
    if (e.touches.length !== 1) return
    const nodo = bersaglio(e.target)
    if (!nodo) return
    const t = e.touches[0]
    contatto = { nodo, punto: {x:t.clientX,y:t.clientY}, inizio:e.timeStamp, letto:false }
    timer = window.setTimeout(leggi, durataPressione)
  }
  function muovi(e: TouchEvent) {
    if (!contatto) return
    const t = e.touches[0]
    if (e.touches.length !== 1 || !fermo(contatto.punto,{x:t.clientX,y:t.clientY})) {
      if (contatto.letto) libera()
      else reset()
    }
  }
  function menu(e: MouseEvent) {
    if (contatto && bersaglio(e.target)===contatto.nodo) {
      e.preventDefault()
      e.stopPropagation()
      leggi()
    }
  }
  function termina(e: TouchEvent) {
    if (!contatto) return
    if (e.timeStamp-contatto.inizio >= durataPressione) leggi()
    if (contatto.letto) {
      if (e.cancelable) e.preventDefault()
      e.stopPropagation()
      blocco = contatto
      scadenza = e.timeStamp + 800
    }
    reset()
  }
  function annullaBlocco() { blocco = null }
  function clic(e: MouseEvent) {
    // Alcuni browser inviano anche un clic di compatibilità dopo il rilascio.
    // Una nuova pressione o il clic da tastiera restano sempre indipendenti.
    if (!blocco || e.timeStamp>scadenza || !e.detail) return
    if (bersaglio(e.target) === blocco.nodo || fermo(blocco.punto,{x:e.clientX,y:e.clientY})) {
      e.preventDefault()
      e.stopImmediatePropagation()
      blocco = null
    }
  }
  window.addEventListener('touchstart',inizia,{capture:true,passive:true})
  window.addEventListener('touchmove',muovi,{capture:true,passive:true})
  window.addEventListener('touchend',termina,{capture:true,passive:false})
  window.addEventListener('touchcancel',reset,true)
  window.addEventListener('contextmenu',menu,true)
  window.addEventListener('pointerdown',annullaBlocco,true)
  window.addEventListener('click',clic,true)
  window.addEventListener('blur',reset)
  return () => {
    reset()
    window.removeEventListener('touchstart',inizia,true)
    window.removeEventListener('touchmove',muovi,true)
    window.removeEventListener('touchend',termina,true)
    window.removeEventListener('touchcancel',reset,true)
    window.removeEventListener('contextmenu',menu,true)
    window.removeEventListener('pointerdown',annullaBlocco,true)
    window.removeEventListener('click',clic,true)
    window.removeEventListener('blur',reset)
  }
}
