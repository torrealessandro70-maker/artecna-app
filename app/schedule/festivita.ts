// Date civili ISO. Nessuna conversione nel fuso orario del dispositivo.
export type Zona = { regione: string; comune: string }
export type Ricorrenza = Zona & { nome: string; data: string } // MM-GG oppure AAAA-MM-GG
export type Calendari = { sede: Zona; cantieri: Record<string, Zona>; extra: Ricorrenza[] }
export type Sito = { id?: string; nome: string; indirizzo?: string | null }

export const regioni = ['Abruzzo', 'Basilicata', 'Calabria', 'Campania', 'Emilia-Romagna',
  'Friuli-Venezia Giulia', 'Lazio', 'Liguria', 'Lombardia', 'Marche', 'Molise', 'Piemonte',
  'Puglia', 'Sardegna', 'Sicilia', 'Toscana', 'Trentino-Alto Adige', 'Umbria', 'Valle d’Aosta', 'Veneto']

export const italia: Zona = { regione: '', comune: '' }
export const sedeArtecna: Zona = { regione: 'Sicilia', comune: 'Mascalucia' }
export const iniziale = (sede: Zona): Calendari => ({ sede, cantieri: {}, extra: [] })

// L. 260/1949 e successive modifiche. San Francesco dal 2026 (L. 151/2025).
const fisse: Record<string, string> = {
  '01-01': 'Capodanno', '01-06': 'Epifania', '04-25': 'Festa della Liberazione',
  '05-01': 'Festa del Lavoro', '06-02': 'Festa della Repubblica', '08-15': 'Ferragosto · Assunzione',
  '11-01': 'Ognissanti', '12-08': 'Immacolata Concezione', '12-25': 'Natale', '12-26': 'Santo Stefano',
}

// Calendario patronale CPIA Catania 2 (2026/27) e calendari comunali.
// Per gli altri Comuni si può indicare il patrono nelle impostazioni.
export const patroni: Ricorrenza[] = [
  ['Aci Sant’Antonio', '01-17', 'Sant’Antonio Abate'], ['Acireale', '07-26', 'Santa Venera'],
  ['Adrano', '08-03', 'San Nicolò Politi'], ['Belpasso', '12-13', 'Santa Lucia'],
  ['Biancavilla', '10-05', 'San Placido Abate'], ['Bronte', '02-03', 'San Biagio'],
  ['Calatabiano', '04-23', 'San Giorgio'], ['Catania', '02-05', 'Sant’Agata'],
  ['Giarre', '05-15', 'Sant’Isidoro'], ['Gravina di Catania', '06-13', 'Sant’Antonio di Padova'],
  ['Linguaglossa', '09-01', 'Sant’Egidio'], ['Mascalucia', '06-15', 'San Vito'],
  ['Misterbianco', '01-17', 'Sant’Antonio Abate'], ['Nicolosi', '06-13', 'Sant’Antonio di Padova'],
  ['Palermo', '07-15', 'Santa Rosalia'], ['Paternò', '12-04', 'Santa Barbara'],
  ['Randazzo', '03-19', 'San Giuseppe'], ['San Giovanni la Punta', '12-27', 'San Giovanni Evangelista'],
  ['Santa Maria di Licodia', '03-19', 'San Giuseppe'], ['Santa Venerina', '07-26', 'Santa Venera'],
  ['Viagrande', '01-15', 'San Mauro Abate'],
  ['Bologna', '10-04', 'San Petronio', 'Emilia-Romagna'], ['Firenze', '06-24', 'San Giovanni Battista', 'Toscana'],
  ['Genova', '06-24', 'San Giovanni Battista', 'Liguria'], ['Milano', '12-07', 'Sant’Ambrogio', 'Lombardia'],
  ['Napoli', '09-19', 'San Gennaro', 'Campania'], ['Roma', '06-29', 'Santi Pietro e Paolo', 'Lazio'],
  ['Torino', '06-24', 'San Giovanni Battista', 'Piemonte'],
].map(([comune, data, nome, regione = 'Sicilia']) => ({ comune, data, nome, regione }))

