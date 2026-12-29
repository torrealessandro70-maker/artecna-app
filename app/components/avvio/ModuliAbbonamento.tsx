'use client'

import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react'
import { moduloValido, type Abbonamento } from '../../../lib/abbonamenti'

type Verifica = (id:string)=>boolean
type Avviso = (id:string)=>void
const Accesso = createContext<Verifica>(()=>true)
const Avvisi = createContext<Avviso>(()=>{})

export function useModulo(){return useContext(Accesso)}
export function useAvvisoModulo(){return useContext(Avvisi)}

export default function ModuliAbbonamento({abbonamento,avvisa,children}:{
  abbonamento?:Abbonamento|null, avvisa:Avviso, children:ReactNode
}){
  // Non invalidare menu ed editor ad ogni aggiornamento dei byte scaricati.
  const chiave=abbonamento?.moduli.join(',')
  const inclusi=useMemo(()=>chiave===undefined?null:new Set(chiave.split(',')),[chiave])
  const verifica=useCallback((id:string)=>!inclusi || !moduloValido(id) || inclusi.has(id),[inclusi])
  return <Accesso.Provider value={verifica}><Avvisi.Provider value={avvisa}>
    {children}
  </Avvisi.Provider></Accesso.Provider>
}
