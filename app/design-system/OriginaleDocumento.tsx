'use client'
import type { Fonti } from '../engines/contabilita-ditta/riepilogo'
export default function OriginaleDocumento({fonti,fonte,id}:{fonti:Fonti;fonte:string;id:string}){
 const sorgente=fonte==='fatture_emesse'?fonti.fatture_emesse:fonte==='fatture_fornitori'?fonti.fatture_fornitori:null
 const r=sorgente?.righe.find(r=>String(r.id)===id)
 // Same stored HTTPS links as the existing IVA register; no path reconstruction,
 // unsigned URL generation, Storage mutation or alternate bucket lookup.
 const urls=[...new Set([r?.pdf_url,r?.xml_url].filter((v):v is string=>typeof v==='string'&&/^https:\/\//i.test(v)))]
 return urls.length?<div className="ds-azioni">{urls.map((url,i)=><a className="ds-link" style={{minHeight:44,display:'inline-flex',alignItems:'center'}} key={url} href={url} target="_blank" rel="noopener noreferrer">Apri documento originale {i+1}</a>)}</div>:<p>Documento originale non disponibile in questa vista.</p>
}
