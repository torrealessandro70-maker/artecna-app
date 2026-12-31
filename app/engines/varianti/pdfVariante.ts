import html2canvas from 'html2canvas'
import { jsPDF } from 'jspdf'

// Stessi margini A4 di stampaSingolaVariante. Si disegna una pagina per volta
// per non creare, sui telefoni, una singola immagine alta quanto tutto il computo.
const larghezza = 184
const altezza = 273

function pagine(doc: Document, scala: number) {
  const testata = doc.querySelector('thead')!
  const primaRiga = doc.querySelector('tbody tr')
  const tabella = doc.querySelector('table')!.getBoundingClientRect()
  const testa = Math.ceil(testata.getBoundingClientRect().height)
  const fine = Math.ceil(doc.body.getBoundingClientRect().height)
  const blocchi = Array.from(doc.querySelectorAll('body > *, tbody tr, tbody.chiusura'))
    .filter(n => n.tagName !== 'TABLE')
    .map(n => ({ n, r: n.getBoundingClientRect() }))
  const pagine: { da: number; a: number; ripeti: boolean }[] = []
  let da = 0
  while (da < fine) {
    const ripeti = da >= Math.floor(tabella.top) && da < Math.floor(tabella.bottom)
    const spazio = Math.floor(altezza / scala) - (ripeti ? testa : 0)
    let a = Math.min(fine, da + spazio)
    // Tieni unita la riga conclusiva al totale quando entrambi entrano nel foglio.
    for (const { n, r } of blocchi) {
      if (r.top >= a || r.bottom <= a) continue
      if (r.height <= spazio && Math.floor(r.top) > da) {
        a = Math.floor(r.top)
        if (n === primaRiga) {
          const titolo = doc.querySelector('h2')!.getBoundingClientRect()
          if (titolo.top > da) a = Math.floor(titolo.top)
        }
      } else if (r.height > spazio && !n.matches('tbody')) {
        // Una descrizione può superare un A4. Interrompi solo fra righe di testo.
        const range = doc.createRange()
        const parti = n.querySelectorAll('td, p, h3')
        for (const nodo of parti.length ? parti : [n]) {
          range.selectNodeContents(nodo)
          for (const linea of range.getClientRects()) {
            if (linea.top < a && linea.bottom > a && linea.top > da) a = Math.floor(linea.top)
          }
        }
      }
    }
    if (a <= da) throw Error('Impaginazione non disponibile')
    pagine.push({ da, a, ripeti })
    da = a
  }
  return { pagine, testata, testa }
}

// Riceve esclusivamente l’HTML cliente già validato e codificato dalla stampa.
// Il documento isolato non contiene altri elementi della scheda di cantiere.
export async function generaPdfVariante(pagina: string): Promise<Blob> {
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.setAttribute('sandbox', 'allow-same-origin')
  frame.tabIndex = -1
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:184mm;height:273mm;border:0;pointer-events:none'
  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('Caricamento non riuscito')), 15000)
      frame.onload = () => { clearTimeout(timeout); resolve() }
      frame.onerror = () => { clearTimeout(timeout); reject(Error('Stampa non disponibile')) }
      frame.srcdoc = pagina
      document.body.appendChild(frame)
    })
    const doc = frame.contentDocument!
    doc.documentElement.style.overflow = 'hidden'
    doc.body.style.cssText = 'margin:0;padding:0;display:flow-root;-webkit-text-size-adjust:100%'
    await doc.images[0]?.decode()
    await doc.fonts.ready
    const width = Math.ceil(doc.body.getBoundingClientRect().width)
    const scala = larghezza / width
    const { pagine: fogli, testata, testa } = pagine(doc, scala)
    const pdf = new jsPDF({ format: 'a4', unit: 'mm', compress: true })
    const opzioni = { scale: 2.5, width, logging: false, backgroundColor: '#ffffff' }
    let intestazione = ''
    for (const [i, foglio] of fogli.entries()) {
      if (i) pdf.addPage()
      let y = 12
      if (foglio.ripeti) {
        if (!intestazione) {
          const canvas = await html2canvas(testata, { ...opzioni, height: testa })
          intestazione = canvas.toDataURL('image/jpeg', 0.96)
        }
        pdf.addImage(intestazione, 'JPEG', 13, y, larghezza, testa * scala, 'intestazione')
        y += testa * scala
      }
      const height = foglio.a - foglio.da
      const canvas = await html2canvas(doc.body, { ...opzioni, y: foglio.da, height })
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.96), 'JPEG', 13, y, larghezza, height * scala)
      canvas.width = canvas.height = 0
    }
    return pdf.output('blob')
  } finally {
    frame.remove()
  }
}
