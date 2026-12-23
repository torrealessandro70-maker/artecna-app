import {members, start, type Task} from './attivitaModel'

export type ActualHours = {worker: string; site: string; day: string; minutes: number}
type Entry = {id?: string; nome: string}
type Report = {id?: string; data: string; cantiere_id?: string | null; cantiere?: string}
type Stamp = {
  id?: string
  rapportino_id?: string | null
  operaio_id?: string | null
  operaio_nome?: string
  cantiere_id?: string | null
  cantiere?: string
  data: string
  ora_entrata?: string | null
  ora_uscita?: string | null
  pausa_minuti?: number | string | null
}

function uniqueNames(records: readonly Entry[]) {
  const ids = new Map<string,string>()
  for (const row of records) {
    const name = row.nome?.trim()
    if (!name || !row.id) continue
    ids.set(name, ids.has(name) && ids.get(name) !== row.id ? '' : row.id)
  }
  return ids
}

function timeMinutes(value?: string | null) {
  const match = /^(\d\d):(\d\d)(?::00(?:\.0+)?)?$/.exec(value ?? '')
  if (!match) return NaN
  const hh = Number(match[1]), mm = Number(match[2])
  return mm < 60 && (hh < 24 || (hh === 24 && mm === 0)) ? hh * 60 + mm : NaN
}

// Each linked stamp represents one worker's shift. Never add a report's aggregate hours again.
export function reportHours(
  reports: readonly Report[], stamps: readonly Stamp[], workers: readonly Entry[], sites: readonly Entry[]
): ActualHours[] {
  const names = uniqueNames(workers), locations = uniqueNames(sites)
  const reportsById = new Map(reports.filter(r => r.id).map(r => [r.id, r]))
  const used = new Set<string>()
  const actuals: ActualHours[] = []
  for (const stamp of stamps) {
    if (!stamp.rapportino_id || !stamp.id || used.has(stamp.id)) continue
    const report = reportsById.get(stamp.rapportino_id)
    if (!report || !report.data || report.data !== stamp.data) continue
    const location = report.cantiere_id || locations.get(report.cantiere?.trim() || '')
    const stampedLocation = stamp.cantiere_id || locations.get(stamp.cantiere?.trim() || '')
    if (location && stampedLocation && location !== stampedLocation) continue
    const site = location || stampedLocation
    const worker = stamp.operaio_id || names.get(stamp.operaio_nome?.trim() || '')
    if (!worker || !site) continue
    const pause = Number(stamp.pausa_minuti ?? 0)
    if (!Number.isInteger(pause) || pause < 0) continue
    const minutes = timeMinutes(stamp.ora_uscita) - timeMinutes(stamp.ora_entrata) - pause
    if (!Number.isFinite(minutes) || minutes <= 0) continue
    actuals.push({worker, site, day: report.data, minutes})
    used.add(stamp.id)
  }
  return actuals
}

export type HoursLine = {
  worker: string
  site: string
  planned: number
  actual: number | null
  delta: number | null
  missingDays: string[]
  overlap: boolean
}

type Slot = {from: number; to: number; row?: HoursLine}

// Include occupied slots outside the site filter so filtering cannot hide double bookings.
function flagOverlaps(slots: Slot[]) {
  let latest: Slot | undefined
  for (const slot of slots.sort((a,b) => a.from - b.from)) {
    if (latest && latest.to > slot.from) {
      if (latest.row) latest.row.overlap = true
      if (slot.row) slot.row.overlap = true
    }
    if (!latest || latest.to < slot.to) latest = slot
  }
}

export function compareWeek(
  tasks: readonly Task[], days: readonly string[], actuals?: readonly ActualHours[],
  site = '*', who = '*'
): HoursLine[] {
  const period = new Set(days)
  const rows = new Map<string,HoursLine>()
  const slots = new Map<string,Slot[]>()
  const enteredDays = new Map<HoursLine,Set<string>>()
  const accepts = (s:string,w:string) => (site === '*' || s === site) && (who === '*' || w === who)
  function line(worker: string, place: string) {
    const key = JSON.stringify([worker,place])
    let row = rows.get(key)
    if (!row) {
      row = {worker, site:place, planned:0, actual:null, delta:null, missingDays:[], overlap:false}
      rows.set(key,row)
    }
    return row
  }

  for (const task of tasks) {
    if (!period.has(task.day) || !Number.isInteger(task.minutes) || task.minutes <= 0) continue
    const assigned = members(task)
    const from = start(task)
    for (const worker of assigned.length ? new Set(assigned) : ['']) {
      if (who !== '*' && who !== worker) continue
      const row = !task.absence && accepts(task.site,worker) ? line(worker,task.site) : undefined
      if (row) {
        row.planned += task.minutes
        if (!row.missingDays.includes(task.day)) row.missingDays.push(task.day)
      }
      if (!worker) continue
      const key = JSON.stringify([worker,task.day])
      const list = slots.get(key) ?? []
      list.push({from,to:from+task.minutes,row})
      slots.set(key,list)
    }
  }
  for (const list of slots.values()) flagOverlaps(list)

  for (const a of actuals ?? []) {
    if (!period.has(a.day) || !accepts(a.site,a.worker) || !a.worker ||
      !Number.isInteger(a.minutes) || a.minutes < 0) continue
    const row = line(a.worker,a.site)
    row.actual = (row.actual ?? 0) + a.minutes
    const dates = enteredDays.get(row) ?? new Set<string>()
    dates.add(a.day)
    enteredDays.set(row,dates)
  }
  for (const row of rows.values()) {
    row.missingDays = row.missingDays.filter(d => !enteredDays.get(row)?.has(d)).sort()
    if (row.actual !== null && !row.missingDays.length) row.delta = row.actual - row.planned
  }
  return Array.from(rows.values())
}

export function hoursText(minutes: number, signed = false) {
  const n = Math.abs(minutes)
  const sign = minutes < 0 ? '−' : signed && minutes > 0 ? '+' : ''
  if (n === 0) return '0 h'
  const h = Math.floor(n / 60), m = n % 60
  return sign + (h ? h + ' h' : '') + (h && m ? ' ' : '') + (m ? m + ' min' : '')
}
