'use client'

import { useState, type ReactNode } from 'react'
import { stimaResidui, type LavoroPeriodo } from '../engines/economia/residuiOperaio'

type Props = {
  nome: string
  lavori: () => LavoroPeriodo[]
  residuo: number
  formatMoney: (v:number)=>string
  children: ReactNode
}

export default function DettaglioResiduiOperaio({ nome, lavori, residuo, formatMoney, children }: Props) {
  const [solo, setSolo] = useState(false)
  const righe = solo ? stimaResidui(lavori(), residuo) : null
  return <>
    <label style={{display:'inline-flex', alignItems:'center', gap:8, minHeight:44, cursor:'pointer', fontWeight:600}}>
      <input type="checkbox" checked={solo} onChange={e=>setSolo(e.target.checked)}
        aria-label={'Solo residui · '+nome} style={{width:19,height:19,margin:0,accentColor:'#116155'}}/>
      Solo residui
    </label>
    {!solo ? children : <div aria-live="polite">
      {!righe ? <p>Ripartizione non disponibile. Controlla date e importi delle presenze.</p>
        : !righe.length ? <p>Nessun residuo da pagare nel periodo.</p>
        : <>
          <strong>Residuo stimato per cantiere</strong>
          <p className="staff-note">Nel periodo selezionato i pagamenti coprono prima le giornate più vecchie.
            Per più cantieri nello stesso giorno la stima è proporzionale al costo.</p>
          {righe.map(r=><div key={r.key} style={{display:'flex',flexWrap:'wrap',justifyContent:'space-between',
            gap:8,padding:'10px 0',borderBottom:'1px solid var(--ao-border)',overflowWrap:'anywhere'}}>
            <span><strong>{r.nome}</strong><br/>Ore residue stimate: {r.ore.toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2})}</span>
            <strong style={{fontVariantNumeric:'tabular-nums'}}>{formatMoney(r.centesimi/100)}</strong>
          </div>)}
          <div style={{display:'flex',justifyContent:'space-between',gap:8,flexWrap:'wrap',fontWeight:700,paddingTop:10}}>
            <span>Totale residuo</span><span>{formatMoney(residuo)}</span>
          </div>
        </>}
    </div>}
  </>
}
