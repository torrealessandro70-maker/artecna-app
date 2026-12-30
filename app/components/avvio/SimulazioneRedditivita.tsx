'use client'

import { useState } from 'react'
import { ChevronDown, RotateCcw } from 'lucide-react'
import { nomiPiano, type Piano } from '../../../lib/abbonamenti'
import { costoModello, costiFissi, type Costi } from '../../../lib/redditivita'
import { ipotesiIniziali, pianoEsempio, simula, type Ipotesi, type ScenarioPiano } from '../../../lib/simulazioneRedditivita'
import css from './SimulazioneRedditivita.module.css'

const valuta=new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'})
const euro=(n:number)=>valuta.format(n)
const percento=new Intl.NumberFormat('it-IT',{style:'percent',maximumFractionDigits:1})
const profili=[{titolo:'1 Base',n:[1,0,0]},{titolo:'10 imprese',n:[4,4,2]},{titolo:'50 imprese',n:[20,20,10]},{titolo:'100 imprese',n:[40,40,20]}]
type CampoPiano=Exclude<keyof ScenarioPiano,'numero'|'codice'>
const campi:[CampoPiano,string][]=[
  ['mensile','Prezzo mensile (€)'],['annuale','Prezzo annuo (€)'],
  ['spazio','Archivio (GB)'],['traffico','Traffico (GB)'],
  ['mini','Richieste 4.1 mini'],['sol','Richieste 6.1 Sol'],['web','Ricerche web'],['minuti','Audio (min)'],
]
const consumi:[keyof Ipotesi,string,number][]=[
  ['usoTraffico','Traffico usato (%)',500],['usoSpazio','Spazio usato (%)',500],
  ['usoAI','Utilizzo AI (%)',1000],['assistenza','Assistenza (€/impresa)',100000],
]
const dettagli:[keyof Ipotesi,string,number][]=[
  ['tokenIn','Token in ingresso',272000],['tokenOut','Token in uscita',128000],
  ['quotaDati','Archivio nel database (%)',100],['trafficoInterno','Traffico interno (GB)',1e6],
  ['fileInterni','File interni (GB)',1e6],['datiInterni','Database interno (GB)',1e6],
]
function Campo({nome,etichetta,valore,max,passo=1,imposta}:{
  nome:string,etichetta?:string,valore:number,max:number,passo?:number,imposta:(n:number)=>void
}){
  // Mantiene modificabili anche il campo vuoto e il separatore decimale italiano.
  const [vuoto,svuota]=useState(false)
  const [errore,segnala]=useState(false)
  return <label>{nome}
    <input type="number" aria-label={etichetta??nome} inputMode={passo<1?'decimal':'numeric'} min={0}
      max={max} step={passo} value={vuoto?'':valore} aria-invalid={errore}
      onChange={e=>{
        const el=e.currentTarget
        const n=el.valueAsNumber
        svuota(el.value==='')
        segnala(!el.validity.valid)
        imposta(!Number.isFinite(n)?0:Math.min(max,Math.max(0,Math.round(n*(1/passo))/(1/passo))))
      }} onBlur={()=>{svuota(false);segnala(false)}}/>
    {errore && <small>Valore adattato fra 0 e {max}.</small>}
  </label>
}
export default function SimulazioneRedditivita({parametri:c,piani}:{parametri:Costi,piani:Piano[]}){
  const [righe,scrivi]=useState(()=>pianoEsempio(piani))
  const [h,imposta]=useState(ipotesiIniziali)
  const [anno,annuale]=useState(false)
  const q=simula(righe,c,h)
  const ricavo=anno?q.annuo/12:q.ricavo
  const margine=ricavo-q.costi
  const periodo=anno?'Contratti annuali':'Contratti mensili'
  function aggiorna(i:number,k:Exclude<keyof ScenarioPiano,'codice'>,v:number){
    scrivi(rs=>rs.map((r,j)=>i===j?{...r,[k]:v}:r))
  }
  function ipotesi([k,nome,max]:[keyof Ipotesi,string,number]){
    return <Campo key={k} nome={nome} valore={h[k]} max={max}
      passo={k==='assistenza'||k.endsWith('Interni')||k==='trafficoInterno' ? .01 : 1}
      imposta={n=>imposta(v=>({...v,[k]:n}))}/>
  }
  return <section className={css.sezione} aria-label="Simulazione commerciale">
    <div className={css.inizio}>
      <strong>Prova il listino</strong>
      <button type="button" onClick={()=>{scrivi(pianoEsempio(piani));imposta(ipotesiIniziali);annuale(false)}}>
        <RotateCcw size={14} aria-hidden/> Ripristina esempio
      </button>
    </div>
    <p className={css.avviso}>Le prove restano in questa finestra. Prezzi, licenze e incassi aziendali restano invariati.</p>
    <div className={css.scorciatoie} role="group" aria-label="Esempi di distribuzione">
      {profili.map(p=><button type="button" key={p.titolo} aria-pressed={p.n.every((n,i)=>n===righe[i].numero)}
        onClick={()=>scrivi(rs=>rs.map((r,i)=>({...r,numero:p.n[i]})))}>{p.titolo}</button>)}
    </div>
    <div className={css.tre}>
      {righe.map((r,i)=><Campo key={r.codice} nome={nomiPiano[r.codice]} etichetta={'Imprese '+nomiPiano[r.codice]}
        valore={r.numero} max={10000} imposta={n=>aggiorna(i,'numero',n)}/>)}
    </div>
    <div className={css.periodo} role="group" aria-label="Periodicità simulata">
      <button type="button" aria-pressed={!anno} onClick={()=>annuale(false)}>Mensile</button>
      <button type="button" aria-pressed={anno} onClick={()=>annuale(true)}>Annuale</button>
    </div>
    <div className={css.quadro} aria-live="polite">
      <div className={css.testata}>{periodo} · {q.n===1?'1 impresa':q.n+' imprese'} · media mensile</div>
      <div className={css.tre}>
        <div>Ricavi<b>{euro(ricavo)}</b></div>
        <div>Costi<b>{euro(q.costi)}</b></div>
        <div>Margine<b data-perdita={margine<0}>{euro(margine)}</b></div>
      </div>
      <div className={css.anno}><span>Margine su 12 mesi</span>
        <strong>{euro(margine*12)}{ricavo>0?' · '+percento.format(margine/ricavo):''}</strong>
      </div>
    </div>
    <small>Stime IVA esclusa, prima delle imposte. Il prezzo annuale copre 12 mesi di costi. I pacchetti extra sono esclusi.</small>
    <h4>Quanto resta per singola impresa</h4>
    <div className={css.schede}>
      {q.righe.map((r,i)=><article key={r.codice}>
        <div className={css.nome}>{nomiPiano[r.codice]} <span>× {r.numero}</span></div>
        <small>{r.spazio} GB di spazio · {r.traffico} GB di traffico</small>
        <div className={css.riga}>{anno?'Prezzo annuo':'Prezzo mensile'}<b>{euro(anno?r.annuale:r.mensile)}</b></div>
        {r.numero>0?<>
          <div className={css.riga}>Costi / mese<b>{euro(r.costo)}</b></div>
          <div className={css.riga}>Di cui AI<b>{euro(r.ai)}</b></div>
          <div className={css.margine} data-perdita={(anno?r.margineAnno:r.margine)<0}>
            {anno?'Margine annuo':'Margine mensile'}<strong>{euro(anno?r.margineAnno:r.margine)}</strong>
          </div>
        </>:<small>Inserisci almeno un’impresa per vedere il margine.</small>}
        <details>
          <summary><ChevronDown size={15} aria-hidden/> Prezzi e consumi</summary>
          <small>Per impresa. Consumi mensili al 100%.</small>
          {campi.map(([k,label])=><Campo key={k} nome={label} etichetta={nomiPiano[r.codice]+' · '+label}
            valore={r[k]} max={1e6} passo={['mensile','annuale','traffico','spazio'].includes(k) ? .01 : 1}
            imposta={v=>aggiorna(i,k,v)}/>)}
        </details>
      </article>)}
    </div>
    <div className={css.gruppo}>
      <h4>Utilizzo mensile e assistenza</h4>
      <div className={css.due}>{consumi.map(ipotesi)}</div>
      <small>Il 100% usa tutte le quantità per piano. Con 200% di AI raddoppiano richieste, ricerche e minuti audio.</small>
      <details>
        <summary><ChevronDown size={16} aria-hidden/> Ipotesi di calcolo</summary>
        <div className={css.due}>{dettagli.map(ipotesi)}</div>
        <small>Token medi per richiesta. Per le ricerche web di 4.1 mini si aggiungono 8.000 token di ingresso per ricerca. I file e il database condividono lo spazio del piano. Si riserva il 25% in più sul disco del database e si arrotonda al GB superiore.</small>
      </details>
    </div>
    <details className={css.gruppo}>
      <summary><ChevronDown size={16} aria-hidden/> Composizione dei costi mensili</summary>
      <div className={css.riga}>Supabase, Vercel e altri fissi<b>{euro(costiFissi(c))}</b></div>
      <div className={css.riga}>Traffico extra<b>{euro(q.extra.traffico)}</b></div>
      <div className={css.riga}>Archivio file e database extra<b>{euro(q.extra.file+q.extra.disco)}</b></div>
      <div className={css.riga}>AI, audio e web<b>{euro(q.ai)}</b></div>
      <div className={css.riga}>Assistenza<b>{euro(q.n*h.assistenza)}</b></div>
      <small>I costi comuni sono ripartiti fra le imprese. Le eccedenze sono divise in base ai consumi oltre le quote condivise. Il traffico è stimato senza cache.</small>
    </details>
    <small>Budget iniziale per uso commerciale con Supabase Pro, server Small, laboratorio e Vercel Pro. I canoni restano fissi finché non cambi i parametri. Le tariffe del listino mancanti usano gli esempi dei tre piani.</small>
    {q.volumi.dati>50 && <p className={css.avviso}>Il database simulato supera 50 GB. Verifica il costo di un server più grande nei parametri.</p>}
    {q.n===0 && <p className={css.avviso}>Senza clienti restano i costi della piattaforma e dell’uso interno.</p>}
  </section>
}

