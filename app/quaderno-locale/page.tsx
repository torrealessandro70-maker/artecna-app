'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { ArrowLeft, Box, ChevronRight, FilePlus2, FolderOpen, HardDrive } from 'lucide-react'
import BrandLogo from '../branding/BrandLogo'
import AccessoLocale, { useLicenza } from '../components/avvio/AccessoLocale'
import VistaQuaderno3D from '../components/quaderno/VistaQuaderno3D'
import type { QuadernoFile } from '../engines/quaderno/fileNativo'
import { supabase } from '../../lib/supabaseClient'
import css from '../components/avvio/Avvio.module.css'
import stile from './locale.module.css'

const Fogli=dynamic(()=>import('../components/SopralluogoAppunti'),{
  ssr:false,loading:()=> <p role="status">Apertura dell’editor…</p>
})
type Progetto={id:string,file:QuadernoFile}
const primario={background:'#123554',color:'#fff',padding:10,borderRadius:8,cursor:'pointer'}
const secondario={...primario,background:'#fff',color:'#123554',border:'1px solid #acbfd1'}
const indietro=()=>location.assign('/?avvio=scelta')

export default function QuadernoLocale(){
  const licenza=useLicenza()
  return <AccessoLocale licenza={licenza} inUso indietro={indietro}><Banco/></AccessoLocale>
}

function Banco(){
  const [progetto,imposta]=useState<Progetto>()
  const [modello,apri3D]=useState<{file?:File}>()
  const [lettura,attendi]=useState(false)
  const [errore,avvisa]=useState('')
  const [occupato,blocca]=useState(false)
  const file=useRef<HTMLInputElement>(null)
  const modificato=useRef(false)
  const attivo=useRef(false)
  const stato=useCallback((dirty:boolean,salvataggio:boolean,lavoro?:boolean)=>{
    modificato.current=dirty
    blocca(salvataggio || !!lavoro)
  },[])
  const cambia=useCallback((contenuto?:QuadernoFile)=>{
    if(modificato.current && !window.confirm('Chiudere il Quaderno senza scaricare le ultime modifiche?'))return false
    modificato.current=false
    blocca(false)
    avvisa('')
    imposta(contenuto?{id:crypto.randomUUID(),file:contenuto}:undefined)
    return true
  },[])
  useEffect(()=>{
    if(!progetto)return
    function ricevi(evento:Event){
      if(!cambia((evento as CustomEvent<QuadernoFile>).detail))evento.preventDefault()
    }
    window.addEventListener('artecna-quaderno-file',ricevi)
    return ()=>window.removeEventListener('artecna-quaderno-file',ricevi)
  },[cambia,progetto])
  async function apri(documento:File){
    if(attivo.current)return
    attivo.current=true
    attendi(true)
    avvisa('')
    try{
      const nome=documento.name.toLowerCase()
      const sketchup=nome.endsWith('.skp')
      if(sketchup||nome.endsWith('.json')){
        if(sketchup&&documento.size>32*1024*1024)throw Error('Il file SketchUp supera 32 MB. Esporta una parte del modello.')
        if(!sketchup&&documento.size>16e6)throw Error('Il modello 3D supera il limite di 16 MB.')
        // Il lettore 3D verifica e apre il file direttamente, senza una seconda lettura.
        apri3D({file:documento})
        return
      }
      if(!nome.endsWith('.artecna'))throw Error('Scegli un Quaderno .artecna, un modello 3D .json o un file SketchUp .skp.')
      if(documento.size>150*1024*1024)throw Error('Il file supera il limite di 150 MB.')
      const {apriArteCna}=await import('../engines/quaderno/fileNativo')
      cambia(await apriArteCna(new Uint8Array(await documento.arrayBuffer())))
    }catch(e){avvisa(e instanceof Error?e.message:'Impossibile aprire il Quaderno.')}
    finally{attivo.current=false;attendi(false)}
  }
  function crea(){
    cambia({risorse:[],documento:{titolo:'Nuovo Quaderno',testo:'',checklist:[],analisi_ai:null,
      disegni:[{id:crypto.randomUUID(),titolo:'Pagina 1',disegni:[],sfondoDisegno:null}]}})
  }
  if(progetto)return <main className={stile.editor}>
    <header className={stile.barra}>
      <button type="button" className={css.secondario} disabled={occupato} onClick={()=>cambia()}>
        <ArrowLeft size={17} aria-hidden/> Chiudi Quaderno
      </button>
      <span><HardDrive size={19} aria-hidden/> Quaderno locale</span>
      <small>Usa «Salva su file» per scaricare una copia sul dispositivo.</small>
    </header>
    <div className="field-owner">
      <Fogli key={progetto.id} progettoQuadernoId={progetto.id} importazioneFile={progetto.file}
        soloFile integrato mostraAppuntiSopralluogo setMostraAppuntiSopralluogo={()=>undefined}
        supabase={supabase} buttonPrimary={primario} buttonSecondary={secondario} onStatoProgettoChange={stato}/>
    </div>
  </main>

  return <main className={css.sfondo}>
    <header className={css.testa}>
      <div className={css.logo}><BrandLogo/></div>
      <button type="button" className={css.link} onClick={indietro} disabled={lettura}><ArrowLeft size={17}/> Torna alle aziende</button>
    </header>
    <div className={css.corpo}>
      <section className={css.scheda} aria-labelledby="titolo-locale">
        <div className={css.etichetta}>ARTECNA OS · Sul dispositivo</div>
        <h1 id="titolo-locale">Quaderno locale</h1>
        <div className={css.azioni}>
          <input ref={file} type="file" accept=".artecna,.json,.skp,application/json,application/vnd.sketchup.skp" hidden aria-label="File del Quaderno 2D, 3D o SketchUp"
            onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';if(f)void apri(f)}}/>
          <button type="button" disabled={lettura} className={css.online} onClick={()=>file.current?.click()}>
            <FolderOpen size={24}/><span><b>Apri da file</b><small>Quaderno 2D (.artecna), 3D (.json) o SketchUp (.skp).</small></span><ChevronRight size={20}/>
          </button>
          <button type="button" disabled={lettura} onClick={crea}>
            <FilePlus2 size={24}/><span><b>Nuovo Quaderno 2D</b><small>Disegna, prendi appunti e salva su file.</small></span><ChevronRight size={20}/>
          </button>
          <button type="button" disabled={lettura} onClick={()=>{avvisa('');apri3D({})}}>
            <Box size={24}/><span><b>Quaderno 3D</b><small>Crea un modello o accedi all’archivio 3D locale.</small></span><ChevronRight size={20}/>
          </button>
          {lettura && <p role="status">Lettura del file…</p>}
          {errore && <p role="alert">{errore}</p>}
          <p className={css.nota}>I file restano sul dispositivo. La connessione serve per caricare gli strumenti e verificare la licenza.</p>
        </div>
      </section>
      <p className={css.piede}>Aggiungi questa pagina ai preferiti per aprire il Quaderno senza caricare la Home.</p>
    </div>
    {modello && <VistaQuaderno3D fileLocale={modello.file} chiudi={messaggio=>{apri3D(undefined);avvisa(messaggio||'')}}/>}
  </main>
}
