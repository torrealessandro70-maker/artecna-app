'use client'

import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { IconaApp } from '../design/IconaApp'
import {
  scegliOrigine, importaPerSpostamento, confermaSpostamento, type EsitoImportazione,
} from '../engines/photo-storage/spostamento'
import './importaESposta.css'

type Props = {
  client: SupabaseClient; utente: string; sito: { cantiere_id: string; cantiere: string }
  nomeUnivoco?: string; categoria: string; nota: string; geolocalizzazione?: string | null
  aggiorna: () => Promise<void>; disabilitato?: boolean
  buttonPrimary: CSSProperties; buttonSecondary: CSSProperties
}
type Origine = Awaited<ReturnType<typeof scegliOrigine>>

function riepilogo(esito: EsitoImportazione) {
  return [
    esito.salvate === 1 ? '1 foto salvata' : esito.salvate + ' foto salvate',
    esito.doppioni === 1 ? '1 doppione scartato' : esito.doppioni && esito.doppioni + ' doppioni scartati',
    esito.escluse === 1 ? '1 file escluso o illeggibile' : esito.escluse && esito.escluse + ' file esclusi o illeggibili',
  ].filter(Boolean).join(' · ')
}

function Miniatura({ voce }: { voce: FileSystemFileHandle }) {
  const [url, mostra] = useState('')
  useEffect(() => {
    let attivo = true
    let src = ''
    void voce.getFile().then(file => {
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
  const operazione = useRef(false)
  const [origine, impostaOrigine] = useState<Origine>()
  const [scelte, seleziona] = useState<Set<string>>(new Set())
  const [categoria, classifica] = useState('')
  const [pagina, vai] = useState(0)
  const [esito, impostaEsito] = useState<EsitoImportazione>()
  const [messaggio, informa] = useState('')
  const [attesa, attendi] = useState('')
  const [rimasti, indicaRimasti] = useState<string[]>([])
  const piano = esito?.piano
  const perPagina = 24
  const occupato = Boolean(attesa)

  useEffect(() => () => { richiesta.current?.abort() }, [p.utente, p.sito.cantiere_id])
  useEffect(() => {
    if (origine && !dialogo.current?.open) dialogo.current?.showModal()
    if (piano) conserva.current?.focus()
  }, [origine, piano])

  function chiudi(testo: string, restanti: string[] = []) {
    richiesta.current?.abort()
    richiesta.current = null
    operazione.current = false
    dialogo.current?.close()
    impostaOrigine(undefined)
    impostaEsito(undefined)
    seleziona(new Set())
    vai(0)
    attendi('')
    informa(testo)
    indicaRimasti(restanti)
  }

  async function apri() {
    if (richiesta.current || p.disabilitato) return
    const c = new AbortController()
    richiesta.current = c
    attendi('Lettura della cartella…')
    informa('')
    indicaRimasti([])
    try {
      const risultato = await scegliOrigine()
      if (c.signal.aborted) return
      if (!risultato.file.length) {
        chiudi('Nessuna foto importabile in questa cartella. Per le sottocartelle, aprile una alla volta.')
        return
      }
      classifica(p.categoria || 'durante')
      impostaOrigine(risultato)
      attendi('')
    } catch (e) {
      if (c.signal.aborted) return
      chiudi(e instanceof DOMException ? (e.name === 'AbortError' ? '' : 'Cartella non accessibile. Prova con una cartella locale del PC.')
        : e instanceof Error ? e.message : 'Impossibile leggere la cartella.')
    }
  }

  async function importa() {
    const signal = richiesta.current?.signal
    if (!signal || signal.aborted || !origine || !scelte.size || operazione.current || esito) return
    operazione.current = true
    attendi('Salvataggio e verifica degli originali…')
    try {
      const salva = await importaPerSpostamento(p.client, {
        ...p.sito, categoria, nota: p.nota, geolocalizzazione: p.geolocalizzazione,
        data_foto: new Date().toISOString().slice(0, 10),
      }, origine.cartella, origine.file.filter(f => scelte.has(f.name)), p.utente, p.nomeUnivoco, signal)
      if (signal.aborted) return
      if (salva.salvate) {
        window.dispatchEvent(new Event('artecna-foto-salvate'))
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
      if (!signal.aborted) chiudi((e instanceof Error && !(e instanceof DOMException) ? e.message : 'Controlla la cartella di origine e il backup foto.') +
        ' Nessun file eliminato dalla cartella di provenienza.')
    }
  }

  async function elimina() {
    const signal = richiesta.current?.signal
    if (!signal || signal.aborted || !piano || !esito || operazione.current || p.disabilitato) return
    operazione.current = true
    attendi('Verifica ed eliminazione dei file confermati…')
    const { eliminati, motivo } = await confermaSpostamento(piano, signal)
    if (signal.aborted) return
    const rimangono = piano.nomi.filter(nome => !eliminati.includes(nome))
    chiudi([riepilogo(esito), 'File eliminati dalla cartella di provenienza · ' + eliminati.length + ' su ' + piano.nomi.length,
      motivo].filter(Boolean).join(' · '), rimangono)
  }

  function annulla() {
    if (!occupato && !operazione.current) chiudi(esito ? riepilogo(esito) + ' · File di provenienza conservati.' : '')
  }

  return <>
    <button type="button" style={p.buttonSecondary} disabled={p.disabilitato || occupato}
      onClick={apri} title="Scegli una cartella del PC e verifica le foto prima di eliminare le copie di provenienza">
      <IconaApp nome="Folders" /> Importa e sposta
    </button>
    {(messaggio || (!origine && attesa)) && <div role="status" className="ao-sposta-esito">
      {attesa || messaggio}
      {!!rimasti.length && <details><summary>File da controllare ({rimasti.length})</summary>
        <ul>{rimasti.map(nome => <li key={nome}><bdi>{nome}</bdi></li>)}</ul>
      </details>}
    </div>}
    {origine && <dialog ref={dialogo} aria-labelledby={titolo} className="ao-sposta-foto"
      onCancel={e => { e.preventDefault(); annulla() }}>
      <h3 id={titolo}>{piano ? 'Eliminare i file di provenienza?' : 'Importa e sposta'}</h3>
      <p className="ao-sposta-percorso"><IconaApp nome="FolderOpen" /> <bdi>{origine.cartella.name}</bdi>
        <IconaApp nome="ArrowRight" /> <strong>{p.sito.cantiere}</strong></p>
      {piano && esito ? <>
        <p><strong>{riepilogo(esito)}</strong></p>
        <p>Gli originali sono stati verificati sul PC. La conferma riguarda solo i file elencati nella cartella «<bdi>{origine.cartella.name}</bdi>».</p>
        {p.disabilitato && <p role="alert">Galleria non disponibile. Conserva i file e verifica il salvataggio.</p>}
        <ul className="ao-sposta-lista">{piano.nomi.map(nome => <li key={nome}><bdi>{nome}</bdi></li>)}</ul>
        <p className="ao-sposta-avviso">L’eliminazione può essere definitiva e propagarsi ai dispositivi sincronizzati.
          Doppioni e file esclusi restano nella cartella. Conserva una seconda copia di sicurezza.</p>
        <div className="ao-sposta-azioni">
          <button type="button" style={p.buttonSecondary} data-visual-action="destructive" disabled={occupato || p.disabilitato}
            onClick={elimina}><IconaApp nome="Trash2" /> Elimina {piano.nomi.length} file di provenienza</button>
          <button ref={conserva} type="button" style={p.buttonPrimary} data-visual-action="primary"
            disabled={occupato} onClick={annulla}>Conserva i file</button>
        </div>
      </> : <>
        <p>Scegli le foto da salvare nell’archivio collegato. Solo dopo la verifica potrai confermare se eliminarle dalla cartella di provenienza.</p>
        <div className="ao-sposta-azioni">
          <button type="button" style={p.buttonSecondary} disabled={occupato}
            onClick={() => seleziona(scelte.size === origine.file.length ? new Set() : new Set(origine.file.map(f => f.name)))}>
            {scelte.size === origine.file.length ? 'Deseleziona tutte' : 'Seleziona tutte'}
          </button>
          <strong>{scelte.size} di {origine.file.length} foto</strong>
        </div>
        <div className="ao-sposta-griglia" key={pagina}>
          {origine.file.slice(pagina * perPagina, (pagina + 1) * perPagina).map(f =>
            <label key={f.name} data-selezionata={scelte.has(f.name)}>
              <input type="checkbox" checked={scelte.has(f.name)} disabled={occupato} onChange={e => {
                const prossime = new Set(scelte)
                if (e.target.checked) prossime.add(f.name)
                else prossime.delete(f.name)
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
        <label>Categoria foto
          <select value={categoria} disabled={occupato} onChange={e => classifica(e.target.value)}>
            <option value="prima">Prima</option><option value="durante">Durante</option>
            <option value="dopo">Dopo</option><option value="problema">Problema</option>
          </select>
        </label>
        {p.nota && <p>Nota da salvare · {p.nota}</p>}
        <div className="ao-sposta-azioni">
          <button type="button" style={p.buttonSecondary} disabled={occupato} onClick={annulla}>Annulla</button>
          <button type="button" style={p.buttonPrimary} data-visual-action="primary" disabled={!scelte.size || occupato}
            onClick={importa}>Importa {scelte.size} foto</button>
        </div>
      </>}
      {attesa && <p role="status">{attesa} Lascia aperta la pagina e non modificare i file.</p>}
    </dialog>}
  </>
}
