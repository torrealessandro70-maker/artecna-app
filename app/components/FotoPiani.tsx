'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { FotoCantiere } from '../types'
import { anteprimaFotoPiano, fotoDelPiano, preparaFotoPiano } from '../engines/piani-sicurezza/foto'
import { useFotoCantiere } from '../hooks/useFotoCantiere'
import { AnteprimaInVista, StatoElencoFoto } from './FotoCantiereDifferita'
import FileDropZone from './FileDropZone'
import css from './PianiSicurezza.module.css'

type Props = {
  guida: string
  db: SupabaseClient
  id: string
  utenteId: string
  foto: string[]
  cambia: (foto: string[]) => void
  conferma: boolean
  confermaInvio: (v: boolean) => void
  occupato: boolean
  esegui: (azione: () => Promise<void>, messaggio: string) => Promise<void>
}

const massimo = 3
const perPagina = 6
const griglia = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,190px),1fr))', gap: 12 }
const scheda = { margin: 0, display: 'grid', alignContent: 'start', gap: 8 } as const

function Immagine({ src, nome }: { src: string, nome: string }) {
  // Il JPEG è già ridimensionato e non esiste un URL remoto da ottimizzare.
  // eslint-disable-next-line @next/next/no-img-element
  return <img alt={nome} src={src} style={{ width: '100%', height: 180, objectFit: 'contain', borderRadius: 8, background: 'var(--ao-soft)' }} />
}

type ArchivioProps = Pick<Props, 'db' | 'id' | 'utenteId' | 'foto' | 'occupato'> & { aggiungi: (src: string) => void }

function Anteprima({ db, id, utenteId, foto, occupato, aggiungi, voce, numero }: ArchivioProps & {
  voce: FotoCantiere, numero: number
}) {
  const [esito, mostra] = useState<{ voce: FotoCantiere, src: string }>()
  const src = esito?.voce === voce ? esito.src : undefined
  useEffect(() => {
    const controller = new AbortController()
    anteprimaFotoPiano(db, voce, id, utenteId, controller.signal).then(
      src => { if (!controller.signal.aborted) mostra({ voce, src }) },
      () => { if (!controller.signal.aborted) mostra({ voce, src: '' }) },
    )
    return () => controller.abort()
  }, [db, voce, id, utenteId])
  if (src === undefined) return <p role="status">Caricamento foto {numero}…</p>
  if (!src) return <p className={css.nota}>Foto {numero} non disponibile. Puoi scegliere il file dal dispositivo.</p>
  const selezionata = foto.includes(src)
  return <figure style={scheda}>
    <Immagine src={src} nome={'Foto archivio ' + numero} />
    <figcaption className={css.nota}>Foto {numero}{voce.data_foto && ' · ' + voce.data_foto}</figcaption>
    <button type="button" disabled={occupato || selezionata || foto.length >= massimo} onClick={() => aggiungi(src)}>
      {selezionata ? 'Foto ' + numero + ' selezionata' : 'Aggiungi foto ' + numero}
    </button>
  </figure>
}

// Montato solo su richiesta. Nessuna ricerca per nome o lettura degli altri cantieri.
function Archivio(props: ArchivioProps) {
  const { fotoCantiere, statoFoto, caricaFotoCantiere } = useFotoCantiere(false, props.id)
  const [pagina, vai] = useState(0)
  const elenco = fotoDelPiano(fotoCantiere, props.id)
  const pagine = Math.ceil(elenco.length / perPagina)
  const corrente = Math.max(0, Math.min(pagina, pagine - 1))
  const inizio = corrente * perPagina
  return <StatoElencoFoto stato={statoFoto} ricarica={caricaFotoCantiere}>
    {!elenco.length ? <p>Nessuna foto associata con certezza a questo cantiere.</p> : <>
      <div style={griglia}>
        {elenco.slice(inizio, inizio + perPagina).map((voce, i) =>
          <AnteprimaInVista key={voce.id}><Anteprima {...props} voce={voce} numero={inizio + i + 1} /></AnteprimaInVista>)}
      </div>
      {pagine > 1 && <div className={css.riga}>
        <button type="button" disabled={props.occupato || !corrente} onClick={() => vai(corrente - 1)}>Foto precedenti</button>
        <span>Pagina {corrente + 1} di {pagine}</span>
        <button type="button" disabled={props.occupato || corrente + 1 >= pagine} onClick={() => vai(corrente + 1)}>Foto successive</button>
      </div>}
    </>}
  </StatoElencoFoto>
}

