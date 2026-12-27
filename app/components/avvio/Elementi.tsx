'use client'

import { useState } from 'react'
import { Eye, EyeOff, KeyRound, ImagePlus } from 'lucide-react'
import Image from 'next/image'
import { conta, dataOra, etichette, leggiLogo, registri, descrivi, type Azienda, type Profilo } from './azienda'
import css from './Avvio.module.css'

export function Segreto({crea=false,locale=false}:{crea?:boolean;locale?:boolean}) {
  const [mostra,set]=useState(false)
  const tipo=mostra?'text':'password'
  const nome=locale?'Password dell’archivio':'Password del backup'
  return <div className={css.segreto}>
    <div className={css.riga}>
      <strong><KeyRound aria-hidden size={16}/> {nome}</strong>
      <button type="button" className={css.link} onClick={()=>set(!mostra)} aria-pressed={mostra}>
        {mostra?<EyeOff size={16}/>:<Eye size={16}/>} {mostra?'Nascondi':'Mostra'}
      </button>
    </div>
    <div className={crea?css.campi:undefined}>
      <input aria-label={nome} type={tipo} name="chiave" required minLength={12} maxLength={1024} placeholder={crea?'Almeno 12 caratteri':'Inserisci la password'} autoComplete={crea?'new-password':'current-password'}/>
      {crea && <input aria-label="Conferma password" type={tipo} required minLength={12} maxLength={1024} name="conferma" placeholder="Conferma password" autoComplete="new-password"/>}
    </div>
    {crea && <p>Usa una password diversa da quella di accesso e conservala separatamente. Senza questa password i dati non sono recuperabili.</p>}
  </div>
}

export function password(form: FormData) {
  const chiave=String(form.get('chiave') || '')
  if(Array.from(chiave).length<12 || !chiave.trim()) throw new Error('Usa almeno 12 caratteri per la password.')
  if(form.has('conferma') && chiave!==form.get('conferma'))throw new Error('Le password non coincidono.')
  return chiave
}

export function CampiProfilo({profilo}:{profilo:Profilo}){
  const [logo,imposta]=useState(profilo.logo)
  const [carica,attendi]=useState(false)
  const [errore,avvisa]=useState('')
  return <>
    <div className={css.campi}>
      <label>Ragione sociale<input required maxLength={100} name="nome" autoComplete="organization" defaultValue={profilo.nome} placeholder="Nome della tua impresa"/></label>
      <label>Partita IVA<input name="partitaIva" maxLength={32} defaultValue={profilo.partitaIva}/></label>
      <label>Email<input name="email" type="email" maxLength={254} defaultValue={profilo.email}/></label>
      <label>Telefono<input name="telefono" type="tel" maxLength={40} defaultValue={profilo.telefono}/></label>
    </div>
    <label>Indirizzo della sede<input name="indirizzo" maxLength={256} defaultValue={profilo.indirizzo}/></label>
    <input type="hidden" name="logo" value={logo}/>
    <div className={css.riga}>
      <label className={css.file}><ImagePlus size={19}/>{carica?'Lettura…':'Scegli logo'}
        <input aria-label="Scegli logo" type="file" accept="image/png,image/jpeg,image/webp" disabled={carica}
          onChange={async e=>{
            const f=e.currentTarget.files?.[0]
            if(!f)return
            e.currentTarget.value=''
            attendi(true);avvisa('')
            try{imposta(await leggiLogo(f))}catch(err){avvisa(descrivi(err))}finally{attendi(false)}
          }}/>
      </label>
      {logo?<><Image unoptimized width={100} height={44} className={css.marchio} src={logo} alt="Logo aziendale"/>
        <button type="button" className={css.link} onClick={()=>imposta('')}>Rimuovi logo</button></>:<small>Facoltativo · PNG, JPG o WebP fino a 5 MB</small>}
    </div>
    {carica && <input type="hidden" name="inLettura" value="si"/>}
    {errore && <p role="alert">{errore}</p>}
  </>
}
export function profilo(form:FormData):Profilo {
  if(form.has('inLettura'))throw new Error('Attendi il caricamento del logo e riprova.')
  const campo=(k:string)=>String(form.get(k) || '').trim()
  if(!campo('nome'))throw new Error('Indica la ragione sociale.')
  return {nome:campo('nome'),partitaIva:campo('partitaIva'),telefono:campo('telefono'),email:campo('email'),indirizzo:campo('indirizzo'),logo:campo('logo')}
}

export function Riepilogo({azienda:a}:{azienda:Azienda}) {
  return <div className={css.riepilogo}>
    <div className={css.riga}>
      <div><h3>{a.profilo.nome}</h3><small>{dataOra(a.salvata)} · {conta(a).toLocaleString('it-IT')} {conta(a)===1?'registrazione':'registrazioni'}</small></div>
      {a.profilo.logo && <Image className={css.marchio} width={110} height={44} src={a.profilo.logo} unoptimized alt="Logo aziendale"/>}
    </div>
    {a.profilo.partitaIva && <p>P. IVA {a.profilo.partitaIva}</p>}
    <details>
      <summary>Contenuto dei {registri.length} registri</summary>
      <div className={css.elenco}>{registri.map(k=><div key={k}><span>{etichette[k]}</span><b>{a.dati[k].length}</b></div>)}</div>
    </details>
  </div>
}

export function Limiti(){
  return <p className={css.nota}>La copia comprende i campi principali dei registri visibili al tuo account. Restano separati foto, allegati, disegni, file originali e credenziali. Il ripristino crea un archivio su questo dispositivo e lascia invariati i dati online.</p>
}
