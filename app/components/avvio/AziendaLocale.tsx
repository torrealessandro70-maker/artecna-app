'use client'

import { CalendariDispositivo, PulsanteFestiviLocale } from '../../schedule/ImpostazioniFestivi'
import { daIndirizzo, italia } from '../../schedule/festivita'
import { useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Box, Building2, Check, ChevronRight, Download, FolderLock, LockKeyhole, PencilLine, PenTool, Plus, Search, X } from 'lucide-react'
import Image from 'next/image'
import VistaQuaderno3D from '../quaderno/VistaQuaderno3D'
import { aggiorna, cifra, type VoceLocale } from './archivio'
import { conta, dataOra, descrivi, etichette, registri, scarica, valida, type Azienda, type Riga } from './azienda'
import { CampiProfilo, profilo } from './Elementi'
import Dialogo from '../../modello/Dialogo'
import { pngLogo, vuoto, type Modello } from '../../modello/tipi'
import { normalizzaLogoProfilo } from '../../modello/logo'
import css from './Avvio.module.css'

type Archivio={azienda:Azienda,chiave:string,testo:string}
type Props={iniziale:Archivio,voce:VoceLocale,esci:()=>void,verifica:()=>Promise<boolean>}
const schede:Record<string,string[]>={
  cantieri:['nome','indirizzo','data_inizio_lavori','data_fine_lavori','preventivo'],
  sopralluoghi:['cliente','telefono','indirizzo','data_sopralluogo','tipo_lavoro','note'],
  rapportini:['cantiere','data','ore','note','materiali'],
  agenda_attivita:['titolo','data','ora_inizio','ora_fine','descrizione'],
  quaderno_progetti:['titolo','testo'],
  operai:['nome','telefono','qualifica'],
  materiali_cantiere:['descrizione','cantiere','data_documento','quantita','prezzo_unitario','totale','fornitore'],
  attrezzi_cantiere:['descrizione','cantiere','data_documento','quantita','fornitore','nota'],
  memoria_prezzi:['descrizione','categoria','unita_misura','prezzo_unitario','note'],
}
const nomi:Record<string,string>={
  cantieri:'cantiere',sopralluoghi:'sopralluogo',rapportini:'rapportino',agenda_attivita:'attività',
  quaderno_progetti:'appunto',operai:'operaio',materiali_cantiere:'materiale',attrezzi_cantiere:'attrezzo',memoria_prezzi:'prezzo',
}
const numeri=['preventivo','prezzo_unitario','quantita','totale']
function tipo(k:string){
  return k==='data'||k.startsWith('data_')?'date':k.startsWith('ora_')?'time':numeri.includes(k)?'number':k==='telefono'?'tel':'text'
}
const campo=(k:string)=>k==='quantita'?'Quantità':k==='unita_misura'?'Unità di misura':k[0].toUpperCase()+k.slice(1).replaceAll('_',' ')
function titoloRiga(r:Riga){
  for(const k of ['nome','titolo','numero_fattura','cliente','cliente_ai','descrizione','operaio_nome','fornitore_nome','fornitore','cantiere','nome_file','testo','categoria','id']){
    if(r[k]!=null && r[k]!=='')return (k==='numero_fattura'?'Fattura ':'')+String(r[k]).slice(0,120)
  }
  return 'Scheda'
}
function informazioni(r:Riga){
  return Object.entries(r).filter(([k,v])=>v!=null && v!=='' && k!=='id' && !k.endsWith('_id'))
}
function testo(v:unknown):string{
  if(typeof v==='boolean')return v?'Sì':'No'
  if(Array.isArray(v))return v.map(testo).join('\n')
  if(v && typeof v==='object')return informazioni(v as Riga).map(([k,x])=>campo(k)+' · '+testo(x)).join('  ·  ')
  const s=String(v)
  return /^\d{4}-\d{2}-\d{2}$/.test(s)?s.split('-').reverse().join('/'):s
}

