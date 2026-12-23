import { dataValida } from '../contabilita-ditta/riepilogo'

export type LavoroPeriodo = {
  data: string
  cantiere: string
  idCantiere?: string | null
  ore: number
  costo: number
}

// Pagamenti senza cantiere: si considerano saldati prima i giorni più vecchi.
// Partendo dai più recenti, assegniamo soltanto la parte rimasta scoperta.
// L'arrotondamento cumulativo evita di perdere centesimi sulle singole presenze.
export function stimaResidui(lavori: LavoroPeriodo[], residuo: number) {
  const totale = Math.round(residuo * 100)
  if (!Number.isSafeInteger(totale)) return null
  if (totale <= 0) return []
  type Gruppo = { nome: string; costo: number; ore: number }
  const giorni = new Map<string, Map<string, Gruppo>>()
  for (const t of lavori) {
    if (!Number.isFinite(t.costo) || t.costo < 0) return null
    if (!t.costo) continue
    if (!dataValida(t.data) || !Number.isFinite(t.ore) || t.ore < 0) return null
    const nome = t.cantiere?.trim() || 'Cantiere non indicato'
    const key = t.idCantiere ? 'id:' + t.idCantiere : 'nome:' + nome
    const giorno = giorni.get(t.data) ?? new Map<string, Gruppo>()
    const g = giorno.get(key) ?? { nome, costo: 0, ore: 0 }
    g.costo += t.costo
    g.ore += t.ore
    giorno.set(key, g)
    giorni.set(t.data, giorno)
  }
  const risultati = new Map<string, { nome: string; centesimi: number; ore: number }>()
  let prima = 0, costo = 0
  for (const data of [...giorni.keys()].sort().reverse()) {
    if (prima === totale) break
    const righe = [...giorni.get(data)!].sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)
    const lordo = righe.reduce((s,[,g]) => s + g.costo, 0)
    costo += lordo
    if (!Number.isSafeInteger(Math.round(costo * 100))) return null
    const fine = Math.min(totale, Math.round(costo * 100))
    const scoperto = fine - prima
    const frazione = Math.min(1, scoperto / (lordo * 100))
    let progressivo = 0, assegnato = 0
    for (const [key,g] of righe) {
      progressivo += g.costo
      const limite = Math.round(scoperto * (progressivo / lordo))
      const quota = limite - assegnato
      assegnato = limite
      if (!quota) continue
      const r = risultati.get(key) ?? { nome:g.nome, centesimi:0, ore:0 }
      r.centesimi += quota
      r.ore += g.ore * frazione
      risultati.set(key,r)
    }
    prima = fine
  }
  if (prima !== totale) return null
  return [...risultati].map(([key,r])=>({key,...r})).sort((a,b)=>b.centesimi-a.centesimi)
}
