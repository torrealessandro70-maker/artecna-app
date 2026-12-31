'use client'

import { useState } from 'react'
import { attiva, nomeUso, ripartizione, totaliPersonali, type SpesaPersonale } from '../engines/fatture/spesePersonali'

type Fattura = {id?: string; numero_fattura?: string; fornitore?: string; data_fattura?: string}
type Props = { dati: Map<string,SpesaPersonale>; fatture: Fattura[]; apri: (id: string) => void; singola?: boolean }
const euro = (cent: number) => (cent/100).toLocaleString('it-IT', {style:'currency', currency:'EUR'})
const perc = (n: number | null) => n == null ? 'da verificare' : n.toLocaleString('it-IT')+'%'
const stile = {padding:'8px 10px', border:'1px solid var(--ao-border)', borderRadius:8, background:'var(--ao-soft)'}
export default function RiepilogoSpesePersonali({dati, fatture, apri, singola}:Props) {
  const [filtro,setFiltro] = useState('')
  const mappa = new Map(fatture.map(f=>[f.id,f]))
  const voci = Array.from(dati.values()).filter(v=>attiva(v) && mappa.has(v.fattura_id))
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
        return <article key={v.riga_id} style={{...stile,background:'var(--ao-surface)',overflowWrap:'anywhere'}}>
          <div style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:8,justifyContent:'space-between'}}>
            <b>{nomeUso[v.tipo]} · {v.riferimento} · {euro(q.sospeso || q.personale)}</b>
            {!singola && <button type="button" onClick={()=>apri(v.fattura_id)}>Apri fattura {f.numero_fattura}</button>}
          </div>
          {!singola && <div>{String(f.data_fattura || '').slice(0,10).split('-').reverse().join('/')} · {f.fornitore}</div>}
          <div>{v.descrizione} · {v.motivo}</div>
          <small>Uso impresa {perc(v.quota)} · IVA detraibile {perc(v.iva)} · Costo deducibile {perc(v.costo)} · Uscita aziendale {v.uscita == null ? 'da verificare' : euro(Math.round(v.uscita*100))}</small>
        </article>
      })}
    </div>
  </details>
}
