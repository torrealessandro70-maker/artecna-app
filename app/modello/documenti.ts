import type jsPDF from 'jspdf'
import { pngLogo, type Intestazione, type Modello } from './tipi'

export function recapiti(m: Modello) {
  return [m.piva && 'P. IVA ' + m.piva, m.indirizzo, m.telefono && 'Tel. ' + m.telefono, m.email].filter(Boolean).join(' · ')
}

// Le schede A4 esistenti riservano i primi 28 mm alla testata.
// Il modello originale conserva le singole impaginazioni senza alcuna modifica.
export function testataPdf(doc: jsPDF, intestazione: Intestazione, titolo: string): boolean {
  if (intestazione.originale) return false
  const m = intestazione.modello
  const png = pngLogo(m)
  let x = 15
  if (png) {
    try {
      doc.addImage(png, 'PNG', x, 6, 56, 14)
      x += 61
    } catch { /* Il nome dell'impresa resta leggibile anche con un logo illeggibile. */ }
  }
  doc.setTextColor(15, 40, 65)
  const larghezza = 195 - x
  if (m) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(13)
    if (doc.getTextWidth(m.nome) > larghezza) doc.setFontSize(9)
    const nome: string[] = doc.splitTextToSize(m.nome, larghezza)
    doc.text(nome, x, 7, { lineHeightFactor: 1 })
    const inizio = 7 + nome.length * 3.6
    doc.setFont('helvetica', 'normal')
    const info = recapiti(m)
    if (info) {
      // Adatta anche indirizzi ed email lunghi senza spostare i dati della scheda.
      let dimensione = 9
      let righe: string[]
      do {
        doc.setFontSize(dimensione)
        righe = doc.splitTextToSize(info, larghezza)
        if (inizio + (righe.length - 1) * dimensione * 0.37 <= 22) break
        dimensione -= 0.5
      } while (dimensione >= 5)
      doc.text(righe, x, inizio, { lineHeightFactor: 1.03 })
    }
  }
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  if (titolo) doc.text(titolo, 15, 27)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(15, 23, 42)
  doc.setFontSize(11)
  return true
}
