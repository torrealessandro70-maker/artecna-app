'use client'

import { useModulo } from './avvio/ModuliAbbonamento'
import { approvazioneInCorso, numeroRevisione } from '../engines/preventivo/salvataggio'
import { IconaApp } from '../design/IconaApp'
import { useEffect, useState, type ReactNode } from 'react'
import { leggiCatalogo } from '../engines/price-resolution/catalogo'
import type { PriceKnowledgeItem } from '../engines/price-resolution/types'
import { supabase } from '../../lib/supabaseClient'
import PreventivoManualePanel, { type DocumentoManuale } from './PreventivoManualePanel'
import PreventivoManualeFocus from './PreventivoManualeFocus'
import { RegistriChiamate } from './RegistroChiamate'
import RegistroHeaderToolbar from './RegistroHeaderToolbar'
import RegistroPreventiviPanel from './RegistroPreventiviPanel'
import RevisionePreventivoAiPanel from './RevisionePreventivoAiPanel'
import RegistroRapportiniPanel from './RegistroRapportiniPanel'
import RegistroTimbraturePanel from './RegistroTimbraturePanel'
import RegistroPagamentiOperaiPanel from './RegistroPagamentiOperaiPanel'
import RegistroFattureFornitoriPanel from './RegistroFattureFornitoriPanel'
import FattureEmessePanel from './FattureEmessePanel'
import FattureEmessePopupLayer from './FattureEmessePopupLayer'

function PrezziRevisione({ versione = 0, children }: {
  versione?: number
  children: (righe: PriceKnowledgeItem[], inAttesa: boolean) => ReactNode
}) {
  const [elenco, imposta] = useState<{ versione: number; righe: PriceKnowledgeItem[] }>()
  const [errore, segnala] = useState<number>()
  const [tentativo, riprova] = useState(0)
  useEffect(() => {
    let attivo = true
    leggiCatalogo(supabase, 'descrizione').then(righe => {
      if (attivo) imposta({ versione, righe })
    }).catch(() => { if (attivo) segnala(versione) })
    return () => { attivo = false }
  }, [tentativo, versione])
  // Durante la rilettura conserva la bozza, ma senza usare i vecchi prezzi.
  const inAttesa = elenco?.versione !== versione
  return <>
    {inAttesa && (errore === versione
      ? <p role="alert">Prezzario non disponibile. <button type="button" onClick={() => { segnala(undefined); riprova(n => n + 1) }}>Riprova</button></p>
      : <p role="status">Caricamento riferimenti prezzi…</p>)}
    {elenco && children(elenco.righe, inAttesa)}
  </>
}

