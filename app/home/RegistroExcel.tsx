'use client'
import { useEffect, useRef, useState } from 'react'
import { euro } from '../design-system/contratti'
import type { HomeClient, HomeSnapshot } from './data'
import type { Periodo } from '../engines/contabilita-ditta/riepilogo'
import type { costruisciQuadratura } from '../engines/contabilita-ditta/quadratura'
import { leggiIncassiImpresa, impreseContabili } from '../engines/contabilita-ditta/incassiImpresa'
import { aggiungi, indicizza, prospetto, registro, type Archivio, type Cantiere } from './registroBluenext'
import styles from './HomeIncassi.module.css'

type Props = { client:HomeClient; autore:string; snapshot:HomeSnapshot; periodo:Periodo;
  quadratura:ReturnType<typeof costruisciQuadratura>; cantieri:Cantiere[] }
type Sessione = Awaited<ReturnType<typeof registro>> & { impresa:string; nome:string; docs:Awaited<ReturnType<typeof indicizza>> }

export default function RegistroExcel({client,autore,snapshot,periodo,quadratura,cantieri}:Props) {
  const [sessione,setSessione]=useState<Sessione>()
  const [errore,setErrore]=useState(''), [stato,setStato]=useState('')
  const [attesa,setAttesa]=useState(false)
  const blocco=useRef(false)
  const [bozza,setBozza]=useState<{a:Archivio; s:Sessione}>()
  useEffect(()=>{
    let attivo=true
    async function leggi(){
      const imprese=await impreseContabili(client)
      if (imprese.length!==1) throw Error('Selezione impresa non univoca.')
      const [{id:impresa,denominazione:nome}]=imprese
      const r=await registro(client,autore,impresa)
      const docs=await indicizza(r.archivio)
      if (attivo) setSessione({...r,impresa,nome,docs})
    }
    void leggi().catch(()=>{if(attivo)setErrore('Prospetto privato non disponibile. Aggiorna le fonti.')})
    return ()=>{attivo=false}
  },[client,autore])
  function calcola(s:Sessione){
    if (snapshot.fonti.fatture_emesse.righe.some(r=>r.contabilita_impresa_id!==s.impresa))
      throw Error('Impresa dei documenti non univoca.')
    return prospetto(s.docs,s.archivio,snapshot,periodo,quadratura,cantieri)
  }
  async function importa(file?:File){
    if (!sessione || blocco.current) return
    blocco.current=true
    setAttesa(true)
    setErrore('')
    setStato('')
    try {
      const a=file?await aggiungi(file,sessione.archivio,snapshot,cantieri):bozza?.a
      if (!a || a===sessione.archivio) { setStato('File già presente. Nessun doppione.'); return }
      const docs=await indicizza(a)
      const s={...sessione,archivio:a,docs}
      calcola(s)
      if (file && /\.json$/i.test(file.name)) { setBozza({a,s}); return }
      const live=await leggiIncassiImpresa(client,s.impresa,'1900-01-01','2999-12-31')
      if (live.autore!==autore || live.pagamenti.some(p=>a.extra.some(e=>e.id===p.acconto_id &&
          (e.importo!==Math.round(p.importo*100) || p.disponibile!==p.importo || e.data!==p.data ||
          !snapshot.incassi?.dati?.righe.some(r=>r.id===p.id)))) ||
        live.fatture.length!==snapshot.fonti.fatture_emesse.righe.length ||
        live.fatture.some(f=>!snapshot.fonti.fatture_emesse.righe.some(r=>r.id===f.id && r.data_fattura===f.data &&
          String(r.numero_fattura)===String(f.numero) && Number(r.totale)===Number(f.totale))))
        throw Error('Fonti cambiate o acconto già collegato. Aggiorna le fonti.')
      await sessione.salva(a)
      const nuovo=await registro(client,autore,s.impresa)
      const extraKey=(v:Archivio)=>JSON.stringify(v.extra.map(e=>[e.id,e.data,e.dal,e.al,e.metodo,e.importo,e.nome,e.descrizione]))
      if (extraKey(nuovo.archivio)!==extraKey(a) || nuovo.revisione!==s.revisione+1 || nuovo.archivio.storico!==a.storico ||
        nuovo.archivio.fonti.map(f=>f.sha256).join()!==a.fonti.map(f=>f.sha256).join())
        throw Error('Rilettura non confermata. Aggiorna le fonti.')
      const letto={...s,...nuovo,docs:await indicizza(nuovo.archivio)}
      calcola(letto)
      setSessione(letto)
      window.dispatchEvent(new Event('artecna-storico-incassi-aggiornato'))
      setStato('Prospetto privato aggiornato e riletto.')
    } catch(e) { setErrore(e instanceof Error && !(e instanceof SyntaxError) ? e.message : 'File non leggibile o esito non confermato.') }
    finally { if (!file) setBozza(undefined); blocco.current=false;setAttesa(false) }
  }
  let dati, problema=''
  try { if (sessione?.archivio.fonti.length) dati=calcola(sessione) }
  catch(e){ problema=e instanceof Error?e.message:'Riconciliazione da verificare.' }
  return <section className={styles.excel} aria-label="Riepilogo gestionale privato">
    <h3 data-guida="ho-prospetto">Fatture e acconti · {sessione?.nome || 'Bluenext'}</h3>
    {dati && <>
      <dl className={styles.cards}>
        <div data-guida="ho-gestionale"><dt>Incassato gestionale</dt><dd>{euro(dati.totale)}</dd></div>
        <div data-guida="ho-su-fatture"><dt>Su fatture</dt><dd>{euro(dati.incassato)}</dd></div>
        <div data-guida="ho-contanti"><dt>Contanti aggiuntivi</dt><dd>{euro(dati.contante)}</dd></div>
        <div data-guida="ho-bonifici"><dt>Bonifici aggiuntivi</dt><dd>{euro(dati.bonifici)}</dd></div>
        <div data-guida="ho-emesso"><dt>Emesso con provvisorie</dt><dd>{euro(dati.lordo)}</dd></div>
      </dl>
      {dati.parziali.length>0 && <p role="status">Il periodo copre solo parte di un intervallo da verificare. Seleziona il mese o l’anno completo per il totale.</p>}
      {dati.extra.some(e=>!e.data) && <p>Inclusi acconti con giorno da verificare solo quando il periodo comprende l’intero intervallo indicato.</p>}
      <p>Per data fattura e data degli acconti separati. Include lo storico dichiarato, anche senza data di pagamento. Le verifiche fiscali restano distinte.</p>
      <details><summary data-guida="ho-righe">{dati.righe.length} fatture Excel · {dati.nuove.length} provvisorie · {dati.extra.length} acconti aggiuntivi</summary>
        {dati.extra.map(e=><div key={e.id} className={styles.row}>{e.data ?? ('Data da verificare · '+e.dal+' / '+e.al)} · {e.metodo ?? 'contanti'} · {e.nome} · {e.descrizione}<strong>{euro(e.importo)}</strong></div>)}
        {dati.righe.map(d=><div key={d.idSdi} className={styles.row}>N. {d.numero} · {d.data} · {d.cliente} · {d.id?'Presente':'Provvisoria, manca XML'} · {d.esito} {d.storico?'· Saldata secondo il titolare':''}<strong>{euro(d.importo)}</strong></div>)}
      </details>
    </>}
    <p>Carica l’Excel delle fatture emesse della tua impresa. La bozza privata si aggiorna automaticamente. I nuovi documenti restano provvisori fino all’importazione XML. Il report da solo non registra pagamenti.</p>
    <label data-guida="ho-excel">Aggiorna da Excel o carica lo storico
      <input type="file" accept=".xlsx,.xls,.json" disabled={!sessione||attesa||!!bozza} onChange={e=>{
        const file=e.target.files?.[0];e.target.value='';if(file) void importa(file)
      }}/>
    </label>
    {bozza && <div>
      <p>Storico dichiarato · {bozza.s.docs.size} documenti complessivi. Solo le fatture del primo report saranno considerate saldate nel prospetto privato.</p>
      <details><summary data-guida="ho-verifica">Controlla le fatture dichiarate saldate</summary>
        {[...bozza.s.docs.values()].filter(d=>d.storico).map(d=><p key={d.idSdi}>{d.data} · N. {d.numero} · {d.cliente} · {euro(d.importo)}</p>)}
      </details>
      {bozza.a.extra.map(e=><p key={e.id}>{e.nome} · {e.data ?? ('Data da verificare · '+e.dal+' / '+e.al)} · {e.metodo ?? 'contanti'} · {euro(e.importo)} aggiuntivi</p>)}
      <button data-guida="ho-storico" type="button" disabled={attesa} onClick={()=>void importa()}>Applica storico dichiarato</button>
      <button data-guida="ho-annulla" type="button" disabled={attesa} onClick={()=>setBozza(undefined)}>Annulla</button>
    </div>}
    {(problema||errore) && <p role="alert">{problema||errore}</p>}
    <p role="status">{attesa?'Controllo documenti…':stato}</p>
  </section>
}
