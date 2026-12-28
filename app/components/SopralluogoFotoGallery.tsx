'use client'

import { IconaApp } from '../design/IconaApp'
import '../field-workspace/field.css'

import { useState, type Dispatch, type SetStateAction } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { FotoCantiere } from '../types'

type FotoSopralluogo = {
  id?: string
  sopralluogo_id?: string
  nota?: string
  immagine_base64: string
  tag?: string
  includi_preventivo?: boolean
  created_at?: string
}

type Props = {
  selezioneFonti?: boolean
  sopralluogoAperto: { id?: string } | null
  fotoSopralluoghi: FotoSopralluogo[]
  setFotoSopralluoghi: Dispatch<SetStateAction<FotoSopralluogo[]>>
  setFotoFullscreen: (foto: FotoCantiere | null) => void
  modalitaGestione: boolean
  fotoSelezionate: string[]
  setFotoSelezionate: Dispatch<SetStateAction<string[]>>
  caricaFotoSopralluoghi: () => void | Promise<void>
  supabase: SupabaseClient
}

const TAG_QUADERNO = 'smart-note'
const TAG_TECNICI = [
  { valore: 'tecnico:bagno', etichetta: <><IconaApp nome="Bath" /> Bagno</> },
  { valore: 'tecnico:cucina', etichetta: <><IconaApp nome="CookingPot" /> Cucina</> },
  { valore: 'tecnico:impianto-elettrico', etichetta: <><IconaApp nome="Zap" /> Impianto elettrico</> },
  { valore: 'tecnico:impianto-idrico', etichetta: <><IconaApp nome="Droplets" /> Impianto idrico</> },
  { valore: 'tecnico:umidita', etichetta: <><IconaApp nome="Droplet" /> Umidità</> },
  { valore: 'tecnico:muratura', etichetta: <><IconaApp nome="BrickWall" /> Muratura</> },
  { valore: 'tecnico:finiture', etichetta: <><IconaApp nome="PaintRoller" /> Finiture</> },
  { valore: 'tecnico:struttura', etichetta: <><IconaApp nome="Building2" /> Struttura</> },
] as const

