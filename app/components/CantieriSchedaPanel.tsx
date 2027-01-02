'use client'

import { IconaApp, type NomeIcona } from '../design/IconaApp'
import { useEffect, useId, useState } from 'react'
import SiteSheetChrome, { SiteAreas, SiteProgress, SiteStatus } from '../cantieri/SiteSheetChrome'
import SiteDisclosure from '../cantieri/SiteDisclosure'
import { ArrowLeft } from 'lucide-react'
import { fotoNelCantiere } from '../engines/photo-storage/cantiere-context'

type SchedaCantierePagina = 'panoramica' | 'lavori' | 'documenti' | 'economia' | 'varianti' | 'fascicolo' | 'timeline'
type LavoriSezione = 'rapportini' | 'foto' | 'presenze' | 'materiali' | 'attrezzature'
import RapportiniCantierePanel from './RapportiniCantierePanel'
import MaterialiCantierePanel from './MaterialiCantierePanel'
import AttrezzatureCantierePanel from './AttrezzatureCantierePanel'
import TimelineCantierePanel from './TimelineCantierePanel'
import FascicoloCantierePanel from './FascicoloCantierePanel'
import EconomiaCantierePanel from './EconomiaCantierePanel'
import VariantiCantierePanel from './VariantiCantierePanel'
import DocumentiCantierePanel from './DocumentiCantierePanel'
import DettaglioManodoperaPanel from './DettaglioManodoperaPanel'
import FotoCantiereToolbar from './FotoCantiereToolbar'
import FotoCantiereCamera from './FotoCantiereCamera'
import FotoCantiereForm from './FotoCantiereForm'
import FotoCantiereFiltri from './FotoCantiereFiltri'
import { StatoElencoFoto } from './FotoCantiereDifferita'
import FotoCantiereGallery from './FotoCantiereGallery'
import FotoCantiereAnteprime from './FotoCantiereAnteprime'
import FotoCantiereCategoriaModal from './FotoCantiereCategoriaModal'