const prova={mini:0,sol:0,audio:0,web:0,ingresso:10000,uscita:2000}
const descrizioni:Record<keyof typeof prova,string>={
  mini:'Richieste 4.1 mini',sol:'Richieste 6.1 Sol',audio:'Minuti audio',
  web:'Ricerche web',ingresso:'Token in ingresso per richiesta',uscita:'Token in uscita per richiesta',
}
export function ProvaConsumoAI({tariffe,margine,nome}:{tariffe:Costi,margine:number,nome:string}){
  const [v,scrivi]=useState(prova)
  const stima=(modello:string,richieste:number,web=0)=>costoModello({
    modello,richieste,web,ingresso:richieste*v.ingresso,uscita:richieste*v.uscita,
    cache:0,secondi:0,incomplete:0,
  },tariffe)
  const costo=stima('gpt-4.1-mini',v.mini,v.web)+stima('gpt-6.1-sol',v.sol)+v.audio*tariffe.whisperMin/tariffe.cambio
  return <section className={css.sezione} aria-label={'Ipotesi AI · '+nome}>
    <small>Stima mensile per questa impresa. I valori sono di prova ed esclusi dai totali registrati.</small>
    <div className={css.due}>
      {(Object.keys(prova) as (keyof typeof prova)[]).map(k=><Campo key={k} nome={descrizioni[k]}
        etichetta={nome+' · '+descrizioni[k]} max={k==='ingresso'?272000:k==='uscita'?128000:1000000}
        valore={v[k]} imposta={n=>scrivi(vecchio=>({...vecchio,[k]:n}))}/>)}
    </div>
    <div className={css.riga}>Costo AI simulato<b>{costo>0 && costo<.005?'< 0,01 €':euro(costo)}</b></div>
    <div className={css.margine} data-perdita={margine<costo}>Margine con questa ipotesi AI<strong>{euro(margine-costo)}</strong></div>
    <div className={css.inizio}><button type="button" onClick={()=>scrivi(prova)}>Azzera la prova AI</button></div>
  </section>
}
