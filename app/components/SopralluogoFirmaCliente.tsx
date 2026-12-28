'use client'

import { IconaApp } from '../design/IconaApp'
import type { CSSProperties, RefObject } from 'react'
import SignatureCanvas from 'react-signature-canvas'

type Props = {
  sopralluogoAperto: any
  firmaRef: RefObject<any>
  mostraFirmaCliente: boolean
  setMostraFirmaCliente: (v: boolean) => void
  altezzaFirma: number
  setAltezzaFirma: (v: (h: number) => number) => void
  coloreFirma: string
  spessoreFirma: number
  setFirmaCliente: (v: string) => void
  supabase: any
  buttonPrimary: CSSProperties
  buttonSecondary: CSSProperties
}

export default function SopralluogoFirmaCliente({
  sopralluogoAperto,
  firmaRef,
  mostraFirmaCliente,
  setMostraFirmaCliente,
  altezzaFirma,
  setAltezzaFirma,
  coloreFirma,
  spessoreFirma,
  setFirmaCliente,
  supabase,
  buttonPrimary,
  buttonSecondary,
}: Props) {
  return (
    <div style={{ marginTop: 20 }}>
      <button data-guida="so-firma" data-visual-action="primary"
        type="button"
        onClick={() => setMostraFirmaCliente(!mostraFirmaCliente)}
        style={{
          ...buttonPrimary,
          backgroundColor: 'var(--ao-emphasis)',
        }}
      >
        {mostraFirmaCliente ? 'Nascondi firma cliente' : <><IconaApp nome="Signature" /> Firma cliente</>}
      </button>

      {mostraFirmaCliente && (
        <div
          style={{
            marginTop: 12,
            padding: 14,
            border: '1px solid var(--ao-border)',
            borderRadius: 12,
            background: 'var(--ao-soft)',
          }}
        >
          <h4 style={{ marginTop: 0 }}>Firma cliente</h4>

          <div data-guida="so-firma-spazio"
            style={{
              resize: 'both',
              overflow: 'hidden',
              minWidth: 320,
              minHeight: 220,
              width: 700,
              height: altezzaFirma,
              border: '1px solid var(--ao-border)',
              borderRadius: 8,
              background: 'var(--ao-surface)',
            }}
          >
            <SignatureCanvas
              ref={firmaRef}
              penColor={coloreFirma}
              minWidth={spessoreFirma}
              maxWidth={spessoreFirma}
              canvasProps={{
                width: 700,
                height: altezzaFirma,
                style: {
                  width: '100%',
                  height: '100%',
                  background: '#fff',
                  touchAction: 'none',
                },
              }}
            />
          </div>

          <div
            style={{
              display: 'flex',
              gap: 10,
              flexWrap: 'wrap',
              marginTop: 10,
              alignItems: 'center',
            }}
          >
            <button data-guida="so-firma-salva" data-visual-action="primary"
              type="button"
              onClick={async () => {
                const firma =
                  firmaRef.current?.getCanvas().toDataURL('image/png') || ''

                setFirmaCliente(firma)

                if (sopralluogoAperto?.id) {
                  const { error } = await supabase
                    .from('sopralluoghi')
                    .update({ firma_cliente: firma })
                    .eq('id', sopralluogoAperto.id)

                  if (error) {
                    alert('Errore salvataggio firma: ' + error.message)
                    return
                  }
                }

                alert('Firma salvata')
              }}
              style={buttonPrimary}
            >
              <IconaApp nome="Save" /> Salva firma
            </button>

            <button data-guida="so-firma-annulla"
              type="button"
              onClick={() => {
                const data = firmaRef.current?.toData()

                if (data && data.length > 0) {
                  data.pop()
                  firmaRef.current?.fromData(data)
                }
              }}
              style={buttonSecondary}
            >
              <IconaApp nome="Undo2" /> Annulla ultimo tratto
            </button>

            <button data-guida="so-firma-cancella"
              type="button"
              onClick={() => {
                firmaRef.current?.clear()
                setFirmaCliente('')
              }}
              style={buttonSecondary}
            >
              <IconaApp nome="Trash2" /> Cancella firma
            </button>

            <button data-guida="so-firma-riduci"
              type="button"
              onClick={() => setAltezzaFirma((h) => Math.max(180, h - 40))}
              style={buttonSecondary}
            >
              <IconaApp nome="Minus" /> Riduci firma
            </button>

            <button data-guida="so-firma-allarga"
              type="button"
              onClick={() => setAltezzaFirma((h) => h + 40)}
              style={buttonSecondary}
            >
              <IconaApp nome="Plus" /> Allarga firma
            </button>
          </div>
        </div>
      )}
    </div>
  )
}