export default function CantieriSchedaPanel(props: any) {
  const p = props
  const archivioPersonale = p.cantiereSelezionatoDaId?.destinazione_amministrativa === 'archivio_acquisti_personali'
  const [filtroOperaio, setFiltroOperaio] = useState('')
  const elencoOperaiId = useId()
  const ricercaOperaio = filtroOperaio.toLocaleLowerCase('it-IT')
  const nomeCantiereFoto = p.cantiereSelezionatoDaId?.nome ?? ''
  const fotoDelCantiere = p.cantiereSelezionatoDaId?.id && nomeCantiereFoto
    ? p.fotoCantiere.filter((foto: any) => fotoNelCantiere(foto, p.cantiereSelezionatoDaId, p.cantieri))
    : []
  const fotoSelezionateDelCantiere = p.fotoCantiereSelezionate.filter((id: string) =>
    fotoDelCantiere.some((foto: any) => foto.id === id)
  )

  useEffect(() => {
    p.setFotoCantiereSelezionate([])
  }, [p.cantiereSelezionatoDaId?.id, p.setFotoCantiereSelezionate])
  const [paginaAttiva, setPaginaAttiva] = useState<SchedaCantierePagina>('panoramica')
  const [lavoriSezione, setLavoriSezione] = useState<LavoriSezione>('rapportini')
  const apriLavori = (sezione: LavoriSezione) => {
    void p.richiediStoricoFatture?.(sezione)
    setLavoriSezione(sezione)
    setPaginaAttiva('lavori')
  }

  const apriQuaderno = () => {
    const id = p.cantiereSelezionatoDaId?.id
    if (id) p.apriQuadernoCantiere?.(id)
  }
  const pulsantePagina = (pagina: SchedaCantierePagina, titolo: string) => (
    <button
      key={pagina}
      data-guida={{
        panoramica: 'ca-panoramica', lavori: 'ca-lavori', documenti: 'ca-documenti',
        economia: 'ca-economia', varianti: 'ca-varianti', fascicolo: 'ca-fascicolo-scheda', timeline: 'ca-timeline',
      }[pagina]}
      type="button"
      aria-current={paginaAttiva === pagina ? 'page' : undefined}
      onClick={() => setPaginaAttiva(pagina)}
      style={{ flexShrink: 0, minHeight: 44, fontSize: 14, fontWeight: paginaAttiva === pagina ? 600 : 400 }}
    >
      {titolo}
    </button>
  )

  const azioniRapide: Array<{
    icona: NomeIcona
    id: LavoriSezione
    guida: string
    titolo: string
    sezione: string
    descrizione: string
  }> = [
    {
      id: 'rapportini', guida:'ca-rapportini', icona: 'ClipboardList', sezione: 'Rapportini',
      titolo: 'Rapportino', descrizione: 'Apri area rapportini',

    },
    {
      id: 'foto', guida:'ca-foto', icona: 'Camera', sezione: 'Foto',
      titolo: 'Foto', descrizione: 'Galleria e caricamento',

    },
    {
      id: 'presenze', guida:'ca-presenze', icona: 'Users', sezione: 'Presenze',
      titolo: 'Presenza', descrizione: 'Dettaglio manodopera',
    },
    {
      id: 'materiali', guida:'ca-materiali', icona: 'Package', sezione: 'Materiali',
      titolo: 'Materiale', descrizione: 'Materiali del cantiere',
    },
    {
      id: 'attrezzature', guida:'ca-attrezzature', icona: 'Wrench', sezione: 'Attrezzature',
      titolo: 'Attrezzature', descrizione: 'Attrezzature del cantiere',
    },
  ]

  return (
    <SiteSheetChrome>
    <div data-guida-scope="ca-scheda" data-festivi-cantiere={p.cantiereSelezionatoDaId?.id} className="sc-sheet-body" style={{ ...p.cardStyle, minWidth: 0 }}>
      <header
        style={{
          display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start',
          gap: 24, padding: 24, background: 'var(--ao-surface)',
          border: '1px solid var(--ao-divider)', borderRadius: 'var(--ao-radius)',
          boxShadow: '0 2px 6px rgb(15 23 42 / 3%)',
        }}
      >
        <div style={{ flex: '1 1 240px', minWidth: 0 }}>
          <p style={{ margin: '0 0 12px', color: 'var(--ao-muted)', fontSize: 13 }}>
            Scheda cantiere
          </p>
          <SiteStatus site={p.cantiereSelezionatoDaId} />
          {!archivioPersonale && typeof p.cantiereSelezionatoDaId?.lavori_conclusi === 'boolean' && (
            <span style={{
              display: 'inline-block', padding: '4px 10px', borderRadius: 20,
              background: 'var(--ao-soft)', color: 'var(--ao-muted)', fontSize: 12,
              fontWeight: 600, marginBottom: 12,
            }}>
              {p.cantiereSelezionatoDaId.lavori_conclusi ? 'Lavori conclusi' : 'Lavori non conclusi'}
            </span>
          )}
          <h2 style={{
            margin: 0, color: 'var(--ao-text)', fontSize: 'clamp(1.25rem, 3vw, 1.75rem)', lineHeight: 1.2,
            letterSpacing: '-0.02em', overflowWrap: 'anywhere',
          }}>
            <IconaApp nome="Building2" /> {p.cantiereNomeVisualizzato || 'Seleziona un cantiere'}
          </h2>
        </div>

        <div style={{ minWidth: 0, maxWidth: '100%' }}>
          <button type="button" data-guida="ca-torna" onClick={() => p.setSottoSezioneCantieri('elenco')} style={{ ...p.buttonSecondary, minHeight: 44, maxWidth: '100%', whiteSpace: 'normal' }}><IconaApp nome="ArrowLeft" /> Torna ai cantieri</button>
          {p.cantiereSelezionatoDaId && (
            <details style={{ marginTop: 12, color: 'var(--ao-muted)', fontSize: 13 }}>
              <summary data-guida="ca-altro" style={{ cursor: 'pointer', padding: '8px 0' }}>Altro</summary>
              <button
                type="button"
                data-guida="ca-rinomina" onClick={p.modificaNomeCantiereScheda}
                style={p.buttonSecondary}
              >
                Modifica nome
              </button>
            </details>
          )}
        </div>
      </header>

      <nav aria-label="Sezioni cantiere" style={{
        display: 'flex', flexWrap: 'wrap', gap: 4, maxWidth: '100%',
        marginTop: 20, marginBottom: 24, borderBottom: '1px solid var(--ao-divider)',
      }}>
        {pulsantePagina('panoramica', 'Panoramica')}
        {p.cantiereSelezionatoDaId?.id && (
          <button type="button" data-guida="ca-quaderno" onClick={apriQuaderno} disabled={p.quadernoInCaricamento} aria-busy={p.quadernoInCaricamento} style={{ minHeight: 44, fontSize: 14, fontWeight: 600 }}>
            <IconaApp nome="NotebookPen" /> Quaderno
          </button>
        )}
        <div style={{ display: 'flex', gap: 4, flex: '1 1 32rem', minWidth: 0, overflowX: 'auto' }}>
          {pulsantePagina('lavori', 'Lavori')}
          {pulsantePagina('documenti', 'Documenti')}
          {pulsantePagina('economia', 'Economia')}
          {pulsantePagina('varianti', 'Varianti')}
          {pulsantePagina('fascicolo', 'Fascicolo')}
          {pulsantePagina('timeline', 'Timeline')}
          <button type="button" disabled style={{ flexShrink: 0, minHeight: 44, fontSize: 14 }}>
            Analisi AI
          </button>
        </div>
      </nav>
      {p.cantiereSelezionatoDaId && paginaAttiva === 'panoramica' && <SiteAreas onPage={setPaginaAttiva} onWork={apriLavori} />}
      {p.cantiereSelezionatoDaId && !archivioPersonale && paginaAttiva === 'panoramica' && <SiteProgress site={p.cantiereSelezionatoDaId} rows={p.fascicoloPanelProps?.sal ?? []} />}
      {p.cantiereSelezionatoDaId && (
        <SiteDisclosure id="quick" title="Operazioni rapide" hidden={paginaAttiva !== 'panoramica'}>
        <section aria-label="Azioni rapide" style={{ marginBottom: 24 }}>
          <h3 style={{ margin: '0 0 14px', fontSize: 18, color: 'var(--ao-text)' }}>
            Azioni rapide
          </h3>
          <div className="scheda-cantiere-azioni-rapide">
            <button type="button" data-guida="ca-quaderno" onClick={apriQuaderno} disabled={p.quadernoInCaricamento} aria-busy={p.quadernoInCaricamento} className="scheda-cantiere-azione-rapida">
              <span style={{ display: 'block', fontSize: 16, fontWeight: 600 }}><IconaApp nome="NotebookPen" /> Quaderno</span>
              <span style={{ display: 'block', marginTop: 8, fontSize: 13, color: 'var(--ao-muted)', lineHeight: 1.5 }}>Quaderno e sopralluoghi del cantiere</span>
            </button>
            {azioniRapide.map((azione) => (
              <button
                data-guida={azione.guida} key={azione.titolo}
                type="button"
                onClick={() => apriLavori(azione.id)}
                className="scheda-cantiere-azione-rapida"
              >
                <span style={{ display: 'block', fontSize: 16, fontWeight: 600 }}>
                  <IconaApp nome={azione.icona} /> {azione.titolo}
                </span>
                <span style={{ display: 'block', marginTop: 8, fontSize: 13, color: 'var(--ao-muted)', lineHeight: 1.5 }}>
                  {azione.descrizione}
                </span>
              </button>
            ))}
          </div>
          <style>{`
            .scheda-cantiere-azioni-rapide {
              display: grid;
              grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 12px;
            }
            .scheda-cantiere-azione-rapida {
              min-width: 0;
              min-height: 112px;
              padding: 18px 14px;
              border: 1px solid #e2e8f0;
              border-radius: 12px;
              background: #fff;
              color: #0f172a;
              text-align: left;
              font-family: inherit;
              overflow-wrap: anywhere;
              cursor: pointer;
              box-shadow: 0 2px 6px rgb(15 23 42 / 3%);
            }
            .scheda-cantiere-azione-rapida:hover {
              background: #eff6ff;
              border-color: #93c5fd;
            }
            .scheda-cantiere-azione-rapida:focus-visible {
              outline: 2px solid #2563eb;
              outline-offset: 3px;
            }
            @media (min-width: 900px) {
              .scheda-cantiere-azioni-rapide {
                grid-template-columns: repeat(5, minmax(0, 1fr));
              }
            }
          `}</style>
        </section>
        </SiteDisclosure>
      )}
      {p.cantiereSelezionatoDaId && paginaAttiva === 'timeline' && (
        <TimelineCantierePanel key={'timeline:' + p.cantiereSelezionatoDaId.id} cantiere={p.cantiereSelezionatoDaId}
          panelProps={p.timelinePanelProps} />
      )}
      {p.cantiereSelezionatoDaId && paginaAttiva === 'varianti' && (
        <VariantiCantierePanel key={'varianti:' + p.cantiereSelezionatoDaId.id}
          cantiereId={p.cantiereSelezionatoDaId.id}
          onCambioStato={p.onCambioStatoVariante}
          onDocumentoConfermato={() => void p.documentiPanelProps.caricaEconomia()}
          preventiviStampa={p.preventivi}
          stampaContesto={{ nome: p.cantiereSelezionatoDaId.nome, contrattoBase: p.economiaPanelProps.contrattoBase?.importo ?? null, preventivoId: p.economiaPanelProps.contrattoBase?.preventivoId ?? null }} />
      )}
      {p.cantiereSelezionatoDaId && paginaAttiva === 'fascicolo' && (
        <FascicoloCantierePanel key={'fascicolo:' + p.cantiereSelezionatoDaId.id} cantiere={p.cantiereSelezionatoDaId}
          panelProps={p.fascicoloPanelProps} onApriArea={setPaginaAttiva} />
      )}
      {p.cantiereSelezionatoDaId && (paginaAttiva === 'economia' || (paginaAttiva === 'panoramica' && !archivioPersonale)) && (
        <section className="sc-live-economy" aria-label="Situazione economica canonica">
        <EconomiaCantierePanel key={'economia:' + p.cantiereSelezionatoDaId.id}
          cantiere={p.cantiereSelezionatoDaId} panelProps={p.economiaPanelProps} />
        </section>
      )}
      {p.cantiereSelezionatoDaId && paginaAttiva === 'documenti' && (
        <DocumentiCantierePanel key={'documenti:' + p.cantiereSelezionatoDaId.id}
          cantiere={p.cantiereSelezionatoDaId} panelProps={p.documentiPanelProps} />
      )}
      {p.cantiereSelezionatoDaId && paginaAttiva === 'lavori' && (
        <section aria-label="Lavori">
          <button type="button" data-guida="ca-panoramica" onClick={() => setPaginaAttiva('panoramica')} style={{
            ...p.buttonSecondary, display: 'inline-flex', alignItems: 'center',
            gap: 8, minHeight: 44, marginBottom: 16,
          }}>
            <ArrowLeft size={18} aria-hidden="true" /> Panoramica
          </button>
          <h3 style={{ margin: '0 0 16px', color: 'var(--ao-text)', fontSize: 22 }}>Lavori</h3>
          <nav aria-label="Sezioni lavori" style={{
            display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 12,
            borderBottom: '1px solid #e2e8f0', marginBottom: 20,
          }}>
            {azioniRapide.map((azione) => (
              <button data-guida={azione.guida} key={azione.id} type="button"
                aria-pressed={lavoriSezione === azione.id}
                onClick={() => apriLavori(azione.id)}
                style={{
                  minHeight: 44, flexShrink: 0, padding: '10px 16px', borderRadius: 8,
                  border: lavoriSezione === azione.id ? '1px solid var(--ao-action)' : '1px solid var(--ao-divider)',
                  background: lavoriSezione === azione.id ? 'var(--ao-soft)' : 'var(--ao-surface)',
                  color: lavoriSezione === azione.id ? 'var(--ao-action)' : 'var(--ao-muted)',
                  fontWeight: 600, cursor: 'pointer',
                }}>
                {azione.sezione}
              </button>
            ))}
          </nav>
          {lavoriSezione === 'attrezzature' && (
            <AttrezzatureCantierePanel key={'attrezzature:' + p.cantiereSelezionatoDaId.id}
              cantiere={p.cantiereSelezionatoDaId} panelProps={p.attrezzaturePanelProps}
              fattureFornitori={p.fattureFornitori} righeAttrezzatureFatture={p.righeAttrezzatureFatture} />
          )}
          {lavoriSezione === 'materiali' && (
            <MaterialiCantierePanel key={'materiali:' + p.cantiereSelezionatoDaId.id}
              cantiere={p.cantiereSelezionatoDaId}
              panelProps={p.materialiPanelProps}
              fattureFornitori={p.fattureFornitori}
              righeMaterialiFatture={p.righeMaterialiFatture}
            />
          )}
          {lavoriSezione === 'presenze' && (
            <section aria-label="Presenze del cantiere" style={{ padding: 20, border: '1px solid var(--ao-divider)', borderRadius: 'var(--ao-radius)', background: 'var(--ao-surface)', minWidth: 0 }}>
              <h4 style={{ margin: '0 0 16px', fontSize: 18 }}>Presenze del cantiere</h4>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end', marginBottom: 16 }}>
                <label style={{ display: 'grid', gap: 6 }}>
                  Dal
                  <input type="date" data-guida="ca-dal" value={p.economiaDataDa} onChange={(e) => p.setEconomiaDataDa(e.target.value)} />
                </label>
                <label style={{ display: 'grid', gap: 6 }}>
                  Al
                  <input type="date" data-guida="ca-al" value={p.economiaDataA} onChange={(e) => p.setEconomiaDataA(e.target.value)} />
                </label>
                <label style={{ display: 'grid', gap: 6, flex: '1 1 220px', minWidth: 0 }}>
                  Operaio
                  <input
                    type="text"
                    list={elencoOperaiId}
                    data-guida="ca-operaio" value={filtroOperaio}
                    onChange={(e) => setFiltroOperaio(e.target.value)}
                    placeholder="Digita o seleziona..."
                    autoComplete="off"
                    style={{ minWidth: 0, width: '100%', boxSizing: 'border-box' }}
                  />
                </label>
                <datalist id={elencoOperaiId}>
                  {Array.from(new Set<string>(p.operaiAnagrafica.map((operaio: { nome: string }) => operaio.nome)))
                    .filter((nome) => nome.toLocaleLowerCase('it-IT').includes(ricercaOperaio))
                    .map((nome) => <option key={nome} value={nome} />)}
                </datalist>
                <button type="button" data-guida="ca-reset-presenze" onClick={() => {
                  p.setEconomiaDataDa('')
                  p.setEconomiaDataA('')
                  setFiltroOperaio('')
                }} style={p.buttonSecondary}>
                  Reset
                </button>
              </div>
              <DettaglioManodoperaPanel
                {...p}
                contestuale
                timbrature={p.timbrature
                  .filter((t: any) => t.cantiere === p.cantiereSelezionatoDaId.nome)
                  .filter((t: { operaio_nome: string }) => t.operaio_nome.toLocaleLowerCase('it-IT').includes(ricercaOperaio))}
                cantiereScheda={p.cantiereSelezionatoDaId.nome}
                totaleManodoperaCantiere={p.calcolaTotaleManodoperaCantiere(p.cantiereSelezionatoDaId.nome)}
              />
              <p style={{ margin: '12px 0 0', fontSize: 13, color: 'var(--ao-muted)' }}>
                La tabella mostra le timbrature filtrate. Il totale manodopera riguarda tutti gli operai del cantiere nel periodo selezionato e comprende anche i costi dei rapportini; non cambia con il filtro Operaio.
              </p>
            </section>
          )}
        </section>
      )}
      {p.controlloRapportini}
      {p.cantiereSelezionatoDaId && (
        <div hidden={paginaAttiva !== 'lavori' || lavoriSezione !== 'rapportini'}>
          <RapportiniCantierePanel
            key={p.cantiereSelezionatoDaId.id}
            cantiere={p.cantiereSelezionatoDaId}
            rapportini={p.rapportini}
            formProps={p.rapportinoFormProps}
            resetFormRapportino={p.resetFormRapportino}
            preparaModificaRapportino={p.preparaModificaRapportinoLocale}
            eliminaRapportino={p.eliminaRapportino}
            generaPdfRapportinoFotografico={p.generaPdfRapportinoFotografico}
          />
        </div>
      )}
      {!p.cantiereSelezionatoDaId ? (
        <p>Seleziona un cantiere per vedere i dettagli.</p>
      ) : (
        (() => {
          const dati = p.statoCantiere
          const contratto = dati?.contratto
          const euro = (valore: number | null | undefined) => valore == null ? 'Non disponibile' : p.formatMoney(valore)
          const utile = dati?.utile ?? null
          const margine = dati?.margine ?? null

          return (
            <div>
              <SiteDisclosure id="source" title="Classificazione e riepilogo gestionale esistente" hidden={paginaAttiva !== 'panoramica'}>
              <div
                style={{
                  marginTop: 15,
                  padding: 15,
                  border: '1px solid var(--ao-divider)',
                  borderRadius: 10,
                }}
              >
                <h3 style={{ marginTop: 0 }}>Stato cantiere</h3>
                {p.classificazioneCantiere}

                {archivioPersonale ? <p>Contratto e stato lavori: non applicabili.</p> : <>
                <p>Contratto base: {euro(contratto?.base)}</p>
                <p>Varianti approvate: {contratto?.delta == null ? contratto?.messaggio : (contratto.delta > 0 ? '+' : '') + euro(contratto.delta)}</p>
                <p><strong>Contratto aggiornato: {contratto?.aggiornato == null ? (contratto?.messaggio ?? 'Non disponibile') : euro(contratto.aggiornato)}</strong></p>
                </>}
                <p>Manodopera: {dati?.costoTotale == null ? 'Non disponibile' : euro(dati.costoManodopera)}</p>
                <p>Materiali e fornitori: {dati?.costoTotale == null ? 'Non disponibile' : euro(dati.costoMateriali)}</p>
                <p>Attrezzature: {dati?.costoTotale == null ? 'Non disponibile' : euro(dati.costoAttrezzi)}</p>
                <p><strong>Costi totali: {euro(dati?.costoTotale)}</strong></p>
                {!archivioPersonale && <>
                <p><strong style={{ color: utile === null ? undefined : utile >= 0 ? 'var(--ao-positive)' : 'var(--ao-negative)' }}>
                  Utile gestionale: {euro(utile)}
                </strong></p>
                <p><strong>Margine gestionale: {margine === null ? 'Non disponibile' : margine.toFixed(1) + '%'}</strong></p>
                <small>Calcolati sui costi registrati del cantiere.</small>
                </>}
              </div>

              </SiteDisclosure>
              <div
                hidden={paginaAttiva !== 'lavori' || lavoriSezione !== 'foto'}
                tabIndex={-1}
                role="region"
                aria-label="Foto cantiere"
                style={{
                  marginTop: 20,
                  padding: 15,
                  border: '1px solid var(--ao-border)',
                  borderRadius: 'var(--ao-radius)',
                  background: 'var(--ao-surface)',
                }}
              >

                <FotoCantiereToolbar
                  contestuale
                  comandoSpostaFoto={p.comandoSpostaFoto}
                  caricaFotoDaInput={p.caricaFotoDaInput}
                  cameraFotoCantiereAttiva={p.cameraFotoCantiereAttiva}
                  setCameraFotoCantiereAttiva={
                    p.setCameraFotoCantiereAttiva
                  }
                  rilevaPosizioneFoto={p.rilevaPosizioneFoto}
                  fotoDaCaricare={p.fotoDaCaricare}
                  categoriaFoto={p.categoriaFoto}
                  setCategoriaFotoDaSalvare={p.setCategoriaFotoDaSalvare}
                  setPopupCategoriaFotoCantiere={
                    p.setPopupCategoriaFotoCantiere
                  }
                  esportaPdfFotoCantiere={p.esportaPdfFotoCantiere}
                  buttonPrimary={p.buttonPrimary}
                  buttonSecondary={p.buttonSecondary}
                />

                <FotoCantiereCamera
                  cameraFotoCantiereAttiva={p.cameraFotoCantiereAttiva}
                  cameraFotoCantiereFullscreen={
                    p.cameraFotoCantiereFullscreen
                  }
                  setCameraFotoCantiereFullscreen={
                    p.setCameraFotoCantiereFullscreen
                  }
                  webcamFotoCantiereRef={p.webcamFotoCantiereRef}
                  scattaFotoCantiere={p.scattaFotoCantiere}
                />

                <FotoCantiereForm
                  notaFotoCantiere={p.notaFotoCantiere}
                  setNotaFotoCantiere={p.setNotaFotoCantiere}
                  categoriaFoto={p.categoriaFoto}
                  setCategoriaFoto={p.setCategoriaFoto}
                  note={p.note}
                  setNote={p.setNote}
                  avviaDettatura={p.avviaDettatura}
                  buttonSecondary={p.buttonSecondary}
                />

                <div style={{ marginTop: 15 }}>
                  <StatoElencoFoto stato={p.statoFoto} ricarica={p.caricaFotoCantiere}>
                    <strong>Foto salvate per questo cantiere: {fotoDelCantiere.length}</strong>
                  </StatoElencoFoto>
                </div>

                <FotoCantiereFiltri
                  fotoCantiere={p.fotoCantiere}
                  filtroFotoCantiere={p.filtroFotoCantiere}
                  setFiltroFotoCantiere={p.setFiltroFotoCantiere}
                  fotoCantiereSelezionate={fotoSelezionateDelCantiere}
                  setFotoCantiereSelezionate={
                    p.setFotoCantiereSelezionate
                  }
                  categoriaFotoMultipla={p.categoriaFotoMultipla}
                  setCategoriaFotoMultipla={p.setCategoriaFotoMultipla}
                  aggiornaCategoriaFotoSelezionate={
                    p.aggiornaCategoriaFotoSelezionate
                  }
                  buttonPrimary={p.buttonPrimary}
                  buttonSecondary={p.buttonSecondary}
                />

                {(!p.statoFoto || p.statoFoto === 'pronto') && fotoDelCantiere.length === 0 && (
                  <p style={{ margin: '18px 0', color: 'var(--ao-muted)' }}>
                    Nessuna foto registrata per questo cantiere.
                  </p>
                )}
                {paginaAttiva === 'lavori' && lavoriSezione === 'foto' && (
                  <FotoCantiereGallery
                    contestuale
                    fotoCantiere={fotoDelCantiere}
                    setFotoCantiere={p.setFotoCantiere}
                    cantiereScheda={nomeCantiereFoto}
                    cantiereId={p.cantiereSelezionatoDaId.id}
                    filtroFotoCantiere={p.filtroFotoCantiere}
                    fotoCantiereSelezionate={fotoSelezionateDelCantiere}
                    setFotoCantiereSelezionate={
                      p.setFotoCantiereSelezionate
                    }
                    setFotoFullscreen={p.setFotoFullscreen}
                    supabase={p.supabase}
                    fotoStorageBucket={p.fotoStorageBucket}
                    caricaFotoCantiere={p.caricaFotoCantiere}
                    eliminaFotoCantiere={p.eliminaFotoCantiere}
                    buttonSecondary={p.buttonSecondary}
                  />
                )}

                {p.geolocalizzazioneFoto && (
                  <div
                    style={{
                      marginBottom: 10,
                      fontSize: 13,
                      color: 'var(--ao-muted)',
                    }}
                  >
                    <IconaApp nome="MapPin" /> {p.geolocalizzazioneFoto}
                  </div>
                )}

                <FotoCantiereAnteprime
  fotoDaCaricare={p.fotoDaCaricare}
  setFotoDaCaricare={p.setFotoDaCaricare}
  setFotoFullscreen={p.setFotoFullscreen}
/>

                <FotoCantiereCategoriaModal
                  popupCategoriaFotoCantiere={p.popupCategoriaFotoCantiere}
                  fotoDaCaricare={p.fotoDaCaricare}
                  categoriaFotoDaSalvare={p.categoriaFotoDaSalvare}
                  setCategoriaFotoDaSalvare={p.setCategoriaFotoDaSalvare}
                  setPopupCategoriaFotoCantiere={
                    p.setPopupCategoriaFotoCantiere
                  }
                  setCategoriaFoto={p.setCategoriaFoto}
                  salvaFotoCantiere={p.salvaFotoCantiere}
                  buttonPrimary={p.buttonPrimary}
                  buttonSecondary={p.buttonSecondary}
                />
              </div>
            </div>
          )
        })()
      )}
    </div>
    </SiteSheetChrome>
  )
}
