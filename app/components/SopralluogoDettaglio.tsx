'use client'

import PulsanteGuida from '../guida/PulsanteGuida'
import { IconaApp } from '../design/IconaApp'
import '../field-workspace/field.css'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import SopralluogoDettaglioHeader from './SopralluogoDettaglioHeader'
import SopralluogoFirmaCliente from './SopralluogoFirmaCliente'
import SopralluogoAppunti from './SopralluogoAppunti'
import QuadernoCollegatoFocus from './QuadernoCollegatoFocus'
import SopralluogoFotoGallery from './SopralluogoFotoGallery'
import SopralluogoAzioniPreventivo from './SopralluogoAzioniPreventivo'
import DocumentIntelligencePanel from './DocumentIntelligencePanel'
import AnalisiDocumentoFocus from './AnalisiDocumentoFocus'
import ProgressoOperazione, { progressoPrezziDocumento, type StatoProgressoOperazione, type ProgressoGenerazioneDocumento } from './ProgressoOperazione'


type Props = {
  focusDaNotifica?: boolean
  [key: string]: any
}

type SezioneFascicolo =
  | 'informazioni'
  | 'quaderno'
  | 'documenti'
  | 'galleria'
  | 'ai'
  | 'azioni'

const sezioni: Array<{ id: SezioneFascicolo; etichetta: string; guida: string }> = [
  { id: 'informazioni', guida:'so-informazioni', etichetta: 'Informazioni' },
  { id: 'quaderno', guida:'so-quaderno', etichetta: 'Quaderno' },
  { id: 'documenti', guida:'so-documenti', etichetta: 'Documenti' },
  { id: 'galleria', guida:'so-galleria', etichetta: 'Galleria' },
  { id: 'ai', guida:'so-ai', etichetta: 'AI' },
  { id: 'azioni', guida:'so-tab-azioni', etichetta: 'Azioni' },
]
export default function SopralluogoDettaglio(props: Props) {
  const { sopralluogoAperto, buttonPrimary, buttonSecondary, supabase } = props
  const diretto = !!sopralluogoAperto?.id && !!props.apriQuadernoDirettamente && !props.focusDaNotifica
  const [sezioneAttiva, setSezioneAttiva] = useState<SezioneFascicolo>(diretto ? 'quaderno' : 'informazioni')
  const [analisiDocumentoAperta, setAnalisiDocumentoAperta] = useState(false)
  const [quadernoAperto, setQuadernoAperto] = useState(diretto)
  const primaDiUscireRef = useRef<(() => Promise<boolean>) | null>(null)
  const modifiche3D = useRef(false)
  const dopoSalvataggioQuaderno = async (azione: () => void) => {
    if (modifiche3D.current && !window.confirm('Il modello 3D in pausa ha modifiche non salvate. Per salvarle, annulla e premi Riprendi 3D. Vuoi uscire senza salvarle?')) return false
    if (primaDiUscireRef.current && !await primaDiUscireRef.current()) {
      alert('Quaderno non salvato: completa il salvataggio prima di continuare.')
      return false
    }
    modifiche3D.current = false
    azione()
    return true
  }
  const aperturaAnalisiRef = useRef<HTMLButtonElement | null>(null)
  const generazioneDocumentoRef = useRef(false)
  const [generazioneDocumento, setGenerazioneDocumento] = useState(false)
  const [progressoGenerazioneDocumento, setProgressoGenerazioneDocumento] = useState<StatoProgressoOperazione | null>(null)
  const generaDocumento = async () => {
    if (generazioneDocumentoRef.current || props.documentIntelligence?.progressoAnalisiDocumento?.stato === 'in_corso' || !props.generaPreventivoDaDocumentoAnalizzato) return
    generazioneDocumentoRef.current = true
    // Commit feedback before synchronous document/price preparation starts.
    flushSync(() => {
      setGenerazioneDocumento(true)
      setProgressoGenerazioneDocumento({ stato: 'in_corso', testo: 'Preparazione preventivo...' })
    })
    let errorePrezzi = false
    try {
      const esito = await props.generaPreventivoDaDocumentoAnalizzato(sopralluogoAperto,
        (p: ProgressoGenerazioneDocumento) => {
          if (p.fase === 'errore') errorePrezzi = true
          setProgressoGenerazioneDocumento(progressoPrezziDocumento(p))
        })
      if (errorePrezzi) return
      setProgressoGenerazioneDocumento(esito === true
        ? { stato: 'completata', testo: 'Preventivo pronto' }
        : { stato: 'errore', testo: 'Generazione non completata. La bozza già disponibile è conservata.' })
    }
    catch { setProgressoGenerazioneDocumento({ stato: 'errore', testo: 'Generazione non completata. Verifica lo stato del preventivo prima di riprovare. La bozza già disponibile è conservata.' }) }
    finally { generazioneDocumentoRef.current = false; setGenerazioneDocumento(false) }
  }
useEffect(() => {
  if (!sopralluogoAperto?.id) return
  modifiche3D.current = false
  setQuadernoAperto(false)
  if (props.focusDaNotifica) {
    setSezioneAttiva('informazioni')
    return
  }
  if (props.apriQuadernoDirettamente) {
    setSezioneAttiva('quaderno')
    setQuadernoAperto(true)
    return
  }

  const salvata = localStorage.getItem(
    `artecna:sopralluogo:${sopralluogoAperto.id}:sezione`
  )

 if (
  salvata === 'informazioni' ||
  salvata === 'quaderno' ||
  salvata === 'documenti' ||
  salvata === 'galleria' ||
  salvata === 'ai' ||
  salvata === 'azioni'
)
{
    setSezioneAttiva(salvata)
    if (salvata === 'quaderno') setQuadernoAperto(true)
  } else {
    setSezioneAttiva('informazioni')
  }
}, [sopralluogoAperto?.id, props.apriQuadernoDirettamente, props.focusDaNotifica])
  const dettaglioRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (props.focusDaNotifica && !quadernoAperto && !analisiDocumentoAperta) dettaglioRef.current?.focus()
  }, [props.focusDaNotifica, quadernoAperto, analisiDocumentoAperta])
  if (!sopralluogoAperto) return null

  const fotoDelSopralluogo = props.fotoSopralluoghi.filter(
    (foto: any) => foto.sopralluogo_id === sopralluogoAperto.id
  )
  const fotoCollegate = fotoDelSopralluogo.filter((foto: any) =>
    (foto.tag || '').split(',').map((tag: string) => tag.trim()).includes('smart-note')
  )

  const stileScheda = (attiva: boolean): CSSProperties => ({
    minHeight: 44,
    flexShrink: 0,
    padding: '10px 14px',
    border: 0,
    borderBottom: attiva ? '3px solid #2563eb' : '3px solid transparent',
    background: 'transparent',
    color: attiva ? '#1d4ed8' : '#475569',
    fontWeight: attiva ? 800 : 600,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  })

  return (
    <div className="field-owner field-detail"
      ref={dettaglioRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`Fascicolo sopralluogo ${sopralluogoAperto.cliente || ''}`}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        display: analisiDocumentoAperta || quadernoAperto ? 'none' : 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
        background: 'rgba(15,23,42,0.55)',
      }}
    >
      <div data-guida-scope="so-dettaglio"
        style={{
          width: '100%',
          maxWidth: 1040,
          maxHeight: '92vh',
          overflow: 'auto',
          borderRadius: 'var(--ao-radius)',
          background: 'var(--ao-surface)',
          boxShadow: '0 24px 70px rgba(15, 23, 42, 0.28)',
        }}
      >
        <header
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 20,
            borderBottom: '1px solid #e2e8f0',
            background: 'rgba(255,255,255,0.97)',
            backdropFilter: 'blur(12px)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '16px 20px 8px',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ color: 'var(--ao-muted)', fontSize: 12, fontWeight: 700 }}>
                FASCICOLO SOPRALLUOGO
              </div>
              <h2 style={{ margin: '3px 0 0', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {sopralluogoAperto.cliente || 'Sopralluogo'}
              </h2>
              {props.tornaAlCantiere && <button data-guida="so-torna-cantiere" type="button" onClick={props.tornaAlCantiere} style={buttonSecondary}><IconaApp nome="ArrowLeft" /> Torna al cantiere</button>}
            </div>
            <PulsanteGuida area="sopralluoghi" contesto="so-dettaglio" />
            <button data-guida="so-chiudi"
              type="button"
              onClick={() => {
               props.setSopralluogoAperto(null)
              }}
              aria-label="Chiudi fascicolo"
              style={{
                ...buttonSecondary,
                width: 44,
                height: 44,
                padding: 0,
                flex: '0 0 44px',
                borderRadius: '50%',
                fontSize: 22,
              }}
            >
              <IconaApp nome="X" />
            </button>
          </div>

          <nav
            aria-label="Sezioni del fascicolo"
            style={{ display: 'flex', overflowX: 'auto', padding: '0 12px' }}
          >
            {sezioni.map((sezione) => (
              <button data-guida={sezione.guida}
                key={sezione.id}
                type="button"
                onClick={() => {
  if (sezione.id === 'quaderno') { setQuadernoAperto(true); return }
  setSezioneAttiva(sezione.id)

  if (sopralluogoAperto?.id) {
    localStorage.setItem(
      `artecna:sopralluogo:${sopralluogoAperto.id}:sezione`,
      sezione.id
    )
  }
}}
                aria-current={sezioneAttiva === sezione.id ? 'page' : undefined}
                style={stileScheda(sezioneAttiva === sezione.id)}
              >
                {sezione.etichetta}
              </button>
            ))}
          </nav>
          {progressoGenerazioneDocumento && !analisiDocumentoAperta && (
            <div aria-label="Avanzamento preventivo da documento" style={{ padding: '0 20px 8px' }}>
              <ProgressoOperazione progresso={progressoGenerazioneDocumento} />
            </div>
          )}
        </header>

        <main style={{ padding: 20 }}>
          <section
            aria-label="Informazioni sopralluogo"
            style={{ display: sezioneAttiva === 'informazioni' ? 'block' : 'none' }}
          >
              <SopralluogoDettaglioHeader
                sopralluogoAperto={sopralluogoAperto}
                setSopralluogoAperto={props.setSopralluogoAperto}
                setSopralluogoModificaId={props.setSopralluogoModificaId}
                setClienteSopralluogo={props.setClienteSopralluogo}
                setTelefonoSopralluogo={props.setTelefonoSopralluogo}
                setIndirizzoSopralluogo={props.setIndirizzoSopralluogo}
                setDataSopralluogo={props.setDataSopralluogo}
                setOraSopralluogo={props.setOraSopralluogo}
                setTipoLavoroSopralluogo={props.setTipoLavoroSopralluogo}
                setNoteSopralluogo={props.setNoteSopralluogo}
                setPromemoriaSopralluogo={props.setPromemoriaSopralluogo}
                setGeolocalizzazioneSopralluogo={props.setGeolocalizzazioneSopralluogo}
                coloreStatoSopralluogo={props.coloreStatoSopralluogo}
                buttonPrimary={buttonPrimary}
                buttonSecondary={buttonSecondary}
                integrato
              />
              <div style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid var(--ao-divider)' }}>
                <SopralluogoFirmaCliente
                  sopralluogoAperto={sopralluogoAperto}
                  firmaRef={props.firmaRef}
                  mostraFirmaCliente={props.mostraFirmaCliente}
                  setMostraFirmaCliente={props.setMostraFirmaCliente}
                  altezzaFirma={props.altezzaFirma}
                  setAltezzaFirma={props.setAltezzaFirma}
                  coloreFirma={props.coloreFirma}
                  spessoreFirma={props.spessoreFirma}
                  setFirmaCliente={props.setFirmaCliente}
                  supabase={supabase}
                  buttonPrimary={buttonPrimary}
                  buttonSecondary={buttonSecondary}
                />
              </div>
          </section>

          <section
            aria-label="Quaderno del sopralluogo"
            style={{ display: sezioneAttiva === 'quaderno' ? 'block' : 'none' }}
          >
              <button data-guida="so-quaderno" data-visual-action="primary" type="button" onClick={() => setQuadernoAperto(true)} style={buttonPrimary}>Apri Quaderno</button>
              <QuadernoCollegatoFocus aperto={quadernoAperto} contesto={sopralluogoAperto.cliente || 'Sopralluogo'}
                etichettaRitorno={props.tornaAlCantiere ? '← Torna al cantiere' : '← Torna al sopralluogo'}
                onChiudi={() => { void dopoSalvataggioQuaderno(props.tornaAlCantiere || (() => setQuadernoAperto(false))) }}>
              {props.altriQuaderni && <div style={{ marginBottom: 12 }}>
                <p>{[sopralluogoAperto.data_sopralluogo?.split('-').reverse().join('/'), sopralluogoAperto.tipo_lavoro].filter(Boolean).join(' · ')}</p>
                <button type="button" style={buttonSecondary}
                  onClick={() => { void dopoSalvataggioQuaderno(() => props.setSopralluogoAperto(null)) }}>
                  Altri sopralluoghi del cantiere
                </button>
              </div>}
              <SopralluogoAppunti
                mostraAppuntiSopralluogo={props.mostraAppuntiSopralluogo}
                setMostraAppuntiSopralluogo={props.setMostraAppuntiSopralluogo}
                sopralluogoAperto={sopralluogoAperto}
                supabase={supabase}
                buttonPrimary={buttonPrimary}
                buttonSecondary={buttonSecondary}
                integrato
                sceltaQuadernoAperta={quadernoAperto}
                cantiereQuaderno={props.cantiereQuaderno}
                onPausa3D={valore => { modifiche3D.current = valore }}
                primaDiUscireRef={primaDiUscireRef}
                fotoGalleria={props.fotoSopralluoghi}
                onApriGalleria={() => { void dopoSalvataggioQuaderno(() => { setQuadernoAperto(false); setSezioneAttiva('galleria') }) }}
onChiudiFascicolo={() =>
  void dopoSalvataggioQuaderno(() => props.setSopralluogoAperto(null))
}
              />
              </QuadernoCollegatoFocus>

          </section>
<section
  aria-label="Documenti del sopralluogo"
  style={{ display: sezioneAttiva === 'documenti' ? 'block' : 'none' }}
>
  {props.documentIntelligence ? (
    <>
      <button data-guida="so-analizza" data-visual-action="primary" type="button" ref={aperturaAnalisiRef} onClick={() => setAnalisiDocumentoAperta(true)} style={buttonPrimary}>Analizza documento</button>
      <AnalisiDocumentoFocus aperta={analisiDocumentoAperta} onChiudi={() => setAnalisiDocumentoAperta(false)}
        occupata={generazioneDocumento || props.documentIntelligence?.progressoAnalisiDocumento?.stato === 'in_corso'}
        contesto={sopralluogoAperto.cliente || 'Sopralluogo'} ritornoFocusRef={aperturaAnalisiRef}
        progresso={progressoGenerazioneDocumento && <ProgressoOperazione progresso={progressoGenerazioneDocumento} />}>
      <div data-guida-scope="so-documento">
      <DocumentIntelligencePanel
        titolo="Documenti del sopralluogo"
        {...props.documentIntelligence}
        bloccato={generazioneDocumento}
      />

      {props.documentIntelligence?.vociAnalizzate?.length > 0 && !props.documentIntelligence?.verificaRichiesta && (
        <div
          style={{
            marginTop: 16,
            padding: 16,
            border: '1px solid var(--ao-positive)',
            borderRadius: 12,
            background: 'var(--ao-positive-bg)',
          }}
        >
          <strong>Documento pronto per il preventivo</strong>

          <p style={{ marginTop: 6, color: 'var(--ao-positive)' }}>
            Voci rilevate: {props.documentIntelligence.vociAnalizzate.length}.
            Puoi usare queste informazioni per generare il preventivo.
          </p>

          <button data-guida="so-genera-documento" data-visual-action="primary"
            type="button"
            onClick={generaDocumento}
            disabled={generazioneDocumento || props.documentIntelligence?.progressoAnalisiDocumento?.stato === 'in_corso' || !props.generaPreventivoDaDocumentoAnalizzato}
            aria-busy={generazioneDocumento}
            style={buttonPrimary}
          >
            {generazioneDocumento ? 'Generazione in corso…' : <><IconaApp nome="Wallet" /> Genera preventivo da documento</>}
          </button>
        </div>
      )}
      </div>
      </AnalisiDocumentoFocus>
    </>
  ) : (
    <div style={{ padding: 16, border: '1px solid var(--ao-divider)', borderRadius: 12 }}>
      Document Intelligence non disponibile.
    </div>
  )}
</section>

          <section
            aria-label="Galleria fotografica"
            style={{ display: sezioneAttiva === 'galleria' ? 'block' : 'none' }}
          >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                  marginBottom: 16,
                }}
              >
                <div>
                  <h3 style={{ margin: 0 }}>Galleria fotografica</h3>
                  <div style={{ marginTop: 4, color: 'var(--ao-muted)', fontSize: 13 }}>
                    {fotoDelSopralluogo.length} foto, {fotoCollegate.length} collegate al Quaderno
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button data-guida="so-aggiungi-foto" data-visual-action="primary"
                    type="button"
                    onClick={() => props.setPopupFotoSopralluogo(true)}
                    style={buttonPrimary}
                  >
                    <IconaApp nome="Plus" /> Aggiungi foto
                  </button>
                  <button data-guida="so-gestisci-foto"
                    type="button"
                    onClick={() => {
                      props.setMostraGestioneFotoSopralluogo(
                        !props.mostraGestioneFotoSopralluogo
                      )
                      props.setFotoSopralluogoSelezionate([])
                    }}
                    style={buttonSecondary}
                  >
                    {props.mostraGestioneFotoSopralluogo ? 'Fine' : 'Gestisci'}
                  </button>
                </div>
              </div>

              <SopralluogoFotoGallery
                sopralluogoAperto={sopralluogoAperto}
                fotoSopralluoghi={props.fotoSopralluoghi}
                setFotoSopralluoghi={props.setFotoSopralluoghi}
                setFotoFullscreen={props.setFotoFullscreen}
                modalitaGestione={props.mostraGestioneFotoSopralluogo}
                fotoSelezionate={props.fotoSopralluogoSelezionate}
                setFotoSelezionate={props.setFotoSopralluogoSelezionate}
                caricaFotoSopralluoghi={props.caricaFotoSopralluoghi}
                supabase={supabase}
              />
          </section>

          <section
            aria-label="AI del sopralluogo"
            style={{ display: sezioneAttiva === 'ai' ? 'block' : 'none' }}
          >
              <h3 style={{ marginTop: 0 }}>AI</h3>
              <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
                <article style={{ padding: 16, border: '1px solid #ddd6fe', borderRadius: 12, background: '#faf5ff' }}>
                  <strong>AI Osservatore</strong>
                  <p style={{ marginBottom: 0, color: 'var(--ao-muted)' }}>
                    Analizza testo, checklist, disegno e le foto collegate dalla Galleria. Si usa nel Quaderno.
                  </p>
                </article>
                <article style={{ padding: 16, border: '1px solid var(--ao-divider)', borderRadius: 12, background: 'var(--ao-soft)' }}>
                  <strong>Preventivo AI</strong>
                  <p style={{ marginBottom: 0, color: 'var(--ao-muted)' }}>
                    {props.preventivoAiGenerato
                      ? 'È disponibile un preventivo AI generato per questo fascicolo.'
                      : 'La generazione del preventivo AI è disponibile nel menu Azioni.'}
                  </p>
                </article>
              </div>
          </section>

          <section
            aria-label="Azioni del sopralluogo"
            style={{ display: sezioneAttiva === 'azioni' ? 'block' : 'none' }}
          >
              <h3 style={{ marginTop: 0 }}>Azioni</h3>
              <p style={{ color: 'var(--ao-muted)' }}>
                Esporta, condividi o trasforma il fascicolo quando è pronto.
              </p>
              <SopralluogoAzioniPreventivo
                sopralluogoAperto={sopralluogoAperto}
                preventivoAiGenerato={props.preventivoAiGenerato}
                generaPreventivoAiDaSopralluogo={async (s) => {
                  if (!await dopoSalvataggioQuaderno(() => {})) return false
                  return props.generaPreventivoAiDaSopralluogo(s)
                }}
                generaPreventivoDaSopralluogo={props.generaPreventivoDaSopralluogo}
                apriPreventivoAiGeneratoInModifica={props.apriPreventivoAiGeneratoInModifica}
                convertiSopralluogoInCantiere={props.convertiSopralluogoInCantiere}
                generaPdfSopralluogo={props.generaPdfSopralluogo}
                buttonPrimary={buttonPrimary}
              />
          </section>
        </main>
      </div>
    </div>
  )
}