export default function RegistroPanel(props: any) {
  const incluso = useModulo()
  const [nuovo, setNuovo] = useState(false)
  const [fornitoriDa, setFornitoriDa] = useState('')
  const [fornitoriA, setFornitoriA] = useState('')
  const [manuale, setManuale] = useState<DocumentoManuale | null | undefined>(undefined)
  const ingresso = props.documentoIngresso
  const p = ingresso ? { ...props, registroCerca: '', preventivi: [ingresso], mostraRegistroPreventiviCaricati: true,
    preventivoAiGenerato: props.preventivoAiGenerato?.id === ingresso.id ? props.preventivoAiGenerato : null,
    mostraRevisionePreventivoAi: props.preventivoAiGenerato?.id === ingresso.id && props.mostraRevisionePreventivoAi } : props
  const { setPreventivoRegistroEdit, setPreventivoRegistroCantiere, setPreventivoRegistroNomeFile, setPreventivoRegistroImporto, setPreventivoRegistroNote } = props
  useEffect(() => {
    if (!ingresso?.id) return
    setPreventivoRegistroEdit(String(ingresso.id))
    setPreventivoRegistroCantiere(ingresso.cantiere || '')
    setPreventivoRegistroNomeFile(ingresso.nome_file || '')
    setPreventivoRegistroImporto(String(ingresso.importo_totale || ''))
    setPreventivoRegistroNote(ingresso.note || '')
  }, [ingresso, setPreventivoRegistroEdit, setPreventivoRegistroCantiere, setPreventivoRegistroNomeFile, setPreventivoRegistroImporto, setPreventivoRegistroNote])
  const revisioneVisibile =
    p.sezioneAttiva === 'registro' &&
    p.registroTab === 'preventivi' &&
    p.mostraRevisionePreventivoAi

  const preventivoRevisione = (p.preventivi || []).find((documento: { id: string }) => String(documento.id) === String(p.preventivoAiGenerato?.id))

  const bloccato = preventivoRevisione && (preventivoRevisione.approvato || approvazioneInCorso(preventivoRevisione))
  const revisione = preventivoRevisione && numeroRevisione(preventivoRevisione)
  if (p.sezioneAttiva !== 'registro') return null

  const fornitori = p.registroTab === 'fatture-fornitori'
  const azzeraFiltriFornitori = () => {
    p.setFiltroFattureFornitore('')
    p.setFiltroFattureStato('')
    setFornitoriDa('')
    setFornitoriA('')
  }

 return (
  <section className="e9-financial" data-guida-scope={p.registroTab === 'preventivi' ? 'pr-registro' : undefined}>
    {!ingresso && <RegistroHeaderToolbar
        registroTab={p.registroTab}
        azzeraFiltriFornitori={azzeraFiltriFornitori}
        setRegistroTab={p.setRegistroTab}
        registroCerca={fornitori ? p.filtroFattureFornitore : p.registroCerca}
        setRegistroCerca={fornitori ? p.setFiltroFattureFornitore : p.setRegistroCerca}
        registroFiltroDataDa={fornitori ? fornitoriDa : p.registroFiltroDataDa}
        setRegistroFiltroDataDa={fornitori ? setFornitoriDa : p.setRegistroFiltroDataDa}
        registroFiltroDataA={fornitori ? fornitoriA : p.registroFiltroDataA}
        setRegistroFiltroDataA={fornitori ? setFornitoriA : p.setRegistroFiltroDataA}
        setRegistroFiltroNome={p.setRegistroFiltroNome}
        registroFiltroCantiere={p.registroFiltroCantiere}
        setRegistroFiltroCantiere={p.setRegistroFiltroCantiere}
        cantieriRegistroDisponibili={p.cantieriRegistroDisponibili}
        buttonSecondary={p.buttonSecondary}
      />}

   {(p.registroTab === 'interventi' || p.registroTab === 'manutenzioni') &&
     <RegistriChiamate manutenzioni={p.registroTab === 'manutenzioni'} />}
   {p.registroTab === 'operai' && incluso('operai') && <button type="button" onClick={p.apriAnagraficaOperai} style={p.buttonSecondary}>Apri anagrafica operai</button>}
   {p.registroTab === 'cantieri' && <button type="button" onClick={p.apriElencoCantieri} style={p.buttonSecondary}>Apri Registro cantieri</button>}
     {p.registroTab === 'preventivi' && <>
       {!ingresso && incluso('creaPreventivo') && <button type="button" data-guida="pr-nuovo" disabled={manuale !== undefined} onClick={() => setNuovo(v => !v)}><IconaApp nome="Plus" /> Nuovo preventivo</button>}
       {nuovo && incluso('creaPreventivo') && <div aria-label="Modalità nuovo preventivo"><button type="button" data-guida="pr-da-ai" onClick={() => { p.setSezioneAttiva('sopralluoghi'); setNuovo(false) }}>Genera con AI</button><button type="button" data-guida="pr-manuale" onClick={() => { setManuale(null); setNuovo(false) }}>Compila manualmente</button></div>}
       {manuale !== undefined && <PreventivoManualeFocus titolo={manuale?.json_voci_ai[0]?.quaderno_preventivo_id ? 'Preventivo da Quaderno' : undefined} contesto="Registro · Preventivi" etichettaRitorno={ingresso ? "← Torna al preventivo" : "← Torna al Registro"} onChiudi={() => { if (window.confirm('Chiudere il preventivo? Le modifiche non salvate saranno perse.')) setManuale(undefined) }}><PreventivoManualePanel key={manuale?.id || 'nuovo'} db={supabase} cantieri={p.cantieri} iniziale={manuale || undefined} chiudi={() => setManuale(undefined)} salvato={async documento => {
         if (documento?.id && p.preventivoRegistroEdit === documento.id) {
           setPreventivoRegistroCantiere(documento.cantiere)
           setPreventivoRegistroNomeFile(documento.nome_file || '')
           setPreventivoRegistroNote(documento.note || '')
           setPreventivoRegistroImporto(String(documento.importo_totale ?? ''))
         }
         await p.ricaricaPreventivi()
       }} excel={p.generaExcelDaPreventivoAi} /></PreventivoManualeFocus>}
  <RegistroPreventiviPanel
    occupato={p.preventivoOccupato}
    apriManuale={documento => { if (manuale === undefined || window.confirm("Scartare le modifiche non salvate e aprire questo preventivo?")) setManuale(documento) }}
    preventivi={p.preventivi}
    registroCerca={p.registroCerca}
    mostraRegistroPreventiviCaricati={p.mostraRegistroPreventiviCaricati}
    setMostraRegistroPreventiviCaricati={p.setMostraRegistroPreventiviCaricati}
    preventivoRegistroEdit={p.preventivoRegistroEdit}
    setPreventivoRegistroEdit={p.setPreventivoRegistroEdit}
    preventivoRegistroCantiere={p.preventivoRegistroCantiere}
    setPreventivoRegistroCantiere={p.setPreventivoRegistroCantiere}
    preventivoRegistroNomeFile={p.preventivoRegistroNomeFile}
    setPreventivoRegistroNomeFile={p.setPreventivoRegistroNomeFile}
    preventivoRegistroImporto={p.preventivoRegistroImporto}
    setPreventivoRegistroImporto={p.setPreventivoRegistroImporto}
    preventivoRegistroNote={p.preventivoRegistroNote}
    setPreventivoRegistroNote={p.setPreventivoRegistroNote}
    ordinaPreventiviCampo={p.ordinaPreventiviCampo}
    ordinaPreventiviDirezione={p.ordinaPreventiviDirezione}
    setOrdinaPreventiviCampo={p.setOrdinaPreventiviCampo}
    setOrdinaPreventiviDirezione={p.setOrdinaPreventiviDirezione}
    ordinaRegistro={p.ordinaRegistro}
    parseImporto={p.parseImporto}
    formatMoney={p.formatMoney}
    generaExcelDaPreventivoAi={p.generaExcelDaPreventivoAi}
    approvaPreventivoAiECreaCantiere={p.approvaPreventivoAiECreaCantiere}
    salvaModificaRegistroPreventivo={p.salvaModificaRegistroPreventivo}
    eliminaPreventivoCantiere={p.eliminaPreventivoCantiere}
    setVociPreventivoAi={p.setVociPreventivoAi}
    setVociPreventivoAiOriginali={p.setVociPreventivoAiOriginali}
    setDescrizionePreventivoAi={p.setDescrizionePreventivoAi}
    setPreventivoAiGenerato={p.setPreventivoAiGenerato}
    setMostraRevisionePreventivoAi={p.setMostraRevisionePreventivoAi}
    mostraRevisionePreventivoAi={revisioneVisibile}
    preventivoAiGenerato={p.preventivoAiGenerato}
    pannelloRevisione={revisioneVisibile ? (
      <PreventivoManualeFocus occupata={p.preventivoOccupato} titolo="Revisione AI" contesto={preventivoRevisione?.nome_file || 'Registro · Preventivi'} etichettaRitorno={ingresso ? "← Torna al preventivo" : "← Torna al Registro"} onChiudi={() => p.setMostraRevisionePreventivoAi(false)}>
      {revisione > 0 && <p>Revisione {revisione} nel Registro</p>}
      {bloccato && <p>Revisione bloccata. Puoi generare il file salvato dal Registro.</p>}
      <PrezziRevisione key={preventivoRevisione?.id} versione={p.versioneCatalogo}>{(prezzi, inAttesa) => (
      <fieldset data-guida-scope="pr-revisione" disabled={inAttesa || p.preventivoOccupato || bloccato} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
      {preventivoRevisione?.natura !== 'integrativo' && preventivoRevisione?.origine_ai && !preventivoRevisione.approvato && p.preventivoRegistroEdit === String(preventivoRevisione.id) && <button data-guida="pr-approva-salva" data-visual-action="primary" type="button" onClick={() => p.approvaPreventivoAiECreaCantiere(preventivoRevisione, true)} style={{ ...p.buttonPrimary, backgroundColor: 'var(--ao-emphasis)', marginBottom: 16 }}><IconaApp nome="CircleCheck" /> Salva, approva e crea cantiere</button>}
      <RevisionePreventivoAiPanel confermaInCorso={inAttesa || p.preventivoOccupato || bloccato} key={preventivoRevisione?.id}
    prezziRiferimento={prezzi}
    memoriaRiferimento={p.memoriaRiferimento}
        messaggioAi={p.messaggioAi}
        descrizionePreventivoAi={p.descrizionePreventivoAi}
        setDescrizionePreventivoAi={p.setDescrizionePreventivoAi}
        vociPreventivoAi={p.vociPreventivoAi}
        setVociPreventivoAi={p.setVociPreventivoAi}
        vociPreventivoAiOriginali={p.vociPreventivoAiOriginali}
        calcolaMediaPrezziSimili={p.calcolaMediaPrezziSimili}
        verificaPrezzoAnomalo={p.verificaPrezzoAnomalo}
        formatMoney={p.formatMoney}
        miglioraVocePreventivoAi={p.miglioraVocePreventivoAi}
        salvaInMemoriaPrezzi={p.salvaInMemoriaPrezzi}
        generaExcelDefinitivoPreventivoAi={p.generaExcelDefinitivoPreventivoAi}
salvaRevisionePreventivoAi={p.salvaRevisionePreventivoAi}
        preventivoRegistroCantiere={p.preventivoRegistroCantiere}
        setMostraRevisionePreventivoAi={p.setMostraRevisionePreventivoAi}
        excelTable={p.excelTable}
        excelTh={p.excelTh}
        excelTd={p.excelTd}
        buttonPrimary={p.buttonPrimary}
        buttonSecondary={p.buttonSecondary}
      />
      </fieldset>
      )}</PrezziRevisione>
      </PreventivoManualeFocus>
    ) : null}
    excelBox={p.excelBox}
    excelToolbar={p.excelToolbar}
    excelTable={p.excelTable}
    excelTh={p.excelTh}
    excelTd={p.excelTd}
    excelInput={p.excelInput}
    buttonPrimary={p.buttonPrimary}
    buttonSecondary={p.buttonSecondary}
  />
</>}
{p.registroTab === 'rapportini' && (
  <RegistroRapportiniPanel
    rapportini={p.rapportini}
    registroCerca={p.registroCerca}
    ordinaRegistro={p.ordinaRegistro}
    ordinaRapportiniCampo={p.ordinaRapportiniCampo}
    ordinaRapportiniDirezione={p.ordinaRapportiniDirezione}
    setOrdinaRapportiniCampo={p.setOrdinaRapportiniCampo}
    setOrdinaRapportiniDirezione={p.setOrdinaRapportiniDirezione}
    rapportinoRegistroEdit={p.rapportinoRegistroEdit}
    rapportinoRegistroData={p.rapportinoRegistroData}
    setRapportinoRegistroData={p.setRapportinoRegistroData}
    rapportinoRegistroCantiere={p.rapportinoRegistroCantiere}
    setRapportinoRegistroCantiere={p.setRapportinoRegistroCantiere}
    rapportinoRegistroOperaio={p.rapportinoRegistroOperaio}
    setRapportinoRegistroOperaio={p.setRapportinoRegistroOperaio}
    rapportinoRegistroOre={p.rapportinoRegistroOre}
    setRapportinoRegistroOre={p.setRapportinoRegistroOre}
    rapportinoRegistroDescrizione={p.rapportinoRegistroDescrizione}
    setRapportinoRegistroDescrizione={p.setRapportinoRegistroDescrizione}
    salvaModificaRegistroRapportino={p.salvaModificaRegistroRapportino}
    annullaModificaRegistroRapportino={p.annullaModificaRegistroRapportino}
    preparaModificaRegistroRapportino={p.preparaModificaRegistroRapportino}
    eliminaRapportino={p.eliminaRapportino}
    excelBox={p.excelBox}
    excelToolbar={p.excelToolbar}
    excelTable={p.excelTable}
    excelTh={p.excelTh}
    excelTd={p.excelTd}
    excelInput={p.excelInput}
    buttonPrimary={p.buttonPrimary}
    buttonSecondary={p.buttonSecondary}
  />
)}
     {p.registroTab === 'timbrature' && (
  <RegistroTimbraturePanel
    queryRicerca={p.registroCerca}
    timbratureFiltrateRegistro={p.timbratureFiltrateRegistro}
    calcolaOre={p.calcolaOre}
    calcolaCostoTimbratura={p.calcolaCostoTimbratura}
    formatMoney={p.formatMoney}
    excelTable={p.excelTable}
    excelTh={p.excelTh}
    excelTd={p.excelTd}
    excelInput={p.excelInput}
    ordinaRegistro={p.ordinaRegistro}
    setOrdinaTimbratureCampo={p.setOrdinaTimbratureCampo}
    setOrdinaTimbratureDirezione={p.setOrdinaTimbratureDirezione}
    ordinaTimbratureCampo={p.ordinaTimbratureCampo}
    ordinaTimbratureDirezione={p.ordinaTimbratureDirezione}
    timbraturaRegistroEdit={p.timbraturaRegistroEdit}
    timbraturaRegistroData={p.timbraturaRegistroData}
    setTimbraturaRegistroData={p.setTimbraturaRegistroData}
    timbraturaRegistroOperaio={p.timbraturaRegistroOperaio}
    setTimbraturaRegistroOperaio={p.setTimbraturaRegistroOperaio}
    timbraturaRegistroCantiere={p.timbraturaRegistroCantiere}
    setTimbraturaRegistroCantiere={p.setTimbraturaRegistroCantiere}
    timbraturaRegistroEntrata={p.timbraturaRegistroEntrata}
    setTimbraturaRegistroEntrata={p.setTimbraturaRegistroEntrata}
    timbraturaRegistroUscita={p.timbraturaRegistroUscita}
    setTimbraturaRegistroUscita={p.setTimbraturaRegistroUscita}
    timbraturaRegistroPausa={p.timbraturaRegistroPausa}
    setTimbraturaRegistroPausa={p.setTimbraturaRegistroPausa}
    operaiAnagrafica={p.operaiAnagrafica}
    cantieri={p.cantieri}
    calcolaOreTimbratura={p.calcolaOreTimbratura}
    salvaModificaRegistroTimbratura={p.salvaModificaRegistroTimbratura}
    annullaModificaRegistroTimbratura={p.annullaModificaRegistroTimbratura}
    preparaModificaRegistroTimbratura={p.preparaModificaRegistroTimbratura}
    eliminaTimbratura={p.eliminaTimbratura}
    buttonPrimary={p.buttonPrimary}
    buttonSecondary={p.buttonSecondary}
  />
)}

      {p.registroTab === 'pagamenti-operai' && (
  <RegistroPagamentiOperaiPanel
    pagamentiOperai={p.pagamentiOperai}
    registroCerca={p.registroCerca}
    formatMoney={p.formatMoney}
    ordinaRegistro={p.ordinaRegistro}
    ordinaPagamentiCampo={p.ordinaPagamentiCampo}
    ordinaPagamentiDirezione={p.ordinaPagamentiDirezione}
    setOrdinaPagamentiCampo={p.setOrdinaPagamentiCampo}
    setOrdinaPagamentiDirezione={p.setOrdinaPagamentiDirezione}
    pagamentoOperaioRegistroEdit={p.pagamentoOperaioRegistroEdit}
    pagamentoOperaioRegistroNome={p.pagamentoOperaioRegistroNome}
    setPagamentoOperaioRegistroNome={p.setPagamentoOperaioRegistroNome}
    pagamentoOperaioRegistroImporto={p.pagamentoOperaioRegistroImporto}
    setPagamentoOperaioRegistroImporto={p.setPagamentoOperaioRegistroImporto}
    pagamentoOperaioRegistroData={p.pagamentoOperaioRegistroData}
    setPagamentoOperaioRegistroData={p.setPagamentoOperaioRegistroData}
    pagamentoOperaioRegistroMetodo={p.pagamentoOperaioRegistroMetodo}
    setPagamentoOperaioRegistroMetodo={p.setPagamentoOperaioRegistroMetodo}
    pagamentoOperaioRegistroNota={p.pagamentoOperaioRegistroNota}
    setPagamentoOperaioRegistroNota={p.setPagamentoOperaioRegistroNota}
    salvaModificaRegistroPagamentoOperaio={p.salvaModificaRegistroPagamentoOperaio}
    annullaModificaRegistroPagamentoOperaio={p.annullaModificaRegistroPagamentoOperaio}
    preparaModificaRegistroPagamentoOperaio={p.preparaModificaRegistroPagamentoOperaio}
    eliminaPagamentoOperaio={p.eliminaPagamentoOperaio}
    excelBox={p.excelBox}
    excelToolbar={p.excelToolbar}
    excelTable={p.excelTable}
    excelTh={p.excelTh}
    excelTd={p.excelTd}
    excelInput={p.excelInput}
    buttonPrimary={p.buttonPrimary}
    buttonSecondary={p.buttonSecondary}
  />
)}
{p.registroTab === 'fatture-fornitori' && (
  <RegistroFattureFornitoriPanel
    cardStyle={p.cardStyle}
    buttonPrimary={p.buttonPrimary}
    buttonSecondary={p.buttonSecondary}
    excelTable={p.excelTable}
    excelTh={p.excelTh}
    excelTd={p.excelTd}
    excelBox={p.excelBox}
    cantieri={p.cantieri}
    fattureFornitori={p.fattureFornitori}
    fattureOrdinate={p.fattureOrdinate}
    righeFatturaDaAssegnare={p.righeFatturaDaAssegnare}
    righeFatturaAperta={p.righeFatturaAperta}
    fatturaNomeFile={p.fatturaNomeFile}
    fatturaFornitore={p.fatturaFornitore}
    fatturaPartitaIva={p.fatturaPartitaIva}
    fatturaNumero={p.fatturaNumero}
    fatturaData={p.fatturaData}
    cantiereMassivoFattura={p.cantiereMassivoFattura}
    categoriaMassivaFattura={p.categoriaMassivaFattura}
    statoRegistroFornitori={p.statoRegistroFornitori}
    aggiornaRegistroFornitori={p.aggiornaRegistroFornitori}
    azzeraFiltriFornitori={azzeraFiltriFornitori}
    azzeraDateFornitori={() => { setFornitoriDa(''); setFornitoriA('') }}
    fornitoriDa={fornitoriDa}
    fornitoriA={fornitoriA}
    filtroFattureFornitore={p.filtroFattureFornitore}
    filtroFattureStato={p.filtroFattureStato}
    fatturaApertaId={p.fatturaApertaId}
    nascondiCantieriConclusiFatture={p.nascondiCantieriConclusiFatture}
    larghezzaDescrizioneFattura={p.larghezzaDescrizioneFattura}
    setFatturaFornitore={p.setFatturaFornitore}
    setFatturaPartitaIva={p.setFatturaPartitaIva}
    setFatturaNumero={p.setFatturaNumero}
    setFatturaData={p.setFatturaData}
    setFatturaTotale={p.setFatturaTotale}
    setFatturaNomeFile={p.setFatturaNomeFile}
    setFatturaTipoFile={p.setFatturaTipoFile}
    setFatturaTestoOriginale={p.setFatturaTestoOriginale}
    setRigheFatturaDaAssegnare={p.setRigheFatturaDaAssegnare}
    setRigheFatturaAperta={p.setRigheFatturaAperta}
    setCantiereMassivoFattura={p.setCantiereMassivoFattura}
    setCategoriaMassivaFattura={p.setCategoriaMassivaFattura}
    setFatturaApertaId={p.setFatturaApertaId}
    setNascondiCantieriConclusiFatture={p.setNascondiCantieriConclusiFatture}
    setLarghezzaDescrizioneFattura={p.setLarghezzaDescrizioneFattura}
    caricaFatturaXml={p.caricaFatturaXml}
    caricaFatturaPdf={p.caricaFatturaPdf}
    caricaFattureFornitori={p.caricaFattureFornitori}
    importaFatturaSilenziosa={p.importaFatturaSilenziosa}
    numeroXml={p.numeroXml}
    formatMoney={p.formatMoney}
    salvaFatturaFornitore={p.salvaFatturaFornitore}
    ordineFatture={p.ordineFatture}
    ordinaFatture={p.ordinaFatture}
    apriFatturaFornitore={p.apriFatturaFornitore}
    eliminaFatturaFornitore={p.eliminaFatturaFornitore}
    salvaModificheFatturaAperta={p.salvaModificheFatturaAperta}
  />
)}
     {p.registroTab === 'fatture-emesse' && (
  <FattureEmessePanel
    fattureEmesseOrdinate={p.fattureEmesseOrdinate}
    filtroFattureEmesse={p.filtroFattureEmesse}
    setFiltroFattureEmesse={p.setFiltroFattureEmesse}
    setNuovaFatturaEmessa={p.setNuovaFatturaEmessa}
    setPopupNuovaFatturaEmessa={p.setPopupNuovaFatturaEmessa}
    setFatturaEmessaAperta={p.setFatturaEmessaAperta}
    caricaFatturaEmessaPdf={p.caricaFatturaEmessaPdf}
    caricaFattureEmesse={p.caricaFattureEmesse}
    ordinaFattureEmesse={p.ordinaFattureEmesse}
    formatMoney={p.formatMoney}
    cardStyle={p.cardStyle}
    inputStyle={p.inputStyle}
    excelTable={p.excelTable}
    excelTh={p.excelTh}
    excelTd={p.excelTd}
    buttonPrimary={p.buttonPrimary}
    buttonSecondary={p.buttonSecondary}
  />
)}

      <FattureEmessePopupLayer
  popupNuovaFatturaEmessa={p.popupNuovaFatturaEmessa}
  nuovaFatturaEmessa={p.nuovaFatturaEmessa}
  setNuovaFatturaEmessa={p.setNuovaFatturaEmessa}
  setPopupNuovaFatturaEmessa={p.setPopupNuovaFatturaEmessa}
  salvaNuovaFatturaEmessa={p.salvaNuovaFatturaEmessa}
  fatturaEmessaAperta={p.fatturaEmessaAperta}
  setFatturaEmessaAperta={p.setFatturaEmessaAperta}
  aggiornaFatturaEmessa={p.aggiornaFatturaEmessa}
  eliminaFatturaEmessa={p.eliminaFatturaEmessa}
  cantieri={p.cantieri}
  statoCantieri={p.statoCantieri}
  formatMoney={p.formatMoney}
  inputStyle={p.inputStyle}
  buttonPrimary={p.buttonPrimary}
  buttonSecondary={p.buttonSecondary}
/>
    </section>
  )
}
