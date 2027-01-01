'use client'

import { useState } from 'react'
import { useChiamate } from '../hooks/useChiamate'
import { residuoPersonale } from '../engines/interventi/chiamate'
import { attiva, nomeUso, ripartizione, totaliPersonali, type SpesaPersonale } from '../engines/fatture/spesePersonali'
import DateLabel from '../design/final/DateLabel'

type Fattura = {id?: string; numero_fattura?: string; fornitore?: string; data_fattura?: string}
type Props = {
  dati: Map<string,SpesaPersonale>
  fatture: Fattura[]
  apri: (id: string) => void
  singola?: boolean
  stato: 'pronto' | 'caricamento' | 'errore'
}
const euro = (cent: number) => (cent/100).toLocaleString('it-IT', {style:'currency', currency:'EUR'})
const perc = (n: number | null) => n == null ? 'da verificare' : n.toLocaleString('it-IT')+'%'
const stile = {padding:12, border:'1px solid var(--ao-border)', borderRadius:'var(--ao-radius)', background:'var(--ao-soft)'}
const campo = {display:'grid', gap:5, minWidth:0}
const controllo = {width:'100%', minWidth:0, minHeight:44, boxSizing:'border-box' as const, padding:8}
const griglia = {display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap:10}
const vuoti = {cerca:'', uso:'', iva:'', costo:''}

function fascia(percentuale: number | null) {
  if (percentuale === null) return 'verifica'
  if (percentuale === 0) return 'zero'
  return percentuale === 100 ? 'intera' : 'parziale'
}

