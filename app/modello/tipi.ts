export type Modello = {
  nome: string
  sottotitolo: string
  indirizzo: string
  piva: string
  telefono: string
  email: string
  origine: 'crea' | 'carica'
  simbolo: 'iniziali' | 'casa' | 'edificio' | 'testo'
  carattere: 'moderno' | 'classico' | 'tecnico'
  colori: number
  usaLogo: boolean
  png: string
}

export type Intestazione = { originale: boolean; modello: Modello | null }
export const neutra: Intestazione = { originale: false, modello: null }
export const vuoto: Modello = {
  nome: '', sottotitolo: '', indirizzo: '', piva: '', telefono: '', email: '',
  origine: 'crea', simbolo: 'iniziali', carattere: 'moderno', colori: 0, usaLogo: true, png: '',
}

const limiti = { nome: 100, sottotitolo: 80, indirizzo: 150, piva: 24, telefono: 35, email: 120 }
function pngValido(p: unknown): p is string {
  return typeof p === 'string' && p.length <= 190000 && p.length >= 100 &&
    /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(p)
}
export function pngLogo(m: Modello | null): string {
  return m?.usaLogo && pngValido(m.png) ? m.png : ''
}

export function modelloValido(v: unknown): v is Modello {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  const m = v as Modello
  return Object.keys(m).length === Object.keys(vuoto).length &&
    Object.keys(vuoto).every(k => Object.hasOwn(m,k)) &&
    (Object.keys(limiti) as (keyof typeof limiti)[]).every(k =>
      typeof m[k] === 'string' && m[k].length <= limiti[k] && !/[\p{Cc}\p{Cf}]/u.test(m[k])) &&
    !!m.nome.trim() && (m.origine === 'crea' || m.origine === 'carica') &&
    ['iniziali','casa','edificio','testo'].includes(m.simbolo) &&
    ['moderno','classico','tecnico'].includes(m.carattere) &&
    Number.isInteger(m.colori) && m.colori >= 0 && m.colori <= 3 &&
    typeof m.usaLogo === 'boolean' && ((!m.usaLogo && m.png === '') || pngValido(m.png))
}

function html(testo: string) {
  return testo.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    .replaceAll('"','&quot;').replaceAll("'",'&#39;')
}

export function testataHtml(i: Intestazione): string {
  if (i.originale || !i.modello) return ''
  const m = i.modello
  const png = pngLogo(m)
  const recapiti = [m.indirizzo, m.piva && 'P. IVA '+m.piva, m.telefono && 'Tel. '+m.telefono, m.email]
    .filter(Boolean).map(html).join(' · ')
  return '<div style="display:flex;align-items:center;gap:14px;break-inside:avoid;margin:0 0 12px;color:#18324b;overflow-wrap:anywhere;line-height:1.35">' +
    (png ? '<img alt="Logo aziendale" style="width:39%;max-width:60mm;height:auto;object-fit:contain" src="'+png+'">' : '') +
    '<div style="font-size:10pt;min-width:0"><b>'+html(m.nome)+'</b>' +
    ((!png || m.origine === 'carica') && m.sottotitolo ? ' · '+html(m.sottotitolo) : '') +
    (recapiti ? '<br>'+recapiti : '')+'</div></div>'
}