export default function AziendaLocale({iniziale,voce,esci,verifica}:Props){
  const [locale,imposta]=useState({...iniziale,voce})
  const [vista,mostra]=useState<'registri'|'elenco'|'dettaglio'|'modifica'|'profilo'>('registri')
  const [registro,seleziona]=useState('cantieri')
  const [filtro,cerca]=useState('')
  const [limite,espandi]=useState(40)
  const [corrente,scheda]=useState<Riga>()
  const [lavoro,attendi]=useState(false)
  const [errore,avvisa]=useState('')
  const [esito,notifica]=useState('')
  const [disegno,apri3D]=useState(false)
  const [inizioModello,personalizza]=useState<Modello>()
  const busy=useRef(false)
  const a=locale.azienda
  const p=a.profilo
  const marchio=a.modello?pngLogo(a.modello):p.logo
  const campi=schede[registro]
  const elenco=a.dati[registro]
  const risultati=filtro.trim()?elenco.filter(r=>informazioni(r).some(([,v])=>testo(v).toLowerCase().includes(filtro.trim().toLowerCase()))):elenco
  function vai(v:typeof vista,r?:Riga){
    avvisa('');notifica('');scheda(r);mostra(v)
    window.scrollTo(0,0)
  }
  async function scriviArchivio(aggiornata:Azienda){
    if(!await verifica())throw new Error('Verifica la licenza prima di salvare.')
    const contenuto=await cifra(valida(aggiornata),locale.chiave)
    const nome=locale.voce.titolo===p.nome?aggiornata.profilo.nome:locale.voce.titolo
    const indice=await aggiorna(locale.voce,nome,contenuto)
    imposta({voce:indice,azienda:aggiornata,chiave:locale.chiave,testo:contenuto})
  }
  async function apriModello(){
    if(busy.current)return
    busy.current=true;attendi(true);avvisa('');notifica('')
    try{
      if(a.modello){personalizza(a.modello);return}
      const png=p.logo?await normalizzaLogoProfilo(p.logo):''
      personalizza({...vuoto,nome:p.nome,indirizzo:p.indirizzo,piva:p.partitaIva,telefono:p.telefono,
        email:p.email,origine:png?'carica':'crea',png})
    }catch{avvisa('Il logo nel profilo è illeggibile. Sostituiscilo o rimuovilo in «Dati azienda».')}
    finally{busy.current=false;attendi(false)}
  }
  async function salvaModello(modello:Modello|null){
    if(busy.current)throw new Error('Attendi il completamento del salvataggio.')
    busy.current=true
    try{
      const aggiornata={...a,salvata:new Date().toISOString()}
      if(modello)aggiornata.modello=modello
      else delete aggiornata.modello
      await scriviArchivio(aggiornata)
      personalizza(undefined)
      notifica(modello?'Modello aziendale salvato su questo dispositivo e incluso nel backup locale.':'Intestazione del profilo ripristinata su questo dispositivo.')
    }finally{busy.current=false}
  }
  async function salva(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(busy.current)return
    const dati=new FormData(event.currentTarget)
    busy.current=true;attendi(true);avvisa('')
    try{
      const aggiornata={...a,salvata:new Date().toISOString()}
      if(vista==='profilo')aggiornata.profilo=profilo(dati)
      else{
        const r:Riga=corrente?{...corrente}:{id:crypto.randomUUID()}
        for(const k of campi){
          const value=String(dati.get(k)??'').trim()
          if(!value && k===campi[0])throw new Error('Compila il campo '+campo(k)+'.')
          if(value===String(corrente?.[k]??''))continue
          r[k]=!value?null:numeri.includes(k)?Number(value):value
        }
        if(campi.includes('cantiere') && r.cantiere!==corrente?.cantiere){
          const cantieri=a.dati.cantieri.filter(c=>c.nome===r.cantiere)
          r.cantiere_id=cantieri.length===1?cantieri[0].id:null
        }
        if(r.data_inizio_lavori && r.data_fine_lavori && String(r.data_fine_lavori)<String(r.data_inizio_lavori))throw new Error('La fine dei lavori precede l’inizio.')
        if(r.ora_inizio && r.ora_fine && String(r.ora_fine)<=String(r.ora_inizio))throw new Error('Indica un orario di fine successivo all’inizio.')
        aggiornata.dati={...a.dati,[registro]:corrente?elenco.map(x=>x===corrente?r:x):[r,...elenco]}
      }
      await scriviArchivio(aggiornata)
      cerca('');vai(vista==='profilo'?'registri':'elenco')
      notifica('Salvato su questo dispositivo.')
    }catch(e){avvisa(descrivi(e))}
    finally{busy.current=false;attendi(false)}
  }
  const editing=vista==='profilo'||vista==='modifica'
  return <CalendariDispositivo key={voce.id} ambito={'locale.' + voce.id} sede={daIndirizzo(p.indirizzo) ?? italia}
    cantieri={a.dati.cantieri.map(c => ({ id: String(c.id), nome: String(c.nome || ''), indirizzo: String(c.indirizzo || '') }))}>
    <main className={css.sfondo}>
    <header className={css.testa}>
      <div className={css.identita}>
        {marchio?<Image className={css.marchio} width={110} height={42} src={marchio} alt="Logo della ditta" unoptimized/>:<Building2 size={26}/>}
        <div><strong>{p.nome}</strong><small>Archivio locale · {locale.voce.titolo}</small></div>
      </div>
      {!editing && <button className={css.secondario} onClick={esci}><LockKeyhole size={16}/>Chiudi archivio</button>}
    </header>
    <div className={css.spazio}>
      {vista==='registri'?<>
        <div className={css.riga}>
          <div><span className={css.etichetta}>Su questo dispositivo</span><h1>Registri aziendali</h1></div>
          <div className={css.pulsanti}>
            <PulsanteFestiviLocale className={css.secondario} />
            <button type="button" className={css.secondario} disabled={lavoro} onClick={()=>vai('profilo')}><PencilLine size={17}/>Dati azienda</button>
            <button type="button" className={css.secondario} disabled={lavoro} onClick={apriModello}><PenTool size={17}/>Crea il tuo logo</button>
            <button type="button" className={css.secondario} disabled={lavoro} onClick={()=>apri3D(true)}><Box size={17}/>Quaderno 3D</button>
            <button type="button" className={css.primario} onClick={()=>scarica(locale.testo)}><Download size={18}/>Esporta backup</button>
          </div>
        </div>
        <p>{conta(a).toLocaleString('it-IT')} {conta(a)===1?'registrazione':'registrazioni'} · Ultimo salvataggio {dataOra(a.salvata)}</p>
        <p className={css.nota}><FolderLock size={16}/> I dati sono separati dal gestionale online. Esporta la copia protetta prima di cambiare dispositivo o cancellare i dati dell’app. Salva i modelli 3D a parte.</p>
        <small>Il modello personalizza l’intestazione di questo archivio. Per creare preventivi usa il gestionale online, dove il modello si imposta separatamente.</small>
        {errore && <p role="alert">{errore}</p>}
        {esito && <p role="status">{esito}</p>}
        {['Registro operativo','Documenti e importi in consultazione'].map((tit,i)=><section key={tit}>
          <h2>{tit}</h2>
          <div className={css.registri}>
            {registri.filter(k=>i?!schede[k]:schede[k]).map(k=><button type="button" key={k} disabled={lavoro} onClick={()=>{
              seleziona(k);cerca('');espandi(40);vai('elenco')
            }}><span>{etichette[k]}</span><b>{a.dati[k].length}</b><ChevronRight size={17}/></button>)}
          </div>
        </section>)}
      </>:<section className={css.scheda}>
        {!editing && <button type="button" className={css.link} onClick={()=>vai(vista==='dettaglio'?'elenco':'registri')}><ArrowLeft size={17}/>{vista==='dettaglio'?'Torna all’elenco':'Tutti i registri'}</button>}
        <div className={css.riga}>
          <h1>{vista==='profilo'?'Dati azienda':etichette[registro]}</h1>
          {vista==='elenco' && campi && <button className={css.primario} onClick={()=>vai('modifica')}><Plus size={19}/>Aggiungi {nomi[registro]}</button>}
          {vista==='dettaglio' && campi && <button className={css.secondario} onClick={()=>vai('modifica',corrente)}><PencilLine size={18}/>Modifica copia locale</button>}
        </div>
        {esito && <p role="status">{esito}</p>}
        {vista==='elenco' && <div className={css.form}>
          {!campi && <p>Qui puoi consultare le registrazioni del backup. Le operazioni contabili si eseguono nel gestionale online.</p>}
          {elenco.length>0 && <label><span><Search size={16}/> Cerca nel registro</span>
            <input type="search" value={filtro} onChange={e=>{cerca(e.target.value);espandi(40)}}/></label>}
          <div className={css.locali}>
            {risultati.slice(0,limite).map(r=><button type="button" key={String(r.id)} onClick={()=>vai('dettaglio',r)}>
              <span>{titoloRiga(r)}<small>{informazioni(r).filter(([,v])=>typeof v!=='object' && String(v)!==titoloRiga(r)).slice(0,3).map(([,v])=>testo(v).slice(0,55)).join(' · ')}</small></span><ChevronRight size={18}/>
            </button>)}
            {!risultati.length && <p>{filtro?'Nessun risultato.':'Nessuna registrazione.'}</p>}
          </div>
          {limite<risultati.length && <button type="button" className={css.link} onClick={()=>espandi(limite+40)}>Mostra altri risultati</button>}
        </div>}
        {vista==='dettaglio' && corrente && <dl className={css.dettaglio}>
          {informazioni(corrente).map(([k,v])=><div key={k}><dt>{campo(k)}</dt><dd>{testo(v)}</dd></div>)}
        </dl>}
        {editing && <form onSubmit={salva} className={css.form}
          data-festivi-cantiere={String((registro === 'cantieri' ? corrente?.id : corrente?.cantiere_id) ?? '')}>
          <fieldset disabled={lavoro} className={css.form}>
            {vista==='profilo'?<CampiProfilo profilo={p}/>:<>
              <div className={css.campi}>{campi.map((k,i)=><label key={k}>
                {campo(k)}{i===0?' *':''}
                {['note','nota','testo','descrizione'].includes(k)?
                  <textarea rows={5} name={k} required={i===0} defaultValue={String(corrente?.[k]??'')}/>:
                  <input type={tipo(k)} name={k} required={i===0} list={k==='cantiere'?'nomi-cantieri':undefined} step={tipo(k)==='number'||tipo(k)==='time'?'any':undefined} defaultValue={String(corrente?.[k]??'')}/>}
              </label>)}</div>
              <datalist id="nomi-cantieri">{a.dati.cantieri.map(c=><option key={String(c.id)} value={String(c.nome)}/>)}</datalist>
            </>}
            {errore && <p role="alert">{errore}</p>}
            <div className={css.riga}>
              <button type="button" className={css.link} onClick={()=>vai(vista==='profilo'?'registri':corrente?'dettaglio':'elenco',corrente)}><X size={17}/>Annulla</button>
              <button type="submit" className={css.primario}><Check size={18}/>{lavoro?'Salvataggio…':'Salva sul dispositivo'}</button>
            </div>
          </fieldset>
        </form>}
      </section>}
    </div>
    {disegno && <VistaQuaderno3D chiudi={()=>apri3D(false)}/>}
  </main>
  {inizioModello && <Dialogo locale iniziale={inizioModello} originale={false} salvato={!!a.modello}
    onSalva={salvaModello} onChiudi={()=>personalizza(undefined)}/>}
  </CalendariDispositivo>
}
