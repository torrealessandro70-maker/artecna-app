'use client'

import { IconaApp } from '../design/IconaApp'
import { useState, type CSSProperties } from 'react'
import './fascicolo.css'
import type { FotoCantiere, Rapportino, Timbratura } from '../types'
import RapportiniCantierePanel from './RapportiniCantierePanel'
import DettaglioManodoperaPanel from './DettaglioManodoperaPanel'
import EconomiaGraficiPanel from './EconomiaGraficiPanel'
import EconomiaSelezioneCantierePanel from './EconomiaSelezioneCantierePanel'
import DashboardEconomiaPanel from './DashboardEconomiaPanel'
import PreventiviEconomiaPanel from './PreventiviEconomiaPanel'
import SalDettagliatoPanel from './SalDettagliatoPanel'
import FiltroPeriodoEconomia from './FiltroPeriodoEconomia'
import { AccontiFascicolo } from './AccontiEconomiaPanel'
import RiepilogoCostiEconomiaPanel from './RiepilogoCostiEconomiaPanel'
import UploadPreventivoBox from './UploadPreventivoBox'
import CantieriAnalisiDocumentoPanel from './CantieriAnalisiDocumentoPanel'
import FotoCantiereFascicoloPanel from './FotoCantiereFascicoloPanel'
import FascicoloCantiereContainer, {
  type FascicoloCantiereTab,
} from './FascicoloCantiereContainer'

type Props = any

