import type { Modello } from './tipi'

export const palette = [
  { nome: 'Blu e arancio', base: '#0e3764', accento: '#f27b2f' },
  { nome: 'Verde bosco e oro', base: '#15584e', accento: '#d2a74e' },
  { nome: 'Antracite e rosso', base: '#293440', accento: '#d64c44' },
  { nome: 'Blu notte e azzurro', base: '#182756', accento: '#34a4e3' },
] as const

const caratteri = {
  moderno: 'Arial, sans-serif',
  classico: 'Georgia, serif',
  tecnico: '"Courier New", monospace',
}

function superficie(lato = 800) {
  const tela = document.createElement('canvas')
  tela.width = lato
  tela.height = lato / 4
  const ctx = tela.getContext('2d')
  if (!ctx) throw new Error('Impossibile preparare il logo su questo dispositivo.')
  return ctx
}

export function iniziali(nome: string) {
  const parole: string[] = nome.toLocaleUpperCase('it-IT').match(/[\p{L}\p{N}]+/gu) || []
  if (parole.length < 2) return Array.from(parole[0] || '').slice(0, 2).join('')
  return Array.from(parole[0])[0] + Array.from(parole[1])[0]
}

function simbolo(ctx: CanvasRenderingContext2D, m: Modello) {
  const colori = palette[m.colori]
  ctx.fillStyle = colori.base
  ctx.beginPath()
  ctx.moveTo(6, 14)
  ctx.lineTo(133, 14)
  ctx.quadraticCurveTo(178, 14, 178, 59)
  ctx.lineTo(178, 174)
  ctx.lineTo(6, 174)
  ctx.fill()
  ctx.fillStyle = colori.accento
  ctx.fillRect(6, 173, 172, 13)
  ctx.fillStyle = '#ffffff'
  if (m.simbolo === 'iniziali') {
    ctx.font = 'bold 82px ' + caratteri[m.carattere]
    ctx.textAlign = 'center'
    ctx.fillText(iniziali(m.nome) || '•', 92, 96, 146)
    return
  }
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 9
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.beginPath()
  if (m.simbolo === 'casa') {
    ctx.moveTo(31, 90)
    ctx.lineTo(92, 37)
    ctx.lineTo(153, 90)
    ctx.moveTo(47, 78)
    ctx.lineTo(47, 145)
    ctx.lineTo(77, 145)
    ctx.lineTo(77, 103)
    ctx.lineTo(107, 103)
    ctx.lineTo(107, 145)
    ctx.lineTo(137, 145)
    ctx.lineTo(137, 78)
  } else {
    ctx.rect(44, 44, 64, 101)
    ctx.rect(108, 87, 35, 58)
    for (const x of [59, 81]) for (const y of [59, 82, 105]) ctx.fillRect(x, y, 12, 12)
  }
  ctx.stroke()
}

// Lo stesso PNG usato nell’anteprima viene salvato per Excel e per la stampa.
export function creaLogo(m: Modello) {
  const ctx = superficie()
  ctx.textBaseline = 'middle'
  if (m.simbolo !== 'testo') simbolo(ctx, m)
  const x = m.simbolo === 'testo' ? 8 : 208
  const larghezza = 788 - x
  const nome = (m.nome.trim() || 'Nome impresa').toLocaleUpperCase('it-IT')
  const sotto = m.sottotitolo.trim().toLocaleUpperCase('it-IT')
  ctx.textAlign = 'left'
  ctx.fillStyle = palette[m.colori].base
  ctx.font = 'bold 85px ' + caratteri[m.carattere]
  // Se il nome è lungo, dividilo vicino al centro, preferendo una pausa fra parole.
  const righe = [nome]
  if (ctx.measureText(nome).width > larghezza * 1.8) {
    const lettere = Array.from(nome)
    const centro = Math.round(lettere.length / 2)
    let posizione = centro
    for (let d = 0; d < centro / 2; d++) {
      if (lettere[centro - d] === ' ') { posizione = centro - d; break }
      if (lettere[centro + d] === ' ') { posizione = centro + d; break }
    }
    righe[0] = lettere.slice(0, posizione).join('').trim()
    righe.push(lettere.slice(posizione).join('').trim())
  }
  const max = Math.max(...righe.map(r => ctx.measureText(r).width))
  const corpo = Math.min(righe.length === 2 ? 66 : 85, 85 * larghezza / Math.max(1, max))
  ctx.font = 'bold ' + corpo + 'px ' + caratteri[m.carattere]
  const y = sotto ? 78 : 101
  righe.forEach((r, i) => ctx.fillText(r, x, y + (i - (righe.length - 1) / 2) * corpo, larghezza))
  if (sotto) {
    ctx.font = 'bold 32px Arial, sans-serif'
    ctx.fillStyle = '#455769'
    const taglia = Math.min(32, 32 * larghezza / Math.max(1, ctx.measureText(sotto).width))
    ctx.font = 'bold ' + taglia + 'px Arial, sans-serif'
    ctx.fillText(sotto, x, y + corpo * righe.length / 2 + 23, larghezza)
  }
  return codifica(ctx)
}

function codifica(ctx: CanvasRenderingContext2D) {
  // Se l'immagine ha molto dettaglio, riduci la risoluzione conservando il rapporto 4:1.
  for (const lato of [800, 640, 480, 360]) {
    const out = lato === 800 ? ctx : superficie(lato)
    if (out !== ctx) out.drawImage(ctx.canvas, 0, 0, lato, lato / 4)
    const png = out.canvas.toDataURL('image/png')
    if (png.startsWith('data:image/png;base64,') && png.length <= 190000) return png
  }
  throw new Error('Logo troppo complesso. Scegli un’immagine più semplice.')
}

export async function leggiLogo(file: File) {
  const formato = 'Scegli un’immagine PNG, JPG o WebP fino a 5 MB.'
  if (file.size === 0 || file.size > 5 * 1024 * 1024) throw new Error(formato)
  const firma = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()))
  if (!(file.type === 'image/png' && firma.startsWith('\x89PNG\r\n\x1a\n') ||
        file.type === 'image/jpeg' && firma.startsWith('\xff\xd8\xff') ||
        file.type === 'image/webp' && firma.startsWith('RIFF') && firma.slice(8) === 'WEBP')) {
    throw new Error(formato)
  }
  const img = new Image()
  const url = URL.createObjectURL(file)
  try {
    img.src = url
    try { await img.decode() } catch { throw new Error('Immagine illeggibile. Scegli un altro file.') }
    const w = img.naturalWidth, h = img.naturalHeight
    if (!w || !h) throw new Error('L’immagine non ha dimensioni valide.')
    const ctx = superficie()
    const scala = Math.min(800 / w, 200 / h)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, (200 - h * scala) / 2, w * scala, h * scala)
    return codifica(ctx)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function normalizzaLogoProfilo(png: string) {
  if (png.length > 750000) throw new Error('Logo del profilo troppo grande.')
  const dati = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(png)
  if (!dati) throw new Error('Logo del profilo non valido.')
  const bytes = Uint8Array.from(atob(dati[2]), c => c.charCodeAt(0))
  return leggiLogo(new File([bytes], 'logo', { type: dati[1] }))
}
