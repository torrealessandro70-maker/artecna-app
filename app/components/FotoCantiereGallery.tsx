'use client'

import { IconaApp } from '../design/IconaApp'
import type { CSSProperties, Dispatch, SetStateAction } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { FotoCantiere } from '../types'
import { AnteprimaInVista, FotoStorica } from './FotoCantiereDifferita'
import { eliminaPrivata } from '../engines/photo-storage/privato'
import FotoArchivioPrivato from './FotoArchivioPrivato'
import FotoPrivataDesktopV1 from './FotoPrivataDesktopV1'

type Props = {
  selezioneFonti?: boolean
  contestuale?: boolean
  fotoCantiere: FotoCantiere[]
  setFotoCantiere: Dispatch<SetStateAction<FotoCantiere[]>>

  cantiereScheda: string
  cantiereId?: string
  filtroFotoCantiere: string

  fotoCantiereSelezionate: string[]
  setFotoCantiereSelezionate: Dispatch<SetStateAction<string[]>>

  setFotoFullscreen: (foto: FotoCantiere | null) => void

  supabase: SupabaseClient
  fotoStorageBucket: string
  caricaFotoCantiere: () => void | Promise<void>
  eliminaFotoCantiere: (id?: string) => void | Promise<void>

  buttonSecondary: CSSProperties
}

