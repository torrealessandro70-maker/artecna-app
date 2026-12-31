'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Archive, ArrowRight, Download, ShieldCheck, X } from 'lucide-react'
import { useIntestazione } from '../../modello/Contesto'
import { cifra } from './archivio'
import { etichette, nuova, profiloVuoto, descrivi, registri, scarica, type Azienda } from './azienda'
import { leggiOnline } from './online'
import { Segreto, Riepilogo, password, Limiti } from './Elementi'
import GestioneLicenze from './GestioneLicenze'
import css from './Avvio.module.css'

type Props={db:SupabaseClient,utente:string,nome:string}
export default function BackupOnline(props:Props) {
  const [aperto,mostra]=useState(false)
  return <>
    <button className={css.apriBackup} type="button" onClick={()=>mostra(true)}>
      <Archive size={16} aria-hidden/> Aziende e backup
    </button>
    <GestioneLicenze key={props.utente} db={props.db} utente={props.utente}/>
    {aperto && createPortal(<Finestra key={props.utente} {...props} chiudi={()=>mostra(false)}/>,document.body)}
  </>
}

function Finestra({db,utente,nome,chiudi}:Props & {chiudi:()=>void}){
  const { modello, originale }=useIntestazione()
  const dialogo=useRef<HTMLDialogElement>(null)
  const esecuzione=useRef<AbortController|null>(null)
  const [stato,segnala]=useState('')
  const [errore,avvisa]=useState('')
  const [copia,imposta]=useState<{azienda:Azienda,testo:string}|null>(null)
  useEffect(()=>{
    const d=dialogo.current!
    d.showModal()
    return ()=>{esecuzione.current?.abort();d.close()}
  },[])

  async function prepara(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    if(esecuzione.current)return
    const form=new FormData(e.currentTarget)
    const nomeAzienda=String(form.get('nome')||'').trim()
    const c=new AbortController()
    esecuzione.current=c
    avvisa('');segnala('Verifica dell’account…')
    let registro=''
    try{
      const chiave=password(form)
      if(!nomeAzienda)throw new Error('Dai un nome alla copia aziendale.')
      const dati=await leggiOnline(db,utente,k=>{registro=etichette[k];segnala('Lettura · '+registro)},c.signal)
      registro=''
      segnala('Protezione del backup…')
      const azienda=nuova({...profiloVuoto,nome:nomeAzienda},dati)
      if(modello)azienda.modello=modello
      const testo=await cifra(azienda,chiave)
      if(c.signal.aborted)return
      const {data,error}=await db.auth.getUser()
      if(error || data.user?.id!==utente)throw new Error('Account cambiato. Riapri la schermata.')
      if(!c.signal.aborted)imposta({azienda,testo})
    }catch(err){
      if(!c.signal.aborted)avvisa((registro?registro+' · ':'')+descrivi(err))
    }finally{
      esecuzione.current=null
      if(!c.signal.aborted)segnala('')
    }
  }

  return <dialog className={css.modale} ref={dialogo} aria-labelledby="titolo-backup" onCancel={e=>{e.preventDefault();chiudi()}}>
    <div className={css.riga}>
      <strong className={css.etichetta}>ARTECNA OS · Online</strong>
      <button type="button" className={css.icona} aria-label="Chiudi backup" onClick={chiudi}><X size={20}/></button>
    </div>
    <h2 id="titolo-backup">Aziende e backup</h2>
    {!copia?<form className={css.form} onSubmit={prepara}>
      <fieldset disabled={!!stato} className={css.form}>
        <p>Esporta una copia protetta dei registri aziendali. Durante la lettura evita modifiche da altri dispositivi.</p>
        <details><summary>Quali dati sono inclusi?</summary><p>{registri.map(k=>etichette[k]).join(' · ')}</p></details>
        {modello && <small>Il backup include il modello aziendale di {modello.nome}.</small>}
        <Limiti/>
        <label>Nome dell’azienda nel backup<input name="nome" required maxLength={100} defaultValue={(modello?.nome || (originale ? nome||'ARTECNA' : '')).trim().slice(0,100)}/></label>
        <Segreto crea/>
        {errore && <p role="alert">{errore}</p>}
        {stato && <p role="status">{stato}</p>}
        <button type="submit" className={css.primario}><ShieldCheck size={18}/>{stato?'Preparazione…':'Prepara backup'}</button>
      </fieldset>
      {stato && <button type="button" className={css.link} onClick={chiudi}>Annulla lettura</button>}
    </form>:<div className={css.form}>
      <Riepilogo azienda={copia.azienda}/>
      <Limiti/>
      <button type="button" className={css.primario} onClick={()=>scarica(copia.testo)}><Download size={18}/> Scarica backup</button>
      <small>Conserva il file .artecna-backup in una cartella sicura, separato dalla password.</small>
    </div>}
    {!stato && <div className={css.salto}>
      <a href="?avvio=scelta" className={css.link}>Nuova azienda o importa da backup <ArrowRight size={17}/></a>
      <small>Si apre la schermata iniziale. Salva il lavoro prima di cambiare archivio.</small>
    </div>}
  </dialog>
}
