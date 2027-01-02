export type CategoriaPromemoria = 'interventi' | 'manutenzioni'
export type SceltaAvviso = {
  modo: 'standard' | 'personalizzato' | 'spento'
  da: string
  ogni: number
  fino: string
}
export type Promemoria = Omit<SceltaAvviso, 'da' | 'fino'> & {
  ok: true
  da: string | null
  fino: string | null
  giorno: string
  anticipo: number
  revisione: number
  attivo: boolean
  fermato: boolean
}

export const ripetizioni = [
  [0, 'Non ripetere'], [15, 'Ogni 15 minuti'], [30, 'Ogni 30 minuti'],
  [45, 'Ogni 45 minuti'], [60, 'Ogni ora'], [120, 'Ogni 2 ore'],
  [180, 'Ogni 3 ore'], [360, 'Ogni 6 ore'], [720, 'Ogni 12 ore'],
  [1440, 'Ogni giorno'], [2880, 'Ogni 2 giorni'], [10080, 'Ogni settimana'],
] as const

// Conti di calendario su orari italiani senza conversioni nel fuso del telefono.
// Il server converte i valori locali in istanti effettivi nel fuso Europe/Rome.
const giorno = 1440
const minuti = (s: string) => Date.parse(s + ':00Z') / 60000
function valido(s: string) {
  return /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(s) &&
    Number.isFinite(minuti(s)) && new Date(minuti(s) * 60000).toISOString().slice(0,16) === s
}
export function sposta(s: string, delta: number) {
  if (!valido(s) || !Number.isInteger(delta)) return ''
  return new Date((minuti(s) + delta) * 60000).toISOString().slice(0,16)
}
export function primaDi(appuntamento: string, anticipo: number) {
  return sposta(appuntamento, -anticipo - (Number(appuntamento.slice(-2)) % 15))
}
export function adessoRoma() {
  const parti = new Intl.DateTimeFormat('sv-SE', {
    timeZone:'Europe/Rome', year:'numeric', month:'2-digit', day:'2-digit',
    hour:'2-digit', minute:'2-digit', hourCycle:'h23',
  }).formatToParts(new Date())
  const leggi = (chiave:string) => parti.find(p => p.type === chiave)?.value
  return leggi('year')+'-'+leggi('month')+'-'+leggi('day')+'T'+leggi('hour')+':'+leggi('minute')
}
export function dataOra(s: string) {
  return s.slice(0,10).split('-').reverse().join('/') + ' alle ' + s.slice(11)
}
export function iniziale(p: Promemoria, appuntamento?: string): SceltaAvviso {
  const normale = sposta(p.giorno+'T08:00', -p.anticipo * giorno)
  const proposta = appuntamento ? primaDi(appuntamento, 30) : ''
  return {modo:p.modo, da:p.da || proposta || normale, ogni:p.ogni, fino:p.fino || ''}
}
export function limiteSuggerito(da: string, ogni: number) {
  // Di base solo due richiami, anche quando il primo avviso cade a fine giornata.
  return ogni > 0 ? sposta(da, 2 * ogni) : ''
}
export function controlla(s: SceltaAvviso, dataRegistro: string) {
  if (s.modo !== 'personalizzato') return ''
  if (!valido(s.da) || minuti(s.da) % 15 !== 0) return 'Scegli data e ora del primo avviso a intervalli di 15 minuti.'
  if (Math.abs(minuti(s.da.slice(0,10)+'T00:00')-minuti(dataRegistro+'T00:00')) > 365 * giorno)
    return 'Scegli un giorno entro 365 giorni dalla data del registro.'
  if (!Number.isInteger(s.ogni) || s.ogni < 0 || s.ogni > 10080 || s.ogni % 15 !== 0)
    return 'Scegli un intervallo da 15 minuti a una settimana, a passi di 15 minuti.'
  if (!s.ogni) return ''
  if (!valido(s.fino) || minuti(s.fino) % 15 !== 0) return 'Scegli data e ora di fine a intervalli di 15 minuti.'
  const durata = minuti(s.fino) - minuti(s.da)
  if (durata < s.ogni) return 'La fine deve consentire almeno una ripetizione.'
  if (durata > 366 * giorno) return 'Scegli una fine entro 366 giorni dal primo avviso.'
  return ''
}

export function parametri(s: SceltaAvviso) {
  const personalizzato = s.modo === 'personalizzato'
  return {
    p_modo:s.modo, p_da:personalizzato ? s.da : null,
    p_ogni:personalizzato ? s.ogni : 0, p_fino:personalizzato && s.ogni > 0 ? s.fino : null,
  }
}
