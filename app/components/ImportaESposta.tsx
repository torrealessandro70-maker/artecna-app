'use client'

import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { IconaApp } from '../design/IconaApp'
import AreaAggiungiFoto from './AreaAggiungiFoto'
import { esitoSpostamento, type RiepilogoSpostamento } from './esitoSpostamento'
import {
  scegliOrigine, limiteGalleria, importaPerSpostamento, completaSpostamento, confermaSpostamento,
  fotoTrascinate, selettoreFotoDisponibile, selezioneCopie,
  verificaCartellaOrigine, type EsitoImportazione, type PianoSpostamento, type OrigineAutorizzata,
} from '../engines/photo-storage/spostamento'
import './importaESposta.css'

type Props = {
  client: SupabaseClient; utente: string; sito: { cantiere_id: string; cantiere: string }
  nomeUnivoco?: string; categoria: string; nota: string; geolocalizzazione?: string | null
  aggiorna: () => Promise<void>; disabilitato?: boolean
  motivoBlocco?: string; preparaCopie?: (file: File[]) => Promise<string>
  buttonPrimary: CSSProperties; buttonSecondary: CSSProperties
}
type Origine = (
  | (Awaited<ReturnType<typeof scegliOrigine>> & { soloCopie?: false })
  | ReturnType<typeof selezioneCopie>
) & { trascinata: boolean }
type VoceFoto = FileSystemFileHandle | File

function leggiFoto(voce: VoceFoto) {
  return 'getFile' in voce ? voce.getFile() : Promise.resolve(voce)
}

function riepilogo(esito: EsitoImportazione) {
  if (esito.giaSalvate) return esito.giaSalvate === 1 ? '1 foto già salvata e verificata'
    : esito.giaSalvate + ' foto già salvate e verificate'
  return [
    esito.salvate === 1 ? '1 foto salvata' : esito.salvate + ' foto salvate',
    esito.doppioni === 1 ? '1 doppione scartato' : esito.doppioni && esito.doppioni + ' doppioni scartati',
    esito.escluse === 1 ? '1 file escluso o illeggibile' : esito.escluse && esito.escluse + ' file esclusi o illeggibili',
  ].filter(Boolean).join(' · ')
}

function DettagliSpostamento({ dati, compatto = false }: { dati: RiepilogoSpostamento; compatto?: boolean }) {
  function elenco(titolo: string, nomi: string[]) {
    if (!nomi.length) return null
    const etichetta = titolo + ' (' + nomi.length + ')'
    const lista = <ul className="ao-sposta-lista">{nomi.map(nome => <li key={nome}><bdi>{nome}</bdi></li>)}</ul>
    return compatto ? <details><summary>{etichetta}</summary>{lista}</details> : <><strong>{etichetta}</strong>{lista}</>
  }
  return <>
    {elenco('File da controllare', dati.restanti)}
    {dati.istruzioni && <>
      {dati.interrotto && <strong>Verifica separata per i file seguenti</strong>}
      <p>{dati.istruzioni}</p>
      {elenco('Verifica manuale', dati.daVerificare)}
    </>}
  </>
}

function Miniatura({ voce }: { voce: VoceFoto }) {
  const [url, mostra] = useState('')
  useEffect(() => {
    let attivo = true
    let src = ''
    void leggiFoto(voce).then(file => {
      if (!attivo || !file.size || file.size > 52428800 || !/^image\/(jpeg|png|gif|webp)$/i.test(file.type)) return
      src = URL.createObjectURL(file)
      mostra(src)
    }).catch(() => undefined)
    return () => { attivo = false; if (src) URL.revokeObjectURL(src) }
  }, [voce])
  // eslint-disable-next-line @next/next/no-img-element -- File scelto sul PC, senza caricamento online.
  return url ? <img src={url} alt="" decoding="async" loading="lazy" /> : <IconaApp nome="Images" />
}

