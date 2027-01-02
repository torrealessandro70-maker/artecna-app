'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {bozzaDaPiano, type PianoManutenzione} from '../engines/interventi/manutenzioni'
import type {DestinazioneManutenzione} from '../components/agenda/useAgendaRegistro'
import {supabase} from '../../lib/supabaseClient'
import {
  leggiInterventi, perRiga, salvaIntervento, assegnaMateriale, annullaMateriale,
  type Registro, type Intervento, type Materiale, type Sorgente, type Impiego
} from '../engines/interventi/chiamate'

export type OpzioneRiga = { id:string; posizione?:number; fattura:string; revisione:number; descrizione:string; totale:number; origine:Materiale['origine'] }
export type RichiestaRighe = {righe:OpzioneRiga[]; dopo?:(id:string)=>void}
const vuoto:Registro={interventi:[],materiali:[]}
type Addetto = {id:string;nome:string;costo_orario?:unknown;stato?:string|null}
export function useRegistroChiamate(abilitato:boolean,area:string,utente:string,personale:readonly Addetto[]) {
  const [iniziale,setIniziale]=useState<Intervento>()
  const [registro,setRegistro]=useState<Registro>()
  const [errore,setErrore]=useState('')
  const [finestra,setFinestra]=useState<string|RichiestaRighe>()
  const [preferito,setPreferito]=useState('')
  const sequenza=useRef(0), blocco=useRef(false)
  const aggiorna=useCallback(async()=>{
    if(!abilitato || blocco.current) return
    const n=++sequenza.current
    try {
      const letto=await leggiInterventi(supabase)
      if(n!==sequenza.current)return
      // A parità di movimenti mantieni lo stesso indice. Evita una seconda
      // lettura di tutte le classificazioni quando si apre solo una scheda.
      setRegistro(prima=>prima&&JSON.stringify(prima.materiali)===JSON.stringify(letto.materiali)
        ? {...letto,materiali:prima.materiali}:letto)
      setErrore('')
    } catch(e) {
      if(n!==sequenza.current)return
      setErrore(e instanceof Error?e.message:'Interventi non disponibili. Riprova.')
      if(e instanceof Error&&e.message.includes('titolare')){setRegistro(undefined);setIniziale(undefined);setFinestra(undefined)}
    }
  },[abilitato])
  if(!abilitato && (registro || finestra!==undefined)){
    setRegistro(undefined);setIniziale(undefined);setFinestra(undefined);setPreferito('');setErrore('')
  }
  useEffect(()=>{
    if(!abilitato)return
    const online=()=>void aggiorna()
    if(area==='home'||area==='fatture-fornitori'||area==='agenda'||area==='interventi'||area==='manutenzioni') online()
    window.addEventListener('online',online)
    const invalida=()=>{++sequenza.current}
    return ()=>{invalida();window.removeEventListener('online',online)}
  },[aggiorna,abilitato,area])
  const dati=abilitato && registro || vuoto
  const impieghi=useMemo(()=>perRiga(dati.materiali),[dati.materiali])
  const diIntervento=useMemo(()=>new Map(dati.interventi.map(i=>[i.id,i])),[dati.interventi])
  const chiudi=()=>{if(!blocco.current){setIniziale(undefined);setFinestra(undefined)}}
  const apri=(id='')=>{
    if(!abilitato||blocco.current)return
    setIniziale(undefined);setFinestra(id);void aggiorna()
  }
  const apriPiano=(p:PianoManutenzione)=>{
    if(!abilitato||blocco.current||!p.attiva)return
    setIniziale(bozzaDaPiano(p));setFinestra('nuovo');void aggiorna()
  }
  const trasferisci=(r:RichiestaRighe)=>{
    if(!abilitato||!r.righe.length||blocco.current)return
    setIniziale(undefined);setFinestra(r);void aggiorna()
  }
  async function scrivi<T>(operazione:()=>Promise<T>) {
    if(blocco.current||!abilitato||!registro||errore)throw Error('Ricarica il registro prima di procedere.')
    ++sequenza.current
    blocco.current=true
    try {return await operazione()} catch(e) {
      setErrore('Ricarica il registro per controllare i dati prima di riprovare.')
      throw e
    } finally {blocco.current=false}
  }
  async function salva(i:Intervento) {
    await scrivi(async()=>{
      const v=await salvaIntervento(supabase,i)
      window.dispatchEvent(new Event('artecna:scadenze-registri'))
      setRegistro(prima=>prima&&({...prima,interventi:[v,...prima.interventi.filter(x=>x.id!==v.id)]
        .sort((a,b)=>b.giorno.localeCompare(a.giorno)||b.numero.localeCompare(a.numero))}))
    })
  }
  function applica(m:Materiale,sostituisci?:string){
    const rimuovi=sostituisci && sostituisci!=='aggiungi'
    setRegistro(prima=>prima&&({
      interventi:prima.interventi.map(x=>x.id===m.intervento_id?{
        ...x,revisione:x.revisione+(rimuovi?2:1),
        documenti:rimuovi?x.documenti.filter(d=>d.id!==sostituisci):x.documenti
      }:x),
      materiali:[m,...prima.materiali.filter(x=>x.id!==m.id)]
    }))
    window.dispatchEvent(new Event('artecna:quote-personali'))
    window.dispatchEvent(new Event('artecna:materiali-intervento'))
  }
  async function annulla(m:Materiale,i:Intervento){
    await scrivi(async()=>applica(await annullaMateriale(supabase,m,i)))
  }
  async function assegna(i:Intervento,r:Sorgente,uso:Impiego|undefined,q:number,ricarico:number,richiesta:string,sostituisci?:string){
    await scrivi(async()=>{
      const m=await assegnaMateriale(supabase,i,r,uso,q,ricarico,richiesta,sostituisci)
      applica(m,sostituisci)
      setPreferito(i.id)
      if(typeof finestra==='object')finestra.dopo?.(m.riga_id)
    })
  }
  return { ...dati, utente, personale, iniziale, apriPiano, impieghi, diIntervento, finestra, apri, chiudi, trasferisci, aggiorna, errore,
    disponibile:!!registro&&abilitato, abilitato, preferito, setPreferito, salva, annulla, assegna }
}
export type Chiamate = ReturnType<typeof useRegistroChiamate> & {
  onAgendaManutenzione?: (p:PianoManutenzione)=>void
  manutenzioneDaAgenda?: DestinazioneManutenzione
}
export const ContestoChiamate = createContext<Chiamate|null>(null)
export const useChiamate = ()=>useContext(ContestoChiamate)
