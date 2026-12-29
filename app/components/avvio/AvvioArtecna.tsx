'use client'

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Building2, ChevronRight, Cloud, FileUp, FolderLock, HardDrive, LockKeyhole, Plus, RefreshCw, ShieldCheck, X } from 'lucide-react'
import BrandLogo from '../../branding/BrandLogo'
import InstallaApp from './InstallaApp'
import { aggiungi, cifra, decifra, elenco, leggi, MAX_FILE, type VoceLocale } from './archivio'
import { dataOra, descrivi, nuova, profiloVuoto, valida, type Azienda } from './azienda'
import { CampiProfilo, Limiti, password, profilo, Riepilogo, Segreto } from './Elementi'
import AziendaLocale from './AziendaLocale'
import AccessoLocale, { useLicenza } from './AccessoLocale'
import css from './Avvio.module.css'

type Passo='scelta'|'nuova'|'importa'|'sblocca'|'anteprima'|'locale'|'online'
type Aperta={azienda:Azienda,chiave:string,testo:string}

function ingresso():Passo {
  const parametri=new URLSearchParams(location.search)
  // Le callback, incluso il recupero password, restano gestite dall'accesso originale.
  if(location.hash || [...parametri.keys()].some(k=>k!=='avvio'))return 'online'
  const avvio=parametri.get('avvio')
  if(avvio==='scelta')return 'scelta'
  if(avvio==='online')return 'online'
  const app=matchMedia('(display-mode: standalone), (display-mode: window-controls-overlay)').matches ||
    (navigator as Navigator & {standalone?:boolean}).standalone
  return app || avvio==='app' ? 'scelta' : 'online'
}

function Aggiornamento() {
  const [disponibile,mostra]=useState(false)
  useEffect(()=>{
    const corrente=document.querySelector<HTMLMetaElement>('meta[name="artecna-versione"]')?.content
    if(!corrente || corrente==='locale')return
    const c=new AbortController()
    let controllata=0
    async function controlla(){
      if(document.hidden || Date.now()-controllata<60000)return
      controllata=Date.now()
      try{
        const res=await fetch('/api/versione-app',{cache:'no-store',credentials:'omit',signal:c.signal})
        if(!res.ok)return
        const {versione}=await res.json()
        if(typeof versione==='string' && /^[a-f0-9]{12}$/.test(versione) && versione!==corrente)mostra(true)
      }catch{ /* Riprova alla riattivazione della finestra. */ }
    }
    void controlla()
    document.addEventListener('visibilitychange',controlla)
    const timer=setInterval(controlla,15*60*1000)
    return ()=>{c.abort();clearInterval(timer);document.removeEventListener('visibilitychange',controlla)}
  },[])
  if(!disponibile)return null
  return <aside className={css.aggiorna} role="status">
    <strong>È disponibile una nuova versione.</strong><p>Salva il lavoro prima di ricaricare.</p>
    <div className={css.riga}><button className={css.primario} onClick={()=>location.reload()}><RefreshCw size={17}/>Ricarica</button>
    <button className={css.link} onClick={()=>mostra(false)}>Più tardi</button></div>
  </aside>
}

const nessunaIscrizione=()=>()=>{}
export default function AvvioArtecna({children,daLink=false}:{children:ReactNode,daLink?:boolean}) {
  const pronto=useSyncExternalStore(nessunaIscrizione,()=>true,()=>false)
  if(!pronto)return <div className={css.attesa} role="status">Avvio di ARTECNA OS…</div>
  if(daLink)return children
  return <Percorso>{children}</Percorso>
}