export default function FotoPiani({ guida, db, id, utenteId, foto, cambia, conferma, confermaInvio, occupato, esegui }: Props) {
  const [aperto, apri] = useState(false)
  const [nota, informa] = useState('')
  const pieno = foto.length >= massimo

  async function acquisisci(files: File[]) {
    if (files.length + foto.length > massimo) {
      informa('Puoi selezionare fino a 3 foto. Riprova con meno file.')
      return
    }
    const nuove = [...foto]
    const avvisi: string[] = []
    for (const [i, file] of files.entries()) {
      informa(`Preparo la foto ${i + 1} di ${files.length}…`)
      try {
        const src = await preparaFotoPiano(file)
        if (nuove.includes(src)) avvisi.push(`Foto ${i + 1} già selezionata.`)
        else nuove.push(src)
      } catch (e) {
        avvisi.push(`Foto ${i + 1}. ${e instanceof Error ? e.message : 'File non leggibile.'}`)
      }
    }
    if (nuove.length > foto.length) cambia(nuove)
    informa(avvisi.join(' '))
  }

  return <section aria-label="Riferimenti visivi" className={css.voce} style={{ gap: 12 }}>
    <div data-guida={guida + 'foto'}>
      <FileDropZone title="Foto dei lavori" accept=".jpg,.jpeg,.png,.webp" disabled={occupato || pieno}
        onFiles={files => void esegui(() => acquisisci(files), 'Non ho potuto preparare le foto. Riprova.')}>
        <p className={css.nota}>Fino a 3 foto JPEG, PNG o WebP da 15 MB ciascuna. Le immagini servono solo come riferimento visivo e restano fuori dalla copia della bozza.</p>
      </FileDropZone>
    </div>
    <p className={css.avvisi}>Non selezionare foto con persone riconoscibili, documenti personali o sanitari, dettagli clinici o allegati dei corsi. Per i documenti di formazione usa la sezione Attestati.</p>
    <button data-guida={guida + 'archivio-foto'} type="button" aria-expanded={aperto} disabled={occupato || (!aperto && pieno)} onClick={() => apri(!aperto)}>
      {aperto ? 'Chiudi archivio foto' : 'Scegli dall’archivio del cantiere'}
    </button>
    {aperto && <Archivio key={utenteId + id} db={db} id={id} utenteId={utenteId} foto={foto} occupato={occupato}
      aggiungi={src => {
        if (occupato || pieno || foto.includes(src)) return
        informa('')
        cambia([...foto, src])
      }} />}
    <p role="status">{nota}</p>
    {foto.length > 0 && <>
      <h4>Foto selezionate · {foto.length} di {massimo}</h4>
      <div style={griglia}>
        {foto.map((src, i) => <figure key={i} style={scheda}>
          <Immagine src={src} nome={'Foto selezionata ' + (i + 1)} />
          <button type="button" disabled={occupato} onClick={() => {
            informa('')
            cambia(foto.filter((_, n) => n !== i))
          }}>Rimuovi foto {i + 1}</button>
        </figure>)}
      </div>
      <p className={css.nota}>Controlla le anteprime. Le foto saranno inviate solo dopo la conferma, quando premi «Prepara bozza con AI».</p>
      <label className={css.spunta}>
        <input data-guida={guida + 'conferma-foto'} type="checkbox" checked={conferma} disabled={occupato} onChange={e => confermaInvio(e.target.checked)} />
        Confermo l’invio all’AI delle sole foto selezionate
      </label>
    </>}
  </section>
}
