'use client'

import { useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { CheckCircle2, ChevronDown, ClipboardList, PackagePlus, Plus } from 'lucide-react'
import type { Ordine, Pacchetto } from '../../../lib/quoteTraffico'
import { creaPacchetto, esitoOrdine, leggiCentesimi, statoPacchetto, type Quadro } from './clientConsumi'
import { campoMB, leggiMB } from './indicatoriConsumi'
import { data } from './AnagraficaLicenze'
import base from './Avvio.module.css'
import css from './ConsumiLicenze.module.css'

type Props={
  db:SupabaseClient,utente:string,quadro:Quadro,attesa:boolean,
  modifica:(azione:()=>Promise<void>,messaggio:string)=>void
}

const valuta=new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'})
const euro=(centesimi:number)=>valuta.format(centesimi/100)
// Mostra il taglio esatto al momento di pubblicare o confermare una vendita.
const taglio=(byte:number)=>byte%1e9===0?String(byte/1e9)+' GB':campoMB(byte)+' MB'
const offerta=(p:Pacchetto|Ordine)=>taglio(p.byte)+' · '+euro(p.centesimi)

export default function PacchettiTraffico({db,utente,quadro,attesa,modifica}:Props){
  const [errore,avvisa]=useState('')
  const imprese=new Map(quadro.imprese.map(i=>[i.chiave,i]))
  const pendenti=quadro.ordini.filter(o=>o.stato==='attesa')
  const storico=quadro.ordini.filter(o=>o.stato!=='attesa')
  const attivi=quadro.pacchetti.filter(p=>p.attivo).length

  function pubblica(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const form=e.currentTarget
    const dati=new FormData(form)
    try{
      const byte=leggiMB(String(dati.get('taglio')))
      if(!byte || byte>1e12)throw new Error('Indica un taglio positivo fino a un milione di MB.')
      const centesimi=leggiCentesimi(String(dati.get('prezzo')))
      if(quadro.pacchetti.some(p=>p.attivo && p.byte===byte && p.centesimi===centesimi))
        throw new Error('Esiste già un pacchetto attivo con questo taglio e prezzo.')
      avvisa('')
      if(!window.confirm('Pubblicare '+taglio(byte)+' a '+euro(centesimi)+' per le imprese con limite di traffico?'))return
      modifica(async()=>{
        await creaPacchetto(db,utente,byte,centesimi)
        form.reset()
      },'Pacchetto pubblicato.')
    }catch(e){avvisa(e instanceof Error?e.message:'Verifica il taglio e il prezzo.')}
  }

  function cambia(p:Pacchetto){
    const domanda=p.attivo?'Ritirare dal catalogo il pacchetto '+offerta(p)+'? Gli ordini già ricevuti restano validi.':
      'Pubblicare nuovamente il pacchetto '+offerta(p)+'?'
    if(window.confirm(domanda))
      modifica(()=>statoPacchetto(db,utente,p),p.attivo?'Pacchetto disattivato.':'Pacchetto riattivato.')
  }

  function rigaOrdine(o:Ordine){
    const impresa=imprese.get(o.chiave)
    const nome=impresa?.nome??o.chiave
    const account=impresa?.account.find(a=>a.id===o.richiedente)
    const titolo=nome+' · '+offerta(o)
    const insufficiente=impresa?.limiteEffettivo!=null && impresa.traffico!=null &&
      impresa.modalita!=='avviso' && impresa.traffico>=impresa.limiteEffettivo+o.byte
    function chiudi(stato:'accreditato'|'annullato'){
      const accredita=stato==='accreditato'
      const domanda=accredita?
        'Confermi di aver ricevuto '+euro(o.centesimi)+' per '+nome+'? Accrediterai '+taglio(o.byte)+' fino alla fine del mese in corso.':
        'Annullare l’ordine di '+nome+' per '+offerta(o)+'? Nessun traffico verrà accreditato.'
      if(window.confirm(domanda+' Ordine '+o.id))
        modifica(()=>esitoOrdine(db,utente,o,stato),accredita?'Traffico accreditato a '+nome+'.':'Ordine annullato.')
    }
    return <div key={o.id} className={css.rigaVendita}>
      <div>
        <strong>{titolo}</strong>
        <small>Ordine {o.id}</small>
        <small>{data(o.creato)} · {account?.email || o.richiedente}</small>
        {o.stato==='attesa' && insufficiente && <small className={css.restrizione}>Questo pacchetto da solo non basta a ripristinare l’accesso.</small>}
        {o.concluso && <small>{o.stato==='accreditato'?'Accreditato':'Annullato'} il {data(o.concluso)}</small>}
      </div>
      {o.stato==='attesa' && <div className={base.pulsanti}>
        <button type="button" className={base.primario+' '+css.conferma} disabled={attesa || !account || !impresa?.limiteTraffico}
          onClick={()=>chiudi('accreditato')}><CheckCircle2 size={16} aria-hidden/>Conferma incasso e accredita</button>
        <button type="button" className={base.secondario+' '+css.rifiuta} disabled={attesa}
          onClick={()=>chiudi('annullato')}>Annulla ordine</button>
      </div>}
    </div>
  }

  return <>
    <details className={css.vendita}>
      <summary><PackagePlus size={18} aria-hidden/>Pacchetti di traffico · {attivi} attivi<ChevronDown size={16} aria-hidden/></summary>
      <div className={css.corpoVendita}>
        <small>Le imprese con un limite di traffico possono ordinare i pacchetti attivi. Concorda il pagamento direttamente con il cliente. La quota extra vale fino a fine mese, dalla conferma dell’incasso.</small>
        <form className={base.form} onSubmit={pubblica} autoComplete="off">
          <fieldset className={base.form} disabled={attesa}>
            <div className={base.campi}>
              <label>Traffico extra (MB)<input name="taglio" required inputMode="decimal" maxLength={20}/></label>
              <label>Prezzo totale (€)<input name="prezzo" required inputMode="decimal" maxLength={20}/></label>
            </div>
            <small>1 GB = 1000 MB. Per cambiare un prezzo, disattiva il pacchetto e pubblicane uno nuovo.</small>
            {errore && <p role="alert">{errore}</p>}
            <button type="submit" className={base.primario}><Plus size={16} aria-hidden/>Pubblica pacchetto</button>
          </fieldset>
        </form>
        {quadro.pacchetti.map(p=><div key={p.id} className={css.rigaVendita}>
          <div><strong>{offerta(p)}</strong><small>{p.attivo?'In vendita':'Disattivato'}</small></div>
          <button type="button" className={base.secondario} disabled={attesa} onClick={()=>cambia(p)}
            aria-label={(p.attivo?'Disattiva ':'Riattiva ')+offerta(p)}>{p.attivo?'Disattiva':'Riattiva'}</button>
        </div>)}
      </div>
    </details>
    <details className={css.vendita}>
      <summary><ClipboardList size={18} aria-hidden/>Ordini di traffico
        <span className={pendenti.length?css.conteggio:undefined}>{pendenti.length} in attesa</span><ChevronDown size={16} aria-hidden/>
      </summary>
      <div className={css.corpoVendita}>
        {pendenti.length?<><small>Conferma l’incasso solo dopo aver verificato il pagamento esterno. L’accredito è definitivo e vale per tutti gli account dell’impresa.</small>
          {pendenti.map(rigaOrdine)}</>:<small>Nessun ordine in attesa di conferma.</small>}
        {storico.length>0 && <><h4>Ultimi ordini chiusi</h4>{storico.map(rigaOrdine)}</>}
      </div>
    </details>
  </>
}
