type Rettangolo = { left: number; top: number; width: number; height: number }
export type Punto = { x: number; y: number }
type Lato = 'sopra' | 'sotto' | 'sinistra' | 'destra'

const limita = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max))

export function spostaBarraSeCoperta(
  finestra: Rettangolo, barra: Rettangolo, altezza: number, inAlto: boolean,
) {
  const bordo = 8
  if (finestra.left + finestra.width + bordo <= barra.left ||
      finestra.left >= barra.left + barra.width + bordo ||
      finestra.top + finestra.height + bordo <= barra.top ||
      finestra.top >= barra.top + barra.height + bordo) return false
  // Sposta la barra una sola volta e lasciala raggiungibile anche dopo l'uscita dal punto.
  const spazioOpposto = inAlto ? altezza - finestra.top - finestra.height : finestra.top
  return spazioOpposto >= barra.height + 24
}

// Il margine lascia spazio alla freccia e al bordo di evidenziazione.
export function posizioneAiuto(
  r: Rettangolo, finestra: Pick<Rettangolo, 'width' | 'height'>,
  schermo: {width: number; height: number}, barra: Rettangolo, punto?: Punto,
) {
  const { width: w, height: h } = finestra
  const dx = schermo.width - w - 10
  const dy = schermo.height - h - 10
  const x = limita(punto?.x ?? r.left + r.width / 2, r.left, r.left + r.width)
  const y = limita(punto?.y ?? r.top + r.height / 2, r.top, r.top + r.height)
  const incrocia = (a: number, b: number, n: Rettangolo) =>
    a < n.left + n.width && a + w > n.left && b < n.top + n.height && b + h > n.top
  function proposta(lato: Lato, left: number, top: number) {
    const verticale = lato === 'sopra' || lato === 'sotto'
    return { lato, left, top, freccia: verticale ? limita(x-left,20,w-20) : limita(y-top,20,h-20) }
  }
  const sinistra = limita(x - w/2, 10, dx)
  const alto = limita(y - h/2, 10, dy)
  const opzioni = [
    proposta('sotto', sinistra, r.top + r.height + 16),
    proposta('sopra', sinistra, r.top - h - 16),
    proposta('destra', r.left + r.width + 16, alto),
    proposta('sinistra', r.left - w - 16, alto),
  ].filter(p => p.left >= 10 && p.top >= 10 && p.left <= dx && p.top <= dy)
  const libera = opzioni.find(p => !incrocia(p.left, p.top, barra))
  if (libera) return libera
  // Su una scheda molto grande avvicina la spiegazione al punto indicato.
  const alternative = [
    proposta('sotto', sinistra, y + 20),
    proposta('sopra', sinistra, y - h - 20),
    proposta('destra', x + 20, alto),
    proposta('sinistra', x - w - 20, alto),
  ].filter(p => p.left >= 10 && p.top >= 10 && p.left <= dx && p.top <= dy)
  return alternative.find(p => !incrocia(p.left, p.top, barra)) ?? opzioni[0] ?? alternative[0]
    ?? proposta('sotto', sinistra, y < schermo.height/2 ? dy : 10)
}

export function rettangolo(n: HTMLElement) {
  let { top, bottom, left, right } = n.getBoundingClientRect()
  top = Math.max(0, top)
  left = Math.max(0, left)
  bottom = Math.min(window.innerHeight, bottom)
  right = Math.min(window.innerWidth, right)
  for (let p = n.parentElement; p; p = p.parentElement) {
    const css = getComputedStyle(p)
    if (css.overflowY !== 'visible' || css.overflowX !== 'visible') {
      const box = p.getBoundingClientRect()
      if (css.overflowY !== 'visible') {
        top = Math.max(top, box.top)
        bottom = Math.min(bottom, box.bottom)
      }
      if (css.overflowX !== 'visible') {
        left = Math.max(left, box.left)
        right = Math.min(right, box.right)
      }
    }
    // Le finestre fisse possono estendersi anche sopra il menu laterale.
    if (css.position === 'fixed' || p.matches('dialog:modal')) break
  }
  return { left, top, width: Math.max(0,right-left), height: Math.max(0,bottom-top) }
}
