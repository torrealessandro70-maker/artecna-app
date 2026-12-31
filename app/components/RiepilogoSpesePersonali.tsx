'use client'

import { useChiamate } from '../hooks/useChiamate'
import { residuoPersonale } from '../engines/interventi/chiamate'
import { useState } from 'react'
import { attiva, nomeUso, ripartizione, totaliPersonali, type SpesaPersonale } from '../engines/fatture/spesePersonali'

type Fattura = {id?: string; numero_fattura?: string; fornitore?: string; data_fattura?: string}
type Props = { dati: Map<string,SpesaPersonale>; fatture: Fattura[]; apri: (id: string) => void; singola?: boolean }
const euro = (cent: number) => (cent/100).toLocaleString('it-IT', {style:'currency', currency:'EUR'})
const perc = (n: number | null) => n == null ? 'da verificare' : n.toLocaleString('it-IT')+'%'
const stile = {padding:'8px 10px', border:'1px solid var(--ao-border)', borderRadius:8, background:'var(--ao-soft)'}
export default function RiepilogoSpesePersonali({dati, fatture, apri, singola}:Props) {
  const [filtro,setFiltro] = useState('')
  const chiamate=useChiamate()
  const mappa = new Map(fatture.map(f=>[f.id,f]))
  if(chiamate?.abilitato && dati.size && (!chiamate.disponibile||chiamate.errore))return <p role="status">
    {chiamate.errore ? <>Quote personali da verificare. <button type="button" onClick={()=>void chiamate.aggiorna()}>Ricarica interventi</button></> : 'Verifica delle quote personali…'}
  </p>
  const voci = Array.from(dati.values()).flatMap(v=>{
    if(!attiva(v)||!mappa.has(v.fattura_id))return []
    const residuo=residuoPersonale(v,chiamate?.impieghi.get(v.riga_id))
    return residuo?[residuo]:[]
  })
  if (!voci.length) return null
  const elenco = voci.filter(v=>[v.riferimento, v.descrizione, v.motivo, nomeUso[v.tipo], mappa.get(v.fattura_id)?.fornitore,
    mappa.get(v.fattura_id)?.numero_fattura].join(' ').toLowerCase().includes(filtro.trim().toLowerCase()))
    .sort((a,b)=>String(mappa.get(b.fattura_id)?.data_fattura).localeCompare(String(mappa.get(a.fattura_id)?.data_fattura)))
  const totale = totaliPersonali(elenco)
  return <details style={{...stile,marginBlock:12}}>
    <summary style={{cursor:'pointer',fontWeight:650}}>Spese personali · {euro(totale.personale)} · {elenco.length} {elenco.length===1?'riga':'righe'}
      {totale.sospeso>0 && ' · Da verificare '+euro(totale.sospeso)}</summary>
    {!singola && <label style={{display:'block',marginBlock:10}}>Cerca nell’archivio personale{' '}
      <input placeholder="Persona, fattura o articolo" value={filtro} onChange={e=>setFiltro(e.target.value)} style={{maxWidth:'100%'}} /></label>}
    <div style={{display:'flex',flexWrap:'wrap',gap:10,marginBlock:10}}>
      <span>Quota privata <b>{euro(totale.personale)}</b></span>
      <span>Uso impresa <b>{euro(totale.azienda)}</b></span>
      <span>Uscite dal conto aziendale indicate <b>{elenco.length===totale.ignote?'—':euro(totale.uscite)}</b>
        {totale.ignote>0 && ' · '+totale.ignote+' da verificare'}</span>
    </div>
    {totale.arrotondamento!==0 && <small>Il totale tiene conto delle frazioni di centesimo delle righe importate. Differenza per arrotondamento per fattura {euro(totale.arrotondamento)}.</small>}
    <p>Le quote si riferiscono agli importi delle righe importate. Le uscite annotate qui non generano altri pagamenti. Le percentuali fiscali riguardano l’impresa e non modificano le dichiarazioni.</p>
    <div style={{display:'grid',gap:8,maxHeight:'45vh',overflow:'auto'}}>
      {elenco.map(v=>{
        const f=mappa.get(v.fattura_id)!
        const q=ripartizione(v)
        const uso=chiamate?.impieghi.get(v.riga_id)
        return <article key={v.riga_id} style={{...stile,background:'var(--ao-surface)',overflowWrap:'anywhere'}}>
          <div style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:8,justifyContent:'space-between'}}>
            <b>{nomeUso[v.tipo]} · {v.riferimento} · {euro(q.sospeso || q.personale)}</b>
            {chiamate?.disponibile && v.tipo==='personale' && <button type="button" onClick={()=>chiamate.trasferisci({
              righe:[{id:v.riga_id,fattura:v.fattura_id,revisione:v.revisione,descrizione:v.descrizione,totale:dati.get(v.riga_id)!.totale,origine:'personale'}]
            })}>Trasferisci a intervento</button>}
            {!singola && <button type="button" onClick={()=>apri(v.fattura_id)}>Apri fattura {f.numero_fattura}</button>}
          </div>
          {!singola && <div>{String(f.data_fattura || '').slice(0,10).split('-').reverse().join('/')} · {f.fornitore}</div>}
          <div>{v.descrizione} · {v.motivo}</div>
          {uso && <div>Già trasferiti agli interventi {euro(Math.round(uso.costo*100))}. Qui è indicato il residuo personale.</div>}
          <small>Uso impresa {perc(v.quota)} · IVA detraibile {perc(v.iva)} · Costo deducibile {perc(v.costo)} · Uscita aziendale {v.uscita == null ? 'da verificare' : euro(Math.round(v.uscita*100))}</small>
        </article>
      })}
    </div>
  </details>
}