export default function ImportaESposta(p: Props) {
  const titolo = useId()
  const dialogo = useRef<HTMLDialogElement>(null)
  const conserva = useRef<HTMLButtonElement>(null)
  const richiesta = useRef<AbortController | null>(null)
  const ultimaOrigine = useRef<OrigineAutorizzata | undefined>(undefined)
  const operazione = useRef(false)
  const aggiornaBackup = useRef(false)
  const [origine, impostaOrigine] = useState<Origine>()
  const [ripresa, impostaRipresa] = useState(false)
  const [errore, segnalaErrore] = useState('')
  const [fine, concludi] = useState<{ dati: RiepilogoSpostamento; alternativa?: PianoSpostamento }>()
  const [scelte, seleziona] = useState<Set<VoceFoto>>(new Set())
  const [categoria, classifica] = useState('')
  const [pagina, vai] = useState(0)
  const [esito, impostaEsito] = useState<EsitoImportazione>()
  const [messaggio, informa] = useState('')
  const [attesa, attendi] = useState('')
  const [dettagli, indicaDettagli] = useState<RiepilogoSpostamento>()
  const piano = esito?.piano
  const totale = esito?.giaSalvate ?? esito?.salvate ?? 0
  const giaRimossi = piano ? totale - piano.nomi.length : 0
  const avviso = origine?.soloCopie
    ? 'Il browser ha fornito solo copie. Per spostare gli originali, selezionali dalla Galleria o da una cartella con Edge o Chrome sul PC.'
    : origine && !origine.cartella && !piano ? limiteGalleria(origine.file.filter(f => scelte.has(f))) : ''
  const perPagina = 24
  const occupato = Boolean(attesa)

  useEffect(() => () => {
    richiesta.current?.abort()
    ultimaOrigine.current = undefined
  }, [p.utente, p.sito.cantiere_id])
  useEffect(() => {
    if (origine && !dialogo.current?.open) dialogo.current?.showModal()
    if (piano) conserva.current?.focus()
  }, [origine, piano, fine])

  function chiudi(testo: string, risultato?: RiepilogoSpostamento) {
    richiesta.current?.abort()
    richiesta.current = null
    operazione.current = false
    dialogo.current?.close()
    impostaOrigine(undefined)
    impostaEsito(undefined)
    impostaRipresa(false)
    concludi(undefined)
    segnalaErrore('')
    seleziona(new Set())
    vai(0)
    attendi('')
    informa(testo)
    indicaDettagli(risultato)
    if (aggiornaBackup.current) {
      aggiornaBackup.current = false
      window.dispatchEvent(new Event('artecna-foto-salvate'))
    }
  }

  async function apri(modo: 'foto' | 'cartella' | 'completa' | DataTransfer | File[]) {
    if (richiesta.current || (p.disabilitato && (modo === 'cartella' || modo === 'completa'))) return
    const c = new AbortController()
    richiesta.current = c
    attendi(modo === 'cartella' ? 'Lettura della cartella…' : typeof modo === 'string' ? 'Scelta delle foto…' : 'Preparazione delle anteprime…')
    informa('')
    indicaDettagli(undefined)
    try {
      const risultato = typeof modo === 'string' ? await scegliOrigine(modo === 'completa' ? 'foto' : modo)
        : Array.isArray(modo) ? selezioneCopie(modo) : await fotoTrascinate(modo)
      if (c.signal.aborted) return
      if (!risultato.file.length) {
        chiudi('Nessuna foto importabile in questa cartella. Per le sottocartelle, aprile una alla volta.')
        return
      }
      classifica(p.categoria || 'durante')
      impostaRipresa(modo === 'completa')
      seleziona(new Set<VoceFoto>(risultato.cartella ? [] : risultato.file))
      impostaOrigine({ ...risultato, trascinata: typeof modo !== 'string' && !Array.isArray(modo) })
      attendi('')
    } catch (e) {
      if (c.signal.aborted) return
      chiudi(e instanceof DOMException ? (e.name === 'AbortError' ? '' : 'Scelta non disponibile. Prova «Da cartella» con una cartella locale del PC.')
        : e instanceof Error && !(e instanceof TypeError) ? e.message : 'Impossibile aprire le foto. Prova «Da cartella».')
    }
  }

  async function preparaCopie() {
    const signal = richiesta.current?.signal
    if (!signal || signal.aborted || !p.preparaCopie || !scelte.size || operazione.current || esito || ripresa) return
    operazione.current = true
    attendi('Lettura delle foto…')
    try {
      const file = []
      for (const voce of scelte) {
        signal.throwIfAborted()
        file.push(await leggiFoto(voce))
      }
      signal.throwIfAborted()
      const risultato = await p.preparaCopie(file)
      if (!signal.aborted) chiudi(risultato + ' · Originali conservati. Per le foto in attesa usa «Classifica e salva».')
    } catch {
      if (!signal.aborted) chiudi('Impossibile leggere la selezione. Riprova con le foto disponibili sul PC.')
    }
  }

  async function importa() {
    const signal = richiesta.current?.signal
    if (!signal || signal.aborted || !origine || origine.soloCopie || !scelte.size || avviso || operazione.current || esito || p.disabilitato) return
    operazione.current = true
    const file = origine.file.filter(f => scelte.has(f))
    segnalaErrore('')
    attendi(ripresa ? 'Confronto con gli originali già salvati…' : 'Salvataggio e verifica degli originali…')
    try {
      const salva = ripresa
        ? await completaSpostamento(p.client, p.sito, file, p.utente, signal, ultimaOrigine.current)
        : await importaPerSpostamento(p.client, {
          ...p.sito, categoria, nota: p.nota, geolocalizzazione: p.geolocalizzazione,
          data_foto: new Date().toISOString().slice(0, 10),
        }, origine.cartella, file, p.utente, p.nomeUnivoco, signal, ultimaOrigine.current)
      if (signal.aborted) return
      if (salva.salvate) {
        // Il backup automatico usa lo stesso blocco della verifica finale.
        // Programmarlo a dialogo chiuso evita che parta durante la conferma.
        aggiornaBackup.current = true
        await p.aggiorna()
      }
      if (signal.aborted) return
      if (!salva.piano) {
        chiudi([riepilogo(salva), salva.motivo, 'Nessun file eliminato dalla cartella di provenienza.'].filter(Boolean).join(' · '))
        return
      }
      operazione.current = false
      impostaEsito(salva)
      attendi('')
    } catch (e) {
      if (signal.aborted) return
      const testo = (e instanceof Error && !(e instanceof DOMException) ? e.message : 'Controlla la cartella di origine e il backup foto.') +
        ' Nessun file eliminato dalla cartella di provenienza.'
      if (!ripresa) return chiudi(testo)
      operazione.current = false
      attendi('')
      segnalaErrore(testo)
    }
  }

  async function usaCartella() {
    const signal = richiesta.current?.signal
    const daVerificare = fine ? fine.alternativa : piano
    if (!signal || signal.aborted || !origine || origine.soloCopie || !daVerificare || !esito || operazione.current || p.disabilitato) return
    operazione.current = true
    segnalaErrore('')
    attendi('Controllo della cartella e degli originali…')
    try {
      const risultato = await verificaCartellaOrigine(daVerificare, signal)
      if (signal.aborted) return
      impostaOrigine({ ...origine, cartella: risultato.cartella })
      impostaEsito({ ...esito, piano: risultato.piano })
      concludi(undefined)
    } catch (e) {
      if (!signal.aborted) segnalaErrore(e instanceof DOMException
        ? (e.name === 'AbortError' ? 'Selezione annullata.' : 'Cartella non accessibile. Controlla la posizione delle foto.')
        : e instanceof Error ? e.message : 'Cartella non verificabile.')
    } finally {
      operazione.current = false
      if (!signal.aborted) attendi('')
    }
  }

  async function elimina() {
    const signal = richiesta.current?.signal
    if (!signal || signal.aborted || !piano || !esito || operazione.current || p.disabilitato) return
    operazione.current = true
    attendi('Verifica ed eliminazione dei file confermati…')
    segnalaErrore('')
    const risultato = await confermaSpostamento(piano, signal, attendi)
    if (signal.aborted) return
    if (risultato.riprova) {
      operazione.current = false
      impostaEsito({ ...esito, piano: risultato.riprova })
      attendi('')
      segnalaErrore(risultato.motivo || 'Nessun originale eliminato.')
      return
    }
    if (risultato.origineAutorizzata) ultimaOrigine.current = risultato.origineAutorizzata
    const dati = esitoSpostamento(riepilogo(esito), piano.nomi, totale,
      !!(piano.nomeCartella || piano.scegliCartella || origine?.trascinata), risultato)
    if (!dati.interrotto && !dati.daVerificare.length) return chiudi(dati.testo)
    operazione.current = false
    attendi('')
    concludi({ dati, alternativa: risultato.alternativa })
  }

  function annulla() {
    if (fine && !occupato && !operazione.current) return chiudi(fine.dati.testo, fine.dati)
    if (giaRimossi && esito && !occupato && !operazione.current)
      return chiudi(riepilogo(esito) + ' · File eliminati e verificati · ' + giaRimossi + ' su ' + totale + ' · File rimanenti conservati.')
    if (!occupato && !operazione.current) chiudi(esito ? riepilogo(esito) + ' · File di provenienza conservati.' : '')
  }

  const daCartella = !piano?.nomeCartella && !piano?.scegliCartella && (fine ? fine.alternativa : piano) && <>
    <p>Puoi autorizzare la cartella proposta dal PC anche se non vedi le singole foto. ARTECNA verificherà che siano gli stessi file e ti chiederà conferma.</p>
    <button type="button" style={p.buttonSecondary} disabled={occupato || p.disabilitato} onClick={usaCartella}>
      <IconaApp nome="Folders" /> Usa la cartella di origine
    </button>
  </>

  return <>
    <AreaAggiungiFoto buttonPrimary={p.buttonPrimary} occupato={occupato || !!origine}
      scegli={apri} rilascia={apri} apriGalleria={() => {
        if (!selettoreFotoDisponibile()) return false
        void apri('foto')
        return true
      }}>
      <button type="button" style={p.buttonSecondary} disabled={p.disabilitato || occupato}
        onClick={() => apri('cartella')} title="Apri una cartella e scegli le foto da importare">
        <IconaApp nome="Folders" /> Da cartella
      </button>
      <button type="button" style={p.buttonSecondary} disabled={p.disabilitato || occupato}
        onClick={() => apri('completa')} title="Verifica foto già salvate prima di rimuovere le copie di provenienza">
        <IconaApp nome="Images" /> Completa spostamento
      </button>
    </AreaAggiungiFoto>
    {p.disabilitato && p.motivoBlocco && !origine && <div role="status" className="ao-sposta-esito">{p.motivoBlocco}</div>}
    {(messaggio || (!origine && attesa)) && <div role="status" className="ao-sposta-esito">
      {attesa || messaggio}
      {dettagli && <DettagliSpostamento dati={dettagli} compatto />}
    </div>}
    {origine && <dialog ref={dialogo} aria-labelledby={titolo} className="ao-sposta-foto"
      onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect = 'none' } }}
      onDrop={e => { e.preventDefault(); e.stopPropagation() }}
      onCancel={e => { e.preventDefault(); annulla() }}>
      <h3 id={titolo}>{fine ? (fine.dati.interrotto ? 'Spostamento da controllare' : 'Verifica finale')
        : piano ? 'Eliminare i file di provenienza?' : ripresa ? 'Completa spostamento' : 'Aggiungi foto'}</h3>
      <p className="ao-sposta-percorso"><IconaApp nome="FolderOpen" /> <bdi>{piano?.nomeCartella ?? origine.cartella?.name ?? (origine.trascinata ? 'Foto trascinate' : 'Galleria')}</bdi>
        <IconaApp nome="ArrowRight" /> <strong>{p.sito.cantiere}</strong></p>
      {fine ? <>
        <p role={fine.dati.interrotto ? 'alert' : 'status'} className={fine.dati.interrotto ? 'ao-sposta-avviso' : 'ao-sposta-esito'}>
          {fine.dati.testo}
        </p>
        <DettagliSpostamento dati={fine.dati} />
        {daCartella}
        <div className="ao-sposta-azioni">
          <button ref={conserva} type="button" style={p.buttonPrimary} disabled={occupato} onClick={annulla}>Chiudi</button>
        </div>
      </> : piano && esito ? <>
        <p><strong>{riepilogo(esito)}</strong></p>
        {giaRimossi > 0 && <p>Già eliminati · {giaRimossi} su {totale}. La nuova conferma riguarda solo i file rimasti.</p>}
        <p>Copie verificate sul PC. {piano.nomeCartella
          ? <>La conferma riguarda solo i file elencati nella cartella «<bdi>{piano.nomeCartella}</bdi>».</>
          : piano.scegliCartella
            ? <>Una sola conferma per tutto il gruppo. Dopo «Elimina», seleziona la cartella di origine e autorizza il browser a modificarla. È normale vedere solo le cartelle.</>
            : <>La conferma riguarda solo l’originale elencato. Il browser può chiederti il permesso di modificarlo.</>}</p>
        {piano.scegliCartella && <p>ARTECNA eliminerà solo i file elencati e solo se sono tutti nella cartella scelta.</p>}
        {p.disabilitato && <p role="alert">Galleria non disponibile. Conserva i file e verifica il salvataggio.</p>}
        <ul className="ao-sposta-lista">{piano.nomi.map(nome => <li key={nome}><bdi>{nome}</bdi></li>)}</ul>
        {daCartella}
        <p className="ao-sposta-avviso">L’eliminazione può essere definitiva e propagarsi ai dispositivi sincronizzati.
          {ripresa ? ' Verifica i nomi selezionati.' : ' Doppioni e file esclusi restano nella cartella.'} Conserva una seconda copia di sicurezza.</p>
        <div className="ao-sposta-azioni">
          <button type="button" style={p.buttonSecondary} data-visual-action="destructive" disabled={occupato || p.disabilitato}
            onClick={elimina}><IconaApp nome="Trash2" /> Elimina {piano.nomi.length} file di provenienza</button>
          <button ref={conserva} type="button" style={p.buttonPrimary} data-visual-action="primary"
            disabled={occupato} onClick={annulla}>Conserva i file</button>
        </div>
      </> : <>
        {ripresa ? <p>Seleziona solo gli originali che vuoi rimuovere. ARTECNA li confronterà con le foto già salvate in questo cantiere, senza importarli di nuovo. La verifica non elimina nulla.</p>
          : <p>Con «Aggiungi come copie» gli originali restano al loro posto. Salva le copie con «Classifica e salva».
            {' '}Con «Importa e sposta» ARTECNA salva le foto e verifica il backup prima di chiederti se eliminare gli originali.</p>}
        {!origine.cartella && scelte.size > 1 && !avviso && !p.disabilitato &&
          <p>Per spostarle con una sola conferma, seleziona foto della stessa cartella.</p>}
        {!!origine.escluse && <p role="status">File non importabili esclusi · {origine.escluse}</p>}
        <div className="ao-sposta-azioni">
          <button type="button" style={p.buttonSecondary} disabled={occupato}
            onClick={() => seleziona(scelte.size === origine.file.length ? new Set() : new Set<VoceFoto>(origine.file))}>
            {scelte.size === origine.file.length ? 'Deseleziona tutte' : 'Seleziona tutte'}
          </button>
          <strong>{scelte.size} di {origine.file.length} foto</strong>
        </div>
        <div className="ao-sposta-griglia" key={pagina}>
          {origine.file.slice(pagina * perPagina, (pagina + 1) * perPagina).map((f, indice) =>
            <label key={indice + ':' + f.name} data-selezionata={scelte.has(f)}>
              <input type="checkbox" checked={scelte.has(f)} disabled={occupato} onChange={e => {
                const prossime = new Set(scelte)
                if (e.target.checked) prossime.add(f)
                else prossime.delete(f)
                seleziona(prossime)
              }} />
              <Miniatura voce={f} /><bdi>{f.name}</bdi>
            </label>)}
        </div>
        {origine.file.length > perPagina && <div className="ao-sposta-azioni">
          <button type="button" style={p.buttonSecondary} disabled={!pagina || occupato} onClick={() => vai(pagina - 1)}>Indietro</button>
          <span>Pagina {pagina + 1} di {Math.ceil(origine.file.length / perPagina)}</span>
          <button type="button" style={p.buttonSecondary} disabled={(pagina + 1) * perPagina >= origine.file.length || occupato}
            onClick={() => vai(pagina + 1)}>Avanti</button>
        </div>}
        {!ripresa && !origine.soloCopie && !p.disabilitato && <label>Categoria per «Importa e sposta»
          <select value={categoria} disabled={occupato} onChange={e => classifica(e.target.value)}>
            <option value="prima">Prima</option><option value="durante">Durante</option>
            <option value="dopo">Dopo</option><option value="problema">Problema</option>
          </select>
        </label>}
        {!ripresa && p.nota && <p>Nota da salvare · {p.nota}</p>}
        {avviso && <p className="ao-sposta-avviso" role="alert">{avviso}</p>}
        {p.disabilitato && !occupato && <p role="alert">{p.motivoBlocco || 'Galleria non disponibile.'}</p>}
        <div className="ao-sposta-azioni">
          <button type="button" style={p.buttonSecondary} disabled={occupato} onClick={annulla}>Annulla</button>
          {!ripresa && p.preparaCopie && <button type="button" style={p.buttonSecondary}
            disabled={!scelte.size || occupato} onClick={preparaCopie}>Aggiungi come copie</button>}
          <button type="button" style={p.buttonPrimary} data-visual-action="primary" disabled={!scelte.size || !!avviso || occupato || p.disabilitato}
            onClick={importa}>{ripresa ? 'Verifica' : 'Importa e sposta'} {scelte.size} foto</button>
        </div>
      </>}
      {errore && <p role="alert" className="ao-sposta-avviso">{errore}</p>}
      {attesa && <p role="status">{attesa} Lascia aperta la pagina e non modificare i file.</p>}
    </dialog>}
  </>
}
