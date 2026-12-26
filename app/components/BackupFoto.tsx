'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { destinazione, scegliCartella, supportaCartelle, type Destinazione } from '../engines/photo-storage/destinazione'
import { eseguiBackup, type Bilancio } from '../engines/photo-storage/backup'
import { preparaAnteprimeStoriche, type RiepilogoAnteprime } from '../engines/photo-storage/anteprimeStoriche'
import { nomeCartellaFoto } from '../engines/photo-storage/copiaLocale'
import stile from './BackupFoto.module.css'

type Props = { utente: string; aperto: boolean; chiudi: () => void }
type Fase = 'inizio' | 'assente' | 'pronto' | 'permesso' | 'in corso' | 'errore' | 'completo' | 'non supportato'
const permesso = { mode: 'readwrite' } as const
const intervallo = 15 * 60 * 1000

export default function BackupFoto({ utente, aperto, chiudi }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const [config, imposta] = useState<Destinazione>()
  const [fase, cambia] = useState<Fase>('inizio')
  const [testo, messaggio] = useState('')
  const [esito, mostra] = useState<Bilancio>()
  const [storico, mostraStorico] = useState<RiepilogoAnteprime>()
  const [preparazione, prepara] = useState(false)
  const [scelta, occupato] = useState(false)
  const attiva = useRef<AbortController | null>(null)
  const canale = useRef<BroadcastChannel | null>(null)
  const viva = useRef(false)
  const chiave = 'artecna-backup-foto-' + utente

  useEffect(() => {
    const modale = dialogo.current
    if (aperto && modale && !modale.open) modale.showModal()
  }, [aperto])

  const aggiorna = useCallback(async () => {
    attiva.current?.abort()
    try {
      const dato = await destinazione(utente)
      if (!viva.current) return
      imposta(dato)
      mostra(undefined)
      mostraStorico(undefined)
      prepara(false)
      cambia(dato ? 'pronto' : 'assente')
      messaggio(dato ? 'Backup automatico attivo su questo PC.' : 'Backup disattivato su questo PC.')
    } catch {
      if (viva.current) {
        imposta(undefined)
        cambia('errore')
        messaggio('Il browser non riesce a leggere le impostazioni del backup.')
      }
    }
  }, [utente])

  useEffect(() => {
    viva.current = true
    if (supportaCartelle()) {
      if (typeof BroadcastChannel !== 'undefined') {
        canale.current = new BroadcastChannel(chiave)
        canale.current.onmessage = () => void aggiorna()
      }
      queueMicrotask(() => { if (viva.current) void aggiorna() })
    } else {
      queueMicrotask(() => { if (viva.current) cambia('non supportato') })
    }
    const { data } = supabase.auth.onAuthStateChange((evento, sessione) => {
      if (evento === 'SIGNED_OUT' || (sessione && sessione.user.id !== utente)) attiva.current?.abort()
    })
    return () => {
      viva.current = false
      data.subscription.unsubscribe()
      canale.current?.close()
      canale.current = null
      attiva.current?.abort()
    }
  }, [aggiorna, chiave, utente])

  const copia = useCallback(async (verifica = false, anteprime = false) => {
    if (!config || attiva.current || scelta) return
    const controller = new AbortController()
    attiva.current = controller
    const { signal } = controller
    try {
      await navigator.locks.request(chiave, { ifAvailable: true }, async lock => {
        if (signal.aborted) return
        if (!lock) {
          cambia('pronto')
          messaggio('Copia già in corso in un’altra scheda.')
          return
        }
        const attuale = await destinazione(utente)
        if (attuale?.revisione !== config.revisione) return aggiorna()
        const consenso = await config.cartella.queryPermission(permesso)
        signal.throwIfAborted()
        if (consenso !== 'granted') {
          cambia('permesso')
          messaggio('Conferma l’accesso alla cartella per riprendere la copia.')
          return
        }
        cambia('in corso')
        prepara(anteprime)
        mostra(undefined)
        if (anteprime) {
          mostraStorico(undefined)
          messaggio('Confronto gli originali e verifico le anteprime…')
          const risultato = await preparaAnteprimeStoriche(supabase, utente, config.cartella, signal, stato => {
            if (!signal.aborted) mostraStorico(stato)
          })
          signal.throwIfAborted()
          cambia(risultato.mancate ? 'errore' : 'completo')
          messaggio(risultato.mancate ? 'Anteprime da controllare' : risultato.totale
            ? 'Anteprime verificate. Originali conservati.' : 'Nessuna foto storica da elaborare.')
          window.dispatchEvent(new Event('artecna-anteprime-storiche'))
          return
        }
        messaggio('Controllo le foto da copiare…')
        const fine = await eseguiBackup(supabase, utente, config.cartella, signal, verifica, stato => {
          if (!signal.aborted) mostra(stato)
        })
        signal.throwIfAborted()
        const ora = new Date().toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })
        cambia(fine.mancate ? 'errore' : 'completo')
        messaggio((fine.mancate ? 'Copia parziale' : verifica ? 'Verifica completata' : 'Controllo completato') + ' · ' + ora)
      })
    } catch (errore) {
      if (signal.aborted) return
      const motivo = errore instanceof DOMException ? errore.name : ''
      cambia(motivo === 'NotAllowedError' ? 'permesso' : 'errore')
      const problemaArchivio = errore instanceof Error && errore.message.includes('Impostazioni → Backup foto')
      messaggio(problemaArchivio ? errore.message
        : motivo === 'NotFoundError' ? 'Cartella non trovata. Controlla il disco e usa “Cambia cartella” per ricollegare l’archivio.'
        : motivo === 'QuotaExceededError' ? 'Spazio esaurito. Libera spazio e riprova.'
        : motivo === 'NotAllowedError' ? 'Accesso alla cartella da confermare.'
          : anteprime ? 'Preparazione interrotta. Controlla la cartella e la connessione, poi riprova. Gli originali restano intatti.'
          : 'Copia interrotta. Controlla disco, connessione e accesso. Le foto già copiate restano sul PC.')
    } finally {
      if (attiva.current === controller) attiva.current = null
    }
  }, [chiave, config, scelta, utente, aggiorna])

  useEffect(() => {
    if (!config || scelta) return
    let timer: ReturnType<typeof setTimeout>
    const programma = (ritardo: number) => {
      clearTimeout(timer)
      timer = setTimeout(() => void copia(), ritardo)
    }
    const riprendi = () => programma(2500)
    programma(6000)
    const ciclo = setInterval(() => void copia(), intervallo)
    window.addEventListener('online', riprendi)
    window.addEventListener('artecna-foto-salvate', riprendi)
    return () => {
      clearTimeout(timer)
      clearInterval(ciclo)
      window.removeEventListener('online', riprendi)
      window.removeEventListener('artecna-foto-salvate', riprendi)
    }
  }, [config, scelta, copia])

  async function modifica(azione: 'scegli' | 'autorizza' | 'rimuovi') {
    if (scelta || (attiva.current && azione !== 'rimuovi')) return
    occupato(true)
    try {
      let nuova: Destinazione | null = null
      if (azione !== 'rimuovi') {
        const cartella = azione === 'autorizza' && config ? config.cartella : await scegliCartella()
        if (await cartella.requestPermission(permesso) !== 'granted') {
          messaggio('Accesso non concesso. La destinazione precedente resta invariata.')
          return
        }
        nuova = { cartella, revisione: crypto.randomUUID() }
      }
      if (!viva.current) return
      attiva.current?.abort()
      await destinazione(utente, nuova)
      canale.current?.postMessage('cambiata')
      await aggiorna()
    } catch (errore) {
      if (viva.current && !(errore instanceof DOMException && errore.name === 'AbortError')) {
        cambia('errore')
        messaggio('Non posso salvare la destinazione. Controlla i permessi della cartella e del browser.')
      }
    } finally {
      if (viva.current) occupato(false)
    }
  }

  const inCorso = fase === 'in corso'
  return <dialog ref={dialogo} aria-labelledby="titolo-backup-foto" className={stile.pannello} onClose={chiudi}>
    <header>
      <h2 id="titolo-backup-foto">Backup foto</h2>
      <button type="button" onClick={() => dialogo.current?.close()}>Chiudi</button>
    </header>
    <p>Qui salvi gli originali delle nuove foto di cantiere e le copie delle foto storiche e dei rapportini. Online restano le anteprime delle nuove foto.</p>
    {fase === 'non supportato' ? <p>Apri ARTECNA sul PC con Edge o Chrome per scegliere la cartella di destinazione.</p> : <>
      {config ? <>
        <p>Cartella selezionata · <strong>{['\\', '/'].includes(config.cartella.name) ? 'Radice dell’unità' : config.cartella.name}</strong></p>
        {config.cartella.name.toLowerCase() === nomeCartellaFoto(utente).toLowerCase()
          ? <p>Hai selezionato direttamente la cartella dell’archivio foto.</p>
          : <p>In Esplora file cerca la sottocartella<br /><strong>{nomeCartellaFoto(utente)}</strong></p>}
      </> : <p>Scegli una cartella dedicata e riservata sul disco D, ad esempio <strong>D:\ARTECNA\Foto</strong>.</p>}
      <p>Le copie sono file leggibili da chi ha accesso alla cartella.</p>
      <div className={stile.esito}>
        <strong role="status">{testo || 'Controllo della cartella…'}</strong>
        {esito && <>
          {inCorso && esito.totale > 0 && <progress max={esito.totale} value={esito.copiate + esito.presenti + esito.mancate} />}
          <div>{esito.totale} in elenco · {esito.copiate} nuove copie · {esito.presenti} già presenti</div>
          {esito.mancate > 0 && <details>
            <summary>{esito.mancate} da verificare</summary>
            <ul>{esito.daVerificare.map((riga, i) => <li key={i}>{riga}</li>)}</ul>
          </details>}
        </>}
      </div>
      {storico && <div className={stile.esito}>
        <strong>Anteprime storiche</strong>
        {inCorso && preparazione && storico.totale > 0 && <progress max={storico.totale} value={storico.verificate + storico.mancate} />}
        <div>{storico.verificate} di {storico.totale} verificate · {storico.create} nuove · {storico.presenti} già presenti</div>
        <div>{(storico.byte / 1000000).toLocaleString('it-IT', { maximumFractionDigits: 2 })} MB · {storico.escluse} foto escluse</div>
        {storico.mancate > 0 && <details>
          <summary>{storico.mancate} anteprime da verificare</summary>
          <ul>{storico.daVerificare.map(riga => <li key={riga}>{riga}</li>)}</ul>
        </details>}
      </div>}
      <div className={stile.comandi}>
        {config && (fase === 'permesso'
          ? <button type="button" disabled={scelta} onClick={() => void modifica('autorizza')}>Consenti accesso</button>
          : <>
            <button type="button" disabled={scelta || inCorso} onClick={() => void copia()}>Copia ora</button>
            <button type="button" disabled={scelta || inCorso} onClick={() => void copia(true)}>Verifica copie</button>
            <button type="button" disabled={scelta || inCorso} onClick={() => void copia(false, true)}>Prepara anteprime storiche</button>
          </>)}
        <button type="button" disabled={scelta || inCorso || fase === 'inizio'} onClick={() => void modifica('scegli')}>
          {config ? 'Cambia cartella' : 'Scegli cartella'}
        </button>
        {config && <button type="button" disabled={scelta} onClick={() => void modifica('rimuovi')}>Disattiva backup</button>}
      </div>
      {config && <p>Le anteprime storiche sono private. La preparazione confronta ogni copia con l’originale online e conserva entrambi. Esclude gli allegati protetti, le foto senza cantiere e le nuove foto già dotate di anteprima.</p>}
      <p>La copia parte all’apertura di ARTECNA e si aggiorna ogni 15 minuti mentre sei collegato su questo PC.
        Puoi chiudere questo pannello. Tieni aperta l’app fino al termine della prima copia.</p>
      <small>Il browser nasconde la lettera dell’unità. Verificala quando scegli la cartella.
        Quando cambi destinazione, copia prima tutto l’archivio nella nuova cartella. Rimarrà attiva solo la nuova destinazione. Gli originali precedenti restano intatti.</small>
    </>}
  </dialog>
}