function Percorso({children}:{children:ReactNode}) {
  const [passo,vai]=useState<Passo>(ingresso)
  const licenza=useLicenza()
  const [locali,lista]=useState<VoceLocale[]>([])
  const [voce,scegli]=useState<VoceLocale>()
  const [aperta,apri]=useState<Aperta>()
  const [errore,avvisa]=useState('')
  const [stato,segnala]=useState('')
  const [nomeCopia,rinomina]=useState('')
  const occupato=useRef(false)
  const titolo=useRef<HTMLHeadingElement>(null)
  useEffect(()=>{
    titolo.current?.focus({preventScroll:true})
    if(passo!=='scelta')return
    let attivo=true
    elenco().then(r=>{if(attivo)lista(r)}).catch(e=>{if(attivo)avvisa(descrivi(e))})
    return ()=>{attivo=false}
  },[passo])

  function pagina(destinazione:Passo,v?:VoceLocale){
    if(occupato.current)return
    avvisa('');segnala('');apri(undefined);scegli(v);rinomina('');vai(destinazione)
  }

  async function invia(evento:FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if(occupato.current)return
    const form=new FormData(evento.currentTarget)
    occupato.current=true
    avvisa('')
    try{
      segnala('Verifica della licenza…')
      if(!await licenza.controlla())return
      if(passo==='anteprima' && aperta){
        if(!nomeCopia.trim())throw new Error('Dai un nome alla copia sul dispositivo.')
        segnala('Salvataggio della copia…')
        const v=await aggiungi(nomeCopia,aperta.testo)
        scegli(v);vai('locale')
        return
      }
      const chiave=password(form)
      if(passo==='nuova'){
        const azienda=nuova(profilo(form))
        segnala('Creazione dell’archivio…')
        const testo=await cifra(azienda,chiave)
        const v=await aggiungi(azienda.profilo.nome,testo)
        apri({azienda,chiave,testo});scegli(v);vai('locale')
      }else if(passo==='importa'){
        const file=form.get('backup')
        if(!(file instanceof File) || !file.size)throw new Error('Scegli un file di backup aziendale.')
        if(file.size>MAX_FILE)throw new Error('Il file supera il limite di 90 MB.')
        segnala('Verifica del file…')
        const testo=await file.text()
        const azienda=valida(await decifra(testo,chiave))
        apri({azienda,chiave,testo})
        rinomina((azienda.profilo.nome.slice(0,49)+' · copia').trim())
        vai('anteprima')
      }else if(passo==='sblocca' && voce){
        segnala('Apertura dell’archivio…')
        const {testo,...record}=await leggi(voce.id)
        const azienda=valida(await decifra(testo,chiave))
        apri({azienda,chiave,testo});scegli(record);vai('locale')
      }
    }catch(e){avvisa(descrivi(e))}
    finally{occupato.current=false;segnala('')}
  }
  if(passo==='online')return <>{children}<Aggiornamento/></>
  const scelta=passo==='scelta'
  const esci=()=>pagina('scelta')
  const titoloVista=passo==='nuova'?'Configura nuova azienda':passo==='importa'?'Importa da backup':
    passo==='sblocca'?voce?.titolo:passo==='anteprima'?'Verifica il backup':'Come vuoi iniziare?'
  const interfaccia=passo==='locale' && aperta && voce?
    <AziendaLocale key={voce.id} iniziale={aperta} voce={voce} esci={esci} verifica={licenza.controlla}/>:
    <main className={css.sfondo}>
    <header className={css.testa}>
      <div className={css.logo}><BrandLogo/></div>
      <InstallaApp compact/>
    </header>
    <div className={css.corpo}>
      <section className={css.scheda} key={passo} aria-labelledby="titolo-avvio">
        {scelta?<div className={css.etichetta}>ARTECNA OS</div>:
          <button type="button" className={css.link} disabled={!!stato} onClick={()=>pagina('scelta')}><ArrowLeft size={17}/>Torna alle aziende</button>}
        <h1 id="titolo-avvio" tabIndex={-1} ref={titolo}>{titoloVista}</h1>
        {scelta?<div className={css.form}>
          <div className={css.azioni}>
            <button type="button" className={css.online} onClick={()=>pagina('online')}>
              <Cloud size={24}/><span><b>Accedi ad azienda esistente</b><small>Ritrova i dati online con il tuo account.</small></span><ChevronRight size={20}/>
            </button>
            <button type="button" onClick={()=>location.assign('/quaderno-locale')}>
              <HardDrive size={24}/><span><b>Quaderno locale</b><small>Apri file e disegni 3D senza caricare i dati aziendali.</small></span><ChevronRight size={20}/>
            </button>
            <button type="button" onClick={()=>pagina('nuova')}>
              <Building2 size={24}/><span><b>Configura nuova azienda</b><small>Inizia con un archivio vuoto su questo dispositivo.</small></span><Plus size={20}/>
            </button>
            <button type="button" onClick={()=>pagina('importa')}>
              <FileUp size={24}/><span><b>Importa da backup</b><small>Controlla il contenuto e ripristina una copia separata.</small></span><ChevronRight size={20}/>
            </button>
          </div>
          {locali.length>0 && <section className={css.locali}>
            <h2><HardDrive size={19}/>Su questo dispositivo</h2>
            {locali.map(v=><button type="button" key={v.id} onClick={()=>pagina('sblocca',v)}>
              <FolderLock size={19}/><span>{v.titolo}<small>{dataOra(v.modificato)} · {v.id.slice(0,6)}</small></span><ChevronRight size={18}/>
            </button>)}
          </section>}
          {errore && <p role="alert">{errore}</p>}
        </div>:<form className={css.form} onSubmit={invia}>
          <fieldset className={css.form} disabled={!!stato}>
            {passo==='nuova' && <>
              <p>Inserisci la ragione sociale e una password per il nuovo archivio. Gli altri dati sono facoltativi.</p>
              <CampiProfilo profilo={profiloVuoto}/>
              <Segreto crea locale/>
              <p className={css.nota}>Il nome dell’azienda sarà visibile nell’elenco. I registri restano su questo dispositivo. Esporta il backup prima di cancellare i dati dell’app o cambiare dispositivo.</p>
            </>}
            {passo==='importa' && <>
              <p>Usa un file <b>.artecna-backup</b> creato da ARTECNA OS. Nell’azienda online lo trovi in <b>Impostazioni → Aziende e backup</b>.</p>
              <label>Backup aziendale<input type="file" name="backup" required/></label>
              <Segreto/>
              <small>I file JSON dei modelli si aprono dal Quaderno 3D. Le cartelle di foto non sono backup aziendali.</small>
            </>}
            {passo==='sblocca' && <>
              <p>Archivio su questo dispositivo · {voce && dataOra(voce.modificato)}</p>
              <Segreto locale/>
              <small>Per una copia importata usa la password del backup originale.</small>
            </>}
            {passo==='anteprima' && aperta && <>
              <Riepilogo azienda={aperta.azienda}/>
              {aperta.azienda.origine==='online' && <Limiti/>}
              <label>Nome della copia su questo dispositivo<input value={nomeCopia} maxLength={64} required onChange={e=>rinomina(e.target.value)}/></label>
              <p className={css.nota}>Il nome della copia sarà visibile nell’elenco. Per aprirla servirà la password del backup. Gli archivi esistenti resteranno invariati.</p>
            </>}
            {errore && <p role="alert">{errore}</p>}
            {stato && <p role="status">{stato}</p>}
            <button type="submit" className={css.primario}>
              {passo==='anteprima'?<ShieldCheck size={19}/>:passo==='sblocca'?<LockKeyhole size={18}/>:<ArrowRight size={18}/>}
              {passo==='nuova'?'Crea archivio locale':passo==='importa'?'Verifica e mostra anteprima':
                passo==='anteprima'?'Conferma importazione':'Apri archivio'}
            </button>
            {passo==='anteprima' && <button className={css.link} type="button" onClick={()=>pagina('scelta')}><X size={15}/>Annulla importazione</button>}
          </fieldset>
        </form>}
      </section>
      {scelta && <p className={css.piede}>Usi già ARTECNA su un altro dispositivo? Scegli l’accesso all’azienda esistente.</p>}
    </div>
  </main>
  return <>
    {scelta?interfaccia:<AccessoLocale inUso={passo==='locale'} indietro={esci} licenza={licenza}>
      {interfaccia}
    </AccessoLocale>}
    <Aggiornamento/>
  </>
}
