'use client'

import {useEffect, useRef, useState} from 'react'
import {supabase} from '../../lib/supabaseClient'
import {
  leggiObiettivi, salvaObiettivi, leggiPiani, salvaPiano, type ObiettiviIntervento,
} from '../engines/interventi/archivio'
import type { ArchivioManutenzioni, PianoManutenzione } from '../engines/interventi/manutenzioni'

function useLettura<T>(utente:string, leggi:(db:typeof supabase,utente:string)=>Promise<T>) {
  const [valore,setValore]=useState<T>()
  const [errore,setErrore]=useState('')
  const [tentativo,riprova]=useState(0)
  const blocco=useRef(false)
  const [invio,setInvio]=useState(false)
  useEffect(()=>{
    let attivo=true
    void leggi(supabase,utente).then(v=>{
      if (attivo) setValore(v)
    }).catch(()=>{
      if (attivo) setErrore('Dati non disponibili. Controlla la connessione e ricarica.')
    })
    return ()=>{attivo=false}
  },[utente,tentativo,leggi])
  function ricarica() {
    if (blocco.current) return
    setValore(undefined)
    setErrore('')
    riprova(v=>v+1)
  }
  async function modifica(operazione:(v:T)=>Promise<T>) {
    if (blocco.current || !valore || errore) throw Error('Ricarica prima di procedere.')
    blocco.current=true
    setInvio(true)
    try { setValore(await operazione(valore)) }
    finally { blocco.current=false; setInvio(false) }
  }
  return {valore,errore,setErrore,modifica,invio,ricarica}
}

export function useObiettivi(utente:string) {
  const {valore,errore,setErrore,modifica,invio,ricarica}=useLettura(utente,leggiObiettivi)
  async function salva(v:ObiettiviIntervento) {
    try {
      await modifica(prima=>salvaObiettivi(supabase,utente,{...v,revisione:prima.revisione}))
    } catch (e) {
      setErrore('Salvataggio non confermato. Ricarica il costo del titolare e l’utile.')
      throw e
    }
  }
  return {valore,errore,invio,ricarica,salva}
}

export function useArchivioManutenzioni(utente:string):ArchivioManutenzioni {
  const {valore,errore,modifica,invio,ricarica}=useLettura(utente,leggiPiani)
  const salva=(p:PianoManutenzione)=>modifica(async piani=>{
    const v=await salvaPiano(supabase,utente,p)
    window.dispatchEvent(new Event('artecna:scadenze-registri'))
    return [v,...piani.filter(r=>r.id!==v.id)]
  })
  return {piani:valore??[],caricamento:invio || (!valore && !errore),errore,ricarica,salva}
}