function leggiTag(tag: string | undefined) {
  return (tag || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

function aggiornaTag(tag: string | undefined, valore: string, attivo: boolean) {
  const tagAggiornati = new Set(leggiTag(tag))
  if (attivo) tagAggiornati.add(valore)
  else tagAggiornati.delete(valore)
  return Array.from(tagAggiornati).join(',')
}

function aggiornaTagQuaderno(tag: string | undefined, collegata: boolean) {
  return aggiornaTag(tag, TAG_QUADERNO, collegata)
}

export default function SopralluogoFotoGallery({
  selezioneFonti = false,
  sopralluogoAperto,
  fotoSopralluoghi,
  setFotoSopralluoghi,
  setFotoFullscreen,
  modalitaGestione,
  fotoSelezionate,
  setFotoSelezionate,
  caricaFotoSopralluoghi,
  supabase,
}: Props) {
  const [filtriTag, setFiltriTag] = useState<string[]>([])
  const fotoDelSopralluogo = fotoSopralluoghi.filter(
    (foto) => foto.sopralluogo_id === sopralluogoAperto?.id
  )
  const fotoFiltrate =
    filtriTag.length === 0
      ? fotoDelSopralluogo
      : fotoDelSopralluogo.filter((foto) => {
          const tagFoto = leggiTag(foto.tag)
          return filtriTag.some((filtro) => tagFoto.includes(filtro))
        })

  const aggiornaFoto = async (
    foto: FotoSopralluogo,
    modifica: Partial<FotoSopralluogo>
  ) => {
    if (selezioneFonti || !foto.id) return

    setFotoSopralluoghi((correnti) =>
      correnti.map((item) => (item.id === foto.id ? { ...item, ...modifica } : item))
    )

    const { error } = await supabase
      .from('foto_sopralluogo')
      .update(modifica)
      .eq('id', foto.id)

    if (error) {
      await caricaFotoSopralluoghi()
      alert('Errore aggiornamento foto: ' + error.message)
    }
  }

  const eliminaSelezionate = async () => {
    if (fotoSelezionate.length === 0) return
    if (!confirm(`Eliminare ${fotoSelezionate.length} foto?`)) return

    const { error } = await supabase
      .from('foto_sopralluogo')
      .delete()
      .in('id', fotoSelezionate)

    if (error) {
      alert('Errore eliminazione foto: ' + error.message)
      return
    }

    setFotoSelezionate([])
    await caricaFotoSopralluoghi()
  }

  if (fotoDelSopralluogo.length === 0) {
    return (
      <div style={{ padding: '24px 0', color: 'var(--ao-muted)', textAlign: 'center' }}>
        Nessuna foto nel fascicolo.
      </div>
    )
  }

  return (
    <div className="field-owner field-gallery">
      <div
        aria-label="Filtra foto per tag"
        style={{
          display: 'flex',
          gap: 8,
          marginBottom: 14,
          paddingBottom: 4,
          overflowX: 'auto',
        }}
      >
        {TAG_TECNICI.map((tag) => {
          const attivo = filtriTag.includes(tag.valore)
          return (
            <button data-guida="so-filtra-tag"
              key={tag.valore}
              type="button"
              aria-pressed={attivo}
              onClick={() =>
                setFiltriTag((correnti) =>
                  attivo
                    ? correnti.filter((valore) => valore !== tag.valore)
                    : [...correnti, tag.valore]
                )
              }
              style={{
                minHeight: 44,
                padding: '9px 13px',
                flex: '0 0 auto',
                border: attivo ? '2px solid var(--ao-action)' : '1px solid var(--ao-border)',
                borderRadius: 999,
                background: attivo ? 'var(--ao-soft)' : 'var(--ao-surface)',
                color: attivo ? 'var(--ao-action)' : 'var(--ao-text)',
                fontWeight: attivo ? 800 : 600,
                cursor: 'pointer',
              }}
            >
              {tag.etichetta}
            </button>
          )
        })}
      </div>

      {!selezioneFonti && modalitaGestione && fotoSelezionate.length > 0 && (
        <button data-guida="so-elimina-foto"
          type="button"
          onClick={() => void eliminaSelezionate()}
          style={{
            marginBottom: 12,
            padding: '10px 14px',
            border: 0,
            borderRadius: 9,
            background: 'var(--ao-negative-bg)',
            color: 'var(--ao-negative)',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Elimina selezionate ({fotoSelezionate.length})
        </button>
      )}

      {fotoFiltrate.length === 0 ? (
        <div style={{ padding: '24px 0', color: 'var(--ao-muted)', textAlign: 'center' }}>
          Nessuna foto corrisponde ai tag selezionati.
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
            gap: 12,
          }}
        >
        {fotoFiltrate.map((foto, indice) => {
          const tagFoto = leggiTag(foto.tag)
          const tagTecniciAttivi = TAG_TECNICI.filter((tag) =>
            tagFoto.includes(tag.valore)
          )
          const collegataAlQuaderno = tagFoto.includes(TAG_QUADERNO)
          const selezionata = Boolean(foto.id && fotoSelezionate.includes(foto.id))

          return (
            <article
              key={foto.id || indice}
              style={{
                position: 'relative',
                overflow: 'hidden',
                border: selezionata ? '2px solid var(--ao-action)' : '1px solid var(--ao-divider)',
                borderRadius: 'var(--ao-radius)',
                background: 'var(--ao-surface)',
              }}
            >
              {modalitaGestione && foto.id && (
                <label data-guida="so-seleziona-foto"
                  style={{
                    position: 'absolute',
                    top: 8,
                    left: 8,
                    zIndex: 2,
                    display: 'grid',
                    placeItems: 'center',
                    width: 40,
                    height: 40,
                    borderRadius: '50%',
                    background: 'rgba(255,255,255,0.92)',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={selezionata}
                    aria-label={`Seleziona foto ${indice + 1}`}
                    onChange={(event) =>
                      setFotoSelezionate((correnti) =>
                        event.target.checked
                          ? [...correnti, foto.id!]
                          : correnti.filter((id) => id !== foto.id)
                      )
                    }
                    style={{ width: 22, height: 22 }}
                  />
                </label>
              )}

              <div style={{ position: 'relative' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img data-guida="so-anteprima-foto"
                  role="button" tabIndex={0} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.currentTarget.click();}}} src={foto.immagine_base64}
                  alt={foto.nota || `Foto sopralluogo ${indice + 1}`}
                  onClick={() =>
                    setFotoFullscreen({
                      id: foto.id,
                      cantiere: '',
                      nota: foto.nota || '',
                      immagine_base64: foto.immagine_base64,
                      created_at: foto.created_at,
                    })
                  }
                  style={{ width: '100%', height: 180, display: 'block', objectFit: 'cover', cursor: 'pointer' }}
                />

                {tagTecniciAttivi.length > 0 && (
                  <div
                    style={{
                      position: 'absolute',
                      right: 8,
                      bottom: 8,
                      left: 8,
                      display: 'flex',
                      gap: 5,
                      flexWrap: 'wrap',
                    }}
                  >
                    {tagTecniciAttivi.map((tag) => (
                      <span
                        key={tag.valore}
                        style={{
                          padding: '5px 8px',
                          borderRadius: 999,
                          background: 'rgba(15,23,42,0.84)',
                          color: '#fff',
                          fontSize: 11,
                          fontWeight: 800,
                        }}
                      >
                        {tag.etichetta}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gap: 8, padding: 10 }}>
                {foto.nota && (
                  <div style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>{foto.nota}</div>
                )}

                {!selezioneFonti && <>
                <details>
                  <summary data-guida="so-tag"
                    style={{
                      minHeight: 44,
                      display: 'flex',
                      alignItems: 'center',
                      color: 'var(--ao-text)',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    Tag tecnici ({tagTecniciAttivi.length})
                  </summary>
                  <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', paddingTop: 8 }}>
                    {TAG_TECNICI.map((tag) => {
                      const attivo = tagFoto.includes(tag.valore)
                      return (
                        <button data-guida="so-tag-tecnico"
                          key={tag.valore}
                          type="button"
                          aria-pressed={attivo}
                          onClick={() =>
                            void aggiornaFoto(foto, {
                              tag: aggiornaTag(foto.tag, tag.valore, !attivo),
                            })
                          }
                          style={{
                            minHeight: 44,
                            padding: '9px 11px',
                            border: attivo ? '2px solid var(--ao-action)' : '1px solid var(--ao-border)',
                            borderRadius: 999,
                            background: attivo ? 'var(--ao-soft)' : 'var(--ao-surface)',
                            color: attivo ? 'var(--ao-action)' : 'var(--ao-text)',
                            fontWeight: attivo ? 800 : 600,
                            cursor: 'pointer',
                          }}
                        >
                          {tag.etichetta}
                        </button>
                      )
                    })}
                  </div>
                </details>

                <label data-guida="so-foto-quaderno" style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={collegataAlQuaderno}
                    onChange={(event) =>
                      void aggiornaFoto(foto, {
                        tag: aggiornaTagQuaderno(foto.tag, event.target.checked),
                      })
                    }
                  />
                  Collega al Quaderno
                </label>

                <label data-guida="so-foto-preventivo" style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(foto.includi_preventivo)}
                    onChange={(event) =>
                      void aggiornaFoto(foto, { includi_preventivo: event.target.checked })
                    }
                  />
                  Usa nel preventivo
                </label>
                </>}
              </div>
            </article>
          )
        })}
        </div>
      )}
    </div>
  )
}
