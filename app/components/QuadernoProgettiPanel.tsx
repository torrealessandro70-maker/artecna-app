'use client'

import ApriFileQuaderno from './ApriFileQuaderno'
import { IconaApp } from '../design/IconaApp'
import NotebookArchive from '../field-workspace/NotebookArchive'
import '../field-workspace/field.css'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { apriArteCna, type QuadernoFile } from '../engines/quaderno/fileNativo'
import GestioniQuadernoPendenti from './GestioniQuadernoPendenti'
import { duplicaProgetto, eliminaProgetto } from '../engines/quaderno/gestione'
import { rpcQuaderno } from '../engines/quaderno/operazioni'
import SopralluogoAppunti, { type ContestoPreventivoQuaderno } from './SopralluogoAppunti'
import QuadernoCollegatoFocus from './QuadernoCollegatoFocus'
import { erroreQuaderno } from '../engines/quaderno/persistenza'

type Progetto = { id: string; titolo: string; updated_at: string; gestione_id?: string | null }
type Props = {
  onChiudi?: () => void
  progettoInizialeId?: string
  preventivo?: ContestoPreventivoQuaderno & { ritornoArchivio?: boolean }
  selezione?: {
    modalita?: 'collega' | 'apri'
    collegati: readonly string[]
    disabled: boolean
    onSeleziona: (progetto: Progetto) => void
    onCreazione?: (inCorso: boolean) => void
  }
  supabase: SupabaseClient
  attivo: boolean
  buttonPrimary: CSSProperties
  buttonSecondary: CSSProperties
}