export default function RiepilogoSpesePersonali({dati, fatture, apri, singola, stato}:Props) {
  const [filtri,setFiltri] = useState(vuoti)
  const chiamate=useChiamate()
  if (stato !== 'pronto') return <p role="status">{stato === 'caricamento'
    ? 'Verifica delle spese personali e delle quote aziendali…'
    : 'Spese personali e quote aziendali non disponibili. Premi «Ricarica elenco» nel Registro.'}</p>
  if(chiamate?.abilitato && dati.size && (!chiamate.disponibile||chiamate.errore))return <p role="status">
    {chiamate.errore ? <>Quote personali da verificare. <button type="button" onClick={()=>void chiamate.aggiorna()}>Ricarica interventi</button></> : 'Verifica delle quote personali…'}
  </p>

  const mappa = new Map(fatture.map(f=>[f.id,f]))
  const voci = Array.from(dati.values()).flatMap(v=>{
    if(!attiva(v)||!mappa.has(v.fattura_id))return []
    const residuo=residuoPersonale(v,chiamate?.impieghi.get(v.riga_id))
    return residuo?[residuo]:[]
  })
  if (!voci.length && singola) return null
  const cerca = filtri.cerca.trim().toLowerCase()
  const elenco = voci.filter(v=>{
    if (filtri.uso && v.tipo !== filtri.uso) return false
    if (filtri.iva && fascia(v.iva) !== filtri.iva) return false
    if (filtri.costo && fascia(v.costo) !== filtri.costo) return false
    const f = mappa.get(v.fattura_id)
    return !cerca || [v.riferimento, v.descrizione, v.motivo, nomeUso[v.tipo], f?.fornitore, f?.numero_fattura]
      .join(' ').toLowerCase().includes(cerca)
  }).sort((a,b)=>String(mappa.get(b.fattura_id)?.data_fattura).localeCompare(String(mappa.get(a.fattura_id)?.data_fattura)))
  const totale = totaliPersonali(elenco)
  const documenti = new Set(elenco.map(v=>v.fattura_id)).size
  const righe = elenco.length === 1 ? '1 riga' : elenco.length+' righe'
  const dettaglio = <>
    <dl style={{...griglia,marginBlock:12,fontVariantNumeric:'tabular-nums'}}>
      {[
        ['Quota privata', euro(totale.personale)],
        ['Quota ditta sulle righe miste', euro(totale.azienda)],
        ['Da verificare', euro(totale.sospeso)],
        ['Uscite aziendali annotate', elenco.length===totale.ignote ? '—' : euro(totale.uscite)],
      ].map(([titolo,importo])=><div key={titolo} style={{...stile,background:'var(--ao-surface)'}}>
        <dt style={{color:'var(--ao-muted)'}}>{titolo}</dt>
        <dd style={{margin:0,fontWeight:700}}>{importo}</dd>
      </div>)}
    </dl>
    {totale.ignote>0 && <small>{totale.ignote===1?'1 uscita aziendale da verificare':totale.ignote+' uscite aziendali da verificare'}.</small>}
    {totale.arrotondamento!==0 && <small> Differenza per arrotondamento per fattura {euro(totale.arrotondamento)}.</small>}
    <p>Le quote riguardano solo le righe mostrate. Le uscite annotate non generano altri pagamenti.
      Le percentuali IVA e costo si riferiscono alla ditta e non modificano le dichiarazioni.</p>
    <div style={{display:'grid',gap:8,maxHeight:singola?'45vh':'65vh',overflow:'auto'}}>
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
          {!singola && <div><DateLabel value={f.data_fattura}/> · {f.fornitore}</div>}
          <div>{v.descrizione} · {v.motivo}</div>
          {uso && <div>Già trasferiti agli interventi {euro(Math.round(uso.costo*100))}. Qui è indicato il residuo personale.</div>}
          <small>Uso impresa {perc(v.quota)} · IVA detraibile {perc(v.iva)} · Costo deducibile {perc(v.costo)} · Uscita aziendale {v.uscita == null ? 'da verificare' : euro(Math.round(v.uscita*100))}</small>
        </article>
      })}
    </div>
  </>
  if (singola) return <details style={{...stile,marginBlock:12}}>
    <summary style={{cursor:'pointer',fontWeight:650}}>Spese personali · {euro(totale.personale)} · {righe}
      {totale.sospeso>0 && ' · Da verificare '+euro(totale.sospeso)}</summary>
    {dettaglio}
  </details>

  return <section aria-label="Spese personali" style={{...stile,marginBlock:12}}>
    <h3 style={{margin:0}}>Spese personali</h3>
    <p style={{marginBlock:8}}>Si applicano il periodo e i filtri delle fatture. I materiali trasferiti agli interventi compaiono solo per la parte rimasta personale.</p>
    {!voci.length ? <p role="status">Nessuna spesa personale, promiscua o da verificare nelle fatture selezionate.</p> : <>
      <div style={griglia}>
        <label style={campo}>Cerca nell’archivio personale
          <input type="search" placeholder="Persona, fattura o articolo" style={controllo}
            value={filtri.cerca} onChange={e=>setFiltri({...filtri,cerca:e.target.value})}/>
        </label>
        <label style={campo}>Uso
          <select style={controllo} value={filtri.uso} onChange={e=>setFiltri({...filtri,uso:e.target.value})}>
            <option value="">Tutti</option>
            <option value="personale">Personale</option>
            <option value="promiscuo">Promiscuo</option>
            <option value="da_verificare">Da verificare</option>
          </select>
        </label>
        {(['iva','costo'] as const).map(k=><label key={k} style={campo}>{k==='iva'?'IVA detraibile':'Costo deducibile'}
          <select style={controllo} value={filtri[k]} onChange={e=>setFiltri({...filtri,[k]:e.target.value})}>
            <option value="">Tutte le percentuali</option>
            <option value="zero">{k==='iva'?'Indetraibile':'Indeducibile'} (0%)</option>
            <option value="parziale">Parziale</option>
            <option value="intera">Interamente {k==='iva'?'detraibile':'deducibile'} (100%)</option>
            <option value="verifica">Da verificare</option>
          </select>
        </label>)}
      </div>
      <div style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:12,marginTop:12}}>
        <strong role="status">{elenco.length ? righe+' · '+(documenti===1?'1 fattura':documenti+' fatture') : 'Nessuna riga corrisponde ai filtri.'}</strong>
        {Object.values(filtri).some(Boolean) && <button type="button" onClick={()=>setFiltri(vuoti)}>Azzera filtri personali</button>}
      </div>
      {elenco.length>0 && dettaglio}
    </>}
  </section>
}
