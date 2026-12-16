'use client'
import { useEffect, useRef, useState } from 'react'
import { creaArchivioDocumentiFiscali, type ClientDocumentiFiscali } from '../engines/contabilita-ditta/documentiFiscali'
import type { ClientLettura } from '../engines/contabilita-ditta/lettura'
import type { ArchivioSpese } from '../engines/contabilita-ditta/speseAziendali'
export type ClientOriginali = ClientLettura & Partial<Pick<ClientDocumentiFiscali, 'storage'>>
export default function OriginaliSpesa({client,archivio,id}:{client?:ClientOriginali;archivio?:ArchivioSpese|null;id:string}) {
 const [errore,setErrore]=useState(''),[richiesta,setRichiesta]=useState<{client:ClientOriginali;archivio:ArchivioSpese;id:string}|null>(null)
 const busy=richiesta?.client===client&&richiesta?.archivio===archivio&&richiesta?.id===id
 const generazione=useRef(0),scheda=useRef<Window|null>(null)
 useEffect(()=>()=>{generazione.current++;scheda.current?.close();scheda.current=null},[client,archivio,id])
 const ids=archivio?.spese.find(s=>s.id===id)?.documenti||[]
 async function apri(documentoId:string){
  if(busy||!client?.rpc||!client.storage||!archivio)return
  const finestra=window.open('about:blank','_blank');if(!finestra){setErrore('Consentire l’apertura della scheda del documento.');return}finestra.opener=null;scheda.current=finestra
  const versione=++generazione.current;setRichiesta({client,archivio,id});setErrore('')
  try{
   const servizio=creaArchivioDocumentiFiscali({rpc:client.rpc.bind(client),storage:client.storage})
   const documento=(await servizio.elenco()).find(d=>d.id===documentoId&&!d.archiviata_at&&!!d.caricato_at&&d.impresa_id===archivio.impresa)
   if(!documento)throw Error('Documento non disponibile nel registro autorizzato dell’impresa.')
   if(versione!==generazione.current){finestra.close();return}
   const url=await servizio.urlFirmato(documento)
   if(versione!==generazione.current){finestra.close();return}
   finestra.location.replace(url);scheda.current=null
  }catch(e){finestra.close();if(versione===generazione.current)setErrore(e instanceof Error?e.message:'Originale non disponibile.')}
  finally{if(versione===generazione.current)setRichiesta(null)}
 }
 return <div>{ids.length&&client?.rpc&&client.storage?ids.map((doc,i)=><button type="button" key={doc} disabled={busy} onClick={()=>void apri(doc)}>Apri documento originale {i+1}</button>):<p>Originale non disponibile in questa vista: utilizzare il registro sorgente.</p>}{errore&&<p role="alert">{errore}</p>}</div>
}