export default function QuadernoProgettiPanel({ supabase, attivo, buttonPrimary, buttonSecondary, selezione, progettoInizialeId, onChiudi, preventivo }: Props) {
  const [importato, setImportato] = useState<QuadernoFile | undefined>()
  const [progetti, setProgetti] = useState<Progetto[]>([])
  const [aperto, setAperto] = useState<string | null>(progettoInizialeId ?? null)
  const [titolo, setTitolo] = useState('')
  const [creato, setCreato] = useState<Progetto | null>(null)
  const creazioneRef = useRef(false)
  const [errore, setErrore] = useState('')
  const [caricamento, setCaricamento] = useState(false)
  const [pendenti, setPendenti] = useState(false)
  const [revisioneGestione, setRevisioneGestione] = useState(0)
  const gestioneBusyRef = useRef(false)
  const [gestioneBusy, setGestioneBusy] = useState(false)
  const pendentiRef = useRef(false)
  const salvataggioRef = useRef(false)
  const fileOccupatoRef = useRef(false)
  const [progettoArchivioId, setProgettoArchivioId] = useState<string | null>(null)
  const [archivioFocusAperto, setArchivioFocusAperto] = useState(false)

  const carica = useCallback(async () => {
    setCaricamento(true)
    setErrore('')
    try {
      const { data: auth, error: authError } = await supabase.auth.getUser()
      if (authError) throw authError
      if (!auth.user) throw new Error('Accedi per aprire i progetti Quaderno')
      const { data, error } = await supabase.from('quaderno_progetti')
        .select('id,titolo,updated_at,gestione_id').eq('user_id', auth.user.id).order('updated_at', { ascending: false })
      if (error) throw error
      setProgetti(data || [])
    } catch (error) { setErrore(erroreQuaderno(error as Error)) }
    finally { setCaricamento(false) }
  }, [supabase])

  useEffect(() => {
    if (attivo && !preventivo) void carica()
    else setArchivioFocusAperto(false)
  }, [attivo, carica, preventivo])

  const aggiornaStato = useCallback((dirty: boolean, saving: boolean, fileBusy = false) => {
    pendentiRef.current = dirty
    salvataggioRef.current = saving
    fileOccupatoRef.current = fileBusy
    setPendenti(dirty)
  }, [])

  function puoCambiare(daFile = false) {
    if (gestioneBusyRef.current || salvataggioRef.current || (!daFile && fileOccupatoRef.current)) return false
    return !pendentiRef.current || window.confirm('Ci sono modifiche non salvate. Abbandonarle e aprire un altro progetto?')
  }

  useEffect(() => {
    if (selezione || preventivo) return
    const apri = (event: Event) => {
      const contenuto = (event as CustomEvent<QuadernoFile>).detail
      if (!puoCambiare(true)) { event.preventDefault(); return }
      setImportato(contenuto); setAperto(crypto.randomUUID()); setErrore('')
    }
    window.addEventListener('artecna-quaderno-file', apri)
    return () => window.removeEventListener('artecna-quaderno-file', apri)
  }, [selezione, preventivo])
  async function apriFile(file?: File) {
    if (!file || caricamento) return
    setCaricamento(true)
    try {
      if (file.size > 150 * 1024 * 1024) throw new Error('File oltre 150 MB')
      const contenuto = await apriArteCna(new Uint8Array(await file.arrayBuffer()))
      if (puoCambiare()) { setImportato(contenuto); setAperto(crypto.randomUUID()); setErrore('') }
    } catch (error) { setErrore(erroreQuaderno(error as Error)) }
    finally { setCaricamento(false) }
  }
  async function nuovo() {
    if (selezione && (!selezione.onCreazione || selezione.disabled)) return
    if (creazioneRef.current || gestioneBusyRef.current || caricamento || !titolo.trim() || !puoCambiare()) return
    creazioneRef.current = true
    selezione?.onCreazione?.(true)
    setCaricamento(true)
    setErrore('')
    try {
      const { data: auth, error: authError } = await supabase.auth.getUser()
      if (authError) throw authError
      if (!auth.user) throw new Error('Accedi per creare un progetto Quaderno')
      const { data, error } = await supabase.from('quaderno_progetti')
        .insert({ id: crypto.randomUUID(), user_id: auth.user.id, titolo: titolo.trim() })
        .select('id,titolo,updated_at').single()
      if (error) throw error
      setProgetti(correnti => [data, ...correnti])
      setTitolo('')
      if (selezione?.modalita === 'apri') selezione.onSeleziona(data)
      else if (selezione) setCreato(data)
      else {
        setImportato(undefined)
        setAperto(data.id)
      }
    } catch (error) { setErrore(erroreQuaderno(error as Error)) }
    finally {
      creazioneRef.current = false
      selezione?.onCreazione?.(false)
      setCaricamento(false)
    }
  }

  async function gestisci(progetto: Progetto, azione: 'rinomina' | 'duplica' | 'elimina') {
    if (pendentiRef.current) { setErrore('Salva le modifiche del progetto aperto prima di usare le azioni archivio.'); return }
    if (gestioneBusyRef.current || caricamento || !puoCambiare()) return
    let nuovoTitolo: string | null = null
    if (azione === 'rinomina') {
      nuovoTitolo = window.prompt('Nuovo titolo del progetto', progetto.titolo)
      if (nuovoTitolo === null || !nuovoTitolo.trim()) return
    }
    if (azione === 'elimina' && !window.confirm('Eliminare definitivamente questo progetto e i relativi allegati? Le copie già richiamate nei sopralluoghi non verranno modificate.')) return
    gestioneBusyRef.current = true; setGestioneBusy(true); setErrore(''); setAperto(null); aggiornaStato(false, false)
    let erroreOperazione = ''
    try {
      if (azione === 'rinomina') await rpcQuaderno(supabase, 'quaderno_rinomina', { p_id: progetto.id, p_titolo: nuovoTitolo!.trim(), p_versione: progetto.updated_at })
      else if (azione === 'duplica') await duplicaProgetto(supabase, progetto.id)
      else await eliminaProgetto(supabase, progetto)
    } catch (error) { erroreOperazione = 'Operazione non confermata. Controlla le operazioni da riprendere. ' + erroreQuaderno(error as Error) }
    finally { gestioneBusyRef.current = false; setGestioneBusy(false); setRevisioneGestione(n => n + 1); await carica(); if (erroreOperazione) setErrore(erroreOperazione) }
  }

  if (preventivo) {
    if (!progettoInizialeId || !onChiudi) return null
    const ritorno = preventivo.tipo === 'variante' ? 'alla variante' : preventivo.ritornoArchivio ? 'all’archivio' : 'al preventivo'
    const chiudi = () => {
      if (salvataggioRef.current || fileOccupatoRef.current) return
      if (!pendentiRef.current || window.confirm(`Tornare ${ritorno} e scartare le modifiche non salvate del Quaderno?`)) onChiudi()
    }
    return <QuadernoCollegatoFocus aperto={attivo} contesto={preventivo.titolo} etichettaRitorno={`← Torna ${ritorno}`} onChiudi={chiudi}>
      <SopralluogoAppunti key={progettoInizialeId} progettoQuadernoId={progettoInizialeId} preventivo={preventivo}
        mostraAppuntiSopralluogo setMostraAppuntiSopralluogo={() => undefined} integrato
        supabase={supabase} buttonPrimary={buttonPrimary} buttonSecondary={buttonSecondary}
        onStatoProgettoChange={aggiornaStato} onChiudiFascicolo={chiudi} />
    </QuadernoCollegatoFocus>
  }

  if (selezione) return <section aria-label="Archivio Quaderno" data-guida-scope="qu-archivio">
    {selezione.modalita !== 'apri' && <h4>Archivio Quaderno</h4>}
    {selezione.onCreazione && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      <input data-guida="qu-titolo-archivio" aria-label="Titolo nuovo Quaderno" placeholder="Titolo nuovo Quaderno" value={titolo}
        disabled={caricamento || selezione.disabled} onChange={event => setTitolo(event.target.value)} />
      <button type="button" data-guida="qu-crea" data-visual-action="primary" disabled={caricamento || selezione.disabled || !titolo.trim()}
        onClick={() => void nuovo()}><IconaApp nome="Plus" /> Crea Quaderno</button>
    </div>}
    {creato && !caricamento && !errore && !selezione.collegati.includes(creato.id) && progetti.some(p => p.id === creato.id) &&
      <p role="status">Quaderno «{creato.titolo}» creato. Premi «Collega» nella sua riga per usarlo nella variante.</p>}
    <button type="button" data-guida="qu-aggiorna" disabled={caricamento || selezione.disabled} onClick={() => void carica()}><IconaApp nome="RefreshCw" /> Aggiorna archivio</button>
    {errore && <p role="alert">{errore}</p>}
    {caricamento && <p role="status">Caricamento archivio…</p>}
    {!caricamento && !errore && progetti.length === 0 && <p>Nessun progetto salvato.</p>}
    {selezione.modalita === 'apri' ? progetti.length > 0 && <NotebookArchive projects={progetti}>
      {progetti.map(p => <li key={p.id}>
        <strong>{p.titolo || 'Senza titolo'}</strong>{' · '}{new Date(p.updated_at).toLocaleString('it-IT')}{' '}
        <button type="button" disabled={caricamento || selezione.disabled || !!p.gestione_id}
          data-guida="qu-apri-archivio" aria-label={`Apri ${p.titolo || 'Senza titolo'}`} onClick={() => selezione.onSeleziona(p)}>
          <IconaApp nome="FolderOpen" /> Apri
        </button>
        {p.gestione_id && <span role="status"> Operazione da riprendere</span>}
      </li>)}
    </NotebookArchive> : <ul>{progetti.map(p => <li key={p.id}>
      {p.titolo || 'Senza titolo'} — {p.updated_at}{' '}
      <button type="button" disabled={caricamento || selezione.disabled || !!p.gestione_id || selezione.collegati.includes(p.id)}
        data-guida="qu-collega" onClick={() => selezione.onSeleziona(p)}>{selezione.collegati.includes(p.id) ? 'Collegato' : 'Collega'}</button>
    </li>)}</ul>}
  </section>

  return <section data-guida-scope="quaderno" className="field-owner field-notebooks-panel" aria-label="Quaderno autonomo" style={{ padding: 16 }}>
    <h2><IconaApp nome="NotebookPen" /> Strumenti · Quaderno</h2>
    {onChiudi && !progettoInizialeId && <button data-guida="qu-chiudi-fonti" type="button" onClick={() => { if (puoCambiare()) onChiudi() }}>Chiudi Quaderno e rileggi fonti</button>}
    <p>«Apri da file» apre .artecna in 2D e .json o .skp in 3D sul dispositivo. I file restano separati dall’archivio.</p>
    {!onChiudi && <p className="field-note"><a href="/quaderno-locale" target="_blank" rel="noopener noreferrer" style={{textDecoration:'underline'}}>Apri Quaderno locale in una nuova scheda</a> per lavorare solo su file.</p>}
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <input data-guida="qu-titolo" aria-label="Titolo nuovo progetto" placeholder="Titolo nuovo progetto" value={titolo}
        onChange={event => setTitolo(event.target.value)} />
      <button data-guida="qu-nuovo" data-visual-action="primary" style={buttonPrimary} disabled={gestioneBusy || caricamento || !titolo.trim()} onClick={() => void nuovo()}><IconaApp nome="Plus" /> Nuovo progetto</button>
      <ApriFileQuaderno stile={buttonSecondary} disabilitato={gestioneBusy}/>
      <label data-guida="qu-importa-progetto" role="button" tabIndex={0} style={buttonSecondary}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.querySelector('input')?.click() } }}>
        <IconaApp nome="Import" /> Importa .artecna come progetto
        <input aria-label="Importa .artecna come progetto" type="file" accept=".artecna" disabled={caricamento || gestioneBusy} hidden
          onChange={e => { const file = e.currentTarget.files?.[0]; e.currentTarget.value = ''; void apriFile(file) }}/>
      </label>
      <button data-guida="qu-aggiorna" style={buttonSecondary} disabled={caricamento} onClick={() => void carica()}><IconaApp nome="RefreshCw" /> Aggiorna archivio</button>
      <span role="status">{caricamento ? 'Caricamento…' : pendenti ? 'Modifiche pendenti' : ''}</span>
    </div>
    {errore && <p role="alert">{errore}</p>}
    {!caricamento && !errore && progetti.length === 0 && <p>Nessun progetto salvato.</p>}
    <NotebookArchive projects={progetti}>
      {progetti.map(progetto => <li key={progetto.id}>
        <strong>{progetto.titolo || 'Senza titolo'}</strong>{' · '}
        {new Date(progetto.updated_at).toLocaleString('it-IT')}{' '}
        <button data-guida="qu-apri" style={buttonSecondary} disabled={gestioneBusy || !!progetto.gestione_id || (aperto === progetto.id && (progettoArchivioId !== aperto || archivioFocusAperto))} onClick={() => {
          if (puoCambiare()) { setImportato(undefined); setAperto(progetto.id); setProgettoArchivioId(progetto.id); setArchivioFocusAperto(true) }
        }}>Apri {progetto.titolo}</button>
        <details style={{ display: 'inline-block', marginLeft: 8 }}>
          <summary data-guida="qu-azioni" aria-label={'Azioni progetto ' + progetto.titolo}>⋯</summary>
          {(['rinomina', 'duplica', 'elimina'] as const).map(azione => <button key={azione} data-guida={azione === 'rinomina' ? 'qu-rinomina' : azione === 'duplica' ? 'qu-duplica' : 'qu-elimina'} type="button" style={buttonSecondary}
            disabled={gestioneBusy || !!progetto.gestione_id} onClick={() => void gestisci(progetto, azione)}>{azione === 'rinomina' ? 'Rinomina' : azione === 'duplica' ? 'Duplica' : 'Elimina'}</button>)}
        </details>
        {progetto.gestione_id && <span role="status"> Operazione da riprendere</span>}
      </li>)}
    </NotebookArchive>
    <GestioniQuadernoPendenti supabase={supabase} revisione={revisioneGestione} disabled={gestioneBusy || pendenti}
      onBusy={busy => { gestioneBusyRef.current = busy; setGestioneBusy(busy); if (busy) setAperto(null) }}
      onConclusa={() => { setRevisioneGestione(n => n + 1); void carica() }} />
    {aperto && <QuadernoCollegatoFocus aperto={attivo && (Boolean(onChiudi && progettoInizialeId) || archivioFocusAperto)} attivo={Boolean(onChiudi && progettoInizialeId) || progettoArchivioId === aperto} contesto={progetti.find(p => p.id === aperto)?.titolo}
      etichettaRitorno={onChiudi && progettoInizialeId ? '← Torna al cantiere' : '← Torna all’Archivio'} onChiudi={() => { if (puoCambiare()) { if (onChiudi && progettoInizialeId) onChiudi(); else setArchivioFocusAperto(false) } }}>
    {onChiudi && progettoInizialeId && <button data-guida="qu-chiudi-fonti" type="button" onClick={() => { if (puoCambiare()) onChiudi() }}>Chiudi Quaderno e rileggi fonti</button>}
    <SopralluogoAppunti key={aperto} progettoQuadernoId={aperto} importazioneFile={importato}
      mostraAppuntiSopralluogo setMostraAppuntiSopralluogo={() => undefined} integrato
      supabase={supabase} buttonPrimary={buttonPrimary} buttonSecondary={buttonSecondary}
      onStatoProgettoChange={aggiornaStato}
      onProgettoSalvato={carica} />
    </QuadernoCollegatoFocus>}
  </section>
}
