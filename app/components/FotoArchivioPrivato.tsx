'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { leggiPrivata } from '../engines/photo-storage/privato'
import type { FotoCantiere } from '../types'

export default function FotoArchivioPrivato({ foto, style, onClick, alt = 'Foto cantiere', originale = false }: {
  foto: FotoCantiere; style: CSSProperties; onClick?: () => void; alt?: string; originale?: boolean
}) {
  const { id, file_url, cantiere_id, allegato_v1_id, file_path, thumbnail_url } = foto
  const [tentativo, riprova] = useState(0)
  const [esito, aggiorna] = useState<{ fonte: string; url: string; formato: string; byte: number }>()
  const fonte = [id, file_url, thumbnail_url, originale, tentativo].join('|')
  useEffect(() => {
    const controllo = new AbortController()
    let url = ''
    const termina = () => {
      controllo.abort()
      if (url) URL.revokeObjectURL(url)
    }
    const { data } = supabase.auth.onAuthStateChange(evento => {
      if (evento === 'SIGNED_OUT' || evento === 'USER_UPDATED' || evento === 'SIGNED_IN') {
        termina()
        aggiorna(undefined)
        if (evento !== 'SIGNED_OUT') riprova(n => n + 1)
      }
    })
    leggiPrivata(supabase, { id, file_url, cantiere_id, allegato_v1_id, file_path, thumbnail_url }, controllo.signal, !originale)
      .then(blob => {
        if (controllo.signal.aborted) return
        url = URL.createObjectURL(blob)
        aggiorna({ fonte, url, byte: blob.size, formato: blob.type.split('/')[1]?.replace('jpeg', 'jpg') || 'bin' })
      })
      .catch(() => {
        if (!controllo.signal.aborted) aggiorna({ fonte, url: '', formato: '', byte: 0 })
      })
    return () => { data.subscription.unsubscribe(); termina() }
  }, [fonte, id, file_url, cantiere_id, allegato_v1_id, file_path, thumbnail_url, originale])

  const attesa = esito?.fonte !== fonte
  const immagine = attesa ? <span role="status">Caricamento…</span>
    : !esito.url ? <span role="alert">{originale && !file_url
      ? 'Originale disponibile sul PC con la cartella collegata. Controlla la destinazione in Impostazioni → Backup foto.'
      : 'Foto privata non disponibile.'}</span>
    // eslint-disable-next-line @next/next/no-img-element
    : <img src={esito.url} style={style} onClick={onClick} alt={alt} decoding="async" />

  if (!originale) return immagine
  return <section role="dialog" aria-label="Originale della foto" aria-modal="true"
    style={{ display: 'grid', maxWidth: '94vw', maxHeight: '96dvh', overflow: 'auto', justifyItems: 'center', gap: 12, color: 'white', textAlign: 'center' }}
    onKeyDown={e => { if (e.key === 'Escape') e.currentTarget.click() }}>
    {immagine}
    {!attesa && esito.url && <small>Originale verificato sul PC · {esito.byte.toLocaleString('it-IT')} byte</small>}
    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}>
      {!attesa && (esito.url
        ? <a href={esito.url} download={`ARTECNA-${foto.data_foto?.match(/^\d{4}-\d{2}-\d{2}$/)?.[0] || 'foto'}-${id}.${esito.formato}`}
          onClick={e => e.stopPropagation()}
          style={{ padding: '10px 16px', background: '#fa801d', borderRadius: 10, color: '#102538', fontWeight: 700 }}>
          Scarica originale
        </a>
        : <button type="button" onClick={e => { e.stopPropagation(); riprova(n => n + 1) }}>Riprova</button>)}
      <button type="button" autoFocus style={{ borderRadius: 10, padding: '10px 16px', color: '#102538', background: 'white' }}>Chiudi</button>
    </div>
    <small>Chiudi per tornare all’anteprima. Puoi eliminare la copia dai Download del dispositivo.</small>
  </section>
}