export function chiave(nome: string) {
  return nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/['’ʼ]/g, ' ').replace(/\s+/g, ' ').trim()
}

export const stessaZona = (a: Zona, b: Zona) => a.regione === b.regione && chiave(a.comune) === chiave(b.comune)
export const patrono = (zona: Zona) => patroni.find(p => stessaZona(zona, p))
export const descrivi = (zona: Zona) => [zona.comune, zona.regione].filter(Boolean).join(' · ') || 'Italia'

// Si riconosce solo il Comune completo, separato dalla via. Mai nomi di clienti,
// indirizzi parziali o il solo capoluogo scritto dopo un altro Comune.
export function daIndirizzo(indirizzo?: string | null): Zona | undefined {
  if (typeof indirizzo !== 'string' || !indirizzo.trim()) return
  const parti = indirizzo.split(/[,;\n]|\s+[-–]\s+/).map(s => s.trim()).filter(Boolean)
  const comuni = parti.filter(s => !/^(?:Italia|Italy|[A-Z]{2}|\([A-Z]{2}\)|\d{5})$/i.test(s)
    && !regioni.some(r => chiave(r) === chiave(s)))
  const colCap = comuni.find(s => /\b\d{5}\s+\D/.test(s))
  // La provincia può figurare per esteso subito dopo il Comune.
  const penultimo = comuni.at(-2) ?? ''
  const ultimo = comuni.at(-1) ?? ''
  const provincia = /^(Catania|Palermo|Bologna|Firenze|Genova|Milano|Napoli|Roma|Torino)$/i.test(ultimo)
  const comune = colCap || (provincia && /^[^\d]+$/.test(penultimo) &&
    !/^(via|viale|piazza|corso|strada|contrada|vicolo|largo)\s/i.test(penultimo) ? penultimo : ultimo)
  const nome = comune.replace(/^.*\b\d{5}\s+/, '').replace(/\s+\(?[A-Z]{2}\)?$/i, '')
  const voce = patroni.find(p => chiave(p.comune) === chiave(nome))
  if (voce) return { regione: voce.regione, comune: voce.comune }
}

// Computo gregoriano di Meeus/Jones/Butcher, espresso come giorno di marzo
// (32 = 1 aprile). Questo evita anche il cambio dell'ora nella notte di Pasqua.
function pasqua(anno: number) {
  const a = anno % 19, b = Math.floor(anno / 100), c = anno % 100
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7
  return 22 + h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451)
}

function valida(iso: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return
  const giorno = new Date(iso + 'T12:00:00Z')
  if (Number.isFinite(giorno.getTime()) && giorno.toISOString().slice(0, 10) === iso) return giorno
}

export function festivita(iso: string, zona: Zona = italia, extra: Ricorrenza[] = []): string {
  const giorno = valida(iso)
  if (!giorno) return ''
  const data = iso.slice(5), anno = giorno.getUTCFullYear()
  const nomi = new Set<string>()
  if (fisse[data] && (data !== '06-02' || anno >= 2001)) nomi.add(fisse[data])
  if (anno >= 2026 && data === '10-04') nomi.add('San Francesco d’Assisi')
  if (giorno.getUTCMonth() === 2 || giorno.getUTCMonth() === 3) {
    const scarto = giorno.getUTCDate() + (giorno.getUTCMonth() === 3 ? 31 : 0) - pasqua(anno)
    if (scarto === 0) nomi.add('Pasqua')
    if (scarto === 1) nomi.add('Pasquetta')
  }
  const santo = patrono(zona)
  if (santo?.data === data) nomi.add(santo.nome + ' · ' + santo.comune)
  for (const r of extra) {
    if ((r.data === data || r.data === iso) && r.regione === zona.regione && (!r.comune || stessaZona(r, zona)))
      nomi.add(r.nome + ' · ' + (r.comune || r.regione))
  }
  return [...nomi].join(' / ') || (giorno.getUTCDay() === 0 ? 'Domenica' : '')
}

export function validaZona(z: Zona) {
  return !!z && typeof z.comune === 'string' && z.comune.length <= 80 &&
    (regioni.includes(z.regione) || (z.regione === '' && z.comune === ''))
}

export function leggiCalendari(testo: string): Calendari | null {
  try {
    const dati: Calendari = JSON.parse(testo)
    if (!validaZona(dati.sede) || !dati.cantieri || typeof dati.cantieri !== 'object' ||
        Array.isArray(dati.cantieri) || !Object.values(dati.cantieri).every(validaZona) ||
        !Array.isArray(dati.extra) || !dati.extra.every(r => validaZona(r) && r.regione &&
          typeof r.nome === 'string' && r.nome.trim() && r.nome.length <= 70 &&
          typeof r.data === 'string' && valida(r.data.length === 5 ? '2000-' + r.data : r.data))) return null
    return dati
  } catch { return null }
}