export default function CantieriEconomiaPanel(props: Props) {
  const p = props
  const [analisiAperta, setAnalisiAperta] = useState(false)
  const [schedaAttiva, setSchedaAttiva] =
    useState<FascicoloCantiereTab>('panoramica')
  const margine = p.margineGestionale ?? null
  const stato =
    p.utileGestionale == null || margine === null
      ? { titolo: 'Utile gestionale non disponibile', dettaglio: p.contrattoAggiornato?.messaggio || 'Dati economici non verificabili.',
          colore: '#475569', sfondo: '#f8fafc', bordo: '#cbd5e1' }
      : p.utileGestionale < 0
      ? {
          titolo: 'Cantiere in perdita',
          dettaglio: 'I costi registrati superano il contratto aggiornato.',
          colore: '#b91c1c',
          sfondo: '#fef2f2',
          bordo: '#fecaca',
        }
      : margine < 10
        ? {
            titolo: 'Margine basso',
            dettaglio: 'Il cantiere è in utile, ma il margine richiede attenzione.',
            colore: '#92400e',
            sfondo: '#fffbeb',
            bordo: '#fde68a',
          }
        : {
            titolo: 'Cantiere in utile',
            dettaglio: 'Costi e margine sono sotto controllo.',
            colore: '#166534',
            sfondo: '#f0fdf4',
            bordo: '#bbf7d0',
          }

  const inPanoramica = schedaAttiva === 'panoramica'
  const selezionato = p.cantiereSelezionatoDaId
  const contestoValido = !!selezionato?.id && selezionato.nome === p.cantiereScheda
    && p.cantiereSelezionatoUnico?.id === selezionato.id
  const presenze = ((p.timbrature ?? []) as Timbratura[]).filter(t =>
    contestoValido && (t.cantiere_id ? t.cantiere_id === selezionato.id : t.cantiere === selezionato.nome)
  ).map(t => t.cantiere === selezionato.nome ? t : { ...t, cantiere: selezionato.nome })

  const stileKpi = (enfasi = false): CSSProperties => ({
    padding: 14,
    border: enfasi ? `2px solid ${stato.bordo}` : '1px solid #e2e8f0',
    borderRadius: 12,
    background: enfasi ? stato.sfondo : '#fff',
    minWidth: 0,
  })
  const cantiereCorrente = p.cantieri?.find(
    (cantiere: any) => cantiere.nome === p.cantiereScheda
  )
  const clienteCantiere =
    cantiereCorrente?.cliente ||
    cantiereCorrente?.cliente_ai ||
    cantiereCorrente?.committente ||
    ''
  const statoLavori =
    cantiereCorrente?.lavori_conclusi ? 'Lavori conclusi' : stato.titolo
  const ultimoAggiornamento =
    cantiereCorrente?.updated_at ||
    cantiereCorrente?.created_at ||
    cantiereCorrente?.data_inizio_lavori ||
    ''
  const fotoTimelineCantiere = ((p.fotoCantiere ?? []) as FotoCantiere[]).filter(f =>
    contestoValido && (f.cantiere_id ? f.cantiere_id === selezionato.id : f.cantiere === selezionato.nome)
  ).map(f => f.cantiere === selezionato.nome ? f : { ...f, cantiere: selezionato.nome })
  const rapportiniTimelineCantiere = ((p.rapportini ?? []) as Rapportino[]).filter(r =>
    contestoValido && (r.cantiere_id ? r.cantiere_id === selezionato.id : r.cantiere === selezionato.nome)
  )

  return (
    <div data-guida-scope="ca-fascicolo" className="fascicolo-cantiere" style={{ ...p.cardStyle, background: 'var(--ao-surface)', padding: 0, overflow: 'hidden', display: analisiAperta ? 'none' : undefined }}>
      <header
        style={{
          display: inPanoramica ? 'block' : 'none',
          position: 'sticky',
          top: 0,
          zIndex: 10,
          borderBottom: '1px solid #e2e8f0',
          background: 'var(--ao-surface)',
          backdropFilter: 'blur(12px)',
        }}
      >
        <div style={{ padding: '18px 20px 10px' }}>
          <div style={{ color: 'var(--ao-muted)', fontSize: 12, fontWeight: 800 }}>
            FASCICOLO CANTIERE
          </div>
          <h2 style={{ margin: '3px 0 14px' }}>
            <IconaApp nome="Wallet" /> {p.cantiereNomeVisualizzato || 'Seleziona un cantiere'}
          </h2>
          <EconomiaSelezioneCantierePanel
            setCantiereIdScheda={p.setCantiereIdScheda}
            cantieri={p.cantieri}
            cantiereScheda={p.cantiereScheda}
            setCantiereScheda={p.setCantiereScheda}
            inputStyle={p.inputStyle}
            buttonSecondary={p.buttonSecondary}
          />
        </div>

      </header>

      <div style={{ padding: 'clamp(10px, 2vw, 20px)' }}>
        {!p.cantiereScheda ? (
          <div
            style={{
              padding: 24,
              border: '1px dashed var(--ao-border)',
              borderRadius: 12,
              color: 'var(--ao-muted)',
              textAlign: 'center',
            }}
          >
            Seleziona un cantiere per aprire il fascicolo.
          </div>
        ) : (
          <>
          <FascicoloCantiereContainer
            cantiere={p.cantiereSelezionatoUnico ?? undefined}
            nomeCantiere={p.cantiereScheda}
            nomeCantiereVisualizzato={p.cantiereNomeVisualizzato}
            cliente={clienteCantiere}
            statoLavori={statoLavori}
            ultimoAggiornamento={ultimoAggiornamento}
            numeroFoto={fotoTimelineCantiere.length}
            numeroRapportini={rapportiniTimelineCantiere.length}
            fotoCantiere={fotoTimelineCantiere}
            rapportiniCantiere={rapportiniTimelineCantiere}
            apriAttivita={contestoValido ? p.apriAttivita : undefined}
            ritornoAttivita={p.ritornoAttivita}
            tabAttiva={schedaAttiva}
            onTabChange={setSchedaAttiva}
            panoramica={
              <section aria-label="Dashboard del cantiere">
                <div
                  style={{
                    padding: 16,
                    border: `2px solid ${stato.bordo}`,
                    borderRadius: 14,
                    background: stato.sfondo,
                    color: stato.colore,
                    marginBottom: 16,
                  }}
                >
                  <strong style={{ fontSize: 21 }}>{stato.titolo}</strong>
                  <div style={{ marginTop: 4, fontWeight: 600 }}>{stato.dettaglio}</div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))',
                    gap: 10,
                  }}
                >
                  {[
                    ['Contratto base', p.contrattoAggiornato?.base],
                    ['Varianti approvate', p.contrattoAggiornato?.delta],
                    ['Contratto aggiornato', p.contrattoAggiornato?.aggiornato],
                    ['Costi totali', p.costiAttribuibili ? p.totaleCostiCantiere : null],
                    ['Manodopera', p.costiAttribuibili ? p.totaleManodoperaCantiere : null],
                    ['Materiali', p.costiAttribuibili ? p.totaleMaterialiEconomia : null],
                    ['Attrezzature', p.costiAttribuibili ? p.totaleAttrezziEconomia : null],
                    ['Acconti', p.accontiGestionali],
                    ['Residuo storico sugli acconti', p.residuoGestionale],
                    ['Utile gestionale', p.utileGestionale],
                  ].map(([etichetta, valore]) => (
                    <article key={String(etichetta)} style={stileKpi(etichetta === 'Utile gestionale' || etichetta === 'Contratto aggiornato')}>
                      <div style={{ color: 'var(--ao-muted)', fontSize: 12, fontWeight: 700 }}>
                        {etichetta}
                      </div>
                      <strong
                        style={{
                          display: 'block',
                          marginTop: 5,
                          fontSize: 20,
                          color: etichetta === 'Utile gestionale' ? stato.colore : 'var(--ao-text)',
                        }}
                      >
                        {valore == null ? 'Non disponibile' : (etichetta === 'Varianti approvate' && valore > 0 ? '+' : '') + p.formatMoney(valore)}
                      </strong>
                    </article>
                  ))}
                  <article style={stileKpi(true)}>
                    <div style={{ color: 'var(--ao-muted)', fontSize: 12, fontWeight: 700 }}>
                      Margine gestionale
                    </div>
                    <strong style={{ display: 'block', marginTop: 5, fontSize: 20, color: stato.colore }}>
                      {margine === null ? 'Non disponibile' : `${margine.toFixed(1)}%`}
                    </strong>
                  </article>
                </div>

                <details style={{ marginTop: 20 }}>
                  <summary data-guida="ca-grafici" style={{ cursor: 'pointer', color: 'var(--ao-muted)', fontWeight: 800 }}>
                    Vedi grafici economici
                  </summary>
                  <div style={{ marginTop: 14 }}>
                    {p.contrattoAggiornato?.aggiornato != null && p.utileGestionale != null && margine !== null && p.residuoGestionale != null && <EconomiaGraficiPanel
                      {...p}
                      preventivoCantiere={p.contrattoAggiornato.aggiornato}
                      utileCantiere={p.utileGestionale}
                      margineCantiere={margine.toFixed(1)}
                      residuoDaIncassare={p.residuoGestionale}
                      totaleAccontiCantiere={p.accontiGestionali}
                      setMostraDettaglioManodopera={(visibile: boolean) => {
                        p.setMostraDettaglioManodopera(visibile)
                        if (visibile) setSchedaAttiva('economia')
                      }}
                      setMostraDettaglioMateriali={(visibile: boolean) => {
                        p.setMostraDettaglioMateriali(visibile)
                        if (visibile) setSchedaAttiva('economia')
                      }}
                      setMostraDettaglioAttrezzi={(visibile: boolean) => {
                        p.setMostraDettaglioAttrezzi(visibile)
                        if (visibile) setSchedaAttiva('economia')
                      }}
                    />}
                  </div>
                </details>
              </section>
            }
            azioniOperative={
              <section aria-label="Azioni del cantiere">
                <p style={{ color: 'var(--ao-muted)' }}>
                  Aggiorna il fascicolo o modifica date e stato del cantiere.
                </p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
                  <button data-visual-action="primary"
                    type="button"
                    data-guida="ca-aggiorna" onClick={async () => {
                      await p.caricaEconomia()
                      await p.caricaCantieri()
                    }}
                    style={p.buttonPrimary}
                  >
                    Aggiorna dati
                  </button>
                  <button type="button" data-guida="ca-importa" onClick={() => setSchedaAttiva('documenti')} style={p.buttonSecondary}>
                    Importa preventivo
                  </button>
                  <button type="button" data-guida="ca-esporta-foto" onClick={p.esportaPdfFotoCantiere} style={p.buttonSecondary}>
                    Esporta PDF foto
                  </button>
                </div>
                <DashboardEconomiaPanel {...p} />
              </section>
            }
          >
            {!inPanoramica && !contestoValido && (
              <p role="alert">Il cantiere non è identificabile in modo univoco. Torna al fascicolo e verifica la selezione.</p>
            )}
            {contestoValido && schedaAttiva === 'attivita' && (
              <p role="status">Accedi per aprire le attività del cantiere.</p>
            )}
            {contestoValido && schedaAttiva === 'rapportini' && (
              <RapportiniCantierePanel
                key={selezionato.id}
                cantiere={selezionato}
                rapportini={rapportiniTimelineCantiere}
                formProps={p.rapportinoFormProps}
                resetFormRapportino={p.resetFormRapportino}
                preparaModificaRapportino={p.preparaModificaRapportinoLocale}
                eliminaRapportino={p.eliminaRapportino}
                generaPdfRapportinoFotografico={p.generaPdfRapportinoFotografico}
              />
            )}
            {contestoValido && schedaAttiva === 'operai' && (
              <section aria-label="Presenze del cantiere">
                <FiltroPeriodoEconomia {...p} />
                {p.costiAttribuibili
                  ? <DettaglioManodoperaPanel {...p} contestuale timbrature={presenze} />
                  : <p role="status">Dati della manodopera non verificabili. Aggiorna i dati dal fascicolo.</p>}
              </section>
            )}
            {contestoValido && (schedaAttiva === 'sal' || schedaAttiva === 'economia') && (
              <AccontiFascicolo
                key={`${selezionato.id}:${schedaAttiva}`}
                {...p}
                origine={schedaAttiva === 'sal' ? 'SAL' : 'Economia'}
                cantiereId={selezionato.id}
                totaleAccontiCantiere={p.accontiGestionali}
                residuoDaIncassare={p.residuoGestionale}
              />
            )}
            {contestoValido && schedaAttiva === 'sal' && (
              <section aria-label="Lavorazioni e SAL">
                <SalDettagliatoPanel {...p} contestuale cantiereContestuale={selezionato} />
              </section>
            )}

            {contestoValido && schedaAttiva === 'economia' && (
              <section aria-label="Costi del cantiere">
                <FiltroPeriodoEconomia {...p} />
                <RiepilogoCostiEconomiaPanel {...p} timbrature={presenze} />
              </section>
            )}

            {contestoValido && schedaAttiva === 'documenti' && (
              <section aria-label="Documenti del cantiere">
                <div
                  onDragOver={(evento) => {
                    evento.preventDefault()
                    p.setDragAttivo(true)
                  }}
                  onDragLeave={() => p.setDragAttivo(false)}
                  onDrop={async (evento) => {
                    evento.preventDefault()
                    p.setDragAttivo(false)
                    const file = evento.dataTransfer.files?.[0]
                    if (file) await p.caricaFilePreventivo(file)
                  }}
                  style={{
                    padding: 20,
                    border: p.dragAttivo ? '2px solid var(--ao-action)' : '2px dashed var(--ao-border)',
                    borderRadius: 12,
                    background: p.dragAttivo ? 'var(--ao-soft)' : 'var(--ao-soft)',
                    marginBottom: 18,
                    textAlign: 'center',
                  }}
                >
                  <UploadPreventivoBox
                    cantiereScheda={p.cantiereScheda}
                    handleUploadPreventivo={p.handleUploadPreventivo}
                  />
                </div>
                <PreventiviEconomiaPanel {...p} />
                <div style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid var(--ao-divider)' }}>
                  <CantieriAnalisiDocumentoPanel
                    {...p}
                    integrato
                    analisiAperta={analisiAperta} setAnalisiAperta={setAnalisiAperta}
                    cantiereAnalisiDocumento={p.cantiereScheda}
                    setCantiereAnalisiDocumento={p.setCantiereScheda}
                  />
                </div>
              </section>
            )}

            {contestoValido && schedaAttiva === 'foto' && (
              <section aria-label="Foto del cantiere">
                <FotoCantiereFascicoloPanel {...p} fotoCantiere={fotoTimelineCantiere} />
              </section>
            )}

            {contestoValido && schedaAttiva === 'ai' && (
              <section aria-label="AI del cantiere">
                <h3 style={{ marginTop: 0 }}>AI e revisione preventivo</h3>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                    gap: 12,
                  }}
                >
                  <article style={{ padding: 16, border: '1px solid #ddd6fe', borderRadius: 12, background: '#faf5ff' }}>
                    <strong>Analisi documento</strong>
                    <p style={{ color: 'var(--ao-muted)' }}>
                      Estrai testo, importi e voci dai documenti del cantiere.
                    </p>
                    <button data-visual-action="primary" type="button" data-guida="ca-apri-analisi" onClick={() => { setSchedaAttiva('documenti'); setAnalisiAperta(true) }} style={p.buttonPrimary}>
                      Apri analisi documento
                    </button>
                  </article>
                  <article style={{ padding: 16, border: '1px solid var(--ao-divider)', borderRadius: 12, background: 'var(--ao-soft)' }}>
                    <strong>Revisione preventivo AI</strong>
                    <p style={{ color: 'var(--ao-muted)' }}>
                      La revisione completa resta nel Registro preventivi, con lo stesso flusso già in uso.
                    </p>
                    <button data-visual-action="primary"
                      type="button"
                      data-guida="ca-revisione" onClick={() => {
                        p.setRegistroTab('preventivi')
                        p.setSezioneAttiva('registro')
                      }}
                      style={p.buttonPrimary}
                    >
                      Apri Revisione AI
                    </button>
                  </article>
                </div>
              </section>
            )}

          </FascicoloCantiereContainer>
          </>
        )}
      </div>
    </div>
  )
}
