'use client'

import { useSyncExternalStore } from 'react'

export type Voce = {id:string; nome:string; figli?:Voce[]}
export type Disposizione = {ordine:string[]; nascoste:string[]}
type Area = 'menu' | 'registro'

const iniziale = ():Disposizione => ({ordine:[], nascoste:[]})
export const chiaveDisposizione = (area:Area) => 'artecna.disposizione.'+area+'.v1'

export function leggiDisposizione(raw:string | null):Disposizione {
  if (!raw || raw.length>16384) return iniziale()
  try {
    const dati = JSON.parse(raw)
    if (!Array.isArray(dati?.ordine) || !Array.isArray(dati?.nascoste)) return iniziale()
    const unici = (valori:unknown[]) => [...new Set(valori.filter((x):x is string =>
      typeof x==='string' && /^[a-zA-Z][a-zA-Z0-9-]{0,63}$/.test(x)))]
    return {ordine:unici(dati.ordine), nascoste:unici(dati.nascoste)}
  } catch { return iniziale() }
}

// L'elenco autorizzato è sempre la sorgente. Le preferenze si limitano
// a disporne le voci e lasciano visibili anche le nuove funzionalità.
export function ordina(voci:Voce[], prefs:Disposizione):Voce[] {
  const posizioni = new Map(prefs.ordine.map((id,i)=>[id,i]))
  const posizione = (v:Voce) => posizioni.get(v.id) ?? posizioni.size
  return [...voci].sort((a,b)=>posizione(a)-posizione(b))
}

export function visibili(voci:Voce[], prefs:Disposizione):Voce[] {
  return ordina(voci,prefs).flatMap((voce):Voce[]=>{
    if (prefs.nascoste.includes(voce.id)) return []
    if (!voce.figli) return [voce]
    const figli = visibili(voce.figli,prefs)
    return figli.length ? [{...voce,figli}] : []
  })
}

export function sposta(voci:Voce[], prefs:Disposizione, id:string, delta:-1|1):Disposizione {
  const fratelli = ordina(voci,prefs).map(v=>v.id)
  const i = fratelli.indexOf(id)
  const j = i+delta
  if (i<0 || j<0 || j>=fratelli.length) return prefs
  fratelli.splice(j,0,...fratelli.splice(i,1))
  // Ogni sottomenu mantiene il proprio ordine anche muovendo il gruppo.
  return {...prefs, ordine:[...prefs.ordine.filter(k=>!fratelli.includes(k)), ...fratelli]}
}

const server = {prefs:iniziale(), ready:false, message:''}
function creaArchivio(area:Area) {
  const chiave = chiaveDisposizione(area)
  const leggi = () => {
    try { return leggiDisposizione(window.localStorage.getItem(chiave)) }
    catch { return iniziale() }
  }
  let stato = {prefs:leggi(), ready:true, message:''}
  const ascoltatori = new Set<()=>void>()
  function aggiorna(prefs:Disposizione,message:string) {
    stato = {prefs,ready:true,message}
    ascoltatori.forEach(fn=>fn())
  }
  function save(prefs:Disposizione) {
    try {
      window.localStorage.setItem(chiave,JSON.stringify(prefs))
    } catch {
      aggiorna(prefs,'Salvataggio locale non disponibile. Le scelte valgono solo per questa sessione.')
      return
    }
    aggiorna(prefs,'Modifiche salvate in questo browser.')
  }
  window.addEventListener('storage',e=>{
    if (e.key===chiave || e.key===null) aggiorna(leggi(),'Disposizione aggiornata da un’altra scheda.')
  })
  return {
    getSnapshot:()=>stato, save,
    subscribe(fn:()=>void) { ascoltatori.add(fn); return ()=>{ascoltatori.delete(fn)} },
  }
}

const archivi:Partial<Record<Area,ReturnType<typeof creaArchivio>>> = {}
const fallback = {getSnapshot:()=>server, subscribe:()=>()=>{}, save:()=>{}}
export function useDisposizione(area:Area) {
  const archivio = typeof window==='undefined' ? fallback : archivi[area] ??= creaArchivio(area)
  const dati = useSyncExternalStore(archivio.subscribe,archivio.getSnapshot,()=>server)
  return {...dati,save:archivio.save,reset:()=>archivio.save(iniziale())}
}