export default function FotoCantiereGallery({
  selezioneFonti = false,
  contestuale = false,
  fotoCantiere,
  setFotoCantiere,
  cantiereScheda,
  cantiereId,
  filtroFotoCantiere,
  fotoCantiereSelezionate,
  setFotoCantiereSelezionate,
  setFotoFullscreen,
  supabase,
  fotoStorageBucket,
  caricaFotoCantiere,
  eliminaFotoCantiere,
  buttonSecondary,
}: Props) {
  const eliminaFotoSelezionate = async () => {
    if (selezioneFonti) return
    const fotoDaEliminare = fotoCantiere.filter(
      (foto) => foto.id && fotoCantiereSelezionate.includes(foto.id)
    )
    const totale = fotoDaEliminare.length

    if (fotoCantiereSelezionate.some(id => !fotoDaEliminare.some(f => f.id === id)) || fotoDaEliminare.some(f => f.allegato_v1_id !== null)) {
      alert('La selezione contiene foto gestite dal protocollo Allegati o non verificate. Nessuna foto eliminata.')
      return
    }

    if (totale === 0) {
      setFotoCantiereSelezionate([])
      return
    }

    const conferma = confirm(`Rimuovere ${totale} foto dalla galleria? Gli originali già copiati sul disco restano nella cartella. Per eliminare solo i download usa la cartella Download.`)

    if (!conferma) return

    const errori: string[] = []

    for (const foto of fotoDaEliminare) {
      if ((foto.thumbnail_url ?? foto.file_url)?.includes('/storage/v1/object/authenticated/')) {
        try {
          await eliminaPrivata(supabase, foto)
        } catch {
          errori.push('Foto privata non rimossa completamente')
        }
        continue
      }
      const filePath = (foto as FotoCantiere & { file_path?: string }).file_path

      if (filePath) {
        try {
          const { error } = await supabase.storage
            .from(fotoStorageBucket)
            .remove([filePath])

          if (error) {
            errori.push(`Storage ${foto.id}: ${error.message}`)
          }
        } catch (error) {
          const messaggio = error instanceof Error ? error.message : 'errore di rete'
          errori.push(`Storage ${foto.id}: ${messaggio}`)
        }
      }

      const { error } = await supabase
        .from('foto_cantiere')
        .delete()
        .eq('id', foto.id)

      if (error) {
        errori.push(`Database ${foto.id}: ${error.message}`)
      }
    }

    setFotoCantiereSelezionate([])
    await caricaFotoCantiere()

    if (errori.length > 0) {
      alert(
        `Eliminazione completata con ${errori.length} errori. ` +
          'Controlla alcune foto rimaste in galleria.'
      )
    }
  }

  const numeroFotoSelezionate = fotoCantiereSelezionate.length

  return (
    <>
      {!selezioneFonti && numeroFotoSelezionate > 0 && (
        <div
          style={{
            marginTop: 15,
            marginBottom: 10,
            padding: 10,
            border: '1px solid var(--ao-border)',
            borderRadius: 8,
            background: 'var(--ao-soft)',
            display: 'flex',
            gap: 10,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <strong><IconaApp nome="SquareCheck" descrizione="Completato" /> {numeroFotoSelezionate} foto selezionate</strong>

          <button
            onClick={eliminaFotoSelezionate}
            disabled={fotoCantiereSelezionate.some(id => fotoCantiere.find(f => f.id === id)?.allegato_v1_id !== null)}
            title="Le foto Rapportino V1 sono gestite dal protocollo Allegati; le selezioni miste non possono essere eliminate."
            style={{
              ...buttonSecondary,
              backgroundColor: 'var(--ao-negative-bg)',
              color: 'var(--ao-negative)',
            }}
          >
            <IconaApp nome="Trash2" /> Elimina selezionate
          </button>
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: contestuale
            ? 'repeat(auto-fill, minmax(min(100%, 200px), 1fr))'
            : 'repeat(auto-fill, minmax(180px, 1fr))',
          gap: 12,
          marginTop: 15,
        }}
      >
        {fotoCantiere
        .filter((f) => {
          if (cantiereId && f.cantiere_id ? f.cantiere_id !== cantiereId : f.cantiere !== cantiereScheda) return false

          const categoriaSalvata = String(f.categoria || 'prima')
            .trim()
            .toLowerCase()

          const filtroAttivo = String(filtroFotoCantiere || 'tutte')
            .trim()
            .toLowerCase()

          if (filtroAttivo === 'tutte') return true

          return categoriaSalvata === filtroAttivo
        })
        .map((foto, i) => {
          const file = foto as FotoCantiere & { file_url?: string; url?: string; thumbnail_url?: string }
          const originale = file.file_url || file.url || foto.immagine_base64
          const srcFoto = file.thumbnail_url || originale
          const storica = (foto as FotoCantiere & { anteprima_storica?: string }).anteprima_storica
          // Il riferimento privato è limitato alla visualizzazione. Le azioni usano la riga originale.
          const vista = storica ? { ...foto, file_url: null, file_path: null, immagine_base64: '', thumbnail_url: storica } : foto

          return (
          <div
            key={foto.id || i}
            style={{
              border: '1px solid var(--ao-border)',
              borderRadius: 'var(--ao-radius)',
              overflow: 'hidden',
              background: 'var(--ao-surface)',
              ...(contestuale ? { minWidth: 0 } : {}),
            }}
          >
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: 8,
                background:
                  foto.id && fotoCantiereSelezionate.includes(foto.id)
                    ? 'var(--ao-soft)'
                    : 'var(--ao-soft)',
                fontSize: 13,
                fontWeight: 600,
                borderBottom: '1px solid var(--ao-divider)',
              }}
            >
              <input
                type="checkbox"
                checked={
                  !!foto.id && fotoCantiereSelezionate.includes(foto.id)
                }
                onChange={(e) => {
                  if (!foto.id) return

                  setFotoCantiereSelezionate((prev) =>
                    e.target.checked
                      ? [...prev, foto.id!]
                      : prev.filter((id) => id !== foto.id)
                  )
                }}
              />
              Seleziona
            </label>

            <AnteprimaInVista>
              {foto.allegato_v1_id != null ? (
                <FotoPrivataDesktopV1 allegato={foto.allegato_v1_id} rapportino={(foto as FotoCantiere & { rapportino_id?: string }).rapportino_id} foto={foto.id}
                  onClick={() => setFotoFullscreen(foto)} style={{ width: '100%', height: 180, objectFit: 'contain', cursor: 'pointer' }} />
              ) : (vista.thumbnail_url ?? vista.file_url)?.includes('/storage/v1/object/authenticated/') ? (
                <FotoArchivioPrivato foto={vista} onClick={() => setFotoFullscreen(vista)}
                  style={{ width: '100%', height: 180, objectFit: 'contain', cursor: 'pointer' }} />
              ) : srcFoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={srcFoto}
                  loading="lazy"
                  decoding="async"
                  alt="Foto cantiere"
                  onError={e => {
                    if (originale && originale !== srcFoto && e.currentTarget.getAttribute('src') === srcFoto) {
                      e.currentTarget.src = originale
                    }
                  }}
                  onClick={() => setFotoFullscreen(foto)}
                  style={{ width: '100%', height: 180, objectFit: 'contain', background: '#f8fafc', cursor: 'pointer' }}
                />
              ) : !selezioneFonti && foto.id && foto.allegato_v1_id === null ? (
                <FotoStorica client={supabase} id={foto.id} apri={src => setFotoFullscreen({ ...foto, immagine_base64: src })} />
              ) : null}
            </AnteprimaInVista>
            {foto.allegato_v1_id === null && vista.thumbnail_url?.includes('/storage/v1/object/authenticated/') && (
              <div style={{ padding: '8px 10px 0' }}>
                <button type="button" style={buttonSecondary} onClick={() => setFotoFullscreen(vista)}>Apri originale</button>
                <small style={{display: 'block', marginTop: 4}}>{storica ? 'Anteprima privata · Apri dal disco' : 'Originale su disco'}</small>
              </div>
            )}

            <div style={{ padding: 10, ...(contestuale ? { overflowWrap: 'anywhere' as const } : {}) }}>
              <div style={{ fontSize: 12, color: 'var(--ao-muted)' }}>
                {foto.data_foto || '-'}
              </div>

              <div style={{ marginTop: 6 }}>
                {foto.nota || 'Nessuna nota'}
              </div>

              {!selezioneFonti && <>
              <div style={{ marginTop: 8 }}>
                <label
                  style={{
                    display: 'block',
                    fontSize: 12,
                    fontWeight: 600,
                    marginBottom: 4,
                  }}
                >
                  Categoria foto
                </label>

                <select
                  disabled={foto.allegato_v1_id !== null}
                  value={foto.categoria || 'prima'}
                  onChange={async (e) => {
                    if (foto.allegato_v1_id !== null) {
                      alert('Foto Rapportino V1: categoria strutturale non modificabile.')
                      return
                    }
                    const nuovaCategoria = e.target.value

                    if (!foto.id) {
                      alert('ID foto mancante')
                      return
                    }

                    setFotoCantiere((prev) =>
                      prev.map((f) =>
                        f.id === foto.id
                          ? {
                              ...f,
                              categoria: nuovaCategoria,
                            }
                          : f
                      )
                    )

                    const { error } = await supabase
                      .from('foto_cantiere')
                      .update({
                        categoria: nuovaCategoria,
                      })
                      .eq('id', foto.id)

                    if (error) {
                      setFotoCantiere((prev) =>
                        prev.map((f) =>
                          f.id === foto.id ? { ...f, categoria: foto.categoria } : f
                        )
                      )
                      alert(
                        'Errore aggiornamento categoria foto: ' +
                          error.message
                      )

                      await caricaFotoCantiere()
                    }
                  }}
                  style={{
                    width: '100%',
                    padding: 8,
                    ...(contestuale ? { minHeight: 44, boxSizing: 'border-box' as const } : {}),
                    borderRadius: 8,
                    border: '1px solid var(--ao-border)',
                    marginTop: 4,
                  }}
                >
                  <option value="prima">Prima</option>
                  <option value="durante">Durante</option>
                  <option value="dopo">Dopo</option>
                  <option value="problema">Problema</option>
                  <option value="rapportino">Rapportino</option>
                  <option value="sal">SAL</option>
                  <option value="extra">Extra</option>
                </select>
              </div>

              <button
                disabled={foto.allegato_v1_id !== null}
                onClick={() => eliminaFotoCantiere(foto.id)}
                style={{
                  ...buttonSecondary,
                  backgroundColor: 'var(--ao-negative-bg)',
                  color: 'var(--ao-negative)',
                  marginTop: 10,
                  width: '100%',
                  ...(contestuale ? { minHeight: 44 } : {}),
                }}
              >
                {foto.allegato_v1_id != null ? 'Gestita dal protocollo Allegati' : <><IconaApp nome="Trash2" /> Elimina</>}
              </button>
              </>}
              {foto.allegato_v1_id != null && <p>Foto Rapportino V1 — categoria non modificabile.</p>}
            </div>
          </div>
          )
        })}
      </div>
    </>
  )
}
