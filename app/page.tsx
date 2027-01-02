'use client'

import type { User } from '@supabase/supabase-js'
import AccessoArtecna, { ingressoDaLink } from './components/AccessoArtecna'
import AvvioArtecna from './components/avvio/AvvioArtecna'
import AccessoTraffico, { PulsanteTraffico } from './components/avvio/AccessoTraffico'
import BackupOnline from './components/avvio/BackupOnline'
import { Phone } from 'lucide-react'
import { ContestoChiamate, useRegistroChiamate } from './hooks/useChiamate'
import { leggiRigheApertura, type RigaApertura } from './engines/fatture/aperturaFornitore'
import { sincronizzaAvvio } from './hooks/sincronizzaAvvio'
import { osservaRientro } from './hooks/rientro'
import { preparaAnteprimeSopralluogo } from './components/preparaAnteprimeSopralluogo'
import { ChiamateHome, FinestraChiamate } from './components/RegistroChiamate'
import { useAgendaRegistro } from './components/agenda/useAgendaRegistro'
import { useNavigazionePiano } from './hooks/useNavigazionePiano'
import type { SpesaImpresa } from './components/CostiGeneraliImpresaSummary'
import { QuotePersonali, useQuotePersonali } from './hooks/useQuotePersonali'
import { costiAziendali, ERRORE_QUOTE, soloAziendali } from './engines/fatture/quotePersonali'
import { useRegistroFornitori } from './hooks/useRegistroFornitori'
import { cambiaOrdineFatture, leggiOrdineFatture, type CampoFatture } from './engines/fatture/ordineFattureFornitori'
import { IconaApp } from './design/IconaApp'
import ApplicationNavigation, { NavigationNotifications } from './navigation/ApplicationNavigation'
import { NavIcon, NavChevron } from './navigation/NavIcon'
import { navigationLabel } from './navigation/catalog'
import VociMenu, { useVociPersonali } from './navigation/VociMenu'
import PersonalizzaVoci from './navigation/PersonalizzaVoci'
import { AppearanceLauncher } from './design/theme/AppearanceSettings'
import AccontoCompilazioneVista from './components/AccontoCompilazioneVista'
import RapportinoDesktopDialogV1 from './components/RapportinoDesktopDialogV1'
import type { PropostaAttivita } from './engines/rapportini/daAttivita'
import PreflightEliminazioneDialog from './components/PreflightEliminazioneDialog'
import { richiediPreflight, eliminazioneConsentita, type EsitoPreflight } from './utils/preflightEliminazione'

import { leggiAnteprimaXml, leggiMetadatiFiscali } from './engines/fatture/documento-fiscale'
import type { AnteprimaFattura } from './engines/fatture/import-documenti'
import { modificaERicarica, EVENTO_FATTURE_AGGIORNATE, type ModificheFattura, type EsitoModifica, type StatoCantieri } from './engines/contabilita-ditta/modificaFattura'
import QuadernoProgettiPanel from './components/QuadernoProgettiPanel'
import { sopralluoghiDelCantiere, sopralluogoDiretto } from './lib/navigazioneQuadernoCantiere'
import { preservaPerimetroMiglioraTesto, messaggioPerimetro } from './utils/perimetroMiglioraTesto'
import { chiaveAnalisiVoce } from './components/AnalisiPrezzoVoce'
import { contabilizzaManodopera } from './engines/economia/contabilitaManodopera'

import type { EsitoArchiviazionePreventivo } from './components/DocumentiCantierePanel'

import { eliminaPreventivoConFile, eliminaFilePreventivi, messaggioEliminazione } from './utils/eliminazionePreventivo'

import { leggiComputoPdf } from './engines/document-intelligence/computo-ocr'
import { confermaMisura, segnalaScansione, type CorrezioneScansione, controlloRichiesto, fogliRipetuti, sommaComputo, totaleFogliComputo } from './engines/document-parser/controllo-computo'
import { useFogliComputo } from './components/useFogliComputo'
import { parsePreventivoItems, type VoceAnalizzata } from './engines/document-intelligence/preventivo-items'
import { creaVoceAnalizzataExcel, totaleVoceAnalizzata } from './engines/document-parser/voci-analizzate'

import { attribuzioneCosto, baseContrattuale, calcolaGestione, chiaveContratto, contrattoAggiornato, creaLettoreContratti, type StatoVarianti } from './engines/economia/contrattiAggiornati'
import { accontiCaricati, selezionaAcconti } from './engines/economia/accontiCantiere'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ChangeEvent } from 'react'
import type { RigaMaterialeFatturaStorico } from './utils/suggerimentiMateriali'
import { calcolaAttrezzoManuale } from './utils/attrezzoManuale'
import type { RigaAttrezzaturaFatturaStorico } from './utils/suggerimentiAttrezzature'
import Webcam from 'react-webcam'
import SignatureCanvas from 'react-signature-canvas'
import ExcelJS from 'exceljs'
import { compilaVociExcelPreventivo, totaleVociExcel } from './engines/preventivo/excel-layout'
import { salvaVersione, leggiConfermato, verificaImporto, registraEsportazione, numeroRevisione, approvazioneInCorso, approvaConCantiere } from './engines/preventivo/salvataggio'
import { saveAs } from 'file-saver'
import { useGestione, useIntestazione } from './modello/Contesto'
import { Festivi } from './schedule/Festivi'
import CampiData from './schedule/CampiData'
import { ImpostazioniFestivi } from './schedule/ImpostazioniFestivi'
import { daIndirizzo, iniziale, italia, leggiCalendari, sedeArtecna, type Calendari } from './schedule/festivita'
import { testataPdf } from './modello/documenti'
import CreaPreventivoPanel from './components/CreaPreventivoPanel'
import VistaQuaderno3D from './components/quaderno/VistaQuaderno3D'
import PianiSicurezza from './components/PianiSicurezza'
import PreventivoManualePanel from './components/PreventivoManualePanel'
import PreventivoManualeFocus from './components/PreventivoManualeFocus'
import { supabase } from '../lib/supabaseClient'
import { richiestaAI } from '../lib/richiestaAI'
import BackupFoto from './components/BackupFoto'
import { useFotoCantiere } from './hooks/useFotoCantiere'
import { StatoElencoFoto } from './components/FotoCantiereDifferita'
import { useAccontiCantiere } from './hooks/useAccontiCantiere'
import jsPDF from 'jspdf'
import * as XLSX from 'xlsx'
import Tesseract from 'tesseract.js'
import JSZip from 'jszip'
import { cleanDictationText } from './utils/cleanDictationText'
import type { OperaioRapportinoInput } from './types'
import { preparaOperaiRapportino, calcolaOreNetteTimbratura } from './utils/rapportinoOperai'
import { applicaOperaiRiconosciuti, type PropostaOperaioRiconosciuto } from './utils/applicaOperaiRiconosciuti'
import PopupModificaTimbratura from './components/PopupModificaTimbratura'
import StatCard from './components/StatCard'
import ControlloRapportini from './components/ControlloRapportini'
import CentroNotifiche, { BadgeNotifiche, type DestinazioneRapportino } from './components/CentroNotifiche'
import EconomiaGeneralePanel from './components/EconomiaGeneralePanel'
import { creaVociPreventivoDaDocumento } from './engines/preventivo-from-document'
import { createPreventivoRevision } from './engines/preventivo'
import { contestoSopralluogo } from './engines/preventivo-generation/contesto'
import PriceImportPanel from './components/PriceImportPanel'
import ListinoArtecnaPanel from './components/ListinoArtecnaPanel'
import PrezzarioSic24Panel from './components/PrezzarioSic24Panel'
import {
  parseExcelDocument,
} from './engines/document-parser'

import {
  buildDocumentInsights,
  buildDocumentProfileFromText,
  buildDocumentWorkflowIntent,
  classifyDocument,
  extractDocumentTotalDetailed,
  type DocumentActionId,
  type DocumentInsights,
  type DocumentKind,
} from './engines/document-intelligence'
import { leggiCatalogo, invalidaCatalogo } from './engines/price-resolution/catalogo'
import { creaMotorePrezzi, riferimentiSopralluogo } from './engines/price-resolution/motore-prezzi'
import { creaConfrontoMemoria } from './engines/price-resolution/revisione-ai'
import { leggiStoricoPrezzi } from './engines/price-resolution/storico-prezzi'
import { preparaBozzaDocumento } from './engines/price-resolution/proposte-documento'
import type { StatoProgressoOperazione, ProgressoGenerazioneDocumento } from './components/ProgressoOperazione'
import { completaBozzaConStime } from './engines/price-resolution/stima-documento-ai'
import { headerModelloAi, modelliAiSelezionabili, normalizzaModelloAi } from './lib/modelloAi'


import PopupModificaOperaio from './components/PopupModificaOperaio'
import FiltroPeriodoEconomia from './components/FiltroPeriodoEconomia'
import CostoPerCantiereOggiPanel from './components/CostoPerCantiereOggiPanel'
import FotoFullscreenModal from './components/FotoFullscreenModal'

import OperaioForm from './components/OperaioForm'
import OperaioCard from './components/OperaioCard'
import OperaiList from './components/OperaiList'
import RapportiniPanel from './components/RapportiniPanel'
import SopralluoghiContainer from './components/SopralluoghiContainer'
import FotoCantiereAnteprime from './components/FotoCantiereAnteprime'
import FotoCantiereCategoriaModal from './components/FotoCantiereCategoriaModal'
import FotoCantiereGallery from './components/FotoCantiereGallery'
import FotoCantiereToolbar from './components/FotoCantiereToolbar'
import ImportaESposta from './components/ImportaESposta'
import FotoCantiereCamera from './components/FotoCantiereCamera'
import type { Dispatch, RefObject, SetStateAction } from 'react'
import FotoCantiereFiltri from './components/FotoCantiereFiltri'
import FotoCantiereForm from './components/FotoCantiereForm'
import SopralluogoForm from './components/SopralluogoForm'
import SopralluoghiList from './components/SopralluoghiList'
import SopralluogoDettaglioHeader from './components/SopralluogoDettaglioHeader'
import SopralluogoFirmaCliente from './components/SopralluogoFirmaCliente'
import SopralluogoAppunti from './components/SopralluogoAppunti'
import { fotoDocumentoSopralluogo } from './components/fotoSopralluogoSuRichiesta'
import PopupFotoSopralluogo from './components/PopupFotoSopralluogo'
import SopralluogoAzioniPreventivo from './components/SopralluogoAzioniPreventivo'
import SopralluogoFotoPreventivo from './components/SopralluogoFotoPreventivo'
import SopralluogoToolbar from './components/SopralluogoToolbar'
import SopralluogoGestioneFoto from './components/SopralluogoGestioneFoto'
import SopralluogoDettaglio from './components/SopralluogoDettaglio'
import RegistroTimbraturePanel from './components/RegistroTimbraturePanel'
import RegistroPagamentiOperaiPanel from './components/RegistroPagamentiOperaiPanel'
import RegistroRapportiniPanel from './components/RegistroRapportiniPanel'
import RegistroCantieriPanel from './components/RegistroCantieriPanel'
import ClassificazioneCantiereForm, { type SalvaClassificazione } from './components/ClassificazioneCantiereForm'
import { gruppoHome, gruppiHome, riepilogoContrattiHome } from './engines/economia/classificazioneCantieri'
import RegistroPreventiviPanel from './components/RegistroPreventiviPanel'
import RevisionePreventivoAiPanel from './components/RevisionePreventivoAiPanel'
import FattureEmessePanel from './components/FattureEmessePanel'
import PopupNuovaFatturaEmessa from './components/PopupNuovaFatturaEmessa'
import PopupDettaglioFatturaEmessa from './components/PopupDettaglioFatturaEmessa'
import RegistroFattureFornitoriPanel from './components/RegistroFattureFornitoriPanel'
import { verificaFatturaLegacy, messaggioAssegnazione } from './engines/economia/fattureMateriali'
import { creaSalvataggioDocumento } from './engines/fatture/classificazioneDocumento'
import PopupFotoRapportino from './components/PopupFotoRapportino'
import PopupOperaiRapportino from './components/PopupOperaiRapportino'
import PopupFotoRapportinoAperte from './components/PopupFotoRapportinoAperte'
import RegistroHeaderToolbar from './components/RegistroHeaderToolbar'
import AttivitaPanel from './components/AttivitaPanel'
import { reportHours } from './components/planningHours'
import AgendaContainer from './components/agenda/AgendaContainer'
import SopralluoghiPanel from './components/SopralluoghiPanel'
import FattureEmessePopupLayer from './components/FattureEmessePopupLayer'
import RegistroPanel from './components/RegistroPanel'
import PreventivoSopralluogoFocus from './components/PreventivoSopralluogoFocus'
import PdfSopralluogoFocus, { type ContestoPdfSopralluogo } from './components/PdfSopralluogoFocus'
import { impostaPreventivoContrattuale } from './utils/preventivoContrattuale'
import CantieriElencoPanel from './components/CantieriElencoPanel'
import CantieriSchedaPanel from './components/CantieriSchedaPanel'
import CantieriAnalisiDocumentoPanel from './components/CantieriAnalisiDocumentoPanel'


import PagamentiContainer from './components/PagamentiContainer'
import PresenzeCostiOperaiPanel from './components/PresenzeCostiOperaiPanel'
import { salvaPrivate, eliminaPrivata, leggiPrivata, controllaDestinazione } from './engines/photo-storage/privato'
import { leggiStorico } from './engines/photo-storage/leggiStorico'
import { preparaSelezioneFoto, unisciFoto, confrontaArchivio, salvaFotoGalleria } from './engines/photo-storage/selezione'
import { contestoUploadFotoCantiere, fotoNelCantiere } from './engines/photo-storage/cantiere-context'
import PresenzaManualePanel from './components/PresenzaManualePanel'
import FiltroPresenzeCostiPanel from './components/FiltroPresenzeCostiPanel'
import PresenzePeriodoSummaryPanel from './components/PresenzePeriodoSummaryPanel'
import DettaglioPresenzeOggiPanel from './components/DettaglioPresenzeOggiPanel'
import HomePresenzeCostiCard from './components/HomePresenzeCostiCard'
import HomeTimbratureCard from './components/HomeTimbratureCard'
import HomeAnagraficaOperaiCard from './components/HomeAnagraficaOperaiCard'
import HomeRapportiniCard from './components/HomeRapportiniCard'
import HomePagamentiOperaiCard from './components/HomePagamentiOperaiCard'
import HomePagamentiFornitoriCard from './components/HomePagamentiFornitoriCard'
import HomeEconomiaGeneraleCard from './components/HomeEconomiaGeneraleCard'
import OperaiContainer from './components/OperaiContainer'


import EconomiaGeneraleKpiPanel from './components/EconomiaGeneraleKpiPanel'
import UtileNettoImpresaContainer from './components/UtileNettoImpresaContainer'
import EconomiaSpeseImpresaPanel from './components/EconomiaSpeseImpresaPanel'
import SalDettagliatoPanel from './components/SalDettagliatoPanel'
import AccontiEconomiaPanel from './components/AccontiEconomiaPanel'
import RiepilogoCostiEconomiaPanel from './components/RiepilogoCostiEconomiaPanel'
import CantieriEconomiaPanel from './components/CantieriEconomiaPanel'
import { IntestazioneSezioneFascicolo } from './components/FascicoloCantiereContainer'
import HomeDashboardPanel from './components/HomeDashboardPanel'


import type {
  Cantiere,
  Rapportino,
  FotoCantiere,
  Operaio,
  Timbratura,
  PreventivoCantiere,
  PagamentoOperaio,
  PagamentoFornitore,
} from './types'

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
PieChart,
Pie,
 Legend,
} from 'recharts'







type Sopralluogo = {
  id?: string
  cliente: string
  telefono?: string
  indirizzo?: string
  geolocalizzazione?: string
  data_sopralluogo?: string
  tipo_lavoro?: string
  note?: string
  stato?: string
  firma_cliente?: string
  preventivo_accettato?: boolean
  data_inizio_lavori?: string
  created_at?: string
ora_appuntamento?: string
promemoria?: string
}


type FotoSopralluogo = {
  id?: string
  sopralluogo_id?: string
  nota?: string
  immagine_base64: string
  tag?: string
  includi_preventivo?: boolean
  created_at?: string
}







type PrezzoarioSicilia = {
  id?: string
  codice?: string
  descrizione: string
  unita_misura?: string
  prezzo_unitario?: number
  categoria?: string
  fonte?: string
  anno?: number
  provincia?: string
}

type MaterialeCantiere = {
  fattura_riga_id?: string | null
  cantiere_id?: string | null
  id?: string
  cantiere: string
  descrizione?: string
  quantita?: number
  prezzo_unitario?: number
  totale?: number
  fornitore?: string
  data_documento?: string
  nome_file?: string
  created_at?: string

file_url?: string | null
  file_path?: string | null
  file_tipo?: string | null
  anteprima_testo?: string | null
}

type MemoriaPrezzo = {
  id?: string
  descrizione: string
  categoria?: string
  unita_misura?: string
  prezzo_unitario?: number
  prezzo_totale?: number
  quantita?: number
  cantiere?: string
  fonte?: string
  provincia?: string
  note?: string
  creato_il?: string
}

type FatturaFornitore = {
  id?: string
  fornitore?: string
  partita_iva?: string
  numero_fattura?: string
  data_fattura?: string
  data_ricezione?: string
  tipo_documento?: string
  importo_totale?: number
  nome_file?: string
  tipo_file?: string
  xml_testo?: string
  pdf_testo?: string
  stato?: string
  note?: string
  created_at?: string
}

type RigaFatturaDaAssegnare = {
  numero_riga: number
  descrizione: string
  quantita: number
  prezzo_unitario: number
  unita_misura?: string
  aliquota_iva?: number
  totale_riga: number
  cantiere: string
categoria_economica?: string
}


type AttrezzoCantiere = {
  cantiere_id?: string | null
  id?: string
  cantiere: string
  descrizione?: string
  categoria?: string
  quantita?: number
  prezzo_unitario?: number
  totale?: number
  fornitore?: string
  data_documento?: string
  nome_file?: string
  nota?: string
  created_at?: string

file_url?: string | null
  file_path?: string | null
  file_tipo?: string | null
  anteprima_testo?: string | null
}

const normalizzaQuantitaPreventivoAi = (valore: unknown): number | null => {
  if (valore === undefined || valore === null ||
      (typeof valore === 'string' && valore.trim() === '')) return 1
  if (typeof valore !== 'number' && typeof valore !== 'string') return null
  const numero = Number(valore)
  return Number.isFinite(numero) ? numero : null
}

const mappaContrattiVuota = new Map<string, StatoVarianti>()
const nessunoStatoContratti = () => mappaContrattiVuota
const nessunaIscrizioneContratti = () => () => {}

export default function Home() {
  return (
    <AvvioArtecna daLink={ingressoDaLink}>
      <AccessoArtecna>
        {utente => <AccessoTraffico key={utente.id} db={supabase} utente={utente.id}>
          <AppAutenticata key={utente.id} utente={utente} />
        </AccessoTraffico>}
      </AccessoArtecna>
    </AvvioArtecna>
  )
}

function AppAutenticata({ utente }: { utente: User }) {
  const modelloDocumenti = useIntestazione()
  const calendarioArtecna = useGestione()?.originale
  const zonaSede = useMemo(() => daIndirizzo(modelloDocumenti.modello?.indirizzo) ?? (calendarioArtecna ? sedeArtecna : italia),
    [modelloDocumenti.modello?.indirizzo, calendarioArtecna])
  const [festiviSalvati, impostaFestivi] = useState<Calendari | null>(null)
  const [festiviPronti, abilitaFestivi] = useState(false)
  const [configuraFestivi, apriFestivi] = useState(false)
  const festivi = useMemo(() => festiviSalvati ?? iniziale(zonaSede), [festiviSalvati, zonaSede])
  const { consentita, richiedi, sezioneAttiva, setSezioneAttiva, registroTab, setRegistroTab,
    pagineAperte, setPagineAperte } = useNavigazionePiano()
  const { scegliFogli, dialogoFogli } = useFogliComputo()
const coloreUtile = (utile: number, preventivo: number) => {
  if (preventivo === 0) return '#111827'

  const margine = (utile / preventivo) * 100

  if (utile < 0) return 'red'            // perdita
  if (margine < 10) return '#f59e0b'     // basso margine
  return 'green'                         // buono
}



 
const caricaMemoriaPrezzi = async () => {
  const { data, error } = await supabase
    .from('memoria_prezzi')
    .select('*')
    .order('creato_il', { ascending: false })

  if (error) {
    alert('Errore caricamento memoria prezzi: ' + error.message)
    return
  }

  setMemoriaPrezzi(data || [])
}


const formatEuro = (valore: string) => {
  if (!valore) return ''

  const pulito = valore
    .replace(/\./g, '')
    .replace(',', '.')
    .replace(/[^\d.]/g, '')

  const numero = parseFloat(pulito)

  if (isNaN(numero)) return ''

  return numero.toLocaleString('it-IT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) + ' €'
}
const ordinaBilancioCantiere = (campo: string) => {
  if (ordineBilancioCampo === campo) {
    setOrdineBilancioDirezione(
      ordineBilancioDirezione === 'asc' ? 'desc' : 'asc'
    )
  } else {
    setOrdineBilancioCampo(campo)
    setOrdineBilancioDirezione('asc')
  }
}


 
const ordinaSpeseImpresa = (campo: string) => {
  if (ordineSpeseCampo === campo) {
    setOrdineSpeseDirezione(
      ordineSpeseDirezione === 'asc'
        ? 'desc'
        : 'asc'
    )
  } else {
    setOrdineSpeseCampo(campo)
    setOrdineSpeseDirezione('asc')
  }
}

const ordinaMateriali = (campo: string) => {
  if (ordineMaterialiCampo === campo) {
    setOrdineMaterialiDirezione(
      ordineMaterialiDirezione === 'asc' ? 'desc' : 'asc'
    )
  } else {
    setOrdineMaterialiCampo(campo)
    setOrdineMaterialiDirezione('asc')
  }
}


const ordinaFattureEmesse = (campo: string) => {
  if (ordineFattureEmesseCampo === campo) {
    setOrdineFattureEmesseDirezione(
      ordineFattureEmesseDirezione === 'asc' ? 'desc' : 'asc'
    )
  } else {
    setOrdineFattureEmesseCampo(campo)
    setOrdineFattureEmesseDirezione('asc')
  }
}


const statoFornitore = (p: PagamentoFornitore) => {
  const totale = Number(p.importo_totale || 0)
  const pagato = Number(p.importo_pagato || 0)
  const residuo = totale - pagato

  if (residuo <= 0) return 'pagato'
  if (p.data_scadenza && p.data_scadenza < oggi) return 'scaduto'
  if (pagato > 0 && residuo > 0) return 'parziale'

  return 'da pagare'
}


const coloreStatoFornitore = (stato: string) => {
  if (stato === 'pagato') return 'green'
  if (stato === 'parziale') return '#f59e0b'
  if (stato === 'scaduto') return 'red'
  return '#111827'
}


const dettaNoteLavoro = () => {
  avviaDettatura((testo) => {
    setNote((prev) => prev ? prev + ' ' + testo : testo)
  })
}

const dettaNoteFoto = () => {
  avviaDettatura((testo) => {
    setNotaFotoRapportino((prev) => prev ? prev + ' ' + testo : testo)
  })
}

const dettaMateriali = () => {
  avviaDettatura((testo) => {
    setMateriali((prev) => prev ? prev + ' ' + testo : testo)
  })
}

const firmaRef = useRef<any>(null)

const [oraSopralluogo, setOraSopralluogo] =
  useState('')


const [ordineOperai, setOrdineOperai] =
  useState<'data' | 'operaio' | 'entrata' | 'uscita' | 'ore' | 'costo'>('data')

const [direzioneOperai, setDirezioneOperai] =
  useState<'asc' | 'desc'>('desc')

const [ordinaCantieriCampo, setOrdinaCantieriCampo] =
  useState<'nome' | 'preventivo' | 'inizio' | 'fine' | 'concluso'>('inizio')
const [ordinaCantieriDirezione, setOrdinaCantieriDirezione] =
  useState<'asc' | 'desc'>('asc')

const [promemoriaSopralluogo, setPromemoriaSopralluogo] =
  useState('')
const [paginaFullscreen, setPaginaFullscreen] =
  useState<number | null>(null)

const [altezzaFirma, setAltezzaFirma] = useState(260)


const [firmaCliente, setFirmaCliente] =
  useState<string>('')
const [
  mostraCantieriConclusiFatture,
  setMostraCantieriConclusiFatture,
] = useState(false)
const [mostraRegistroPreventiviCaricati, setMostraRegistroPreventiviCaricati] =
  useState(false)
const [mostraQuaderno3D, setMostraQuaderno3D] = useState(false)
const [mostraTavolozzaFirma, setMostraTavolozzaFirma] = useState(false)
const [mostraFirmaCliente, setMostraFirmaCliente] =
  useState(false)
const [mostraFotoSopralluogo, setMostraFotoSopralluogo] =
  useState(false)
const [mostraGestioneFotoSopralluogo, setMostraGestioneFotoSopralluogo] =
  useState(false)

const [mostraFotoPreventivoSopralluogo, setMostraFotoPreventivoSopralluogo] =
  useState(false)
const [mostraStoricoAi, setMostraStoricoAi] = useState(false)
const [modelloAiPredefinito, setModelloAiPredefinito] =
  useState(() => normalizzaModelloAi())
const [salvataggioModelloAi, setSalvataggioModelloAi] = useState(false)
const [impostazioniLettePer, setImpostazioniLettePer] = useState<string | null>(null)
const [coloreFirma, setColoreFirma] = useState('black')
const [spessoreFirma, setSpessoreFirma] = useState(2)
const [cercaMaterialeManuale, setCercaMaterialeManuale] =
  useState('')
const [mostraAppuntiSopralluogo, setMostraAppuntiSopralluogo] = useState(false)
const [pagineAppunti, setPagineAppunti] = useState<string[]>([''])
const appuntiRefs = useRef<any[]>([])
const [memoriaPrezzi, setMemoriaPrezzi] = useState<MemoriaPrezzo[]>([])
const memoriaPrezziValidi = useMemo(() => memoriaPrezzi.filter(
  (riga): riga is MemoriaPrezzo & { prezzo_unitario: number } =>
    typeof riga.prezzo_unitario === 'number' && Number.isFinite(riga.prezzo_unitario),
), [memoriaPrezzi])
const [versioneCatalogo, setVersioneCatalogo] = useState(0)
const [ricercaMemoriaPrezzi, setRicercaMemoriaPrezzi] = useState('')
const [suggerimentoPrezzoAI, setSuggerimentoPrezzoAI] = useState('')
const [larghezzaDescrizioneFattura, setLarghezzaDescrizioneFattura] =
  useState(() => {
    if (typeof window !== 'undefined') {
      return Number(
        localStorage.getItem('larghezza_descrizione_fattura') || 320
      )
    }

    return 320
  })


const [sopralluogoModificaId, setSopralluogoModificaId] =
  useState<string | null>(null)

const [sopralluogoAperto, setSopralluogoAperto] =
  useState<Sopralluogo | null>(null)
const [mostraElencoSopralluoghi, setMostraElencoSopralluoghi] =
  useState(false)
const [preventivoGeneratoId, setPreventivoGeneratoId] =
  useState<string | null>(null)

const [popupCategoriaFotoCantiere, setPopupCategoriaFotoCantiere] =
  useState(false)
const [categoriaFotoDaSalvare, setCategoriaFotoDaSalvare] =
  useState('durante')

const [popupMappaSopralluogo, setPopupMappaSopralluogo] = useState(false)
const [puntoMappaSopralluogo, setPuntoMappaSopralluogo] =
  useState<{ lat: number; lng: number } | null>(null)
const [popupFotoCantiere, setPopupFotoCantiere] = useState(false)
const [fotoRapportinoFullscreen, setFotoRapportinoFullscreen] =
  useState(false)
const [fotoCantiereTemp, setFotoCantiereTemp] = useState<string[]>([])
const [notaFotoCantiere, setNotaFotoCantiere] = useState('')
const [cameraCantiereAttiva, setCameraCantiereAttiva] = useState(false)
const [cameraCantiereFullscreen, setCameraCantiereFullscreen] = useState(false)
const [cameraFotoCantiereAttiva, setCameraFotoCantiereAttiva] = useState(false)
const [cameraFotoCantiereFullscreen, setCameraFotoCantiereFullscreen] = useState(false)

const webcamFotoCantiereRef = useRef<Webcam>(null)
const webcamCantiereRef = useRef<Webcam>(null)

const [sopralluoghi, setSopralluoghi] = useState<Sopralluogo[]>([])
const [statoSopralluoghi, setStatoSopralluoghi] = useState<boolean>()
const [contestoQuadernoCantiere, setContestoQuadernoCantiere] = useState<{ id: string; nome: string; archivio?: boolean } | null>(null)
const [fotoSopralluoghi, setFotoSopralluoghi] = useState<FotoSopralluogo[]>([])

const [geolocalizzazioneSopralluogo, setGeolocalizzazioneSopralluogo] =
  useState('')
const [clienteSopralluogo, setClienteSopralluogo] = useState('')
const [telefonoSopralluogo, setTelefonoSopralluogo] = useState('')
const [indirizzoSopralluogo, setIndirizzoSopralluogo] = useState('')
const [dataSopralluogo, setDataSopralluogo] = useState(
  new Date().toISOString().slice(0, 10)
)
const [tipoLavoroSopralluogo, setTipoLavoroSopralluogo] = useState('')
const [noteSopralluogo, setNoteSopralluogo] = useState('')
const [nascondiCantieriConclusiFatture, setNascondiCantieriConclusiFatture] =
  useState(false)
const [menuMobileAperto, setMenuMobileAperto] = useState(false)
const [messaggioAi, setMessaggioAi] =
  useState('')
const [isMobile, setIsMobile] = useState(false)



const [sidebarAperta, setSidebarAperta] = useState(true)

const [cameraRapportinoAttiva, setCameraRapportinoAttiva] = useState(false)
const webcamRapportinoRef = useRef<Webcam>(null)
const [categoriaFoto, setCategoriaFoto] =
  useState('durante')
const [cameraSopralluogoFullscreen, setCameraSopralluogoFullscreen] =
  useState(false)

const [mostraDettaglioManodopera, setMostraDettaglioManodopera] = useState(false)
const [mostraCantieriConclusi, setMostraCantieriConclusi] = useState(false)
const [mostraDettaglioMateriali, setMostraDettaglioMateriali] = useState(false)
const [mostraDettaglioAttrezzi, setMostraDettaglioAttrezzi] = useState(false)
const [mostraCostiPresenze, setMostraCostiPresenze] = useState(false)
const [mostraRiepilogoOperai, setMostraRiepilogoOperai] = useState(true)
   const [cantieri, setCantieri] = useState<Cantiere[]>([])
  const [fontiLette, setFontiCosti] = useState<Partial<Record<'rapportini' | 'operai' | 'timbrature' | 'economia', boolean>>>({})
  const [materialiOriginali, setMaterialiCantiere] = useState<MaterialeCantiere[]>([])
  const [speseOriginali, setSpeseImpresa] = useState<(SpesaImpresa & { riga_fattura_id?: string | null })[]>([])
  const uso = useQuotePersonali(supabase)
  const quote = useMemo(() => ({ indice: uso.indice, errore: uso.errore }), [uso.indice, uso.errore])
  // Le letture e gli aggiornamenti conservano le righe originali. Ogni cambio
  // della percentuale ricalcola la parte aziendale partendo dal documento.
  const proiezione = useMemo(() => {
    if (!quote.indice) return null
    try {
      return {
        materiali: costiAziendali(materialiOriginali, quote.indice, 'fattura_riga_id', 'totale'),
        spese: costiAziendali(speseOriginali, quote.indice, 'riga_fattura_id', 'importo'),
      }
    } catch { return null }
  }, [materialiOriginali, speseOriginali, quote.indice])
  const materialiCantiere = proiezione?.materiali ?? []
  const speseImpresa = proiezione?.spese ?? []
  const fontiCosti = proiezione ? fontiLette : { ...fontiLette, economia: false }
  const costiRegistratiDisponibili = fontiCosti.rapportini === true && fontiCosti.operai === true &&
    fontiCosti.timbrature === true && fontiCosti.economia === true
  const [statoCantieri, setStatoCantieri] = useState<StatoCantieri>('caricamento')
  const [editorRapportinoDesktop, setEditorRapportinoDesktop] = useState<{
    cantiereId?: string; data?: string; rapportinoId?: string
    daAttivita?: PropostaAttivita; utenteOrigine?: string
  } | null>(null)
  const apriNuovoRapportinoStrutturato = (cantiereId?: string) => {
    if (richiedi('rapportini')) setEditorRapportinoDesktop({ cantiereId })
  }
  const [rapportini, setRapportini] = useState<Rapportino[]>([])
const [ordinaPreventiviCampo, setOrdinaPreventiviCampo] =
  useState('data')

const [ordinaPreventiviDirezione, setOrdinaPreventiviDirezione] =
  useState<'asc' | 'desc'>('desc')
const [ordinaRapportiniCampo, setOrdinaRapportiniCampo] =
  useState('data')

const [ordinaRapportiniDirezione, setOrdinaRapportiniDirezione] =
  useState<'asc' | 'desc'>('desc')
const [ordinaTimbratureCampo, setOrdinaTimbratureCampo] =
  useState('data')

const [ordinaTimbratureDirezione, setOrdinaTimbratureDirezione] =
  useState<'asc' | 'desc'>('desc')
const [ordinaPagamentiCampo, setOrdinaPagamentiCampo] =
  useState('data')

const [ordinaPagamentiDirezione, setOrdinaPagamentiDirezione] =
  useState<'asc' | 'desc'>('desc')
const [ordinaOperaiCampo, setOrdinaOperaiCampo] =
  useState('nome')

const [ordinaOperaiDirezione, setOrdinaOperaiDirezione] =
  useState<'asc' | 'desc'>('asc')





const [ricercaCantiere, setRicercaCantiere] =
  useState('')
const [preventivoLavorazioni, setPreventivoLavorazioni] = useState<any[]>([])

const [ascoltoRapportino, setAscoltoRapportino] = useState(false)
const [testoVoceRapportino, setTestoVoceRapportino] = useState('')
const [recognitionRapportino, setRecognitionRapportino] = useState<any>(null)

const [ascoltoNoteFoto, setAscoltoNoteFoto] = useState(false)
const [recognitionNoteFoto, setRecognitionNoteFoto] =
  useState<any>(null)

const [ascoltoMateriali, setAscoltoMateriali] = useState(false)
const [recognitionMateriali, setRecognitionMateriali] = useState<any>(null)


const [fotoDaCaricare, setFotoDaCaricare] = useState<string[]>([])
const [fotoSopralluogoSelezionate, setFotoSopralluogoSelezionate] =
  useState<string[]>([])



const [fotoFullscreen, setFotoFullscreen] = useState<FotoCantiere | null>(null)
const [geolocalizzazioneFoto, setGeolocalizzazioneFoto] = useState('')


  const [operaiAnagrafica, setOperaiAnagrafica] = useState<Operaio[]>([])
  const [timbrature, setTimbrature] = useState<Timbratura[]>([])
const [backupFotoAperto, setBackupFotoAperto] = useState(false)
const idUtenteImpostazioni: string | null = utente?.id ?? null
const modelloAiInAggiornamento = impostazioniLettePer !== idUtenteImpostazioni || salvataggioModelloAi
const [accontiCantiere, setAccontiCantiere] = useState<any[]>([])
const { statoAcconti, authAccontiDisponibile, caricaAcconti } = useAccontiCantiere(
  true, utente.id, setAccontiCantiere,
)
const [fornitoreScadenza, setFornitoreScadenza] = useState('')
const [fornitoreImportoTotale, setFornitoreImportoTotale] = useState('')
const [fornitoreImportoPagato, setFornitoreImportoPagato] = useState('')
const [altezzaTabellaFatture, setAltezzaTabellaFatture] = useState(450)
useEffect(() => {
  const apriFileQuaderno = (event: Event) => { window.setTimeout(() => { if (!event.defaultPrevented) { setContestoQuadernoCantiere(null); setSezioneAttiva('quaderno'); setMenuAperto(null) } }, 0) }
  window.addEventListener('artecna-quaderno-file', apriFileQuaderno)
  return () => window.removeEventListener('artecna-quaderno-file', apriFileQuaderno)
}, [setSezioneAttiva])

useEffect(() => {
  const controllaMobile = () => {
    setIsMobile(window.innerWidth < 768)
  }

  controllaMobile()
  window.addEventListener('resize', controllaMobile)

  return () => window.removeEventListener('resize', controllaMobile)
}, [])


const [filePathAnalisi, setFilePathAnalisi] = useState<string | null>(null)
const [filtroFotoCantiere, setFiltroFotoCantiere] =
  useState('tutte')
const [filtroTimbratureDal, setFiltroTimbratureDal] = useState('')
const [filtroTimbratureAl, setFiltroTimbratureAl] = useState('')
const [filtroTimbratureCantiere, setFiltroTimbratureCantiere] = useState('')
const [filtroTimbratureOperaio, setFiltroTimbratureOperaio] = useState('')
const [fotoCantiereSelezionate, setFotoCantiereSelezionate] = useState<string[]>([])
const [categoriaFotoMultipla, setCategoriaFotoMultipla] = useState('durante')
const [, setTemaApp] = useState('scuro')

const [dataPresenzaManuale, setDataPresenzaManuale] = useState(
  new Date().toISOString().slice(0, 10)
)
const [operaioPresenzaManuale, setOperaioPresenzaManuale] = useState('')
const [cantierePresenzaManuale, setCantierePresenzaManuale] = useState('')
const [oraEntrataManuale, setOraEntrataManuale] = useState('')
const [oraUscitaManuale, setOraUscitaManuale] = useState('')
const [economiaDataDa, setEconomiaDataDa] = useState('')
const [economiaDataA, setEconomiaDataA] = useState('')

const [operaioRegistroEdit, setOperaioRegistroEdit] = useState<string | null>(null)
const [operaioRegistroNome, setOperaioRegistroNome] = useState('')
const [operaioRegistroTelefono, setOperaioRegistroTelefono] = useState('')
const [operaioRegistroQualifica, setOperaioRegistroQualifica] = useState('')
const [operaioRegistroCosto, setOperaioRegistroCosto] = useState('')

const [pagamentoOperaioRegistroEdit, setPagamentoOperaioRegistroEdit] = useState<string | null>
(null)

const [rapportinoRegistroEdit, setRapportinoRegistroEdit] = useState<string | null>(null)
const [rapportinoRegistroData, setRapportinoRegistroData] = useState('')
const [rapportinoRegistroCantiere, setRapportinoRegistroCantiere] = useState('')
const [rapportinoRegistroOperaio, setRapportinoRegistroOperaio] = useState('')
const [rapportinoRegistroOre, setRapportinoRegistroOre] = useState('')
const [rapportinoRegistroDescrizione, setRapportinoRegistroDescrizione] = useState('')

const [timbraturaRegistroEdit, setTimbraturaRegistroEdit] = useState<string | null>(null)
const [timbraturaRegistroData, setTimbraturaRegistroData] = useState('')
const [timbraturaRegistroOperaio, setTimbraturaRegistroOperaio] = useState('')
const [timbraturaRegistroCantiere, setTimbraturaRegistroCantiere] = useState('')
const [timbraturaRegistroEntrata, setTimbraturaRegistroEntrata] = useState('')
const [timbraturaRegistroUscita, setTimbraturaRegistroUscita] = useState('')
const [timbraturaRegistroPausa, setTimbraturaRegistroPausa] = useState('0')
const [timbraturaRegistroOre, setTimbraturaRegistroOre] = useState('')


const [pagamentoOperaioRegistroNome, setPagamentoOperaioRegistroNome] = useState('')
const [pagamentoOperaioRegistroImporto, setPagamentoOperaioRegistroImporto] = useState('')
const [pagamentoOperaioRegistroData, setPagamentoOperaioRegistroData] = useState('')
const [pagamentoOperaioRegistroMetodo, setPagamentoOperaioRegistroMetodo] = useState('')
const [pagamentoOperaioRegistroNota, setPagamentoOperaioRegistroNota] = useState('')

const [salLavorazioni, setSalLavorazioni] = useState<any[]>([])
const [salCantiere, setSalCantiere] = useState('')
const [salDescrizione, setSalDescrizione] = useState('')
const [salImportoPrevisto, setSalImportoPrevisto] = useState('')
const [salPercentuale, setSalPercentuale] = useState('')
const [salNote, setSalNote] = useState('')
const [mostraConfrontoPdfSal, setMostraConfrontoPdfSal] = useState(false)
const [lavorazioneEditId, setLavorazioneEditId] = useState<number | null>(null)
const [lavorazioneEditDescrizione, setLavorazioneEditDescrizione] = useState('')
const [lavorazioneEditImporto, setLavorazioneEditImporto] = useState('')
  

const [pagamentiDataDa, setPagamentiDataDa] = useState('')
const [pagamentiDataA, setPagamentiDataA] = useState('')

const [pagamentiFornitori, setPagamentiFornitori] = useState<PagamentoFornitore[]>([])

const { fattureFornitori, statoRegistroFornitori, aggiornaRegistroFornitori } = useRegistroFornitori()
const aggiornaQuote = uso.riprova
const aggiornaElencoConQuote = useCallback<typeof aggiornaRegistroFornitori>((motivo = 'ricarica') => {
  if (motivo === 'ricarica') aggiornaQuote()
  return aggiornaRegistroFornitori(motivo)
}, [aggiornaRegistroFornitori, aggiornaQuote])
const [righeFatturaDaAssegnare, setRigheFatturaDaAssegnare] = useState<RigaFatturaDaAssegnare[]>([])

const [fatturaFornitore, setFatturaFornitore] = useState('')
const [fatturaPartitaIva, setFatturaPartitaIva] = useState('')
const [fatturaNumero, setFatturaNumero] = useState('')
const [fatturaData, setFatturaData] = useState('')
const [fatturaTotale, setFatturaTotale] = useState('')
const [fatturaNomeFile, setFatturaNomeFile] = useState('')
const [cantiereMassivoFattura, setCantiereMassivoFattura] = useState('')
const [categoriaMassivaFattura, setCategoriaMassivaFattura] = useState('')
const [fatturaTipoFile, setFatturaTipoFile] = useState('')
const [fatturaTestoOriginale, setFatturaTestoOriginale] = useState('')
const [filtroFattureFornitore, setFiltroFattureFornitore] = useState('')
const [filtroFattureStato, setFiltroFattureStato] = useState('')
const [fatturaApertaId, setFatturaApertaId] = useState<string | null>(null)
const [righeFatturaAperta, setRigheFatturaAperta] = useState<RigaApertura[]>([])
const [righeMaterialiFatture, setRigheMaterialiFatture] = useState<RigaMaterialeFatturaStorico[]>([])
const [righeAttrezzatureFatture, setRigheAttrezzatureFatture] = useState<RigaAttrezzaturaFatturaStorico[]>([])
const [filtroFattureCantiere, setFiltroFattureCantiere] = useState('')
const [filtroSpeseImpresa, setFiltroSpeseImpresa] = useState('')

const [fotoRapportinoAperte, setFotoRapportinoAperte] = useState<
  FotoCantiere[]
>([])

const [salFotoCantiere, setSalFotoCantiere] = useState('')
const [salFotoMese, setSalFotoMese] = useState(
  new Date().toISOString().slice(0, 7)
)





const [fornitoreNome, setFornitoreNome] = useState('')
const [fornitoreImporto, setFornitoreImporto] = useState('')
const [fornitoreData, setFornitoreData] = useState('')
const [fornitoreMetodo, setFornitoreMetodo] = useState('')
const [fornitoreNota, setFornitoreNota] = useState('')
const [apriChecklist, setApriChecklist] = useState(false)
const [mostraAcconti, setMostraAcconti] = useState(false)

const [registroCerca, setRegistroCerca] = useState('')
const [registroFiltroCantiere, setRegistroFiltroCantiere] = useState('')
const [registroFiltroNome, setRegistroFiltroNome] = useState('')
const [registroFiltroDataDa, setRegistroFiltroDataDa] = useState('')
const [registroFiltroDataA, setRegistroFiltroDataA] = useState('')

const [descrizioneAcconto, setDescrizioneAcconto] = useState('')
const [importoAcconto, setImportoAcconto] = useState('')
const [dataAcconto, setDataAcconto] = useState('')
const [metodoAcconto, setMetodoAcconto] = useState('')
const [notaAcconto, setNotaAcconto] = useState('')

const [prevDescrizione, setPrevDescrizione] = useState('')
const [prevImporto, setPrevImporto] = useState('')
const [prevQuantita, setPrevQuantita] = useState('')
const [prevPrezzoUnitario, setPrevPrezzoUnitario] = useState('')
const [prevUnita, setPrevUnita] = useState('')

const [filtroFattureEmesse, setFiltroFattureEmesse] = useState('')

const [fattureEmesse, setFattureEmesse] = useState<any[]>([])
const [ordineFattureEmesseCampo, setOrdineFattureEmesseCampo] =
  useState('data_fattura')

const [ordineFattureEmesseDirezione, setOrdineFattureEmesseDirezione] =
  useState<'asc' | 'desc'>('desc')
const [fatturaEmessaAperta, setFatturaEmessaAperta] =
  useState<any | null>(null)

const [popupFotoRapportino, setPopupFotoRapportino] = useState(false)
const [fotoRapportinoTemp, setFotoRapportinoTemp] = useState<string[]>([])
const [notaFotoRapportino, setNotaFotoRapportino] = useState('')

const [popupNuovaFatturaEmessa, setPopupNuovaFatturaEmessa] =
  useState(false)
const [tabellaSpeseImpresaAperta, setTabellaSpeseImpresaAperta] =
  useState(false)
const [ordineSpeseCampo, setOrdineSpeseCampo] =
  useState('categoria')


const [popupOperaiRapportino, setPopupOperaiRapportino] = useState(false)

const [squadraRapportino, setSquadraRapportino] =
  useState<OperaioRapportinoInput[]>([])
const squadraRapportinoPreparata = preparaOperaiRapportino(squadraRapportino)

const [operaiRapportinoTemp, setOperaiRapportinoTemp] = useState<
 {
  nome: string
  ora_inizio?: string
  ora_fine?: string
  ore: number
  costo_orario: number
}[]
>([])

const [
  operaiRapportinoModificati,
  setOperaiRapportinoModificati,
] = useState(false)

const cambiaSquadraRapportino = (nuovaSquadra: OperaioRapportinoInput[]) => {
  setSquadraRapportino(nuovaSquadra)
  setOperaiRapportinoModificati(true)
}

const applicaProposteOperaiRiconosciutiDesktop = (
  proposte: readonly PropostaOperaioRiconosciuto[]
) => {
  const anagrafica = operaiAnagrafica.flatMap((operaio) =>
    typeof operaio.id === 'string' && operaio.id.trim()
      ? [{ id: operaio.id, nome: operaio.nome, costo_orario: operaio.costo_orario }]
      : []
  )
  const risultato = applicaOperaiRiconosciuti(squadraRapportino, proposte, anagrafica)
  const squadraModificata = risultato.esiti.some(
    (esito) => esito.stato === 'aggiunto' || esito.stato === 'completato'
  )
  if (squadraModificata) cambiaSquadraRapportino(risultato.operai)
}

const [popupFotoSopralluogo, setPopupFotoSopralluogo] =
  useState(false)

const [fotoSopralluogoTemp, setFotoSopralluogoTemp] =
  useState<string[]>([])

const [notaFotoSopralluogo, setNotaFotoSopralluogo] =
  useState('')

const [cameraSopralluogoAttiva, setCameraSopralluogoAttiva] =
  useState(false)

const webcamSopralluogoRef = useRef<Webcam>(null)

const [generazionePreventivoAiId, setGenerazionePreventivoAiId] =
  useState<string | null>(null)

const [ordineSpeseDirezione, setOrdineSpeseDirezione] =
  useState<'asc' | 'desc'>('asc')


const [ordineMaterialiCampo, setOrdineMaterialiCampo] =
  useState('data_documento')

const [ordineMaterialiDirezione, setOrdineMaterialiDirezione] =
  useState<'asc' | 'desc'>('desc')


const [ordineBilancioCampo, setOrdineBilancioCampo] =
  useState('nome')

const [ordineBilancioDirezione, setOrdineBilancioDirezione] =
  useState<'asc' | 'desc'>('asc')

const [ordineFatture, setOrdineFatture] = useState(() => leggiOrdineFatture(utente.id))
const ordinaFatture = (campo: CampoFatture) => {
  setOrdineFatture(cambiaOrdineFatture(utente.id, ordineFatture, campo))
}

const [nuovaFatturaEmessa, setNuovaFatturaEmessa] = useState<any>({
  numero_fattura: '',
  data_fattura: '',
  cliente: '',
  cantiere: '',
  imponibile: 0,
  iva: 22,
  totale: 0,
  importo_incassato: 0,
  stato: 'emessa',
  note: '',
})

const [mostraValutazioneFondi, setMostraValutazioneFondi] = useState(false)

const [accontoOperazione, setAccontoOperazione] = useState<{ id?: string; cantiereId?: string; cantiere?: string; utenteId: string } | null>(null)
const salvaAcconto = async () => {
  if (!utente?.id) return alert('Sessione non disponibile')
  if (!cantiereScheda) return alert('Seleziona un cantiere')
  const contestoScheda = modalitaMulti
    ? pagineAperte.includes('cantieri-scheda') && !pagineAperte.includes('cantieri-economia')
    : sezioneAttiva === 'cantieri' && sottoSezioneCantieri === 'scheda'
  const corrispondenze = cantieri.filter((cantiere) => cantiere.nome === cantiereScheda)
  const cantiereAcconto = contestoScheda && cantiereSelezionatoDaId?.nome === cantiereScheda
    ? cantiereSelezionatoDaId
    : corrispondenze.length === 1 ? corrispondenze[0] : null

  if (!cantiereAcconto?.id) {
    return alert('Impossibile identificare un cantiere univoco per questo acconto. Seleziona nuovamente il cantiere.')
  }

  setAccontoOperazione({ cantiereId: cantiereAcconto.id, cantiere: cantiereAcconto.nome, utenteId: utente.id })
}


const rilevaGeolocalizzazioneSopralluogo = async () => {
  if (!navigator.geolocation) {
    alert('Geolocalizzazione non supportata')
    return
  }

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      const lat = position.coords.latitude
      const lng = position.coords.longitude

      try {
      
       const response = await fetch(
  `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=19&addressdetails=1`
)
        

        const data = await response.json()

       const a = data.address || {}

const via =
  a.road ||
  a.pedestrian ||
  a.footway ||
  a.path ||
  a.residential ||
  a.neighbourhood ||
  ''

const numero = a.house_number || ''
const citta =
  a.city ||
  a.town ||
  a.village ||
  a.municipality ||
  ''

const provincia =
  a.county &&
  a.county !== citta
    ? a.county
    : ''
const cap = a.postcode || ''

const indirizzoPulito = [
  [via, numero].filter(Boolean).join(', '),
  cap,
  citta,
  provincia,
]
  .filter(Boolean)
  .join(' - ')

const indirizzo =
  via
    ? indirizzoPulito
    : data.display_name ||
      `${cap} - ${citta} - posizione: ${lat.toFixed(6)}, ${lng.toFixed(6)}`
        setIndirizzoSopralluogo(indirizzo)

        setGeolocalizzazioneSopralluogo(
          `${lat.toFixed(6)}, ${lng.toFixed(6)}`
        )
      } catch {
        alert('Errore recupero indirizzo')
      }
    },
    () => {
      alert('Impossibile ottenere la posizione')
    },
    {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0,
    }
  )
}

const caricaSopralluoghi = async () => {
  const { data, error } = await supabase
    .from('sopralluoghi')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) {
    setStatoSopralluoghi(false)
    alert('Errore caricamento sopralluoghi: ' + error.message)
    return
  }

  setSopralluoghi(data || [])
  setStatoSopralluoghi(true)
}

const sequenzaFotoSopralluogo = useRef(0)
const caricaFotoSopralluoghiPerId = useCallback(async (id: string, signal?: AbortSignal) => {
  const sequenza = ++sequenzaFotoSopralluogo.current
  const richiesta = supabase
    .from('foto_sopralluogo')
    .select('id,sopralluogo_id,nota,tag,includi_preventivo,created_at')
    .eq('sopralluogo_id', id)
  const { data, error } = await (signal ? richiesta.abortSignal(signal) : richiesta)
  if (signal?.aborted || sequenza !== sequenzaFotoSopralluogo.current) return
  if (error) {
    alert('Errore caricamento foto sopralluoghi: ' + error.message)
    return
  }
  const fotoOrdinate = [...(data || [])].sort((prima, seconda) =>
    String(seconda.created_at || '').localeCompare(String(prima.created_at || ''))
  )
  setFotoSopralluoghi(fotoOrdinate.map(f => ({ ...f, immagine_base64: '' })))
}, [setFotoSopralluoghi])

const caricaFotoSopralluoghi = async (sopralluogoId?: string) => {
  const id = sopralluogoId || sopralluogoAperto?.id
  if (id) await caricaFotoSopralluoghiPerId(id)
  else setFotoSopralluoghi([])
}

const eliminaSopralluogo = async (id?: string) => {
  if (!id) return

  if (preflightInCorso.current) return
  preflightInCorso.current = true
  const esito = await richiediPreflight(supabase, 'sopralluogo', id)
  preflightInCorso.current = false
  if (!eliminazioneConsentita(esito)) { setEsitoPreflight(esito); return }

  const conferma = confirm(
    'Eliminare questo sopralluogo? Verranno eliminate anche le foto collegate.'
  )

  if (!conferma) return

  const { error } = await supabase
    .from('sopralluoghi')
    .delete()
    .eq('id', id)

  if (error) {
    alert('Errore eliminazione sopralluogo: ' + error.message)
    return
  }

  if (sopralluogoAperto?.id === id) {
    setSopralluogoAperto(null)
  }

  await caricaSopralluoghi()

  alert('Sopralluogo eliminato')
}




const generaVociAutomatiche = (
  s: Sopralluogo
) => {
  const testo =
    `${s.tipo_lavoro || ''} ${s.note || ''}`
      .toLowerCase()

  const voci: any[] = []

  if (
    testo.includes('bagno') ||
    testo.includes('doccia') ||
    testo.includes('infiltrazione')
  ) {
    voci.push({
      descrizione:
        'Demolizione pavimento e rivestimento bagno',
      quantita: 1,
      prezzo_unitario: 850,
    })

    voci.push({
      descrizione:
        'Impermeabilizzazione con guaina cementizia',
      quantita: 1,
      prezzo_unitario: 650,
    })

    voci.push({
      descrizione:
        'Posa pavimento e rivestimento',
      quantita: 1,
      prezzo_unitario: 1200,
    })
  }

  if (
    testo.includes('pittura') ||
    testo.includes('muffa')
  ) {
    voci.push({
      descrizione:
        'Raschiatura e trattamento antimuffa',
      quantita: 1,
      prezzo_unitario: 450,
    })

    voci.push({
      descrizione:
        'Tinteggiatura pareti',
      quantita: 1,
      prezzo_unitario: 700,
    })
  }

  if (
    testo.includes('terrazzo') ||
    testo.includes('guaina')
  ) {
    voci.push({
      descrizione:
        'Rimozione pavimentazione terrazzo',
      quantita: 1,
      prezzo_unitario: 1200,
    })

    voci.push({
      descrizione:
        'Nuova impermeabilizzazione terrazzo',
      quantita: 1,
      prezzo_unitario: 1800,
    })
  }

  return voci
}


 const generaPreventivoAiDaSopralluogo = async (s: Sopralluogo) => {
  if (!richiedi('creaPreventivo')) return false
  if (!s.id) {
    alert('Sopralluogo non valido')
    return false
  }

  const { data: userData } = await supabase.auth.getUser()

  if (!userData.user) {
    alert('Accedi per generare il preventivo AI')
    return false
  }

  const { data: notaQuaderno, error: erroreNotaQuaderno } = await supabase
    .from('note_sopralluogo')
    .select('titolo, testo')
    .eq('sopralluogo_id', s.id)
    .eq('user_id', userData.user.id)
    .maybeSingle()

  if (erroreNotaQuaderno) {
    alert(
      'Errore caricamento Quaderno: ' +
        erroreNotaQuaderno.message
    )
    return false
  }

  const memoriaSopralluogo = contestoSopralluogo({
    sopralluogoId: s.id,
    descrizioneIniziale: s.note || '',
    quaderno: notaQuaderno
      ? {
          titolo: notaQuaderno.titolo || '',
          testo: notaQuaderno.testo || '',
        }
      : null,
  }).memoria
console.group('=== SOPRALLUOGO MEMORY ===')

console.log(memoriaSopralluogo)

console.log(
  memoriaSopralluogo.testoUnificato,
)

console.groupEnd()

  const sopralluogoConMemoria = {
    ...s,
    note: memoriaSopralluogo.testoUnificato,
  }
  let fotoDelSopralluogo: FotoSopralluogo[]
  try {
    fotoDelSopralluogo = await fotoDocumentoSopralluogo(supabase, s.id, 'preventivo')
  } catch {
    alert('Impossibile leggere le foto selezionate. Preventivo non generato.')
    return false
  }

  let prezziarioSicilia
  try { prezziarioSicilia = await leggiCatalogo(supabase, 'descrizione', utente.id) }
  catch { alert('Prezzario non disponibile. Riprova prima di generare il preventivo.'); return false }

  const prezziRiferimento = riferimentiSopralluogo(
    [s.tipo_lavoro, memoriaSopralluogo.testoUnificato, ...fotoDelSopralluogo.map(f => f.nota)].join(' '),
    prezziarioSicilia,
  )

const payloadPreventivoAi = {
  sopralluogo: sopralluogoConMemoria,
  foto: fotoDelSopralluogo.map((foto) => ({
    immagine_base64: foto.immagine_base64,
    nota: foto.nota || '',
  })),
  prezzi_riferimento: prezziRiferimento || [],
}

const response = await richiestaAI('/api/genera-preventivo-ai', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
  },
  body: JSON.stringify(payloadPreventivoAi),
})

  const risultato = await response.json()

  if (!response.ok) {
    alert('Errore AI: ' + risultato.error)
    return false
  }

  const vociRispostaAi = risultato.voci || []
  const quantitaAi = vociRispostaAi.map((voce: any) => normalizzaQuantitaPreventivoAi(voce.quantita))
  const indiceQuantitaNonValida = quantitaAi.findIndex((quantita: number | null) => quantita === null)
  if (indiceQuantitaNonValida >= 0) {
    alert(`Quantità AI non valida alla voce ${indiceQuantitaNonValida + 1}: verifica la quantità prima di generare il preventivo. Nessun preventivo salvato.`)
    return false
  }

  let storicoPrezzi
  try { storicoPrezzi = await leggiStoricoPrezzi(supabase) }
  catch { alert("Storico preventivi non verificabile: nessun fallback automatico."); return false }

  const determinaPrezzo = creaMotorePrezzi(prezziarioSicilia, memoriaPrezziValidi, storicoPrezzi)
  const vociAi = vociRispostaAi.map((voce: any, index: number) => {
    const risoluzione = determinaPrezzo({
      descrizione: voce.descrizione || '',
      unitaMisura: voce.unita_misura,
      prezzoAi: Number(voce.prezzo_unitario || 0),
    })
    return {
      ...voce,
      ...risoluzione,
      quantita: quantitaAi[index] as number,
      unita_misura: voce.unita_misura || '',
    }
  })

  if (vociAi.length === 0) {
    alert('AI non ha generato voci')
    return false
  }

  const totalePreventivoAi = vociAi.reduce(
    (tot: number, voce: any) =>
      tot + Number(voce.quantita || 0) * Number(voce.prezzo_unitario || 0),
    0
  )

  const { data: preventivoAiCreato, error: erroreSalvataggioAi } =
    await supabase
      .from('preventivi_cantiere')
      .insert([
        {
          cantiere: `${s.cliente} - ${s.tipo_lavoro || 'Preventivo AI'}`,
          cliente_ai: s.cliente || '',
          telefono_ai: s.telefono || '',
          indirizzo_ai: s.indirizzo || '',
          data_preventivo: new Date().toISOString().slice(0, 10),
          importo_totale: totalePreventivoAi,
          note:
            risultato.descrizione_intervento ||
            'Preventivo generato con AI da sopralluogo.',
          sopralluogo_id: s.id,
          nome_file: `Preventivo_AI_${s.cliente || 'sopralluogo'}`,
          origine_ai: true,
          stato_preventivo: 'bozza_ai',
          descrizione_ai: risultato.descrizione_intervento || '',
          json_voci_ai: vociAi,
        },
      ])
      .select()
      .single()

  if (erroreSalvataggioAi) {
    alert('Errore salvataggio preventivo AI: ' + erroreSalvataggioAi.message)
    return false
  }

  setPreventivoAiGenerato(preventivoAiCreato)
  setVociPreventivoAi(vociAi)
  setVociPreventivoAiOriginali(vociAi)
  setDescrizionePreventivoAi(risultato.descrizione_intervento || '')
  setMostraRevisionePreventivoAi(true)

  await caricaSopralluoghi()
  await caricaEconomia()

  alert(`Preventivo AI salvato nel Registro preventivi con ${vociAi.length} voci`)
  return true
}

const generaPreventivoDaDocumentoAnalizzato = async (s: Sopralluogo, onProgress?: (p: ProgressoGenerazioneDocumento) => void) => {
  if (!richiedi('creaPreventivo')) return false
  if (!s.id) {
    alert('Sopralluogo non valido')
    return false
  }

  const analisi = analisiPreventivoRef.current
  if (!analisi?.pronta || analisi.file !== fileAnalisiDocumento || analisi.sopralluogoId !== String(s.id) || !vociAnalizzate.length) {
    alert('Analizza prima un documento per questo sopralluogo.')
    return false
  }
  if (vociAnalizzate.some(controlloRichiesto)) {
    alert('Verifica quantità e unità di misura delle righe segnalate.')
    return false
  }

  let prezziarioSicilia
  try { prezziarioSicilia = await leggiCatalogo(supabase, 'descrizione', utente.id) }
  catch { alert('Prezzario non disponibile. Riprova prima di generare il preventivo.'); return false }

  const knowledgeBasePrezzi = prezziarioSicilia
    .filter(
      (prezzo) =>
        prezzo.descrizione &&
        Number.isFinite(Number(prezzo.prezzo_unitario)),
    )
    .map((prezzo) => ({
      id: prezzo.id,
      codice: prezzo.codice ?? null,
      descrizione: String(prezzo.descrizione),
      unita_misura: prezzo.unita_misura ?? null,
      prezzo_unitario: Number(prezzo.prezzo_unitario),
      fonte: prezzo.fonte ?? null,
      regione: prezzo.regione ?? null,
      anno: prezzo.anno ?? null,
      versione: prezzo.versione ?? null,
      tipo_prezzo: prezzo.tipo_prezzo ?? null,
    }))



  let storicoPrezzi
  try {
    storicoPrezzi = await leggiStoricoPrezzi(supabase)
  } catch {
    alert('Storico prezzi non disponibile. Riprova per confrontare i prezzi prima di creare il preventivo.')
    return false
  }
  const determinaPrezzo = creaMotorePrezzi(knowledgeBasePrezzi, memoriaPrezziValidi, storicoPrezzi)
  const vociRisolte = vociAnalizzate.map(voce => {
    const risultato = determinaPrezzo({
      codice: voce.codice, descrizione: voce.descrizione, unitaMisura: voce.unita,
      quantita: voce.quantita, prezzoDocumento: voce.prezzo,
    })
    return { ...voce, ...risultato, unitaMisura: voce.unita, prezzoUnitario: risultato.prezzo_unitario }
  })

    const preventivoRevision = createPreventivoRevision({
    sourceType: 'document',
    title: 'Preventivo da documento',
    sourceName: nomeFileAnalisiDocumento || 'documento',
   voci: vociRisolte,
  })

  const vociDocumento = preparaBozzaDocumento(preventivoRevision.voci.map((voce, index) => ({
    descrizione: voce.descrizione,
    codice: voce.codice,
    quantita: voce.quantita,
    prezzo_unitario: voce.prezzoUnitario,
    unita_misura: voce.unitaMisura,
    categoria: voce.categoria,
    note: voce.note,
    bozzaDocumento: true,
    testoOrigine: voce.testoOrigine,
    contestoTecnicoDocumento: voce.contestoTecnicoDocumento,
    fonte_prezzo: vociRisolte[index].fonte_prezzo,
    priceResolution: vociRisolte[index].priceResolution,
  })), knowledgeBasePrezzi, memoriaPrezziValidi, storicoPrezzi)

  const totalePreventivoDocumento = vociDocumento.reduce((somma, v) => somma + v.quantita * v.prezzo_unitario, 0)
   const descrizioneDocumento =
    `Preventivo generato da documento analizzato: ${
      nomeFileAnalisiDocumento || 'documento'
    }` +
    `\nMotore: Preventivo Engine V2` +
    `\nVoci: ${preventivoRevision.voci.length}` +
    `\nSegnalazioni revisione: ${preventivoRevision.issues.length}`

  const { data: preventivoDocumentoCreato, error } = await supabase
    .from('preventivi_cantiere')
    .insert([
      {
        cantiere: `${s.cliente} - ${s.tipo_lavoro || 'Preventivo da documento'}`,

        cliente_ai: s.cliente || '',
        telefono_ai: s.telefono || '',
        indirizzo_ai: s.indirizzo || '',

        data_preventivo: new Date().toISOString().slice(0, 10),

        importo_totale: totalePreventivoDocumento,

        note: descrizioneDocumento,

        sopralluogo_id: s.id,

        nome_file: `Preventivo_Documento_${s.cliente || 'sopralluogo'}`,

        origine_ai: true,

        stato_preventivo: 'bozza_documento',

        descrizione_ai: descrizioneDocumento,

        json_voci_ai: vociDocumento,
      },
    ])
    .select()
    .single()

  if (error) {
    alert('Errore salvataggio preventivo da documento: ' + error.message)
    return false
  }

 onProgress?.({ fase: 'prezzi' })
 setMessaggioAi('Preparazione della bozza: stime ARTECNA delle voci residue in corso…')
 const vociBozzaDocumento = await completaBozzaConStime(
   vociDocumento, knowledgeBasePrezzi,
   async input => {
     const { data, error } = await supabase.auth.getSession()
     if (error || !data.session?.access_token) throw Error('Sessione non disponibile')
     const response = await fetch('/api/prezzi/analisi-ai', {
       method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}`, [headerModelloAi]: modelloAiPredefinito },
       body: JSON.stringify(input), signal: AbortSignal.timeout(170000),
     })
     if (!response.ok) throw Error('Richiesta stime fallita')
     return response.json()
   },
   testoEstrattoDocumento,
   onProgress,
 )
 if (vociBozzaDocumento.some(v => v.erroreStimaDocumento)) onProgress?.({
   fase: 'errore', messaggio: 'Analisi prezzi non completata. La bozza è disponibile per la revisione.',
 })
 setMessaggioAi(vociBozzaDocumento.some(v => v.erroreStimaDocumento)
   ? 'Alcune stime non sono disponibili: controlla gli avvisi delle voci senza prezzo.'
   : 'Bozza pronta. Le stime ARTECNA sono provvisorie: controlla prezzi, quantità e inclusioni prima di salvare.')
 setPreventivoAiGenerato(preventivoDocumentoCreato)
setVociPreventivoAi(vociBozzaDocumento)
setVociPreventivoAiOriginali(vociBozzaDocumento)
setDescrizionePreventivoAi(descrizioneDocumento)
setMostraRevisionePreventivoAi(true)

await caricaEconomia()

alert(
  `Preventivo da documento creato con ${vociDocumento.length} ${vociDocumento.length === 1 ? 'voce' : 'voci'}. Ora puoi revisionarlo.`
)

  return true
}

const miglioraVocePreventivoAi = async (
  index: number
) => {
console.log('CLICK AI', index)
  const voce = vociPreventivoAi[index]

  if (!voce) return

  const descrizioneRichiesta = voce.descrizione
  // Senza id, copie indistinguibili non sono un'identità certa: fail closed.
  const identita = (riga: typeof voce) => chiaveAnalisiVoce(riga, 0, [])
  const identitaRichiesta = identita(voce)
  if (vociPreventivoAi.filter(riga => identita(riga) === identitaRichiesta).length !== 1) return

  try {
    const response = await richiestaAI('/api/migliora-voce-ai', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        descrizione: descrizioneRichiesta,
      }),
    })

    const risultato = await response.json()

    if (!response.ok) {
      alert(risultato.error || 'Errore AI')
      return
    }

    if (risultato.applicato === false ||
        !preservaPerimetroMiglioraTesto(descrizioneRichiesta, risultato.descrizione)) {
      setMessaggioAi(messaggioPerimetro)
      return
    }

    setVociPreventivoAi((correnti) => {
      const corrispondenti = correnti.filter(corrente => identita(corrente) === identitaRichiesta)
      if (corrispondenti.length !== 1 || corrispondenti[0].descrizione !== descrizioneRichiesta) return correnti
      return correnti.map(corrente => corrente === corrispondenti[0]
        ? { ...corrente, descrizione: risultato.descrizione }
        : corrente)
    })

    setMessaggioAi('Voce aggiornata')

    setTimeout(() => {
      setMessaggioAi('')
    }, 2500)
 } catch (e: any) {
  console.error('Errore migliora voce:', e)
  setMessaggioAi('Errore aggiornamento voce')
}
}

const operazionePreventivo = useRef(false)
const [preventivoOccupato, setPreventivoOccupato] = useState(false)

const eseguiOperazionePreventivo = async (azione: () => Promise<boolean>) => {
  if (operazionePreventivo.current) return false
  operazionePreventivo.current = true
  setPreventivoOccupato(true)
  try {
    return await azione()
  } catch (e) {
    alert(e instanceof Error ? e.message : 'Operazione non confermata. Verifica il Registro.')
    return false
  } finally {
    operazionePreventivo.current = false
    setPreventivoOccupato(false)
  }
}

const aggiornaRevisioneVisibile = (p: PreventivoCantiere) => {
  setPreventivi(elenco => elenco.map(r => r.id === p.id ? p : r))
  setPreventivoAiGenerato((attuale: PreventivoCantiere | null) => attuale?.id === p.id ? p : attuale)
}

const salvaBozzaCorrente = async () => {
  if (!preventivoAiGenerato?.id) throw Error('Preventivo non disponibile.')
  const p = await salvaVersione(supabase, preventivoAiGenerato, {
    descrizione_ai: descrizionePreventivoAi, json_voci_ai: vociPreventivoAi,
  })
  aggiornaRevisioneVisibile(p)
  return p
}

const salvaRevisionePreventivoAi = async () => {
  await eseguiOperazionePreventivo(async () => {
    const p = await salvaBozzaCorrente()
    alert('Revisione ' + numeroRevisione(p) + ' salvata nel Registro.')
    return true
  })
}

const generaExcelDefinitivoPreventivoAi = () => eseguiOperazionePreventivo(async () => {
  const p = await salvaBozzaCorrente()
  if (!await scaricaExcelSalvato(p)) return false
  // Una ristampa non rinnova lo stato e non alimenta di nuovo la memoria prezzi.
  if (p.stato_preventivo === 'definitivo_excel_generato') return false
  try {
    aggiornaRevisioneVisibile(await registraEsportazione(supabase, p))
    return true
  } catch {
    alert('Excel generato dalla revisione salvata. Stato di esportazione non confermato, verifica il Registro.')
    return false
  }
})

const generaExcelDaPreventivoAi = (p: PreventivoCantiere & { id: string }) =>
  eseguiOperazionePreventivo(async () => scaricaExcelSalvato(await leggiConfermato(supabase, p)))

const scaricaExcelSalvato = async (p: PreventivoCantiere) => {
  verificaImporto(p)
  const vociAi = p.json_voci_ai!
  try {
    const workbook = new ExcelJS.Workbook()

    const templateResponse = await fetch(modelloDocumenti.originale ? '/templates/preventivo-template.xlsx' : '/templates/preventivo-neutro.xlsx')

    if (!templateResponse.ok) {
      alert(
        'Modello Excel non disponibile. Riprova dal Registro.'
      )
      return false
    }

    const arrayBuffer = await templateResponse.arrayBuffer()
    await workbook.xlsx.load(arrayBuffer)
    workbook.calcProperties.fullCalcOnLoad = true

    const worksheet = workbook.getWorksheet(1)

    if (!worksheet) {
      alert('Foglio Excel non trovato nel template')
      return false
    }

    const ws = worksheet

    const integrativo = p.natura === 'integrativo'
    ws.getCell('B10').value = p.cliente_ai || ''
    ws.getCell('E10').value = p.telefono_ai || ''
    ws.getCell('B11').value = p.indirizzo_ai || ''
    const dataTestata = String(p.data_preventivo || '')
    ws.getCell('E11').value = /^\d{4}-\d{2}-\d{2}$/.test(dataTestata)
      ? dataTestata.split('-').reverse().join('/') : dataTestata
    const rapido = !p.origine_ai && !integrativo && vociAi[0]?.origine_documento === 'rapido'
    if (!integrativo) ws.getCell('B12').value = p.origine_ai ? p.cantiere : [p.nome_file, p.cantiere].filter(Boolean).join(' — ')
    ws.getCell('A15').value = integrativo
      ? `PREVENTIVO INTEGRATIVO — sole variazioni\nVariante: ${p.variante_id}\nContratto: ${p.preventivo_contrattuale_id}\n\n${p.descrizione_ai ?? ''}`
      : `DESCRIZIONE INTERVENTO\n\n${p.descrizione_ai ?? p.note ?? ''}`

    if (rapido) {
      ws.getCell('B12').value = p.cantiere
      ws.getCell('A15').value = `DESCRIZIONE INTERVENTO / NOTE SOPRALLUOGO\n\n${p.descrizione_ai || ''}`
    }
    compilaVociExcelPreventivo(ws, vociAi, integrativo, rapido, modelloDocumenti)

    const buffer = await workbook.xlsx.writeBuffer()

    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })

    const nomeFile = String(
      p.cliente_ai ||
        p.nome_file ||
        p.cantiere ||
        'Cliente'
    )
      .replace('Preventivo_AI_', '')
      .replace('Preventivo_', '')
      .split(' - ')[0]
      .replace(/[\\/:*?"<>|]/g, '')
      .trim()

    const revisione = numeroRevisione(p)
    saveAs(blob, `${nomeFile}${revisione ? '_R' + revisione : ''}.xlsx`)
    return true
  } catch {
    alert('Il preventivo è salvato. Excel non generato, riprova dal Registro.')
    return false
  }
}

const generaPreventivoDaSopralluogo = async (s: Sopralluogo) => {
  if (!richiedi('creaPreventivo')) return
  if (!s.id) {
    alert('Sopralluogo non valido')
    return
  }

  const nomeCantiere = `${s.cliente} - ${s.tipo_lavoro || 'Lavoro'}`
  const vociGenerate = generaVociAutomatiche(s).map((v, i) => ({
    ...v, unita_misura: 'cad', origine_documento: 'rapido', ...(i === 0 ? { revisione_artecna: 1 } : {}),
  }))
  if (!vociGenerate.length) {
    alert('Nessuna lavorazione trovata. Completa il sopralluogo o crea il preventivo manualmente.')
    return
  }

  const descrizione = [s.tipo_lavoro, s.note, s.indirizzo]
    .filter(Boolean)
    .join('\n\n')

  const totalePreventivo = totaleVociExcel(vociGenerate)

  const { data, error } = await supabase
    .from('preventivi_cantiere')
    .insert([
      {
        cantiere: nomeCantiere,
        importo_totale: totalePreventivo,
        json_voci_ai: vociGenerate,
        cliente_ai: s.cliente || '', telefono_ai: s.telefono || '', indirizzo_ai: s.indirizzo || '',
        data_preventivo: s.data_sopralluogo || null, descrizione_ai: s.note || '',
        note: descrizione,
        sopralluogo_id: s.id,
        nome_file: `Preventivo_${s.cliente}`,
      },
    ])
    .select()
    .single()

  if (error) {
    alert('Errore creazione preventivo: ' + error.message)
    return
  }

  if (!data?.id || !Array.isArray(data.json_voci_ai) || data.json_voci_ai.length !== vociGenerate.length ||
      Number(data.importo_totale) !== totalePreventivo || totaleVociExcel(data.json_voci_ai) !== totalePreventivo) {
    alert('Salvataggio non confermato. Controlla il Registro prima di riprovare.')
    return
  }
  setPreventivoGeneratoId(data.id)
  const { error: erroreRighe } = await supabase.from('preventivo_lavorazioni').insert(
    (data.json_voci_ai as typeof vociGenerate).map(voce => ({
      cantiere: nomeCantiere, descrizione: voce.descrizione, quantita: voce.quantita,
      prezzo_unitario: voce.prezzo_unitario, importo_previsto: voce.quantita * voce.prezzo_unitario,
    }))
  )
  if (erroreRighe) {
    await caricaEconomia()
    alert('Preventivo salvato nel Registro. Registrazione delle lavorazioni non confermata. Verifica prima di riprovare.')
    return
  }

  const esportato = await scaricaExcelSalvato(data)
  await caricaEconomia()
  await caricaPreventivoLavorazioni()

  const { error: erroreStato } = await supabase
    .from('sopralluoghi')
    .update({
      stato: 'preventivo_creato',
    })
    .eq('id', s.id)

  await caricaSopralluoghi()

  if (erroreStato) alert('Preventivo salvato. Stato del sopralluogo non aggiornato.')
  else if (esportato) alert('Preventivo creato')
}


const convertiSopralluogoInCantiere = async (s: Sopralluogo) => {
  if (!s.cliente?.trim()) {
    alert('Cliente non valido')
    return
  }

  const nomeCantiere = `${s.cliente} - ${s.tipo_lavoro || 'Lavoro'}`

  const { error } = await supabase.from('cantieri').insert([
    {
      nome: nomeCantiere,
      preventivo: 0,
      data_inizio_lavori: null,
      data_fine_lavori: null,
      lavori_conclusi: false,
    },
  ])

  if (error) {
    alert('Errore conversione in cantiere: ' + error.message)
    return
  }

  await supabase
    .from('sopralluoghi')
    .update({ stato: 'convertito_in_cantiere' })
    .eq('id', s.id)

  await caricaCantieri()
  await caricaSopralluoghi()

  setSopralluogoAperto(null)

  alert('Sopralluogo convertito in cantiere')
}



const salvaFotoSopralluogo = async () => {
  if (!sopralluogoAperto?.id) {
    alert('Apri un sopralluogo')
    return { salvate: 0, fallite: fotoSopralluogoTemp.length }
  }

  if (fotoSopralluogoTemp.length === 0) {
    return { salvate: 0, fallite: 0 }
  }

  const codaDaSalvare = fotoSopralluogoTemp
  const righe = codaDaSalvare.map((img) => ({
    sopralluogo_id: sopralluogoAperto.id,
    immagine_base64: img,
    nota: notaFotoSopralluogo,
    includi_preventivo: true,
  }))

  const { data, error } = await supabase
    .from('foto_sopralluogo')
    .insert(righe)
    .select('id,sopralluogo_id,nota,tag,includi_preventivo,created_at')

  if (error) {
    return { salvate: 0, fallite: codaDaSalvare.length }
  }

  const nuoveFoto: FotoSopralluogo[] = (data || []).map((foto, indice) => ({
    ...foto,
    immagine_base64: codaDaSalvare[indice],
  }))

  setFotoSopralluoghi((correnti) => [...nuoveFoto.reverse(), ...correnti])
  void preparaAnteprimeSopralluogo(supabase, nuoveFoto, utente.id)
  setFotoSopralluogoTemp([])
  setNotaFotoSopralluogo('')

  return { salvate: codaDaSalvare.length, fallite: 0 }
}



const salvaSopralluogo = async () => {
  if (!clienteSopralluogo.trim()) {
    alert('Inserisci almeno il nome cliente')
    return
  }

if (sopralluogoModificaId) {
  const { error } = await supabase
    .from('sopralluoghi')
    .update({
      cliente: clienteSopralluogo,
      telefono: telefonoSopralluogo,
      indirizzo: indirizzoSopralluogo,
      geolocalizzazione: geolocalizzazioneSopralluogo,
      data_sopralluogo: dataSopralluogo,
      ora_appuntamento: oraSopralluogo,
      tipo_lavoro: tipoLavoroSopralluogo,
      note: noteSopralluogo,
      promemoria: promemoriaSopralluogo,
    })
    .eq('id', sopralluogoModificaId)

  if (error) {
    alert('Errore modifica sopralluogo: ' + error.message)
    return
  }

  setSopralluogoModificaId(null)

  setClienteSopralluogo('')
  setTelefonoSopralluogo('')
  setIndirizzoSopralluogo('')
  setGeolocalizzazioneSopralluogo('')
  setTipoLavoroSopralluogo('')
  setNoteSopralluogo('')
  setPromemoriaSopralluogo('')

  await caricaSopralluoghi()

  alert('Sopralluogo modificato')
  return
}

  const { error } = await supabase.from('sopralluoghi').insert([
    {
      cliente: clienteSopralluogo,
  telefono: telefonoSopralluogo,
  indirizzo: indirizzoSopralluogo,
  geolocalizzazione: geolocalizzazioneSopralluogo,
  data_sopralluogo: dataSopralluogo,
  ora_appuntamento: oraSopralluogo,
  promemoria: promemoriaSopralluogo,
  tipo_lavoro: tipoLavoroSopralluogo,
  note: noteSopralluogo,
  stato: 'da_preventivare',
    },
  ])

  if (error) {
    alert('Errore salvataggio sopralluogo: ' + error.message)
    return
  }

  setClienteSopralluogo('')
setTelefonoSopralluogo('')
setIndirizzoSopralluogo('')
setTipoLavoroSopralluogo('')
setNoteSopralluogo('')
setDataSopralluogo(new Date().toISOString().slice(0, 10))

setOraSopralluogo('')
setPromemoriaSopralluogo('')


  await caricaSopralluoghi()

  alert('Sopralluogo salvato')
}


const caricaSalLavorazioni = async () => {
  const { data, error } = await supabase
    .from('sal_lavorazioni')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Errore caricamento SAL:', error.message)
    return
  }

  setSalLavorazioni(data || [])
}

const caricaPreventivoLavorazioni = async () => {
  const { data, error } = await supabase
    .from('preventivo_lavorazioni')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Errore caricamento lavorazioni preventivo:', error.message)
    return
  }

  setPreventivoLavorazioni(data || [])
}

const salvaSalLavorazione = async (cantiereOverride?: string) => {
  const cantiereSal = cantiereOverride ?? salCantiere
  if (!cantiereSal) {
    alert('Seleziona un cantiere')
    return
  }

  if (!salDescrizione.trim()) {
    alert('Inserisci la descrizione della lavorazione')
    return
  }

  const importoPrevisto = parseImporto(salImportoPrevisto)
  const percentuale = parseImporto(salPercentuale)
  const importoMaturato = (importoPrevisto * percentuale) / 100

  const { error } = await supabase.from('sal_lavorazioni').insert({
    cantiere: cantiereSal,
    descrizione: salDescrizione.trim(),
    importo_previsto: importoPrevisto,
    percentuale,
    importo_maturato: importoMaturato,
    completata: percentuale >= 100,
    note: salNote.trim() || null,
    data_aggiornamento: new Date().toISOString().slice(0, 10),
  })

  if (error) {
    alert('Errore salvataggio SAL: ' + error.message)
    return
  }

  setSalDescrizione('')
  setSalImportoPrevisto('')
  setSalPercentuale('')
  setSalNote('')

  await caricaSalLavorazioni()
}


const eliminaMaterialeCantiere = async (id?: string) => {
  if (!id) return
  const originale = materialiCantiere.find(m => m.id === id)
  if (originale && 'fattura_riga_id' in originale && originale.fattura_riga_id != null) { alert('Assegnazione fattura protetta'); return }

  const conferma = confirm('Eliminare questa riga materiale?')
  if (!conferma) return

  const { error } = await supabase
    .from('materiali_cantiere')
    .delete()
    .is('fattura_riga_id', null)
    .eq('id', id)

  if (error) {
    alert('Errore eliminazione materiale: ' + error.message)
    return
  }

  await caricaEconomia()

  alert('Riga materiale eliminata')
}

const eliminaSalLavorazione = async (id: number, cantiereOverride?: string) => {
  const contesto = contestoEliminazioneSal.current
  const conferma = confirm('Eliminare questa lavorazione SAL?')

  if (!conferma) return

  let lettura = supabase.from('sal_lavorazioni')
    .select('id, cantiere_id, source_lavorazione_id, source_variante_lavorazione_id')
    .eq('id', id)
  if (cantiereOverride !== undefined) lettura = lettura.eq('cantiere', cantiereOverride)
  const { data: riga, error: erroreLettura } = await lettura.maybeSingle()
  if (contestoEliminazioneSal.current !== contesto) return
  if (erroreLettura || !riga || String(riga.id) !== String(id) ||
      riga.source_lavorazione_id === undefined || riga.source_variante_lavorazione_id === undefined) {
    alert('Impossibile verificare la lavorazione SAL. Eliminazione bloccata.')
    return
  }
  const base = riga.source_lavorazione_id !== null
  const variante = riga.source_variante_lavorazione_id !== null
  if (base && variante) {
    alert('Riga SAL con sorgente incoerente. Eliminazione bloccata.')
    return
  }
  if (base || variante) {
    alert('Questa lavorazione SAL deriva dal contratto o da una Variante e non può essere eliminata.')
    return
  }

  let query = supabase
    .from('sal_lavorazioni')
    .delete()
    .eq('id', id)
    .is('source_lavorazione_id', null)
    .is('source_variante_lavorazione_id', null)

  if (cantiereOverride !== undefined) query = query.eq('cantiere', cantiereOverride)
  const { error } = await query

  if (error) {
    alert('Errore eliminazione SAL: ' + error.message)
    return
  }

  await caricaSalLavorazioni()
}

const salvaLavorazionePreventivo = async (cantiereOverride?: string) => {
  const cantiereSal = cantiereOverride ?? salCantiere
  if (!cantiereSal) {
    alert('Seleziona un cantiere')
    return
  }

  if (!prevDescrizione.trim()) {
    alert('Inserisci descrizione')
    return
  }

  const importo =
    parseImporto(prevImporto) ||
    parseImporto(prevQuantita) * parseImporto(prevPrezzoUnitario)

  const { error } = await supabase.from('preventivo_lavorazioni').insert({
    cantiere: cantiereSal,
    descrizione: prevDescrizione,
    importo_previsto: importo,
    quantita: parseImporto(prevQuantita),
    prezzo_unitario: parseImporto(prevPrezzoUnitario),
    unita_misura: prevUnita || null,
  })

  if (error) {
  alert('Errore salvataggio: ' + error.message)
  return
}

setPrevDescrizione('')
setPrevImporto('')
setPrevQuantita('')
setPrevPrezzoUnitario('')
setPrevUnita('')

await caricaPreventivoLavorazioni()

alert('Lavorazione preventivo salvata')

}


const caricaPagamentiFornitori = async () => {
  const { data, error } = await supabase
    .from('pagamenti_fornitori')
    .select('*')
    .order('data_scadenza', { ascending: true })

  if (error) {
    setPagamentiFornitori([])
    if (error.code !== '42501') alert('Errore caricamento fornitori: ' + error.message)
    return
  }

  setPagamentiFornitori((data || []) as PagamentoFornitore[])
}

const testoXml = (doc: Document, tag: string) => {
  return doc.getElementsByTagName(tag)[0]?.textContent?.trim() || ''
}

const numeroXml = (valore: string) => {
  const pulito = valore.replace(',', '.').replace(/[^\d.-]/g, '')
  const numero = Number(pulito)
  return Number.isFinite(numero) ? numero : 0
}

const caricaFatturaXml = async (file: File, soloAnteprima = false): Promise<AnteprimaFattura | undefined> => {
  try {
    const anteprima = leggiAnteprimaXml(await file.text(), file.name, numeroXml)
    if (!soloAnteprima) {
      setFatturaFornitore(anteprima.fornitore); setFatturaPartitaIva(anteprima.partitaIva)
      setFatturaNumero(anteprima.numero); setFatturaData(anteprima.data); setFatturaTotale(anteprima.totale)
      setFatturaNomeFile(file.name); setFatturaTipoFile('xml'); setFatturaTestoOriginale(anteprima.testoOriginale)
      setRigheFatturaDaAssegnare(anteprima.righe)
      alert(anteprima.tipoDocumento === 'TD04' ? 'Nota di credito TD04: salva il documento senza assegnazioni ordinarie, poi apri il percorso di riconciliazione.' : `Fattura XML caricata. Righe trovate: ${anteprima.righe.length}`)
    }
    return anteprima
  } catch (errore) {
    if (soloAnteprima) throw errore
    alert(errore instanceof Error ? errore.message : 'Errore lettura XML')
  }
}


const estraiRigheDaTestoPdf = (testo: string) => {
  const righe = testo
    .split('\n')
    .map((r) => r.trim())
    .filter(Boolean)

  const risultati: RigaFatturaDaAssegnare[] = []

  righe.forEach((riga) => {
    const rigaBassa = riga.toLowerCase()

    if (
      rigaBassa.includes('partita iva') ||
      rigaBassa.includes('codice fiscale') ||
      rigaBassa.includes('telefono') ||
      rigaBassa.includes('email') ||
      rigaBassa.includes('documento') ||
      rigaBassa.includes('totale documento') ||
      rigaBassa.includes('imponibile') ||
      rigaBassa.includes('iva') ||
      rigaBassa.includes('pagamento') ||
      rigaBassa.includes('indirizzo') ||
      rigaBassa.includes('esigibilità') ||
      rigaBassa.includes('esigibilita') ||
      rigaBassa.includes('immediata') ||
      rigaBassa.includes('bonifico') ||
      rigaBassa.includes('iban') ||
      rigaBassa.includes('scadenza') ||
      rigaBassa.includes('totale') ||
      rigaBassa.includes('imposta') ||
      rigaBassa.includes('ritenuta') ||
      rigaBassa.includes('arrotondamento')
    ) {
      return
    }

    const numeri = riga.match(/\d+,\d{2}/g)
    if (!numeri || numeri.length === 0) return

    const totaleStringa = numeri[numeri.length - 1]
    const totaleImponibile =
      Number(totaleStringa.replace(/\./g, '').replace(',', '.')) || 0

    if (totaleImponibile <= 0) return

    let descrizione = riga

    descrizione = descrizione.replace(/^\d+\s+/, '')
    descrizione = descrizione.replace(/\d+,\d{2}.*$/g, '')
    descrizione = descrizione.replace(/\s+/g, ' ').trim()

    if (descrizione.length < 4) return

    const matchCompleto = riga.match(
  /(\d+,\d+)\s+(\d+,\d+)\s+(nr|pz|mt|kg|lt|cf|mq|mc)\s+(\d+,\d+)\s+(\d+,\d+)$/i
)

let quantita = 1
let prezzoNetto = totaleImponibile
let um = '-'
let aliquotaIva = 22
let totaleConIva =
  Math.round((totaleImponibile * (1 + aliquotaIva / 100)) * 100) / 100

if (matchCompleto) {
  quantita = Number(matchCompleto[1].replace(',', '.')) || 1

  prezzoNetto =
    Number(matchCompleto[2].replace(',', '.')) || totaleImponibile

  um = matchCompleto[3]

  aliquotaIva =
    Number(matchCompleto[4].replace(',', '.')) || 22

  const totaleNetto =
    Number(matchCompleto[5].replace(',', '.')) || totaleImponibile

  totaleConIva =
    Math.round((totaleNetto * (1 + aliquotaIva / 100)) * 100) / 100
}

   risultati.push({
  numero_riga: risultati.length + 1,
  descrizione,
  quantita,
  prezzo_unitario: prezzoNetto,
  unita_misura: um,
  aliquota_iva: aliquotaIva,
  totale_riga: totaleConIva,
  cantiere: '',
})
  })

  return risultati
}


const estraiTotaleDocumentoPdf = (testo: string) => {
  const righe = testo
    .split('\n')
    .map((r) => r.trim())
    .filter(Boolean)

  const rigaTotale = righe.find((r) => {
    const b = r.toLowerCase()
    return (
      b.includes('totale documento') ||
      b.includes('totale fattura') ||
      b.includes('totale da pagare')
    )
  })

  if (!rigaTotale) return 0

  const numeri = rigaTotale.match(/\d+,\d{2}/g) || []
  const ultimo = numeri[numeri.length - 1]

  return ultimo ? Number(ultimo.replace(/\./g, '').replace(',', '.')) || 0 : 0
}


const caricaFatturaPdf = async (file: File, soloAnteprima = false): Promise<AnteprimaFattura | undefined> => {
  try {
    const pdfjsLib = await import('pdfjs-dist')
    pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'

    const buffer = await file.arrayBuffer()
    const pdf = await pdfjsLib.getDocument({ data: buffer }).promise

    let testoCompleto = ''

    for (let pagina = 1; pagina <= pdf.numPages; pagina++) {
      const page = await pdf.getPage(pagina)

      const viewport = page.getViewport({ scale: 2 })

      const canvas = document.createElement('canvas')
      const context = canvas.getContext('2d')

      if (!context) continue

      canvas.width = viewport.width
      canvas.height = viewport.height

      await page.render({
  canvas,
  canvasContext: context,
  viewport,
}).promise

      const image = canvas.toDataURL('image/png')

      const risultato = await Tesseract.recognize(
        image,
        'ita'
      )

      testoCompleto += risultato.data.text + '\n'
    }

    console.log('TESTO OCR PDF:', testoCompleto)

    const righePdf = estraiRigheDaTestoPdf(testoCompleto)
    const matchFornitore = testoCompleto.match(/Denominazione:\s*(.+)/i)
    const fornitoreEstratto = matchFornitore ? matchFornitore[1].trim() : 'Fornitore da PDF'
    const totaleDocumentoPdf = estraiTotaleDocumentoPdf(testoCompleto)
    const totale = String(totaleDocumentoPdf > 0 ? totaleDocumentoPdf : righePdf.reduce((tot, r) => tot + r.totale_riga, 0))
    const data = new Date().toISOString().slice(0, 10)
    if (!soloAnteprima) {
      setFatturaNomeFile(file.name)
      setFatturaTipoFile('pdf')
      setFatturaTestoOriginale(testoCompleto)
      setRigheFatturaDaAssegnare(righePdf)
      setFatturaFornitore(fornitoreEstratto)
      setFatturaNumero(file.name)
      setFatturaData(data)
      setFatturaTotale(totale)
      alert('PDF elaborato con OCR.')
    }
    return { fornitore: fornitoreEstratto, partitaIva: '', numero: file.name, data, totale,
      nomeFile: file.name, tipoFile: 'pdf', testoOriginale: testoCompleto, righe: righePdf }
  } catch (errore) {
    if (soloAnteprima) throw errore
    console.error(errore)
    alert('Errore OCR PDF.')
  }
}



const caricaSpeseImpresa = async () => {
  const { data, error } = await supabase
    .from('spese_impresa')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Errore caricamento spese impresa:', error.message)
    return
  }

  setSpeseImpresa(data || [])
}





const caricaRigheMaterialiFatture = async () => {
  const dimensionePagina = 500
  const righe: RigaMaterialeFatturaStorico[] = []
  for (let da = 0; ; da += dimensionePagina) {
    const { data, error } = await supabase
      .from('fatture_fornitori_righe')
      .select('id, fattura_id, descrizione, categoria_economica, prezzo_unitario')
      .eq('categoria_economica', 'materiale_cantiere')
      .order('id', { ascending: true })
      .range(da, da + dimensionePagina - 1)

    if (error) {
      console.error('Errore caricamento storico materiali fatture:', error)
      return
    }
    const pagina = (data || []) as RigaMaterialeFatturaStorico[]
    righe.push(...pagina)
    if (pagina.length < dimensionePagina) break
  }
  setRigheMaterialiFatture(righe)
}

const caricaRigheAttrezzatureFatture = async () => {
  const dimensionePagina = 500
  const righe: RigaAttrezzaturaFatturaStorico[] = []
  for (let da = 0; ; da += dimensionePagina) {
    const { data, error } = await supabase
      .from('fatture_fornitori_righe')
      .select('id, fattura_id, descrizione, categoria_economica, prezzo_unitario')
      .eq('categoria_economica', 'attrezzo_ditta')
      .order('id', { ascending: true })
      .range(da, da + dimensionePagina - 1)

    if (error) {
      console.error('Errore caricamento storico attrezzature fatture:', error)
      return
    }
    const pagina = (data || []) as RigaAttrezzaturaFatturaStorico[]
    righe.push(...pagina)
    if (pagina.length < dimensionePagina) break
  }
  setRigheAttrezzatureFatture(righe)
}

// Lo storico dei prezzi serve solo nei due pannelli del cantiere.
// Dopo una scrittura mantieni aggiornati anche i pannelli affiancati.
const storicoConsultato = useRef({ materiali: false, attrezzature: false })
const richiediStoricoFatture = (sezione: string) => {
  if (sezione === 'materiali' || sezione === 'attrezzature') {
    storicoConsultato.current[sezione] = true
    return sezione === 'materiali' ? caricaRigheMaterialiFatture() : caricaRigheAttrezzatureFatture()
  }
}

const caricaFattureFornitori = async (motivo: 'avvio' | 'scrittura' | 'classificazione' = 'scrittura') => {
  // Anche la Home eventualmente affiancata deve rileggere i totali dopo una scrittura.
  if (motivo === 'scrittura') window.dispatchEvent(new Event(EVENTO_FATTURE_AGGIORNATE))
  const letto = await aggiornaRegistroFornitori(motivo === 'avvio' ? 'avvio' : 'scrittura')
  if (!letto) {
    if (motivo === 'classificazione') throw Error('Ricarica il registro fatture fornitori.')
    return
  }
  if (motivo !== 'avvio') await Promise.all([
    storicoConsultato.current.materiali && caricaRigheMaterialiFatture(),
    storicoConsultato.current.attrezzature && caricaRigheAttrezzatureFatture(),
  ])
}

const caricaFattureEmesse = async (propagaErrore = false) => {
  const { data, error } = await supabase
    .from('fatture_emesse')
    .select('*')
    .order('data_fattura', { ascending: false })

  if (error) {
    console.error(error)
    if (propagaErrore) throw error
    return
  }

  setFattureEmesse(data || [])
}


const caricaIncassiNonFatturati = async () => {
  const { data, error } = await supabase
    .from('incassi_non_fatturati')
    .select('*')
    .order('data_incasso', { ascending: false })

  if (error) {
    console.error(error)
    return
  }

  setIncassiNonFatturati(data || [])
}

const salvaIncassoNonFatturato = async () => {
  const { error } = await supabase
    .from('incassi_non_fatturati')
    .insert([
      {
        data_incasso: nuovoIncassoNonFatturato.data_incasso || null,
        cliente: nuovoIncassoNonFatturato.cliente || '',
        cantiere: nuovoIncassoNonFatturato.cantiere || '',
        descrizione: nuovoIncassoNonFatturato.descrizione || '',
        importo: Number(nuovoIncassoNonFatturato.importo || 0),
        metodo: nuovoIncassoNonFatturato.metodo || '',
        note: nuovoIncassoNonFatturato.note || '',
        stato: 'non_fatturato',
      },
    ])

  if (error) {
    alert('Errore salvataggio incasso: ' + error.message)
    return
  }

  await caricaIncassiNonFatturati()

  setNuovoIncassoNonFatturato({
    data_incasso: '',
    cliente: '',
    cantiere: '',
    descrizione: '',
    importo: 0,
    metodo: '',
    note: '',
  })

  setPopupIncassoNonFatturato(false)

  alert('Incasso non fatturato salvato')
}


const salvaNuovaFatturaEmessa = async () => {
  const totale =
    Number(nuovaFatturaEmessa.imponibile || 0) +
    (Number(nuovaFatturaEmessa.imponibile || 0) *
      Number(nuovaFatturaEmessa.iva || 0)) /
      100

  const { error } = await supabase
    .from('fatture_emesse')
    .insert([
      {
        numero_fattura:
          nuovaFatturaEmessa.numero_fattura,

        data_fattura:
          nuovaFatturaEmessa.data_fattura,

        cliente:
          nuovaFatturaEmessa.cliente,

        cantiere:
          nuovaFatturaEmessa.cantiere,

        imponibile: Number(
          nuovaFatturaEmessa.imponibile || 0
        ),

        iva: Number(
          nuovaFatturaEmessa.iva || 0
        ),

        totale,

        importo_incassato: Number(
          nuovaFatturaEmessa.importo_incassato || 0
        ),

        stato:
  Number(nuovaFatturaEmessa.importo_incassato || 0) <= 0
    ? 'emessa'
    : Number(nuovaFatturaEmessa.importo_incassato || 0) >= totale
    ? 'incassata'
    : 'parziale',

        note:
          nuovaFatturaEmessa.note || '',
      },
    ])

  if (error) {
    alert(
      'Errore salvataggio fattura: ' +
        error.message
    )
    return
  }

  await caricaFattureEmesse()

  setPopupNuovaFatturaEmessa(false)

  alert('Fattura emessa salvata')
}

const caricaFatturaEmessaXml = async (
  file: File
) => {
  try {
    const testo = await file.text()
 const nomePulito = file.name
  .replace(/\.[^/.]+$/, '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-zA-Z0-9_-]/g, '_')
  .replace(/_+/g, '_')
  .replace(/^_+|_+$/g, '')

const filePath = `fatture-emesse/xml/${Date.now()}_${nomePulito}.xml`

const { error: uploadError } = await supabase.storage
  .from('preventivi')
  .upload(filePath, file)

if (uploadError) {
  alert('Errore upload XML: ' + uploadError.message)
  return
}

const { data: publicData } = supabase.storage
  .from('preventivi')
  .getPublicUrl(filePath)

const xmlUrl = publicData.publicUrl


    const parser = new DOMParser()

    const xml = parser.parseFromString(
      testo,
      'text/xml'
    )

    const leggi = (tag: string) =>
      xml.getElementsByTagName(tag)?.[0]
        ?.textContent || ''

    const numero = leggi('Numero')

    const data = leggi('Data')

    const totale = Number(
      leggi('ImportoTotaleDocumento') || 0
    )

    const imponibile = Number(
      leggi('ImponibileImporto') || 0
    )

    const iva = Number(
      leggi('Imposta') || 0
    )

    const nome =
      leggi('Nome') || ''

    const cognome =
      leggi('Cognome') || ''

    const cliente = `${nome} ${cognome}`.trim()

    const scadenza = leggi(
      'DataScadenzaPagamento'
    )

    const pagamento = leggi(
      'ModalitaPagamento'
    )

  const annoFattura = String(data || '').slice(0, 4)

const { data: esistente } = await supabase
  .from('fatture_emesse')
  .select('id, numero_fattura, data_fattura')
  .eq('numero_fattura', numero)
  .gte('data_fattura', `${annoFattura}-01-01`)
  .lte('data_fattura', `${annoFattura}-12-31`)
  .limit(1)

   if (esistente && esistente.length > 0) {
  const { error: updateError } = await supabase
    .from('fatture_emesse')
    .update({
      xml_url: xmlUrl,
    })
    .eq('id', esistente[0].id)

  if (updateError) {
    alert('Errore aggiornamento XML: ' + updateError.message)
    return
  }

  await caricaFattureEmesse()

  console.log('XML collegato a fattura già presente:', numero)
  return
}

    const { error } = await supabase
      .from('fatture_emesse')
      .insert([
        {
          numero_fattura: numero,
          data_fattura: data,
          cliente,
          imponibile,
          iva,
          totale,
          importo_incassato: 0,
          stato: 'emessa',
xml_url: xmlUrl,
          note:
            `Import XML Bluenext\n` +
            `Scadenza: ${scadenza}\n` +
            `Pagamento: ${pagamento}`,
        },
      ])

    if (error) {
      alert(
        'Errore import fattura: ' +
          error.message
      )
      return
    }

    await caricaFattureEmesse()

    console.log(
      'Fattura emessa importata:',
      numero
    )
  } catch (err) {
    console.error(err)

    alert(
      'Errore lettura XML fattura emessa'
    )
  }
}



const caricaFatturaEmessaPdf = async (
  file: File
) => {
  try {
    const nomePulito = file.name
      .replace(/\.[^/.]+$/, '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '')

    const filePath =
      `fatture-emesse/pdf/${Date.now()}_${nomePulito}.pdf`

    const { error: uploadError } =
      await supabase.storage
        .from('preventivi')
        .upload(filePath, file)

    if (uploadError) {
      alert(
        'Errore upload PDF: ' +
          uploadError.message
      )
      return
    }

    const { data: publicData } =
      supabase.storage
        .from('preventivi')
        .getPublicUrl(filePath)

    const pdfUrl = publicData.publicUrl

   const nomeSenzaEstensione = file.name.replace(/\.[^/.]+$/, '')

const partiNome = nomeSenzaEstensione.split('_')

const numeroEstratto =
  partiNome.length >= 2
    ? partiNome[1]
    : file.name.match(/\d+/)?.[0] || ''


alert('PDF letto: ' + file.name + '\nNumero estratto: ' + numeroEstratto)

    if (!numeroEstratto) {
      console.log(
        'Numero fattura non trovato nel PDF'
      )
      return
    }

    const { data: esistente } =
      await supabase
        .from('fatture_emesse')
        .select('id')
        .ilike(
          'numero_fattura',
          `%${numeroEstratto}%`
        )
        .limit(1)

    if (
      !esistente ||
      esistente.length === 0
    ) {
      console.log(
        'Nessuna fattura trovata per PDF:',
        numeroEstratto
      )
      return
    }

    const { error: updateError } =
      await supabase
        .from('fatture_emesse')
        .update({
          pdf_url: pdfUrl,
        })
        .eq('id', esistente[0].id)

    if (updateError) {
      alert(
        'Errore collegamento PDF: ' +
          updateError.message
      )
      return
    }

    await caricaFattureEmesse()

    console.log(
      'PDF collegato:',
      numeroEstratto
    )
  } catch (err) {
    console.error(err)

    alert(
      'Errore import PDF fattura emessa'
    )
  }
}

const approvaPreventivoAiECreaCantiere = async (p: PreventivoCantiere & { id: string }, dallaRevisione = false) => {
  await eseguiOperazionePreventivo(async () => {
    if (dallaRevisione && preventivoAiGenerato?.id !== p.id) throw Error('Riapri la revisione dal Registro.')
    const salvato = dallaRevisione ? await salvaBozzaCorrente() : p
    try {
      const confermato = await approvaConCantiere(supabase, salvato, new Date().toISOString().slice(0, 10))
      aggiornaRevisioneVisibile(confermato)
      if (dallaRevisione) setMostraRevisionePreventivoAi(false)
      alert('Preventivo approvato e cantiere creato.')
      return true
    } finally {
      await Promise.all([caricaCantieri(), caricaEconomia()])
    }
  })
}

const apriPreventivoAiGeneratoInModifica = () => {
  if (!preventivoAiGenerato || !richiedi('registro')) return

  setSezioneAttiva('registro')
  setRegistroTab('preventivi')
  setRegistroCerca('')
  setSopralluogoAperto(null)

  setPreventivoRegistroEdit(String(preventivoAiGenerato.id))
  setPreventivoRegistroCantiere(preventivoAiGenerato.cantiere || '')
  setPreventivoRegistroNomeFile(preventivoAiGenerato.nome_file || '')
  setPreventivoRegistroImporto(
    String(preventivoAiGenerato.importo_totale || '')
  )
  setPreventivoRegistroNote(preventivoAiGenerato.note || '')
}



const richiestaFattura = useRef(0)
const apriFatturaFornitore = async (fatturaId: string) => {
  const richiesta = ++richiestaFattura.current
  try {
    const righe = await leggiRigheApertura(supabase, fatturaId)
    if (richiesta !== richiestaFattura.current) return
    setFatturaApertaId(fatturaId)
    setRigheFatturaAperta(righe)
  } catch (e) {
    if (richiesta === richiestaFattura.current)
      alert(e instanceof Error ? e.message : 'Errore apertura righe fattura')
  }
}

const salvataggioDocumentoRef = useRef<ReturnType<typeof creaSalvataggioDocumento> | null>(null)
const salvaModificheFatturaAperta = async (righeIds?: string[]) => {
  if (!fatturaApertaId) throw Error('Nessuna fattura aperta')
  const righeDaClassificare = righeIds ? righeFatturaAperta.filter(r => typeof r.id === 'string' && righeIds.includes(r.id)) : righeFatturaAperta
  if (righeIds && (!righeIds.length || new Set(righeIds).size !== righeIds.length || righeDaClassificare.length !== righeIds.length)) throw Error('Selezione documentale non valida: rileggere la fattura')
  salvataggioDocumentoRef.current ??= creaSalvataggioDocumento(supabase)
  await salvataggioDocumentoRef.current.salva(fatturaApertaId, righeDaClassificare)
  try {
    await caricaFattureFornitori('classificazione')
    await caricaEconomia()
    await caricaSpeseImpresa()
  } catch (e) {
    throw Object.assign(Error('Classificazione salvata dal server; rilettura non completata. ' + messaggioAssegnazione(e)), { classificazioneSalvata: true })
  }
  // La schermata resta aperta: l'assegnazione quantitativa e' un'azione distinta.
}

const eliminaFatturaFornitore = async (fattura: FatturaFornitore) => {
  if (!fattura.id) return
  try { await verificaFatturaLegacy(supabase, fattura.id) }
  catch (e) { alert(e instanceof Error ? e.message : 'Verifica assegnazioni non riuscita'); return }

  const conferma = confirm(
    `Vuoi eliminare la fattura ${fattura.numero_fattura} di ${fattura.fornitore}?\n\nVerranno eliminate anche le righe collegate.`
  )

  if (!conferma) return

const { error } = await supabase
  .from('fatture_fornitori')
  .delete()
  .eq('id', fattura.id)

  if (error) {
    alert('Errore eliminazione fattura: ' + error.message)
    return
  }

await supabase
  .from('materiali_cantiere')
  .delete()
    .is('fattura_riga_id', null)
  .eq('nome_file', fattura.nome_file || '')

  if (fatturaApertaId === fattura.id) {
    setFatturaApertaId(null)
    setRigheFatturaAperta([])
  }

  await caricaFattureFornitori()
  await caricaEconomia()
  await caricaPagamentiFornitori()

  alert('Fattura eliminata')
}


const [operaiRapportino, setOperaiRapportino] = useState<
  { nome: string; ore: number; costo: number }[]
>([])
const [costoExtraRapportino, setCostoExtraRapportino] = useState('')
const [operaioSelezionato, setOperaioSelezionato] = useState('')
const [oreOperaio, setOreOperaio] = useState(0)
const [sottoSezioneCantieri, setSottoSezioneCantieri] = useState('elenco')
const [cantiereSchedaSelezionato, setCantiereSchedaSelezionato] = useState<string | null>(null)
const [sottoSezionePagamenti, setSottoSezionePagamenti] = useState('operai')

const [fileUrlAnalisi, setFileUrlAnalisi] = useState<string | null>(null)
const [fileTipoAnalisi, setFileTipoAnalisi] = useState<string | null>(null)

const [cantiereRegistroEdit, setCantiereRegistroEdit] = useState<string | null>(null)
const [cantiereRegistroNome, setCantiereRegistroNome] = useState('')
const [cantiereRegistroPreventivo, setCantiereRegistroPreventivo] = useState('')
const [cantiereRegistroInizio, setCantiereRegistroInizio] = useState('')
const [cantiereRegistroFine, setCantiereRegistroFine] = useState('')
const [cantiereRegistroConcluso, setCantiereRegistroConcluso] = useState(false)

const [preventivoRegistroEdit, setPreventivoRegistroEdit] = useState<string | null>(null)
const [pdfSopralluogoId, setPdfSopralluogoId] = useState<string | null>(null)
const [preventivoSopralluogoId, setPreventivoSopralluogoId] = useState<string | null>(null)
const [preventivoAiGenerato, setPreventivoAiGenerato] =
  useState<any | null>(null)

const [preventivoRegistroCantiere, setPreventivoRegistroCantiere] = useState('')
const [preventivoRegistroNomeFile, setPreventivoRegistroNomeFile] = useState('')
const [preventivoRegistroImporto, setPreventivoRegistroImporto] = useState('')
const [preventivoRegistroNote, setPreventivoRegistroNote] = useState('')


const [pagamentiOperai, setPagamentiOperai] = useState<PagamentoOperaio[]>([])
const [operaioPagamento, setOperaioPagamento] = useState('')
const [importoPagamento, setImportoPagamento] = useState('')
const [dataPagamento, setDataPagamento] = useState('')
const [metodoPagamento, setMetodoPagamento] = useState('')
const [notaPagamento, setNotaPagamento] = useState('')

const [scadenzaPagamentiOperai, setScadenzaPagamentiOperai] = useState('')
const [giorniPreavvisoPagamenti, setGiorniPreavvisoPagamenti] = useState(3)

const [assistenteAttivo, setAssistenteAttivo] = useState(false)
const [recognitionAssistente, setRecognitionAssistente] = useState<any>(null)

const [timbraturaInModifica, setTimbraturaInModifica] = useState<string | null>(null)
const [dataTimbraturaModifica, setDataTimbraturaModifica] = useState('')
const [oraEntrataModifica, setOraEntrataModifica] = useState('')
const [oraUscitaModifica, setOraUscitaModifica] = useState('')
const [statoTimbraturaModifica, setStatoTimbraturaModifica] = useState('aperto')





type RigaDocumentoAnalizzato = {
  descrizione: string
  quantita: number
  unita_misura: string
  prezzo_unitario: number
  totale: number
  riga_originale: string
}

const normalizzaTestoDocumento = (testo: string) => {
  if (!testo) return ''

  return testo
    .replace(/\r/g, '\n')
    .replace(/[·•]+/g, ' ')
    .replace(/\.{2,}/g, ' ')
    .replace(/[|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(
      /\s(\d{1,3})\s+(?=[A-ZÀ-Ü])/g,
      '\n$1 '
    )
    .replace(
      /(mq|m²|ml|m|cad|pz|kg|lt|corpo)\s+/gi,
      ' $1 '
    )
    .trim()
}

const analizzaRigheDocumento = (testo: string): RigaDocumentoAnalizzato[] => {
  if (!testo) return []

  const testoNormalizzato = normalizzaTestoDocumento(testo)

  const righe = testoNormalizzato
    .split('\n')
    .map((r) => r.trim())
    .filter((r) => r.length > 5)

  return righe
    .map((riga) => {
      const rigaPulita = riga.replace(/\s+/g, ' ')

      const numeri =
        rigaPulita.match(/\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2}|\d+\.\d{2}|\d+/g) || []

      if (numeri.length === 0) return null

      const patternComputo = rigaPulita.match(
        /(mq|m²|ml|m|cad|pz|kg|lt|corpo)\s+([\d.,]+)\s+([\d.,]+)\s*([\d.,]+)?/i
      )

      let unitaMisura = 'corpo'
      let quantitaNumero = '1'
      let prezzoNumero = numeri[numeri.length - 1]
      let totaleNumero = numeri[numeri.length - 1]

      if (patternComputo) {
        unitaMisura = patternComputo[1].toLowerCase()
        quantitaNumero = patternComputo[2]
        prezzoNumero = patternComputo[3]

        if (patternComputo[4]) {
          totaleNumero = patternComputo[4]
        } else {
          const qta = parseImporto(quantitaNumero)
          const prezzo = parseImporto(prezzoNumero)
          totaleNumero = String(qta * prezzo)
        }
      } else if (numeri.length >= 3) {
        quantitaNumero = numeri[numeri.length - 3]
        prezzoNumero = numeri[numeri.length - 2]
        totaleNumero = numeri[numeri.length - 1]
      }

      const quantita = parseImporto(quantitaNumero) || 1
      const prezzoUnitario = parseImporto(prezzoNumero)
      const totale = parseImporto(totaleNumero)

      if (!totale || totale <= 0) return null

      const descrizione = rigaPulita
        .replace(patternComputo?.[0] || '', '')
        .replace(/\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2}|\d+\.\d{2}|\d+/g, '')
        .replace(/\b(mq|m²|ml|m|cad|pz|kg|lt|corpo)\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim()

      if (!descrizione || descrizione.length < 4) return null

      return {
        descrizione,
        quantita,
        unita_misura: unitaMisura,
        prezzo_unitario: prezzoUnitario,
        totale,
        riga_originale: riga,
      }
    })
    .filter(Boolean) as RigaDocumentoAnalizzato[]
}

const salvaInMemoriaPrezzi = async ({
  descrizione,
  categoria,
  unita_misura,
  prezzo_unitario,
  prezzo_totale,
  quantita,
  cantiere,
  fonte,
  note,
}: MemoriaPrezzo) => {
  if (!descrizione || !prezzo_unitario) return

  const { error } = await supabase
    .from('memoria_prezzi')
    .insert({
      descrizione,
      categoria: categoria || null,
      unita_misura: unita_misura || null,
      prezzo_unitario,
      prezzo_totale: prezzo_totale || null,
      quantita: quantita || null,
      cantiere: cantiere || null,
      fonte: fonte || 'lavoro reale ARTECNA',
      provincia: 'Catania',
      note: note || null,
    })

  if (error) {
    console.log('Errore salvataggio memoria prezzi:', error.message)
    return
  }

  await caricaMemoriaPrezzi()
}

const calcolaMediaPrezziSimili = useMemo(() => creaConfrontoMemoria(memoriaPrezziValidi), [memoriaPrezziValidi])

const verificaPrezzoAnomalo = (descrizione: string, prezzo: number, unitaMisura?: string,
  media = calcolaMediaPrezziSimili(descrizione, unitaMisura)) => {
  if (!media || !prezzo) return ''

  const differenza = ((prezzo - media) / media) * 100

  if (differenza > 30) {
    return `⚠️ Prezzo alto: circa ${differenza.toFixed(0)}% sopra la media ARTECNA/Catania`
  }

  if (differenza < -30) {
    return `⚠️ Prezzo basso: circa ${Math.abs(differenza).toFixed(0)}% sotto la media ARTECNA/Catania`
  }

  return '✅ Prezzo in linea con la memoria prezzi ARTECNA'
}

const salvaDocumentoAnalizzatoInEconomia = async (
  tipo: 'preventivo' | 'materiale' | 'attrezzo'
) => {
  if (!cantiereScheda) {
    alert('Seleziona prima un cantiere')
    return
  }

  const importo = parseImporto(importoRilevatoDocumento)

  if (!importo || importo <= 0) {
    alert('Importo non valido')
    return
  }

  const baseData = {
    cantiere: cantiereScheda,
    descrizione: nomeFileAnalisiDocumento || 'Documento analizzato',
    quantita: 1,
    prezzo_unitario: importo,
    totale: importo,
    fornitore: 'Documento analizzato',
    data_documento: oggi,
    nome_file: nomeFileAnalisiDocumento || 'Documento analizzato',
    file_url: fileUrlAnalisi || null,
    file_tipo: fileTipoAnalisi || null,
    anteprima_testo: testoEstrattoDocumento || null,
  }

  let error = null

if (tipo === 'preventivo') {
  const res = await supabase.from('preventivi_cantiere').insert([
    {
      cantiere: cantiereScheda,
      importo_totale: importo,
      nome_file: nomeFileAnalisiDocumento || 'Documento analizzato',
      note: 'Importato da analisi documento',

      file_url: fileUrlAnalisi || null,
      file_path: filePathAnalisi || null,

      file_tipo: fileTipoAnalisi || null,
      anteprima_testo: testoEstrattoDocumento || null,
    },
  ])

  error = res.error

 if (!error) {
  const righeDocumento = analizzaRigheDocumento(testoEstrattoDocumento || '')

  if (righeDocumento.length > 0) {
    await supabase.from('preventivo_lavorazioni').insert(
      righeDocumento.map((r) => ({
        cantiere: cantiereScheda,
        descrizione: r.descrizione,
        importo_previsto: r.totale,
        quantita: r.quantita,
        prezzo_unitario: r.prezzo_unitario,
        unita_misura: r.unita_misura,
      }))
    )
  } else {
    await supabase.from('preventivo_lavorazioni').insert([
      {
        cantiere: cantiereScheda,
        descrizione: nomeFileAnalisiDocumento || 'Documento analizzato',
        importo_previsto: importo,
        quantita: 1,
        prezzo_unitario: importo,
        unita_misura: 'corpo',
      },
    ])
  }

  await caricaPreventivoLavorazioni()
}
}



  if (tipo === 'materiale') {
    const res = await supabase.from('materiali_cantiere').insert([baseData])
    error = res.error
  }

  if (tipo === 'attrezzo') {
    const res = await supabase.from('attrezzi_cantiere').insert([
      {
        ...baseData,
        nota: 'Importato da analisi documento',
      },
    ])
    error = res.error
  }

  if (error) {
    alert('Errore salvataggio: ' + error.message)
    return
  }

  await caricaEconomia()

  alert(`Salvato come ${tipo}`)
}

const storicoGiornaliero = () => {
  const giorni: Record<string, number> = {}


  const timbratureNelPeriodo = timbrature.filter(t => t.data &&
    (!dataDa || t.data >= dataDa) && (!dataA || t.data <= dataA))
  const rapportiniNelPeriodo = rapportini.filter(r => r.data &&
    (!dataDa || r.data >= dataDa) && (!dataA || r.data <= dataA))
  const dateManodopera = new Set([
    ...timbratureNelPeriodo.map(t => t.data),
    ...rapportiniNelPeriodo.map(r => r.data),
  ])
  dateManodopera.forEach(data => {
    giorni[data] = -contabilizzaManodopera({
      rapportini: rapportiniNelPeriodo.filter(r => r.data === data),
      timbrature: timbratureNelPeriodo.filter(t => t.data === data),
      calcolaCostoOperativoTimbratura: calcolaCostoTimbratura,
    }).costoTotaleManodoperaContabile
  })
materialiCantiere.forEach((m) => {
  const dataMateriale = m.data_documento || oggi

  if (dataDa && dataMateriale < dataDa) return
  if (dataA && dataMateriale > dataA) return

  const costo = Number(m.totale || 0)

  if (!giorni[dataMateriale]) {
    giorni[dataMateriale] = 0
  }
  giorni[dataMateriale] += costo * -1
})
  return Object.entries(giorni)
    .map(([data, costo]) => ({
      data,
      costo,
    }))
    .sort((a, b) => a.data.localeCompare(b.data))
}
const utileNelTempo = () => {
  const giorni: Record<string, number> = {}

  // COSTI (già negativi)
  storicoGiornaliero().forEach((g) => {
    giorni[g.data] = g.costo
  })

  // PREVENTIVI distribuiti (semplificato)
  cantieri.forEach((c) => {
    const preventivo = Number(c.preventivo || 0)

    if (!preventivo) return

    // distribuiamo su una sola data (oggi per ora)
    const data = oggi

    if (!giorni[data]) {
      giorni[data] = 0
    }

    giorni[data] += preventivo
  })

  return Object.entries(giorni)
    .map(([data, valore]) => ({
      data,
      valore,
    }))
    .sort((a, b) => a.data.localeCompare(b.data))
}

const controlloCostiPro = () => {
  return cantieri.map((c) => {
    const preventivo = Number(c.preventivo || 0)

    const costoManodopera = contabilizzaManodopera({
      rapportini: rapportini.filter(r => r.cantiere === c.nome),
      timbrature: timbrature.filter(t => t.cantiere === c.nome),
      calcolaCostoOperativoTimbratura: calcolaCostoTimbratura,
    }).costoTotaleManodoperaContabile

    const costoMateriali = materialiCantiere
      .filter((m) => m.cantiere === c.nome)
      .reduce((tot, m) => tot + Number(m.totale || 0), 0)

    const costoAttrezzi = attrezziCantiere
      .filter((a) => a.cantiere === c.nome)
      .reduce((tot, a) => tot + Number(a.totale || 0), 0)

    const costoTotale =
      costoManodopera + costoMateriali + costoAttrezzi

    const utile = preventivo - costoTotale
    const margine = preventivo > 0 ? (utile / preventivo) * 100 : 0


    const stato =
      utile < 0
        ? 'perdita'
        : margine < 10
        ? 'attenzione'
        : 'ok'

    return {
      nome: c.nome,
      preventivo,
      costoTotale,
      utile,
      margine,
      stato,
    }
  })
}

const caricaFilePreventivo = async (file: File) => {
  if (!file || !cantiereScheda) {
    alert('Seleziona cantiere e file')
    return
  }

  const fakeEvent = {
    target: {
      files: [file],
    },
  } as unknown as React.ChangeEvent<HTMLInputElement>

  await handleUploadPreventivo(fakeEvent)
}

const parseNumeroMonetarioExcel = (valore: unknown) => {
  if (typeof valore === 'number') {
    return Number.isFinite(valore) && valore > 0 ? valore : null
  }

  const testo = String(valore || '').trim()
  if (!testo || testo.includes('%')) return null
  if (/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/.test(testo)) return null

  const corrispondenze = testo.match(/\d[\d.,]*/g)

  if (!corrispondenze) return null

  const numeri = corrispondenze
    .map((numero) => {
      const ultimaVirgola = numero.lastIndexOf(',')
      const ultimoPunto = numero.lastIndexOf('.')
      let normalizzato = numero

      if (ultimaVirgola >= 0 && ultimoPunto >= 0) {
        normalizzato =
          ultimaVirgola > ultimoPunto
            ? numero.replace(/\./g, '').replace(',', '.')
            : numero.replace(/,/g, '')
      } else if (ultimaVirgola >= 0) {
        const decimali = numero.length - ultimaVirgola - 1
        normalizzato =
          decimali > 0 && decimali <= 2
            ? numero.replace(',', '.')
            : numero.replace(/,/g, '')
      } else if (ultimoPunto >= 0) {
        const decimali = numero.length - ultimoPunto - 1
        normalizzato =
          numero.split('.').length > 2 || decimali === 3
            ? numero.replace(/\./g, '')
            : numero
      }

      return Number(normalizzato)
    })
    .filter(
      (numero) =>
        Number.isFinite(numero) && numero > 0 && numero <= 100_000_000
    )

  return numeri.length > 0 ? Math.max(...numeri) : null
}

const rilevaTotalePreventivoExcel = (righe: unknown[][]) => {
  const candidati: Array<{ importo: number; priorita: number; riga: number }> = []

  righe.forEach((riga, indiceRiga) => {
    const testoRiga = riga
      .map((cella) => String(cella || '').trim().toLowerCase())
      .join(' ')
      .replace(/\s+/g, ' ')

    const totaleForte =
      /\b(totale generale|totale complessivo|importo totale|totale preventivo|totale offerta)\b/.test(
        testoRiga
      )
    const totaleEsplicito = riga.some((cella) =>
      /^totale(?:\s+(?:lavori|netto|preventivo))?\s*:?$/i.test(
        String(cella || '').trim()
      )
    )

    if (!totaleForte && !totaleEsplicito) return

    const valori = riga
      .map(parseNumeroMonetarioExcel)
      .filter((valore): valore is number => valore !== null)

    if (valori.length === 0) return

    candidati.push({
      importo: Math.max(...valori),
      priorita: totaleForte ? 2 : 1,
      riga: indiceRiga,
    })
  })

  candidati.sort((a, b) => b.priorita - a.priorita || b.riga - a.riga)
  return candidati[0]?.importo ?? null
}

const handleUploadPreventivo = async (e: React.ChangeEvent<HTMLInputElement>) => {
  const file = e.target.files?.[0]

  if (!file || !cantiereScheda) {
    alert('Seleziona cantiere e file')
    return
  }

  let fogli
  let excel
  try {
    fogli = await scegliFogli(file)
    if (!fogli) return
    if (fogli.length) {
      excel = await parseExcelDocument(file, fogli)
      const copie = fogliRipetuti(excel.rows)
      if (copie.length && !confirm(copie.join('\n') + '\nConteggiare tutti i fogli selezionati?')) return
    }
  } catch {
    alert('Impossibile leggere i fogli Excel. Verifica il file e riprova.')
    return
  }
  const estensione = file.name.split('.').pop()?.toLowerCase() || 'file'

  const nomePulito = file.name
    .replace(/\.[^/.]+$/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')

  const { data: userData } = await supabase.auth.getUser()
const user = userData.user

if (!user) {
  alert('Utente non autenticato')
  return
}

const cantierePulito = cantiereScheda
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-zA-Z0-9_-]/g, '_')
  .replace(/_+/g, '_')
  .replace(/^_+|_+$/g, '')

const fileName = `utenti/${user.id}/cantieri/${cantierePulito}/preventivi/${Date.now()}_${nomePulito}.${estensione}`

const { error: uploadError } = await supabase.storage
  .from('preventivi')
  .upload(fileName, file)

  if (uploadError) {
    console.error('UPLOAD ERROR:', uploadError)
    alert('Errore upload file: ' + uploadError.message)
    return
  }

  const { data } = supabase.storage
    .from('preventivi')
    .getPublicUrl(fileName)

  const fileUrl = data.publicUrl

  const nome = file.name.toLowerCase()

  let tipo = 'altro'
  if (nome.endsWith('.pdf')) tipo = 'pdf'
  if (nome.endsWith('.xlsx') || nome.endsWith('.xls')) tipo = 'excel'
  if (
    nome.endsWith('.jpg') ||
    nome.endsWith('.jpeg') ||
    nome.endsWith('.png') ||
    nome.endsWith('.webp')
  ) {
    tipo = 'img'
  }

  let anteprima = ''
  let importoTotale = 0
  let totaleExcelAffidabile = true
let notaImportoDocumento = ''
let tipoDocumentoRilevato: DocumentKind = 'sconosciuto'

  if (tipo === 'excel' && excel) {
  const parsedDocument = excel


  console.group('=== DOCUMENT PARSER IN PAGE ===')
  console.log('File:', parsedDocument.fileName)
  console.log('DocumentRow:', parsedDocument.rows.length)
  console.log('Warnings:', parsedDocument.warnings)
  console.table(parsedDocument.rows)
  console.groupEnd()

  anteprima = parsedDocument.rows
    .slice(0, 100)
    .map((row) => row.rawText)
    .join('\n')

  const totaleRilevato = totaleFogliComputo(parsedDocument.rows, fogli, rilevaTotalePreventivoExcel)
  notaImportoDocumento = ['Fogli selezionati: ' + fogli.join(', '), ...parsedDocument.warnings].join('\n')

  totaleExcelAffidabile = totaleRilevato !== null

  importoTotale =
    totaleRilevato !== null
      ? Number(totaleRilevato.toFixed(2))
      : 0
}

   if (tipo === 'pdf') {
  const testo = await leggiPdfTesto(file)
  anteprima = testo.slice(0, 2000)
tipoDocumentoRilevato = classifyDocument(testo)

  const totaleDocumento = extractDocumentTotalDetailed(testo)
  const totaleScontrino = estraiTotaleScontrino(testo)

  importoTotale = totaleDocumento.value || totaleScontrino || 0

 notaImportoDocumento =
  `Tipo documento rilevato: ${tipoDocumentoRilevato}` +
  `\nImporto rilevato da Document Total Extractor` +
  `\nMetodo: ${totaleDocumento.method}` +
  `\nAffidabilità: ${totaleDocumento.confidence}` +
  (totaleDocumento.sourceLine
    ? `\nRiga sorgente: ${totaleDocumento.sourceLine}`
    : '')
}

   if (tipo === 'img') {
    const testo = await leggiTestoDaImmagine(file)
    anteprima = testo.slice(0, 2000)
tipoDocumentoRilevato = classifyDocument(testo)

    const totaleDocumento = extractDocumentTotalDetailed(
  testo,
  tipoDocumentoRilevato,
)
    const totaleScontrino = estraiTotaleScontrino(testo)

    importoTotale = totaleDocumento.value || totaleScontrino || 0

    notaImportoDocumento =
      `Importo rilevato da Document Total Extractor` +
      `\nMetodo: ${totaleDocumento.method}` +
      `\nAffidabilità: ${totaleDocumento.confidence}` +
      (totaleDocumento.sourceLine
        ? `\nRiga sorgente: ${totaleDocumento.sourceLine}`
        : '')
  }


  const { error } = await supabase.from('preventivi_cantiere').insert([
    {
       cantiere: cantiereScheda,
    nome_file: file.name,
    file_url: fileUrl,
    file_path: fileName,
    file_tipo: tipo,
    anteprima_testo: anteprima,
    importo_totale: importoTotale,
note: notaImportoDocumento,
    },
  ])

  if (error) {
    alert('Errore salvataggio DB: ' + error.message)
    return
  }

  await caricaEconomia()
  setMostraPreventiviCantiere(true)

  if (tipo === 'excel' && !totaleExcelAffidabile) {
    alert(
      'Preventivo caricato. Totale non rilevato automaticamente, inserisci importo manualmente.'
    )
    return
  }

  alert('Preventivo caricato')
}
const previsioneCostiPro = () => {
  return cantieri.map((c) => {
    const preventivo = Number(c.preventivo || 0)

    const costi = controlloCostiPro().find(x => x.nome === c.nome)

    const costoAttuale = costi?.costoTotale || 0

    const giorni = storicoGiornaliero().length || 1

    const costoMedioGiornaliero = costoAttuale / giorni

    const giorniStimatiTotali = giorni + 5 // puoi migliorarlo dopo

    const costoStimatoFinale = costoMedioGiornaliero * giorniStimatiTotali

    const utilePrevisto = preventivo - costoStimatoFinale

    return {
      nome: c.nome,
      costoAttuale,
      costoStimatoFinale,
      utilePrevisto,
    }
  })
}
const utileCumulatoNelTempo = () => {
  let cumulato = 0

  return storicoGiornaliero().map((g) => {
    cumulato += g.costo

    return {
      data: g.data,
      utile: cumulato,
    }
  })
}

const utileRealePerCantiere = () => {
  const risultati: Record<
    string,
    { data: string; utile: number }[]
  > = {}

  cantieri.forEach((c) => {
    const preventivo = Number(c.preventivo || 0)
    const nomeCantiere = String(c.nome || '')

    if (!nomeCantiere) return

    let cumulato = preventivo

    risultati[nomeCantiere] = storicoGiornaliero().map((g) => {
      const costoGiorno =
        contabilizzaManodopera({
          rapportini: rapportini.filter(r => r.cantiere === nomeCantiere && r.data === g.data),
          timbrature: timbrature.filter(t => t.cantiere === nomeCantiere && t.data === g.data),
          calcolaCostoOperativoTimbratura: calcolaCostoTimbratura,
        }).costoTotaleManodoperaContabile +
        materialiCantiere
          .filter(
            (m) =>
              m.cantiere === nomeCantiere &&
              (m.data_documento || oggi) === g.data
          )
          .reduce(
            (tot, m) => tot + Number(m.totale || 0),
            0
          )

      cumulato -= costoGiorno

      return {
        data: g.data,
        utile: cumulato,
      }
    })
  })

    return risultati
}
const allarmiPerditaCantieri = () => {
  return Object.entries(utileRealePerCantiere()).map(([nome, dati]) => {
    const ultimo = dati[dati.length - 1]
    const utileFinale = ultimo?.utile || 0

    const cantiere = cantieri.find((c) => c.nome === nome)
    const preventivo = Number(cantiere?.preventivo || 0)

    const marginePercentuale =
      preventivo > 0 ? (utileFinale / preventivo) * 100 : 0

    return {
      nome,
      utileFinale,
      marginePercentuale,
      stato:
        utileFinale < 0
          ? 'perdita'
          : marginePercentuale < 10
          ? 'attenzione'
          : 'ok',
    }
  })
}
const utileCumulatoPerCantiere = () => {
  let cumulatoCosto = 0

  return storicoGiornaliero().map((g) => {
    const costiGiorno = timbrature
      .filter(
        (t) =>
          t.data === g.data &&
          (!cantiereGrafico || t.cantiere === cantiereGrafico)
      )
      .reduce((tot, t) => tot + calcolaCostoTimbratura(t), 0)

    cumulatoCosto += costiGiorno

    const cantiere = cantieri.find((c) => c.nome === cantiereGrafico)
    const preventivo = Number(cantiere?.preventivo || 0)

    const utile = preventivo - cumulatoCosto

    return {
      data: g.data,
      utile,
    }
  })
}

const cantieriRegistroDisponibili = useMemo(() => {
  if (registroTab !== 'timbrature') return []
  const timbratureNelPeriodo = timbrature.filter((t) => {
    if (registroFiltroDataDa || registroFiltroDataA) {
      const data = String(t.data || '')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return false

      const dataVerificata = new Date(data + 'T00:00:00Z')
      if (
        Number.isNaN(dataVerificata.getTime()) ||
        dataVerificata.toISOString().slice(0, 10) !== data
      ) return false

      if (registroFiltroDataDa && data < registroFiltroDataDa) return false
      if (registroFiltroDataA && data > registroFiltroDataA) return false
    }
    return true
  })
  return [...new Set(timbratureNelPeriodo
    .map((t) => String(t.cantiere || '').trim())
    .filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'it', { sensitivity: 'base' }))
}, [timbrature, registroTab, registroFiltroDataDa, registroFiltroDataA])

useEffect(() => {
  if (registroFiltroCantiere && !cantieriRegistroDisponibili.includes(registroFiltroCantiere)) {
    setRegistroFiltroCantiere('')
  }
}, [registroFiltroCantiere, cantieriRegistroDisponibili])

const timbratureFiltrateRegistro = timbrature.filter((t) => {
  const cerca = registroCerca.trim().toLowerCase()

  const passaRicerca =
    String(t.operaio_nome || '').toLowerCase().includes(cerca) ||
    String(t.cantiere || '').toLowerCase().includes(cerca)

  if (!passaRicerca) return false

  if (registroFiltroDataDa || registroFiltroDataA) {
    const data = String(t.data || '')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return false

    const dataVerificata = new Date(data + 'T00:00:00Z')
    if (
      Number.isNaN(dataVerificata.getTime()) ||
      dataVerificata.toISOString().slice(0, 10) !== data
    ) return false

    if (registroFiltroDataDa && data < registroFiltroDataDa) return false
    if (registroFiltroDataA && data > registroFiltroDataA) return false
  }

  if (registroFiltroCantiere && String(t.cantiere || '').trim() !== registroFiltroCantiere) {
    return false
  }

  if (
    filtroTimbratureDal &&
    String(t.data || '') < filtroTimbratureDal
  ) {
    return false
  }

  if (
    filtroTimbratureAl &&
    String(t.data || '') > filtroTimbratureAl
  ) {
    return false
  }

  if (
    filtroTimbratureCantiere &&
    t.cantiere !== filtroTimbratureCantiere
  ) {
    return false
  }

  if (
    filtroTimbratureOperaio &&
    t.operaio_nome !== filtroTimbratureOperaio
  ) {
    return false
  }

  return true
})


const previsioneCantiere = () => {
  if (!cantiereGrafico) return null

  const cantiere = cantieri.find((c) => c.nome === cantiereGrafico)
  const preventivo = Number(cantiere?.preventivo || 0)

  const timbratureCantiere = timbrature.filter(
    (t) => t.cantiere === cantiereGrafico
  )

  const costoTotale = timbratureCantiere.reduce(
    (tot, t) => tot + calcolaCostoTimbratura(t),
    0
  )

  const giorniLavorati = new Set(
    timbratureCantiere.map((t) => t.data).filter(Boolean)
  ).size

  const costoMedioGiornaliero =
    giorniLavorati > 0 ? costoTotale / giorniLavorati : 0

  const margineResiduo = preventivo - costoTotale

  const giorniPrimaPerdita =
    costoMedioGiornaliero > 0
      ? Math.floor(margineResiduo / costoMedioGiornaliero)
      : null

  return {
    preventivo,
    costoTotale,
    giorniLavorati,
    costoMedioGiornaliero,
    margineResiduo,
    giorniPrimaPerdita,
  }
}
  const [dataStoricoUtile, setDataStoricoUtile] = useState(
  new Date().toISOString().split('T')[0]
)
const [dataDa, setDataDa] = useState('')
const [dataA, setDataA] = useState('')

const [cantiereGrafico, setCantiereGrafico] = useState('')

  const [sottoSezioneOperai, setSottoSezioneOperai] = useState('anagrafica')

  const [preventivi, setPreventivi] = useState<PreventivoCantiere[]>([])
  const [attrezziCantiere, setAttrezziCantiere] = useState<AttrezzoCantiere[]>([])

// Stati generali per impostazioni
const [fontFamily, setFontFamily] = useState('Inter')
const [fontSize, setFontSize] = useState(15) // in px
const [nomeApp, setNomeApp] = useState('ARTECNA')
const [mostraImpostazioni, setMostraImpostazioni] = useState(false)

const [dragAttivo, setDragAttivo] = useState(false)

  const [nomeCantiere, setNomeCantiere] = useState('')
  const creazioneCantiereRef = useRef(false)
  const [cantiereDaModificare, setCantiereDaModificare] = useState('')
  const [nuovoNomeCantiere, setNuovoNomeCantiere] = useState('')

  const [includiVociAnalizzateNeiCosti, setIncludiVociAnalizzateNeiCosti] = useState(false)





  const [menuAperto, setMenuAperto] = useState<string | null>(null)

  const [preventivoCantiereInput, setPreventivoCantiereInput] = useState('')

  const [rapportinoInModifica, setRapportinoInModifica] = useState<string | null>(null)
  const [cantiereRapporto, setCantiereRapporto] = useState('')
  const [data, setData] = useState('')
  const [ore, setOre] = useState('')
  const [note, setNote] = useState('')
  const [operai, setOperai] = useState('')
  const [numeroPresenti, setNumeroPresenti] = useState('')
  const [orePerOperaio, setOrePerOperaio] = useState('')
  const [materiali, setMateriali] = useState('')
  const [quantitaMateriali, setQuantitaMateriali] = useState('')
  const [costoMateriali, setCostoMateriali] = useState('')

  const [fotoInModifica, setFotoInModifica] = useState<string | null>(null)
  const [cantiereFoto, setCantiereFoto] = useState('')
  const [notaFoto, setNotaFoto] = useState('')
  const [immagineBase64, setImmagineBase64] = useState('')
  const [dataFoto, setDataFoto] = useState('')
  const [geolocalizzazione, setGeolocalizzazione] = useState('')

  const [nomeOperaio, setNomeOperaio] = useState('')
  const [telefonoOperaio, setTelefonoOperaio] = useState('')
  const [qualificaOperaio, setQualificaOperaio] = useState('')
  const [pinOperaio, setPinOperaio] = useState('')
  const [notaOperaio, setNotaOperaio] = useState('')
  const [statoOperaio, setStatoOperaio] = useState('attivo')
  const [costoOrarioOperaio, setCostoOrarioOperaio] = useState('')
  const [ricercaOperaio, setRicercaOperaio] = useState('')

  const [operaioInModifica, setOperaioInModifica] = useState<string | null>(null)
  const [nomeOperaioModifica, setNomeOperaioModifica] = useState('')
  const [telefonoOperaioModifica, setTelefonoOperaioModifica] = useState('')
  const [qualificaOperaioModifica, setQualificaOperaioModifica] = useState('')
  const [pinOperaioModifica, setPinOperaioModifica] = useState('')
  const [notaOperaioModifica, setNotaOperaioModifica] = useState('')
  const [statoOperaioModifica, setStatoOperaioModifica] = useState('attivo')
  const [costoOrarioOperaioModifica, setCostoOrarioOperaioModifica] = useState('')

  const [operaioTimbratura, setOperaioTimbratura] = useState('')
  const [cantiereTimbratura, setCantiereTimbratura] = useState('')
  const [pinTimbratura, setPinTimbratura] = useState('')

  const [ultimoRapportino, setUltimoRapportino] = useState<Rapportino | null>(null)
const [ultimoSopralluogo, setUltimoSopralluogo] =
  useState<Sopralluogo | null>(null)

  const [filtroCantiere, setFiltroCantiere] = useState('')
  const [cantiereScheda, setCantiereScheda] = useState('')
  const [cantiereIdScheda, setCantiereIdScheda] = useState('')
  const [eliminazioneCantiere, setEliminazioneCantiere] = useState<{ id: string; nome: string; fase: 1 | 2 } | null>(null)
  const preflightInCorso = useRef(false)
  const [esitoPreflight, setEsitoPreflight] = useState<EsitoPreflight | null>(null)
  const [testoConfermaCantiere, setTestoConfermaCantiere] = useState('')
  const [eliminazioneCantiereInCorso, setEliminazioneCantiereInCorso] = useState(false)
  const [erroreEliminazioneCantiere, setErroreEliminazioneCantiere] = useState('')
  const [esitoEliminazioneCantiere, setEsitoEliminazioneCantiere] = useState('')
  const invioEliminazioneCantiere = useRef(false)
  const cantieriEliminatiRef = useRef(new Set<string>())
  const dialogEliminazioneCantiere = useRef<HTMLDialogElement>(null)
  const continuaEliminazioneCantiere = useRef<HTMLButtonElement>(null)
  const inputConfermaCantiere = useRef<HTMLInputElement>(null)
  const focusPrimaEliminazione = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const dialog = dialogEliminazioneCantiere.current
    if (!eliminazioneCantiere || !dialog) return
    if (!dialog.open) dialog.showModal()
    if (eliminazioneCantiere.fase === 1) continuaEliminazioneCantiere.current?.focus()
    else inputConfermaCantiere.current?.focus()
  }, [eliminazioneCantiere])
  const contestoEliminazioneSal = useRef({ salCantiere, cantiereScheda, cantiereIdScheda })
  if (contestoEliminazioneSal.current.salCantiere !== salCantiere ||
      contestoEliminazioneSal.current.cantiereScheda !== cantiereScheda ||
      contestoEliminazioneSal.current.cantiereIdScheda !== cantiereIdScheda) {
    contestoEliminazioneSal.current = { salCantiere, cantiereScheda, cantiereIdScheda }
  }
  const cantiereSelezionatoDaId = cantiereIdScheda
    ? cantieri.find((cantiere) => String(cantiere.id) === String(cantiereIdScheda)) ?? null
    : null
  const cantiereSchedaDerivato = cantiereSelezionatoDaId?.nome ?? ''
  const cantieriCorrispondenti = cantiereScheda
    ? cantieri.filter((cantiere) => cantiere.nome === cantiereScheda)
    : []
  const cantiereSelezionatoUnico =
    cantieriCorrispondenti.length === 1 ? cantieriCorrispondenti[0] : null
  const cantiereIdSelezionato = cantiereSelezionatoUnico?.id ?? ''

  const [importoPreventivo, setImportoPreventivo] = useState('')
  const [descrizioneMateriale, setDescrizioneMateriale] = useState('')
  const [quantitaMaterialeEconomia, setQuantitaMaterialeEconomia] = useState('')
  const [prezzoMaterialeEconomia, setPrezzoMaterialeEconomia] = useState('')

  const [descrizioneAttrezzo, setDescrizioneAttrezzo] = useState('')
  const [quantitaAttrezzo, setQuantitaAttrezzo] = useState('')
  const [prezzoAttrezzo, setPrezzoAttrezzo] = useState('')

  const [notePreventivo, setNotePreventivo] = useState('')
  const [nomeFilePreventivo, setNomeFilePreventivo] = useState('')

  const [fornitoreMateriale, setFornitoreMateriale] = useState('')
  const [dataDocumentoMateriale, setDataDocumentoMateriale] = useState('')
  const [nomeFileMateriale, setNomeFileMateriale] = useState('')

  const [fornitoreAttrezzo, setFornitoreAttrezzo] = useState('')
  const [dataDocumentoAttrezzo, setDataDocumentoAttrezzo] = useState('')
  const [nomeFileAttrezzo, setNomeFileAttrezzo] = useState('')
  const [notaAttrezzo, setNotaAttrezzo] = useState('')

  const [preventivoInModifica, setPreventivoInModifica] = useState<string | null>(null)
  const [importoPreventivoModifica, setImportoPreventivoModifica] = useState('')
  const [notePreventivoModifica, setNotePreventivoModifica] = useState('')
  const [nomeFilePreventivoModifica, setNomeFilePreventivoModifica] = useState('')

  const [materialeInModifica, setMaterialeInModifica] = useState<string | null>(null)
  const [descrizioneMaterialeModifica, setDescrizioneMaterialeModifica] = useState('')
  const [quantitaMaterialeModifica, setQuantitaMaterialeModifica] = useState('')
  const [prezzoMaterialeModifica, setPrezzoMaterialeModifica] = useState('')
  const [fornitoreMaterialeModifica, setFornitoreMaterialeModifica] = useState('')
  const [dataDocumentoMaterialeModifica, setDataDocumentoMaterialeModifica] = useState('')
  const [nomeFileMaterialeModifica, setNomeFileMaterialeModifica] = useState('')

const [materialeManualeDescrizione, setMaterialeManualeDescrizione] = useState('')
const [materialeManualeQuantita, setMaterialeManualeQuantita] = useState('1')
const [materialeManualePrezzo, setMaterialeManualePrezzo] = useState('')
const [materialeManualeFornitore, setMaterialeManualeFornitore] = useState('Magazzino')
const [materialeManualeNota, setMaterialeManualeNota] = useState('')



  const [attrezzoInModifica, setAttrezzoInModifica] = useState<string | null>(null)
  const [descrizioneAttrezzoModifica, setDescrizioneAttrezzoModifica] = useState('')
  const [quantitaAttrezzoModifica, setQuantitaAttrezzoModifica] = useState('')
  const [prezzoAttrezzoModifica, setPrezzoAttrezzoModifica] = useState('')
  const [fornitoreAttrezzoModifica, setFornitoreAttrezzoModifica] = useState('')
  const [dataDocumentoAttrezzoModifica, setDataDocumentoAttrezzoModifica] = useState('')
  const [nomeFileAttrezzoModifica, setNomeFileAttrezzoModifica] = useState('')
  const [notaAttrezzoModifica, setNotaAttrezzoModifica] = useState('')

 const [filePreventivo, setFilePreventivo] = useState<File | null>(null)
const [fileMateriale, setFileMateriale] = useState<File | null>(null)
const [fileAttrezzo, setFileAttrezzo] = useState<File | null>(null)

const [sopralluogoAnalisi, setSopralluogoAnalisi] = useState('')
const analisiDiQuestoSopralluogo = !!sopralluogoAperto?.id && sopralluogoAnalisi === String(sopralluogoAperto.id)
const [fileAnalisiDocumento, setFileAnalisiDocumento] = useState<File | null>(null)
const [testoEstrattoDocumento, setTestoEstrattoDocumento] = useState('')
const [nomeFileAnalisiDocumento, setNomeFileAnalisiDocumento] = useState('')
const [analisiInCorso, setAnalisiInCorso] = useState(false)
const [progressoAnalisiDocumento, setProgressoAnalisiDocumento] = useState<StatoProgressoOperazione | null>(null)
const invioAnalisiDocumento = useRef(false)
const [
  vociPreventivoAiOriginali,
  setVociPreventivoAiOriginali,
] = useState<any[]>([])
const [vociAnalizzate, setVociAnalizzate] = useState<(VoceAnalizzata & { testoOrigine?: string })[]>([])
const [notificheMenu, setNotificheMenu] = useState<{ utente: string; scadenziario: number; agenda: number; sopralluoghi: number; rapportini: number; pagamentiFornitori: number } | null>(null)
const [notificaAperta, setNotificaAperta] = useState<{ utente: string; id: string } | null>(null)
const [sopralluogoDaNotifica, setSopralluogoDaNotifica] = useState<{ utente: string; id: string } | null>(null)
const editorDaAttivita = !!editorRapportinoDesktop?.daAttivita &&
  editorRapportinoDesktop.utenteOrigine===idUtenteImpostazioni
const [filtroAttivita,setFiltroAttivita]=useState<{user:string;site:string;focus?:string;posizioneFascicolo?:number}|null>(null)
const ritornoAttivitaFascicolo = useRef<number | null>(null)
const leggiRitornoFascicolo = useCallback(() => {
  const posizione = ritornoAttivitaFascicolo.current
  ritornoAttivitaFascicolo.current = null
  return posizione
}, [])
const chiamate = useRegistroChiamate(consentita('registro') && consentita('fatture-fornitori'),
  sezioneAttiva === 'registro' ? registroTab : sezioneAttiva, utente.id,
  operaiAnagrafica.flatMap(({ id, nome, stato, costo_orario }) => id ? [{ id: String(id), nome, stato, costo_orario }] : []))
const vociPersonali = useVociPersonali(consentita, chiamate.abilitato && !chiamate.errore.includes('titolare'))
const agendaRegistro = useAgendaRegistro(idUtenteImpostazioni, sezioneAttiva === 'registro' ? registroTab : sezioneAttiva, () => {
  if (!idUtenteImpostazioni || !richiedi('agenda')) return false
  chiamate.chiudi()
  setAgendaDaNotifica(null)
  setSezioneAttiva('agenda')
  setMenuAperto(null)
  return true
})
const [agendaDaNotifica, setAgendaDaNotifica] = useState<{ utente: string; id: string } | null>(null)
const [notificaNonDisponibile, setNotificaNonDisponibile] = useState<{ utente: string; numero: number } | null>(null)
const badgeScadenziario = notificheMenu?.utente === idUtenteImpostazioni ? notificheMenu?.scadenziario ?? 0 : 0
const scadenzaDaNotifica = notificaAperta?.utente === idUtenteImpostazioni ? notificaAperta?.id : undefined
const aggiornaBadgeNotifiche = useCallback(({ scadenziario, agenda = 0, sopralluoghi = 0, rapportini: avvisiRapportini = 0, pagamenti_fornitori = 0 }: { scadenziario: number; agenda?: number; sopralluoghi?: number; rapportini?: number; pagamenti_fornitori?: number }) => {
  if (idUtenteImpostazioni) setNotificheMenu({ utente: idUtenteImpostazioni, scadenziario, agenda, sopralluoghi, rapportini: avvisiRapportini, pagamentiFornitori: pagamenti_fornitori })
}, [idUtenteImpostazioni])
const [rapportinoDaNotifica, setRapportinoDaNotifica] = useState<(DestinazioneRapportino & { utente: string }) | null>(null)
const filtroRapportinoNotifica = rapportinoDaNotifica?.utente === idUtenteImpostazioni ? rapportinoDaNotifica : null
const apriRapportinoDaNotifica = useCallback((destinazione: DestinazioneRapportino) => {
  if (!idUtenteImpostazioni || !richiedi('rapportini')) return
  setRapportinoDaNotifica({ ...destinazione, utente: idUtenteImpostazioni })
  setSezioneAttiva('rapportini')
  setMenuAperto(null)
  if (destinazione.bozza_id) setEditorRapportinoDesktop({
    cantiereId: destinazione.cantiere_id, data: destinazione.giorno_lavoro, rapportinoId: destinazione.bozza_id,
  })
}, [idUtenteImpostazioni, richiedi, setSezioneAttiva, setMenuAperto, setRapportinoDaNotifica, setEditorRapportinoDesktop])
const [debitoDaNotifica, setDebitoDaNotifica] = useState<{ utente: string; id: string; apertura: number } | null>(null)
const badgeFornitori = notificheMenu?.utente === idUtenteImpostazioni ? notificheMenu?.pagamentiFornitori ?? 0 : 0
const apriDebitoDaNotifica = useCallback((id: string) => {
  if (!idUtenteImpostazioni || !richiedi('pagamenti')) return
  setDebitoDaNotifica(precedente => ({ utente: idUtenteImpostazioni, id, apertura: (precedente?.apertura ?? 0) + 1 }))
  setSezioneAttiva('pagamenti')
  setSottoSezionePagamenti('fornitori')
  setPagineAperte(correnti => correnti.includes('pagamenti-fornitori') ? correnti : [...correnti, 'pagamenti-fornitori'])
  setMenuAperto(null)
}, [idUtenteImpostazioni, richiedi, setSezioneAttiva, setPagineAperte, setMenuAperto, setSottoSezionePagamenti])
const apriScadenzaDaNotifica = useCallback((id: string) => {
  if (!idUtenteImpostazioni || !richiedi('economia')) return
  setNotificaAperta({ utente: idUtenteImpostazioni, id })
  setSezioneAttiva('economia')
  setPagineAperte(correnti => correnti.includes('economia') ? correnti : [...correnti, 'economia'])
  setMenuAperto(null)
}, [idUtenteImpostazioni, richiedi, setSezioneAttiva, setPagineAperte, setMenuAperto, setNotificaAperta])
const apriAgendaDaNotifica = useCallback((id: string) => {
  if (!idUtenteImpostazioni || !richiedi('agenda')) return
  setAgendaDaNotifica({ utente: idUtenteImpostazioni, id })
  setSezioneAttiva('agenda')
  setMenuAperto(null)
}, [idUtenteImpostazioni, richiedi, setSezioneAttiva, setMenuAperto, setAgendaDaNotifica])
const chiudiScadenzaDaNotifica = useCallback(() => {
  setNotificaAperta(null)
  const url = new URL(window.location.href)
  if (url.searchParams.has('notifica')) {
    url.searchParams.delete('notifica')
    window.history.replaceState(null, '', url)
  }
}, [])
const tornaAlCentroNotifiche = useCallback(() => {
  chiudiScadenzaDaNotifica()
  if (idUtenteImpostazioni) setNotificaNonDisponibile(n => ({ utente: idUtenteImpostazioni, numero: (n?.numero ?? 0) + 1 }))
}, [chiudiScadenzaDaNotifica, idUtenteImpostazioni])
const apriSopralluogoDaNotifica = useCallback((id: string) => {
  if (!idUtenteImpostazioni) return
  setSopralluogoAperto(null)
  setContestoQuadernoCantiere(null)
  setSopralluogoDaNotifica({ utente: idUtenteImpostazioni, id })
  setSezioneAttiva('sopralluoghi')
  setMenuAperto(null)
}, [idUtenteImpostazioni, setSezioneAttiva, setMenuAperto, setSopralluogoAperto, setContestoQuadernoCantiere, setSopralluogoDaNotifica])
useEffect(() => {
  if (!sopralluogoDaNotifica || sopralluogoDaNotifica.utente !== idUtenteImpostazioni || sezioneAttiva !== 'sopralluoghi') return
  const controller = new AbortController()
  void (async () => {
    const { data, error } = await supabase.from('sopralluoghi').select('*')
      .eq('id', sopralluogoDaNotifica.id).abortSignal(controller.signal).maybeSingle()
    if (controller.signal.aborted) return
    if (error || !data) {
      setSopralluogoDaNotifica(null)
      tornaAlCentroNotifiche()
      return
    }
    setSopralluogoModificaId(null)
    setUltimoSopralluogo(data)
    setFirmaCliente(data.firma_cliente || '')
    setMostraGestioneFotoSopralluogo(false)
    setMostraFotoPreventivoSopralluogo(false)
    setFotoSopralluoghi([])
    setSopralluogoAperto(data)
    void caricaFotoSopralluoghiPerId(data.id, controller.signal)
  })()
  return () => controller.abort()
}, [idUtenteImpostazioni, sezioneAttiva, sopralluogoDaNotifica, tornaAlCentroNotifiche, caricaFotoSopralluoghiPerId])
const focusSopralluogoDaNotifica = !!sopralluogoAperto && !!sopralluogoDaNotifica
  && sopralluogoDaNotifica.utente === idUtenteImpostazioni && sopralluogoDaNotifica.id === sopralluogoAperto.id
const vistaCantieriAttiva = sezioneAttiva === 'cantieri' ? sottoSezioneCantieri : null
const sitoFoto = vistaCantieriAttiva === 'scheda' || vistaCantieriAttiva === 'economia'
  ? cantiereSelezionatoDaId : null
const nomeUnivocoFoto = sitoFoto?.nome && cantieri.filter(c => c.nome === sitoFoto.nome).length === 1 ? sitoFoto.nome : undefined
const { fotoCantiere, setFotoCantiere, caricaFotoCantiere, statoFoto } = useFotoCantiere(
  sezioneAttiva === 'rapportini',
  sitoFoto?.id,
  nomeUnivocoFoto
)

const [vociPreventivoAi, setVociPreventivoAi] =
  useState<any[]>([])

const [descrizionePreventivoAi, setDescrizionePreventivoAi] =
  useState('')

const [mostraManualeCantiere, setMostraManualeCantiere] = useState(false)
const [mostraRevisionePreventivoAi, setMostraRevisionePreventivoAi] =
  useState(false)
const [incassiNonFatturati, setIncassiNonFatturati] = useState<any[]>([])
const [popupIncassoNonFatturato, setPopupIncassoNonFatturato] = useState(false)

const [nuovoIncassoNonFatturato, setNuovoIncassoNonFatturato] = useState<any>({
  data_incasso: '',
  cliente: '',
  cantiere: '',
  descrizione: '',
  importo: 0,
  metodo: '',
  note: '',
})

const [graficoCantieriAperto, setGraficoCantieriAperto] =
  useState(false)

const [graficoTotaliAperto, setGraficoTotaliAperto] =
  useState(false)

const [importoRilevatoDocumento, setImportoRilevatoDocumento] = useState('')
const [warningsAnalisiExcel, setWarningsAnalisiExcel] = useState<string[]>([])

const [documentInsightsDocumento, setDocumentInsightsDocumento] =
  useState<DocumentInsights | undefined>(undefined)

const [modalitaMulti, setModalitaMulti] = useState(false)
const menuButtonStyle = (attivo: boolean): CSSProperties => ({
  width: '100%',
  textAlign: 'left',
  padding: '10px 12px',
  borderRadius: 10,
  border: 'none',
  cursor: 'pointer',
  background: attivo ? 'var(--ao-menu-active)' : 'transparent',
  color: 'white',
  fontWeight: attivo ? 700 : 500,
fontSize: 'var(--ao-font-size)',
fontFamily: `${fontFamily}, var(--ao-font-fallback)`,
})

const submenuStyle = {
  padding: 6,
  cursor: 'pointer',
  color: '#cbd5e1',
}
const submenuButtonStyle = (attivo: boolean) => ({
  padding: '8px 10px',
  cursor: 'pointer',
  color: attivo ? '#ffffff' : '#cbd5e1',
  background: attivo ? '#2563eb' : 'transparent',
  borderRadius: 8,
  fontWeight: attivo ? 700 : 500,
})
const vaiASezione = (id: string) => {
  setSezioneAttiva('cantieri')

  setTimeout(() => {
    const elemento = document.getElementById(id)
    if (elemento) {
      elemento.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, 100)
}

const excelBox = {
  background: 'var(--ao-surface)',
  border: '1px solid var(--ao-border)',
  borderRadius: 'var(--ao-radius)',
  overflow: 'hidden',
}

const excelToolbar = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: 10,
  padding: 10,
  background: 'var(--ao-soft)',
  borderBottom: '1px solid var(--ao-border)',
}

const excelTable: CSSProperties = {
  width: '100%',
  borderCollapse: 'collapse',
  tableLayout: 'auto',
  fontSize: 14,
}

const excelTh = {
  background: 'var(--ao-soft)',
  border: '1px solid var(--ao-border)',
  padding: '8px 10px',
  textAlign: 'left' as const,
  fontWeight: 700,
  whiteSpace: 'nowrap' as const,

  position: 'sticky' as const,
  top: 0,
  zIndex: 1,
}

const excelTd = {
  border: '1px solid var(--ao-border)',
  padding: '7px 10px',
  verticalAlign: 'middle' as const,
  whiteSpace: 'normal' as const,
  wordBreak: 'break-word' as const,
  lineHeight: 1.35,
}

const excelInput = {
  width: '100%',
  border: '1px solid var(--ao-border)',
  borderRadius: 4,
  padding: '6px 8px',
  background: 'var(--ao-surface)',

  outline: 'none',
  minWidth: 120,
}

const cardStyle = {
  background: 'var(--ao-surface)',
  borderRadius: 'var(--ao-radius)',
  padding: 'var(--ao-space)',
  boxShadow: 'var(--ao-shadow)',
  border: '1px solid var(--ao-divider)',
}
const inputStyle: CSSProperties = {
  width: '100%',
  padding: '10px',
  marginBottom: 10,
  background: 'var(--ao-surface)',
  color: 'var(--ao-text)',
  border: '1px solid var(--ao-border)',
  borderRadius: 8,
  fontSize: 14,
}

const selectStyle: CSSProperties = {
  ...inputStyle,
  cursor: 'pointer',
}

const [menuCantieriAperto, setMenuCantieriAperto] = useState(true)
const [menuOperaiAperto, setMenuOperaiAperto] = useState(false)
const [menuEconomiaAperto, setMenuEconomiaAperto] = useState(false)
const [menuAttivitaAperto, setMenuAttivitaAperto] = useState(false)

const oggi = new Date().toISOString().slice(0, 10)

function analizzaTestoInVoci(testo: string) {
  const voci = parsePreventivoItems(testo, parseImporto)

  setVociAnalizzate(voci)

  const totale = voci.reduce((tot, voce) => {
    const quantita = Number(voce.quantita || 0)
    const prezzo = Number(voce.prezzo || 0)
    return tot + quantita * prezzo
  }, 0)

  // Numbered table rows must not replace the document's economic total.
  if (totale > 0 && !voci.some((voce) => voce.totale !== undefined)) {
    setImportoRilevatoDocumento(
      totale.toLocaleString('it-IT', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    )
  } else {
    const totaleDocumento = estraiTotaleScontrino(testo)

    if (totaleDocumento) {
      setImportoRilevatoDocumento(
        totaleDocumento.toLocaleString('it-IT', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      )
    }
  }
}
  

function estraiTotaleScontrino(testo: string): number | null {
  const match =
    testo.match(/importo complessivo iva esclusa[^0-9]*([\d.,]+)/i) ||
    testo.match(/importo complessivo[^0-9]*([\d.,]+)/i) ||
    testo.match(/totale offerta[^0-9]*([\d.,]+)/i) ||
    testo.match(/totale complessivo[^0-9]*([\d.,]+)/i) ||
    testo.match(/totale preventivo[^0-9]*([\d.,]+)/i) ||
    testo.match(/totale documento[^0-9]*([\d.,]+)/i) ||
    testo.match(/importo totale[^0-9]*([\d.,]+)/i) ||
    testo.match(/totale da pagare[^0-9]*([\d.,]+)/i) ||
    testo.match(/importo eur[^0-9]*([\d.,]+)/i) ||
    testo.match(/importo pagato[^0-9]*([\d.,]+)/i) ||
    testo.match(/\bTOTALE\b[^0-9]*([\d.,]+)/i)

  if (!match) return null

  let raw = match[1].trim()

// Se contiene sia punto che virgola → formato italiano
if (raw.includes('.') && raw.includes(',')) {
  raw = raw.replace(/\./g, '').replace(',', '.')
} else {
  // formato tipo 53845.2 → NON toccare il punto
  raw = raw.replace(',', '.')
}

const valore = parseFloat(raw)
  return isNaN(valore) ? null : valore
}

const caricaPagamentiOperai = async () => {
  const { data, error } = await supabase
    .from('pagamenti_operai')
    .select('*')
    .order('data_pagamento', { ascending: false })

  if (error) {
    alert('Errore caricamento pagamenti operai: ' + error.message)
    return
  }

  setPagamentiOperai((data || []) as PagamentoOperaio[])
}

const registroFornitoriNecessario = ['cantieri', 'registro', 'economia'].includes(sezioneAttiva)
  || (sezioneAttiva === 'sopralluoghi' && !!preventivoSopralluogoId)
  || pagineAperte.some(p => p === 'economia' || p.startsWith('cantieri-'))
const registroFornitoriAvviato = useRef(false)
useEffect(() => {
  if (!registroFornitoriNecessario || registroFornitoriAvviato.current) return
  registroFornitoriAvviato.current = true
  void caricaFattureFornitori('avvio')
}, [registroFornitoriNecessario])


const sequenzaRapportini = useRef<symbol | null>(null)
const rientroRapportini = useRef<ReturnType<typeof osservaRientro> | null>(null)
useEffect(() => {
  const ciclo = osservaRientro(() => caricaRapportini(), { focus: false })
  rientroRapportini.current = ciclo
  return () => {
    sequenzaRapportini.current = null
    ciclo.chiudi()
    rientroRapportini.current = null
  }
}, [])

// L'avvio include già i rapportini. Una vera riapertura della scheda e il
// ritorno della rete restano attivi anche durante la prima sincronizzazione.
useEffect(() => {
  if (fontiLette.rapportini === undefined) return
  const aggiornaRapportiniAlFocus = () => rientroRapportini.current?.programma()
  window.addEventListener('focus', aggiornaRapportiniAlFocus)
  return () => window.removeEventListener('focus', aggiornaRapportiniAlFocus)
}, [fontiLette.rapportini])

useEffect(() => {
  let attiva = true
  void caricaImpostazioniSupabase(() => attiva).catch(() => {
    if (attiva) {
      console.error('Lettura delle impostazioni non riuscita')
      setModelloAiPredefinito(normalizzaModelloAi())
    }
  }).finally(() => {
    if (attiva) setImpostazioniLettePer(idUtenteImpostazioni)
  })
  return () => { attiva = false }
}, [idUtenteImpostazioni])

useEffect(() => {
  localStorage.setItem('artecna_fontFamily', fontFamily)
  localStorage.setItem('artecna_fontSize', String(fontSize))
  localStorage.setItem('artecna_nomeApp', nomeApp)
}, [fontFamily, fontSize, nomeApp])

useEffect(() => {
  const savedFont = localStorage.getItem('artecna_fontFamily')
  const savedSize = localStorage.getItem('artecna_fontSize')
  const savedNome = localStorage.getItem('artecna_nomeApp')

  if (savedFont) setFontFamily(savedFont)
  if (savedSize) setFontSize(Number(savedSize))
  if (savedNome) setNomeApp(savedNome)
}, [])

  const oraAttuale = () => {
    const now = new Date()
    return now.toLocaleTimeString('it-IT', {
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const parseOra = (ora?: string) => {
    if (!ora) return null
    const parti = ora.split(':')
    if (parti.length < 2) return null
    const h = Number(parti[0])
    const m = Number(parti[1])
    if (isNaN(h) || isNaN(m)) return null
    return h * 60 + m
  }

  const formatMoney = (value: number) =>
  Number(value || 0).toLocaleString('it-IT', {
    style: 'currency',
    currency: 'EUR',
    useGrouping: true,
  })
const parseImporto = (valore: any) => {
  if (valore === null || valore === undefined) return 0

  let testo = String(valore)
    .replace(/[€\s]/g, '')
    .trim()

  if (!testo) return 0

  const haVirgola = testo.includes(',')
  const haPunto = testo.includes('.')

  if (haVirgola && haPunto) {
    // formato italiano: 53.845,20
    testo = testo.replace(/\./g, '').replace(',', '.')
  } else if (haVirgola && !haPunto) {
    // formato italiano semplice: 53845,20
    testo = testo.replace(',', '.')
  } else {
    // formato numerico normale: 53845.20
    testo = testo
  }

  const numero = Number(testo)
  return Number.isFinite(numero) ? numero : 0
}
const salvaModificaTimbratura = async () => {
  if (!timbraturaInModifica) return

  const { error } = await supabase
    .from('timbrature')
    .update({
      data: dataTimbraturaModifica,
      ora_entrata: oraEntrataModifica,
      ora_uscita: oraUscitaModifica,
    })
    .eq('id', timbraturaInModifica)

  if (error) {
    alert('Errore modifica timbratura: ' + error.message)
    return
  }

  setTimbraturaInModifica(null)

  await caricaTimbrature()

  alert('Timbratura aggiornata')
}

const salvaPagamentoOperaio = async () => {
  if (!operaioPagamento || !importoPagamento) {
    alert('Seleziona operaio e inserisci importo')
    return false
  }

  const importo = parseImporto(importoPagamento)

  if (isNaN(importo) || importo <= 0) {
    alert('Importo non valido')
    return false
  }

  const { error } = await supabase.from('pagamenti_operai').insert([
    {
      operaio_nome: operaioPagamento,
      importo,
      data_pagamento: dataPagamento || oggi,
      metodo: metodoPagamento,
      nota: notaPagamento,
    },
  ])

  if (error) {
    alert('Errore salvataggio pagamento: ' + error.message)
    return false
  }

  setOperaioPagamento('')
  setImportoPagamento('')
  setDataPagamento('')
  setMetodoPagamento('')
  setNotaPagamento('')

  await caricaPagamentiOperai()
  alert('Pagamento operaio salvato')
  return true
}

const preparaPagamentoRapidoOperaio = (
  operaio: string,
  importo: number,
  tipo: 'saldo' | 'acconto' = 'saldo'
) => {
  if (!operaio) return

  const importoPulito = Math.max(0, Number(importo || 0))

  setOperaioPagamento(operaio)
  setImportoPagamento(
    importoPulito.toLocaleString('it-IT', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  )
  setDataPagamento(oggi)
  setMetodoPagamento('')
  setNotaPagamento(
    tipo === 'saldo'
      ? `Saldo maturato${pagamentiDataDa || pagamentiDataA ? ' periodo filtrato' : ''}`
      : 'Acconto operaio'
  )
}
  const caricaCantieri = async (propagaErrore = false) => {
    setStatoCantieri('caricamento')
    const { data, error } = await supabase
      .from('cantieri')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      setStatoCantieri('errore')
      if (propagaErrore) throw error
      alert('Errore caricamento cantieri: ' + error.message)
      return
    }

    setStatoCantieri('pronto')
    // Una lettura iniziata prima della RPC non deve ripristinare una root eliminata.
    setCantieri(((data || []) as Cantiere[]).filter(c => !cantieriEliminatiRef.current.has(String(c.id))))
  }

const eliminaPagamentoOperaio = async (id?: string) => {
  if (!id) return

  const conferma = confirm('Vuoi eliminare questo pagamento operaio?')
  if (!conferma) return

  const { error } = await supabase
    .from('pagamenti_operai')
    .delete()
    .eq('id', id)

  if (error) {
    alert('Errore eliminazione pagamento: ' + error.message)
    return
  }

  await caricaPagamentiOperai()
  alert('Pagamento eliminato')
}

  const caricaRapportini = async () => {
    rientroRapportini.current?.annullaAttesa()
    const richiesta = Symbol()
    sequenzaRapportini.current = richiesta
    const { data, error } = await supabase
      .from('rapportini')
      .select('*')
      .order('created_at', { ascending: false })

    // Le riletture esplicite dopo una scrittura partono subito e prevalgono
    // su una risposta di rientro ancora in viaggio, anche se arriva per ultima.
    if (richiesta !== sequenzaRapportini.current) return
    if (error) {
      setFontiCosti(fonti => ({ ...fonti, rapportini: false }))
      alert('Errore caricamento rapportini: ' + error.message)
      return
    }

    const lista = (data || []) as Rapportino[]
    setRapportini(lista)
    setUltimoRapportino(lista.length > 0 ? lista[0] : null)
    setFontiCosti(fonti => ({ ...fonti, rapportini: true }))
  }

  const caricaOperai = async () => {
    const { data, error } = await supabase
      .from('operai')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      setFontiCosti(fonti => ({ ...fonti, operai: false }))
      alert('Errore caricamento operai: ' + error.message)
      return
    }

    setOperaiAnagrafica((data || []) as Operaio[])
    setFontiCosti(fonti => ({ ...fonti, operai: true }))
  }

  const caricaTimbrature = async () => {
    const { data, error } = await supabase
      .from('timbrature')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      setFontiCosti(fonti => ({ ...fonti, timbrature: false }))
      alert('Errore caricamento timbrature: ' + error.message)
      return
    }

    setTimbrature((data || []) as Timbratura[])
    setFontiCosti(fonti => ({ ...fonti, timbrature: true }))
  }


const caricaFotoRapportinoDaInput = (e: ChangeEvent<HTMLInputElement>) => {
  const files = Array.from(e.target.files || [])
  if (files.length === 0) return

  files.forEach((file) => {
    const reader = new FileReader()

    reader.onload = () => {
      setFotoRapportinoTemp((foto) => [
        ...foto,
        String(reader.result || ''),
      ])
    }

    reader.readAsDataURL(file)
  })

  e.target.value = ''
}

const scattaFotoCantiere = () => {
  const webcam = webcamFotoCantiereRef.current

  if (!webcam) {
    alert('Fotocamera non pronta')
    return
  }

  const immagine = webcam.getScreenshot()

  if (!immagine) {
    alert('Attendi 1 secondo dopo aver aperto la fotocamera e riprova')
    return
  }

  setFotoDaCaricare((prev) => [...prev, immagine])
}

const scattaFotoSopralluogo = () => {
  const immagine =
    webcamSopralluogoRef.current?.getScreenshot()

  if (!immagine) {
    alert('Impossibile scattare foto')
    return
  }

  setFotoSopralluogoTemp((foto) => [
    ...foto,
    immagine,
  ])
}

const scattaFotoRapportino = () => {
  const immagine = webcamRapportinoRef.current?.getScreenshot()

  if (!immagine) {
    alert('Impossibile scattare la foto')
    return
  }

  setFotoRapportinoTemp((foto) => [
    ...foto,
    immagine,
  ])
}


const ambitoFoto = useRef({ utente: idUtenteImpostazioni, cantiere: cantiereSelezionatoDaId?.id, foto: fotoDaCaricare })
useEffect(() => {
  ambitoFoto.current = { utente: idUtenteImpostazioni, cantiere: cantiereSelezionatoDaId?.id, foto: fotoDaCaricare }
}, [idUtenteImpostazioni, cantiereSelezionatoDaId?.id, fotoDaCaricare])

const caricaFotoDaInput = async (files: File[]) => {
  const { nuove, nonValide, daVerificare } = await preparaSelezioneFoto(files, (impronte, segnalaIncompleto) => {
    if (statoFoto !== 'pronto' || !idUtenteImpostazioni) throw new Error('Galleria non pronta')
    return confrontaArchivio(idUtenteImpostazioni, contestoUploadFotoCantiere(cantiereSelezionatoDaId), fotoCantiere, impronte, segnalaIncompleto)
  })
  const corrente = ambitoFoto.current
  if (corrente.utente !== idUtenteImpostazioni || corrente.cantiere !== cantiereSelezionatoDaId?.id) {
    return 'Cantiere o accesso cambiato. Seleziona di nuovo le foto.'
  }
  const unite = unisciFoto(corrente.foto, nuove)
  const aggiunte = unite.length - corrente.foto.length
  const doppioni = files.length - nonValide - aggiunte
  if (aggiunte) {
    const precedenti = corrente.foto
    corrente.foto = unite
    setFotoDaCaricare(attuali => attuali === precedenti ? unite : unisciFoto(attuali, nuove))
  }
  return [
    aggiunte === 1 ? '1 foto aggiunta' : aggiunte && `${aggiunte} foto aggiunte`,
    doppioni === 1 ? '1 doppione scartato' : doppioni && `${doppioni} doppioni scartati`,
    nonValide && `File non validi o oltre 50 MB esclusi: ${nonValide}`,
    daVerificare && 'Confronto incompleto. Verifica la cartella in Backup foto. Nuovo controllo al salvataggio.',
    !daVerificare && !doppioni && aggiunte && 'Nessun doppione rilevato',
  ].filter(Boolean).join(' · ')
}


const rilevaPosizioneFoto = () => {
  if (!navigator.geolocation) {
    alert('Geolocalizzazione non supportata da questo dispositivo')
    return
  }

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude.toFixed(6)
      const lng = pos.coords.longitude.toFixed(6)
      setGeolocalizzazioneFoto(`${lat}, ${lng}`)
    },
    () => {
      alert('Impossibile rilevare la posizione')
    }
  )
}



const [mostraPreventiviCantiere, setMostraPreventiviCantiere] = useState(true)
const [mostraMaterialiCantiere, setMostraMaterialiCantiere] = useState(false)
const [mostraAttrezziCantiere, setMostraAttrezziCantiere] = useState(false)

  const caricaEconomia = async () => {
    const { data: p, error: errP } = await supabase
      .from('preventivi_cantiere')
      .select('*')
      .order('created_at', { ascending: false })

    const { data: m, error: errM } = await supabase
      .from('materiali_cantiere')
      .select('*')
      .order('created_at', { ascending: false })

    const { data: a, error: errA } = await supabase
      .from('attrezzi_cantiere')
      .select('*')
      .order('created_at', { ascending: false })

    if (errP) {
      setFontiCosti(fonti => ({ ...fonti, economia: false }))
      alert('Errore caricamento preventivi: ' + errP.message)
      return
    }

    if (errM) {
      setFontiCosti(fonti => ({ ...fonti, economia: false }))
      alert('Errore caricamento materiali: ' + errM.message)
      return
    }

    if (errA) {
      setFontiCosti(fonti => ({ ...fonti, economia: false }))
      alert('Errore caricamento attrezzi: ' + errA.message)
      return
    }

    setPreventivi((p || []) as PreventivoCantiere[])
    setMaterialiCantiere((m || []) as MaterialeCantiere[])
    setAttrezziCantiere((a || []) as AttrezzoCantiere[])
    setFontiCosti(fonti => ({ ...fonti, economia: true }))
  }

// AppAutenticata è rimontata per account. Conserva soltanto i riferimenti iniziali
// per riconoscere una lettura più recente senza risincronizzare a ogni modifica.
const elenchiIniziali = useRef({
  sopralluoghi, cantieri, rapportini, operaiAnagrafica,
  timbrature, preventivi, materialiOriginali, attrezziCantiere,
  pagamentiOperai, pagamentiFornitori, fattureEmesse, incassiNonFatturati,
  salLavorazioni, preventivoLavorazioni, speseOriginali, memoriaPrezzi,
})
useEffect(() => {
  let attivo = true
  void sincronizzaAvvio(supabase, utente.id).then(dati => {
    if (!attivo) return
    if (!dati) {
      // I lettori originali mantengono le singole verifiche di accesso ed errore.
      void caricaSopralluoghi()
      void caricaCantieri()
      void caricaRapportini()
      void caricaOperai()
      void caricaTimbrature()
      void caricaEconomia()
      void caricaPagamentiOperai()
      void caricaPagamentiFornitori()
      void caricaFattureEmesse()
      void caricaIncassiNonFatturati()
      void caricaSalLavorazioni()
      void caricaPreventivoLavorazioni()
      void caricaSpeseImpresa()
      void caricaMemoriaPrezzi()
      return
    }

    // Non rimpiazzare un elenco che una modifica o una rilettura ha già aggiornato.
    const {
      sopralluoghi, cantieri, rapportini, operaiAnagrafica,
      timbrature, preventivi, materialiOriginali, attrezziCantiere,
      pagamentiOperai, pagamentiFornitori, fattureEmesse, incassiNonFatturati,
      salLavorazioni, preventivoLavorazioni, speseOriginali, memoriaPrezzi,
    } = elenchiIniziali.current
    const iniziale = <T,>(prima: T[], righe: Record<string, unknown>[]) =>
      (correnti: T[]) => correnti === prima ? righe as T[] : correnti
    setSopralluoghi(iniziale(sopralluoghi, dati.sopralluoghi))
    setStatoSopralluoghi(prima => prima ?? true)
    setCantieri(iniziale(cantieri, dati.cantieri.filter(c => !cantieriEliminatiRef.current.has(String(c.id)))))
    setStatoCantieri(prima => prima === 'caricamento' ? 'pronto' : prima)
    setRapportini(iniziale(rapportini, dati.rapportini))
    setUltimoRapportino(prima => prima ?? (dati.rapportini[0] as Rapportino | undefined) ?? null)
    setOperaiAnagrafica(iniziale(operaiAnagrafica, dati.operai))
    setTimbrature(iniziale(timbrature, dati.timbrature))
    setPreventivi(iniziale(preventivi, dati.preventivi_cantiere))
    setMaterialiCantiere(iniziale(materialiOriginali, dati.materiali_cantiere))
    setAttrezziCantiere(iniziale(attrezziCantiere, dati.attrezzi_cantiere))
    setPagamentiOperai(iniziale(pagamentiOperai, dati.pagamenti_operai))
    setPagamentiFornitori(iniziale(pagamentiFornitori, dati.pagamenti_fornitori))
    setFattureEmesse(iniziale(fattureEmesse, dati.fatture_emesse))
    setIncassiNonFatturati(iniziale(incassiNonFatturati, dati.incassi_non_fatturati))
    setSalLavorazioni(iniziale(salLavorazioni, dati.sal_lavorazioni))
    setPreventivoLavorazioni(iniziale(preventivoLavorazioni, dati.preventivo_lavorazioni))
    setSpeseImpresa(iniziale(speseOriginali, dati.spese_impresa))
    setMemoriaPrezzi(iniziale(memoriaPrezzi, dati.memoria_prezzi))
    setFontiCosti(precedenti => ({ rapportini: true, operai: true, timbrature: true, economia: true, ...precedenti }))
  })
  return () => { attivo = false }
}, [utente.id])

  const resetFormRapportino = () => {
    setSquadraRapportino([])
    setOperaiRapportinoModificati(false)
    if (rapportinoInModifica !== null) {
      setOperaiRapportinoTemp([])
      setPopupOperaiRapportino(false)
    }
    setRapportinoInModifica(null)
    setCantiereRapporto('')
    setData('')
    setOre('')
    setNote('')
    setOperai('')
    setNumeroPresenti('')
    setOrePerOperaio('')
    setMateriali('')
    setQuantitaMateriali('')
    setCostoMateriali('')
  }

  const resetFormFoto = () => {
    setFotoInModifica(null)
    setCantiereFoto('')
    setNotaFoto('')
    setImmagineBase64('')
    setDataFoto('')
    setGeolocalizzazione('')
  }


const avviaDettaturaMateriali = () => {
  const SpeechRecognition =
    (window as any).SpeechRecognition ||
    (window as any).webkitSpeechRecognition

  if (!SpeechRecognition) {
    alert('Dettatura non supportata')
    return
  }

  const recognition = new SpeechRecognition()

  recognition.lang = 'it-IT'
  recognition.continuous = true
  recognition.interimResults = false

  recognition.onresult = (event: any) => {
    let testo = ''
let vociExcelStrutturate: VoceAnalizzata[] | null = null

    for (let i = event.resultIndex; i < event.results.length; i++) {
      testo += event.results[i][0].transcript + ' '
    }

    setMateriali((prev) => (prev ? prev + ' ' + testo : testo))
  }

  recognition.onend = () => {
    setAscoltoMateriali(false)
  }

  recognition.start()

  setRecognitionMateriali(recognition)
  setAscoltoMateriali(true)
}

const fermaDettaturaMateriali = () => {
  recognitionMateriali?.stop()
  setAscoltoMateriali(false)
}




const avviaDettatura = (
  callback: (testo: string) => void
) => {
  const SpeechRecognition =
    (window as any).SpeechRecognition ||
    (window as any).webkitSpeechRecognition

  if (!SpeechRecognition) {
    alert('Dettatura vocale non supportata')
    return
  }

  const recognition = new SpeechRecognition()

  recognition.lang = 'it-IT'
  recognition.continuous = false
  recognition.interimResults = false
  recognition.maxAlternatives = 1

  recognition.onresult = (event: any) => {
    const testo =
      event.results?.[0]?.[0]?.transcript || ''

    if (testo.trim()) {
      callback(testo)
    }
  }

  recognition.start()
}



const avviaAssistenteVocale = () => {
  const SpeechRecognition =
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition

  if (!SpeechRecognition) {
    alert('Il riconoscimento vocale non è supportato da questo browser. Usa Chrome o Edge.')
    return
  }

  const recognition = new SpeechRecognition()
  recognition.lang = 'it-IT'
  recognition.continuous = true
  recognition.interimResults = true

  setRecognitionAssistente(recognition)

  recognition.onstart = () => {
    setAssistenteAttivo(true)
  }

  recognition.onresult = (event: any) => {
    let testo = ''

    for (let i = event.resultIndex; i < event.results.length; i++) {
      testo += event.results[i][0].transcript.toLowerCase()
    }

    console.log('ASSISTENTE HA SENTITO:', testo)

  if (
  testo.includes('rapportino') ||
  testo.includes('rapporto')
) {
  setSezioneAttiva('rapportini')
}

if (
  testo.includes('economia')
) {
  setSezioneAttiva('economia')
}

if (
  testo.includes('timbrature')
) {
  setSezioneAttiva('operai')
  setSottoSezioneOperai('timbrature')
}

if (
  testo.includes('presenze')
) {
  setSezioneAttiva('operai')
  setSottoSezioneOperai('presenze')
}

if (
  testo.includes('dashboard') ||
  testo.includes('home')
) {
  setSezioneAttiva('home')
}

if (
  testo.includes('stop rapportino')
) {
  fermaDettaturaRapportino()
}
  }

  recognition.onerror = () => {
    setAssistenteAttivo(false)
  }

  recognition.onend = () => {
    setAssistenteAttivo(false)
  }

  recognition.start()
}


const fermaAssistenteVocale = () => {
  if (recognitionAssistente) {
    recognitionAssistente.stop()
  }

  setAssistenteAttivo(false)
}


const avviaDettaturaNoteFoto = () => {
  const SpeechRecognition =
    (window as any).SpeechRecognition ||
    (window as any).webkitSpeechRecognition

  if (!SpeechRecognition) {
    alert('Dettatura non supportata')
    return
  }

  const recognition = new SpeechRecognition()

  recognition.lang = 'it-IT'
  recognition.continuous = true
  recognition.interimResults = false

  recognition.onresult = (event: any) => {
    let testo = ''

    for (
      let i = event.resultIndex;
      i < event.results.length;
      i++
    ) {
      testo += event.results[i][0].transcript + ' '
    }

    setNotaFotoRapportino((prev) =>
      prev ? prev + ' ' + testo : testo
    )
  }

  recognition.onend = () => {
    setAscoltoNoteFoto(false)
  }

  recognition.start()

  setRecognitionNoteFoto(recognition)
  setAscoltoNoteFoto(true)
}



const fermaDettaturaNoteFoto = () => {
  recognitionNoteFoto?.stop()
  setAscoltoNoteFoto(false)
}




const avviaDettaturaRapportino = () => {
  const SpeechRecognition =
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition

  if (!SpeechRecognition) {
    alert('Il riconoscimento vocale non è supportato da questo browser. Usa Chrome o Edge.')
    return
  }

  const recognition = new SpeechRecognition()

  recognition.lang = 'it-IT'
  recognition.continuous = true
  recognition.interimResults = true

  let testoFinale = ''
  let ultimaFraseFinale = ''

  recognition.onstart = () => {
    setAscoltoRapportino(true)
    setTestoVoceRapportino('')
  }

  recognition.onresult = (event: any) => {
    let testoTemporaneo = ''

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const frase = String(event.results[i][0].transcript || '').trim()

      if (!frase) continue

      if (event.results[i].isFinal) {
        if (frase !== ultimaFraseFinale) {
          testoFinale = cleanDictationText(`${testoFinale} ${frase}`)
          ultimaFraseFinale = frase
        }
      } else {
        testoTemporaneo = frase
      }
    }

    const testoCompleto = cleanDictationText(
      `${testoFinale} ${testoTemporaneo}`
    )
    setTestoVoceRapportino(testoCompleto)
  }

  recognition.onerror = () => {
    alert('Errore durante il riconoscimento vocale')
  }

  recognition.onend = () => {
    setAscoltoRapportino(false)

    const testoPulito = cleanDictationText(testoFinale)

    if (testoPulito) {
      setNote((prev) => {
        const vecchio = prev?.trim() || ''

        if (vecchio.includes(testoPulito)) {
          return vecchio
        }

        return vecchio ? `${vecchio}\n${testoPulito}` : testoPulito
      })
    }
  }

  setRecognitionRapportino(recognition)
  recognition.start()
}
const fermaDettaturaRapportino = () => {
  if (recognitionRapportino) {
    recognitionRapportino.stop()
  }

  setAscoltoRapportino(false)
}

const compilaRapportinoConAI = async () => {
  if (!testoVoceRapportino.trim()) {
    alert('Prima detta il rapportino')
    return
  }

  const res = await richiestaAI('/api/analizza-rapportino', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
   body: JSON.stringify({
  testo: testoVoceRapportino,
  cantieri: cantieri.map((c) => c.nome),
  operai: operaiAnagrafica.map((o) => o.nome),
  modello: modelloAiPredefinito,
}),
  })

 const dati = await res.json()

if (!res.ok) {
  alert('Errore AI: ' + dati.error)
  return
}

if (dati.cantiere) setCantiereRapporto(dati.cantiere)

  if (dati.cantiere) setCantiereRapporto(dati.cantiere)
  if (dati.data) setData(dati.data)
  if (dati.ore) setOre(dati.ore)
  if (dati.note) setNote(dati.note)
  if (dati.operai) setOperai(dati.operai)
  if (dati.materiali) setMateriali(dati.materiali)
  if (dati.costoMateriali) setCostoMateriali(dati.costoMateriali)

  alert('Rapportino compilato con AI')
}

  const aggiungiCantiere = async () => {
    if (creazioneCantiereRef.current) return
    creazioneCantiereRef.current = true
    try {
      return await inviaNuovoCantiere()
    } finally {
      creazioneCantiereRef.current = false
    }
  }

  const inviaNuovoCantiere = async () => {
    const nomeInviato = nomeCantiere.trim()
    if (!nomeInviato) return

    let risposta
    try {
      risposta = await supabase.rpc('crea_cantiere_con_owner', {
        p_nome: nomeInviato,
        p_preventivo: parseFloat(preventivoCantiereInput) || 0,
      })
    } catch {
      alert('Esito della creazione non verificabile. Controlla l’elenco cantieri prima di riprovare.')
      return
    }

    const { data, error } = risposta
    if (error) {
      const messaggi: Record<string, string> = {
        P2061: 'Sessione utente non valida.',
        P2062: 'Nome o importo del cantiere non validi.',
        P2063: 'Impossibile creare correttamente il cantiere.',
        P2064: 'Impossibile creare correttamente il cantiere.',
        P2065: 'Impossibile creare correttamente il cantiere.',
      }
      alert(messaggi[error.code] || 'Esito della creazione non verificabile. Controlla l’elenco cantieri prima di riprovare.')
      return
    }

    const cantiere = Array.isArray(data) && data.length === 1 ? data[0] : null
    if (!cantiere || typeof cantiere.id !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cantiere.id) ||
        cantiere.nome !== nomeInviato) {
      alert('Risposta di creazione non valida. Controlla l’elenco cantieri prima di riprovare.')
      return
    }

    setNomeCantiere('')
    setPreventivoCantiereInput('')
    setRicercaCantiere('')
    try {
      await caricaCantieri(true)
    } catch {
      return { nome: nomeInviato, aggiornato: false }
    }
    void caricaEconomia().catch(() => {
      alert('Cantiere creato. Ricarica la pagina per aggiornare i dati economici.')
    })
    return { nome: nomeInviato, aggiornato: true }
  }


const aggiungiVociAnalizzateComeMateriali = async () => {
  if (!cantiereScheda) {
    alert('Seleziona prima un cantiere')
    return
  }

  if (vociAnalizzate.length === 0) {
    alert('Non ci sono voci analizzate da salvare')
    return
  }

  const conferma = confirm(
    `Vuoi salvare ${vociAnalizzate.length} voci come materiali del cantiere "${cantiereScheda}"?`
  )

  if (!conferma) return

  const records = vociAnalizzate
    .filter((voce) => voce.descrizione && voce.quantita !== undefined && voce.prezzo !== undefined)
    .map((voce) => ({
      cantiere: cantiereScheda,
  descrizione: nomeFileAnalisiDocumento || 'Scontrino attrezzo',
  quantita: 1,
 prezzo_unitario: estraiTotaleScontrino(testoEstrattoDocumento) || 0,
totale: estraiTotaleScontrino(testoEstrattoDocumento) || 0,
  fornitore: 'Documento analizzato',
  data_documento: oggi,
  nome_file: nomeFileAnalisiDocumento || 'Documento analizzato',
  nota: 'Importato automaticamente da scontrino',
    }))

  if (records.length === 0) {
    alert('Le voci analizzate non sono complete')
    return
  }

  const { error } = await supabase.from('materiali_cantiere').insert(records)

  if (error) {
    alert('Errore nel salvataggio delle voci analizzate: ' + error.message)
    return
  }

  await caricaEconomia()
  alert('Voci analizzate salvate come materiali')
}

const aggiungiVociAnalizzateComeAttrezzi = async () => {
  if (!cantiereScheda) {
    alert('Seleziona prima un cantiere')
    return
  }

  if (vociAnalizzate.length === 0) {
    alert('Non ci sono voci analizzate da salvare')
    return
  }

  const conferma = confirm(
    `Vuoi salvare ${vociAnalizzate.length} voci come attrezzi del cantiere "${cantiereScheda}"?`
  )

  if (!conferma) return

  const records = vociAnalizzate
    .filter((voce) => voce.descrizione && voce.quantita !== undefined && voce.prezzo !== undefined)
    .map((voce) => ({
      cantiere: cantiereScheda,
      descrizione: voce.descrizione,
      quantita: Number(voce.quantita || 1),
      prezzo_unitario: Number(voce.prezzo || 0),
      totale: Number(voce.quantita || 1) * Number(voce.prezzo || 0),
      fornitore: 'Documento analizzato',
      data_documento: oggi,
      nome_file: nomeFileAnalisiDocumento || 'Documento analizzato',
      nota: 'Importato da analisi documento',
    }))

  if (records.length === 0) {
    alert('Le voci analizzate non sono complete')
    return
  }

  const { error } = await supabase.from('attrezzi_cantiere').insert(records)

  if (error) {
    alert('Errore nel salvataggio delle voci come attrezzi: ' + error.message)
    return
  }

  await caricaEconomia()
  alert('Voci analizzate salvate come attrezzi')
}

const eliminaVociImportate = async () => {
  if (!cantiereScheda) {
    alert('Seleziona prima un cantiere')
    return
  }

  const conferma = confirm(
    `Vuoi eliminare tutte le voci importate da documento per il cantiere "${cantiereScheda}"?`
  )

  if (!conferma) return

  const { error } = await supabase
    .from('materiali_cantiere')
    .delete()
    .is('fattura_riga_id', null)
    .eq('cantiere', cantiereScheda)
    .eq('fornitore', 'Documento analizzato')

  if (error) {
    alert('Errore durante eliminazione: ' + error.message)
    return
  }

  await caricaEconomia()
  alert('Voci importate eliminate')
}
  const aggiungiOperaio = async () => {
    if (!nomeOperaio.trim()) {
      alert('Inserisci il nome dell’operaio')
      return
    }

    if (!pinOperaio.trim()) {
      alert('Inserisci un PIN per l’operaio')
      return
    }

    const { data: esistente, error: erroreCheck } = await supabase
      .from('operai')
      .select('*')
      .eq('pin', pinOperaio.trim())

    if (erroreCheck) {
      alert('Errore controllo PIN: ' + erroreCheck.message)
      return
    }

    if (esistente && esistente.length > 0) {
      alert('Questo PIN è già usato da un altro operaio')
      return
    }

    const costo = parseFloat(String(costoOrarioOperaio).replace(',', '.'))
    const costoPulito = isNaN(costo) ? 0 : costo

    const { error } = await supabase
      .from('operai')
      .insert([
        {
          nome: nomeOperaio.trim(),
          telefono: telefonoOperaio.trim(),
          qualifica: qualificaOperaio.trim(),
          pin: pinOperaio.trim(),
          nota: notaOperaio.trim(),
          stato: statoOperaio,
          costo_orario: costoPulito,
        },
      ])

    if (error) {
      alert('Errore salvataggio operaio: ' + error.message)
      return
    }

    setNomeOperaio('')
    setTelefonoOperaio('')
    setQualificaOperaio('')
    setPinOperaio('')
    setNotaOperaio('')
    setStatoOperaio('attivo')
    setCostoOrarioOperaio('')
    await caricaOperai()
    alert('Operaio salvato')
  }

  const preparaModificaOperaio = (operaio: Operaio) => {
    setOperaioInModifica(operaio.id || null)
    setNomeOperaioModifica(operaio.nome || '')
    setTelefonoOperaioModifica(operaio.telefono || '')
    setQualificaOperaioModifica(operaio.qualifica || '')
    setPinOperaioModifica(operaio.pin || '')
    setNotaOperaioModifica(operaio.nota || '')
    setStatoOperaioModifica(operaio.stato || 'attivo')
    setCostoOrarioOperaioModifica(
      operaio.costo_orario !== undefined && operaio.costo_orario !== null
        ? String(operaio.costo_orario)
        : ''
    )
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const annullaModificaOperaio = () => {
    setOperaioInModifica(null)
    setNomeOperaioModifica('')
    setTelefonoOperaioModifica('')
    setQualificaOperaioModifica('')
    setPinOperaioModifica('')
    setNotaOperaioModifica('')
    setStatoOperaioModifica('attivo')
    setCostoOrarioOperaioModifica('')
  }



  const salvaModificaOperaio = async () => {
    if (!operaioInModifica) {
      alert('Nessun operaio selezionato')
      return
    }

    if (!nomeOperaioModifica.trim()) {
      alert('Inserisci il nome dell’operaio')
      return
    }

    if (!pinOperaioModifica.trim()) {
      alert('Inserisci il PIN dell’operaio')
      return
    }

    const { data: duplicati, error: erroreCheck } = await supabase
      .from('operai')
      .select('*')
      .eq('pin', pinOperaioModifica.trim())

    if (erroreCheck) {
      alert('Errore controllo PIN: ' + erroreCheck.message)
      return
    }

    const pinUsatoDaAltro = duplicati && duplicati.some((o) => o.id !== operaioInModifica)

    if (pinUsatoDaAltro) {
      alert('Questo PIN è già usato da un altro operaio')
      return
    }

    const costo = parseFloat(String(costoOrarioOperaioModifica).replace(',', '.'))
    const costoPulito = isNaN(costo) ? 0 : costo

    const { error } = await supabase
      .from('operai')
      .update({
        nome: nomeOperaioModifica.trim(),
        telefono: telefonoOperaioModifica.trim(),
        qualifica: qualificaOperaioModifica.trim(),
        pin: pinOperaioModifica.trim(),
        nota: notaOperaioModifica.trim(),
        stato: statoOperaioModifica,
        costo_orario: costoPulito,
      })
      .eq('id', operaioInModifica)

    if (error) {
      alert('Errore modifica operaio: ' + error.message)
      return
    }

    annullaModificaOperaio()
    await caricaOperai()
    alert('Operaio modificato correttamente')
  }


const preparaModificaRegistroOperaio = (o: Operaio) => {
  setOperaioRegistroEdit(o.id || null)
  setOperaioRegistroNome(o.nome || '')
  setOperaioRegistroTelefono(o.telefono || '')
  setOperaioRegistroQualifica(o.qualifica || '')
  setOperaioRegistroCosto(String(o.costo_orario || ''))
}

const annullaModificaRegistroOperaio = () => {
  setOperaioRegistroEdit(null)
  setOperaioRegistroNome('')
  setOperaioRegistroTelefono('')
  setOperaioRegistroQualifica('')
  setOperaioRegistroCosto('')
}

const salvaModificaRegistroOperaio = async (id?: string) => {
  if (!id) return

  const costo = parseFloat(String(operaioRegistroCosto).replace(',', '.'))

  const { error } = await supabase
    .from('operai')
    .update({
      nome: operaioRegistroNome.trim(),
      telefono: operaioRegistroTelefono.trim(),
      qualifica: operaioRegistroQualifica.trim(),
      costo_orario: isNaN(costo) ? 0 : costo,
    })
    .eq('id', id)

  if (error) {
    alert('Errore modifica operaio: ' + error.message)
    return
  }

  annullaModificaRegistroOperaio()
  await caricaOperai()
  alert('Operaio aggiornato')
}


const preparaModificaRegistroPagamentoOperaio = (p: any) => {
  setPagamentoOperaioRegistroEdit(String(p.id))
  setPagamentoOperaioRegistroNome(p.operaio_nome || '')
  setPagamentoOperaioRegistroImporto(String(p.importo || ''))
  setPagamentoOperaioRegistroData(p.data_pagamento || '')
  setPagamentoOperaioRegistroMetodo(p.metodo || '')
  setPagamentoOperaioRegistroNota(p.nota || '')
}

const annullaModificaRegistroPagamentoOperaio = () => {
  setPagamentoOperaioRegistroEdit(null)
  setPagamentoOperaioRegistroNome('')
  setPagamentoOperaioRegistroImporto('')
  setPagamentoOperaioRegistroData('')
  setPagamentoOperaioRegistroMetodo('')
  setPagamentoOperaioRegistroNota('')
}

const salvaModificaRegistroPagamentoOperaio = async (id?: string) => {
  if (!id) return

  const { error } = await supabase
    .from('pagamenti_operai')
    .update({
      operaio_nome: pagamentoOperaioRegistroNome,
      importo: parseImporto(pagamentoOperaioRegistroImporto),
      data_pagamento: pagamentoOperaioRegistroData || null,
      metodo: pagamentoOperaioRegistroMetodo,
      nota: pagamentoOperaioRegistroNota,
    })
    .eq('id', id)

  if (error) {
    alert('Errore modifica pagamento operaio: ' + error.message)
    return
  }

  annullaModificaRegistroPagamentoOperaio()
  await caricaPagamentiOperai()
  alert('Pagamento operaio aggiornato')
}

const preparaModificaRegistroRapportino = (r: any) => {
  setRapportinoRegistroEdit(String(r.id))
  setRapportinoRegistroData(r.data || '')
  setRapportinoRegistroCantiere(r.cantiere || '')
  setRapportinoRegistroOperaio(r.operai || '')
  setRapportinoRegistroOre(String(r.ore || ''))
  setRapportinoRegistroDescrizione(r.note || '')
}

const annullaModificaRegistroRapportino = () => {
  setRapportinoRegistroEdit(null)
  setRapportinoRegistroData('')
  setRapportinoRegistroCantiere('')
  setRapportinoRegistroOperaio('')
  setRapportinoRegistroOre('')
  setRapportinoRegistroDescrizione('')
}

const salvaModificaRegistroRapportino = async (id?: string) => {
  if (!id) return

  const { error } = await supabase
    .from('rapportini')
    .update({
      data: rapportinoRegistroData || null,
      cantiere: rapportinoRegistroCantiere,
      operai: rapportinoRegistroOperaio,
      ore: parseImporto(rapportinoRegistroOre),
      note: rapportinoRegistroDescrizione,
    })
    .eq('id', id)

  if (error) {
    alert('Errore modifica rapportino: ' + error.message)
    return
  }

  annullaModificaRegistroRapportino()
  await caricaRapportini()
  alert('Rapportino aggiornato')
}

const preparaModificaRegistroTimbratura = (t: any) => {
  setTimbraturaRegistroEdit(String(t.id))
  setTimbraturaRegistroData(t.data || '')
  setTimbraturaRegistroOperaio(t.operaio_nome || '')
  setTimbraturaRegistroCantiere(t.cantiere || '')
  setTimbraturaRegistroEntrata(t.ora_entrata || '')
  setTimbraturaRegistroUscita(t.ora_uscita || '')
  setTimbraturaRegistroPausa(String(Number(t.pausa_minuti || 0)))
  setTimbraturaRegistroOre(String(t.ore_totali || ''))
}

const annullaModificaRegistroTimbratura = () => {
  setTimbraturaRegistroEdit(null)
  setTimbraturaRegistroData('')
  setTimbraturaRegistroOperaio('')
  setTimbraturaRegistroCantiere('')
  setTimbraturaRegistroEntrata('')
  setTimbraturaRegistroUscita('')
  setTimbraturaRegistroPausa('0')
  setTimbraturaRegistroOre('')
}

const salvaModificaRegistroTimbratura = async (id?: string) => {
  if (!id) return

  const pausa = Math.max(0, Number(timbraturaRegistroPausa || 0))

  const { error } = await supabase
    .from('timbrature')
    .update({
      data: timbraturaRegistroData || null,
      operaio_nome: timbraturaRegistroOperaio,
      cantiere: timbraturaRegistroCantiere,
      ora_entrata: timbraturaRegistroEntrata,
      ora_uscita: timbraturaRegistroUscita,
      pausa_minuti: pausa,
    })
    .eq('id', id)

  if (error) {
    alert('Errore modifica timbratura: ' + error.message)
    return
  }

  annullaModificaRegistroTimbratura()
  await caricaTimbrature()
  alert('Timbratura aggiornata')
}

const cambiaOrdinamentoOperai = (
  campo: 'data' | 'operaio' | 'entrata' | 'uscita' | 'ore' | 'costo'
) => {
  if (ordineOperai === campo) {
    setDirezioneOperai(
      direzioneOperai === 'asc' ? 'desc' : 'asc'
    )
  } else {
    setOrdineOperai(campo)
    setDirezioneOperai('asc')
  }
}

const cambiaOrdinamentoCantieri = (
  campo: 'nome' | 'preventivo' | 'inizio' | 'fine' | 'concluso'
) => {
  if (ordinaCantieriCampo === campo) {
    setOrdinaCantieriDirezione((d) =>
      d === 'asc' ? 'desc' : 'asc'
    )
  } else {
    setOrdinaCantieriCampo(campo)
    setOrdinaCantieriDirezione('asc')
  }
}

  const cambiaStatoOperaio = async (operaio: Operaio, nuovoStato: 'attivo' | 'sospeso') => {
    if (!operaio.id) return

    const { error } = await supabase
      .from('operai')
      .update({ stato: nuovoStato })
      .eq('id', operaio.id)

    if (error) {
      alert('Errore aggiornamento stato operaio: ' + error.message)
      return
    }

    await caricaOperai()
    alert(`Operaio ${nuovoStato === 'attivo' ? 'riattivato' : 'sospeso'}`)
  }

  const cambiaAccessoPortale = async (
    operaio: Operaio,
    abilitato: boolean
  ) => {
    if (!operaio.id) return

    if (abilitato && !String(operaio.pin || '').trim()) {
      alert('Assegna prima un PIN all’operaio')
      return
    }

    const { error } = await supabase
      .from('operai')
      .update({
        accesso_portale: abilitato,
      })
      .eq('id', operaio.id)

    if (error) {
      alert('Errore modifica accesso portale: ' + error.message)
      return
    }

    await caricaOperai()

    alert(
      abilitato
        ? 'Accesso al portale abilitato'
        : 'Accesso al portale disabilitato'
    )
  }


const coloreStatoSopralluogo = (
  stato?: string
) => {
  if (stato === 'convertito_in_cantiere')
    return '#15803d'

  if (stato === 'preventivo_creato')
    return '#2563eb'

  if (stato === 'da_preventivare')
    return '#d97706'

  return '#6b7280'
}


  const eliminaOperaio = async (id?: string) => {
    if (!id) return

    const conferma = confirm('Vuoi eliminare questo operaio?')
    if (!conferma) return

    const { error } = await supabase.from('operai').delete().eq('id', id)

    if (error) {
      alert('Errore eliminazione operaio: ' + error.message)
      return
    }

    await caricaOperai()
    alert('Operaio eliminato')
  }

  const timbraEntrata = async () => {
    if (!operaioTimbratura || !cantiereTimbratura) {
      alert('Seleziona operaio e cantiere')
      return
    }

const cantiereSelezionato = cantieri.find(
  (item) => item.nome === cantiereTimbratura
)

if (!cantiereSelezionato?.id) {
  alert('Impossibile identificare il cantiere selezionato')
  return
}

    const { data: aperte, error: errCheck } = await supabase
      .from('timbrature')
      .select('*')
      .eq('operaio_nome', operaioTimbratura)
      .eq('cantiere_id', cantiereSelezionato.id)
      .eq('data', oggi)
      .eq('stato', 'aperto')

    if (errCheck) {
      alert('Errore controllo timbratura: ' + errCheck.message)
      return
    }

    if (aperte && aperte.length > 0) {
      alert('Esiste già una timbratura aperta per questo operaio')
      return
    }

    const { error } = await supabase.from('timbrature').insert([
      {
       operaio_nome: operaioTimbratura,
  cantiere_id: cantiereSelezionato.id,
  cantiere: cantiereSelezionato.nome,
  data: oggi,
  ora_entrata: oraAttuale(),
  stato: 'aperto',
      },
    ])

    if (error) {
      alert('Errore timbratura entrata: ' + error.message)
      return
    }

    await caricaTimbrature()
    alert('Entrata registrata')
  }

  const timbraUscita = async () => {
    if (!operaioTimbratura || !cantiereTimbratura) {
      alert('Seleziona operaio e cantiere')
      return
    }
const cantiereSelezionato = cantieri.find(
  (item) => item.nome === cantiereTimbratura
)

if (!cantiereSelezionato?.id) {
  alert('Impossibile identificare il cantiere selezionato')
  return
}

    const { data: aperte, error: errFind } = await supabase
      .from('timbrature')
      .select('*')
      .eq('operaio_nome', operaioTimbratura)
      .eq('cantiere_id', cantiereSelezionato.id)
      .eq('data', oggi)
      .eq('stato', 'aperto')
      .order('created_at', { ascending: false })

    if (errFind) {
      alert('Errore ricerca timbratura aperta: ' + errFind.message)
      return
    }

    if (!aperte || aperte.length === 0) {
      alert('Nessuna entrata aperta trovata')
      return
    }

    const timbraturaAperta = aperte[0]

    const { error } = await supabase
      .from('timbrature')
      .update({
        ora_uscita: oraAttuale(),
        stato: 'chiuso',
      })
      .eq('id', timbraturaAperta.id)

    if (error) {
      alert('Errore timbratura uscita: ' + error.message)
      return
    }

    await caricaTimbrature()
    alert('Uscita registrata')
  }

  const timbraEntrataConPin = async () => {
    if (!pinTimbratura.trim() || !cantiereTimbratura) {
      alert('Inserisci PIN e seleziona il cantiere')
      return
    }

const cantiereSelezionato = cantieri.find(
  (item) => item.nome === cantiereTimbratura
)

if (!cantiereSelezionato?.id) {
  alert('Impossibile identificare il cantiere selezionato')
  return
}

    const { data: operaiTrovati, error: erroreOperaio } = await supabase
      .from('operai')
      .select('*')
      .eq('pin', pinTimbratura.trim())

    if (erroreOperaio) {
      alert('Errore ricerca operaio: ' + erroreOperaio.message)
      return
    }

    if (!operaiTrovati || operaiTrovati.length === 0) {
      alert('PIN non valido')
      return
    }

    const operaio = operaiTrovati[0]

    if (operaio.stato === 'sospeso') {
      alert(`L'operaio ${operaio.nome} è sospeso`)
      return
    }

    const { data: aperte, error: errCheck } = await supabase
      .from('timbrature')
      .select('*')
      .eq('operaio_nome', operaio.nome)
      .eq('cantiere_id', cantiereSelezionato.id)
      .eq('data', oggi)
      .eq('stato', 'aperto')

    if (errCheck) {
      alert('Errore controllo timbratura: ' + errCheck.message)
      return
    }

    if (aperte && aperte.length > 0) {
      alert(`Esiste già una timbratura aperta per ${operaio.nome}`)
      return
    }

    const { error } = await supabase.from('timbrature').insert([
  {
    operaio_nome: operaio.nome,
    cantiere_id: cantiereSelezionato.id,
    cantiere: cantiereSelezionato.nome,
    data: oggi,
    ora_entrata: oraAttuale(),
    stato: 'aperto',
  },
])

    if (error) {
      alert('Errore timbratura entrata: ' + error.message)
      return
    }

    setPinTimbratura('')
    await caricaTimbrature()
    alert(`Entrata registrata per ${operaio.nome}`)
  }

  const timbraUscitaConPin = async () => {
    if (!pinTimbratura.trim() || !cantiereTimbratura) {
      alert('Inserisci PIN e seleziona il cantiere')
      return
    }
const cantiereSelezionato = cantieri.find(
  (item) => item.nome === cantiereTimbratura
)

if (!cantiereSelezionato?.id) {
  alert('Impossibile identificare il cantiere selezionato')
  return
}

    const { data: operaiTrovati, error: erroreOperaio } = await supabase
      .from('operai')
      .select('*')
      .eq('pin', pinTimbratura.trim())

    if (erroreOperaio) {
      alert('Errore ricerca operaio: ' + erroreOperaio.message)
      return
    }

    if (!operaiTrovati || operaiTrovati.length === 0) {
      alert('PIN non valido')
      return
    }

    const operaio = operaiTrovati[0]

    const { data: aperte, error: errFind } = await supabase
      .from('timbrature')
      .select('*')
      .eq('operaio_nome', operaio.nome)
      .eq('cantiere_id', cantiereSelezionato.id)
      .eq('data', oggi)
      .eq('stato', 'aperto')
      .order('created_at', { ascending: false })

    if (errFind) {
      alert('Errore ricerca timbratura aperta: ' + errFind.message)
      return
    }

    if (!aperte || aperte.length === 0) {
      alert(`Nessuna entrata aperta trovata per ${operaio.nome}`)
      return
    }

    const timbraturaAperta = aperte[0]

    const { error } = await supabase
      .from('timbrature')
      .update({
        ora_uscita: oraAttuale(),
        stato: 'chiuso',
      })
      .eq('id', timbraturaAperta.id)

    if (error) {
      alert('Errore timbratura uscita: ' + error.message)
      return
    }

    setPinTimbratura('')
    await caricaTimbrature()
    alert(`Uscita registrata per ${operaio.nome}`)
  }

  const eliminaTimbratura = async (id?: string) => {
    if (!id) return

    const conferma = confirm('Vuoi eliminare questa timbratura?')
    if (!conferma) return

    const { error } = await supabase.from('timbrature').delete().eq('id', id)

    if (error) {
      alert('Errore eliminazione timbratura: ' + error.message)
      return
    }

    await caricaTimbrature()
    alert('Timbratura eliminata')
  }

  const compilaRapportinoDaTimbrature = () => {
    if (!cantiereRapporto) {
      alert('Seleziona prima un cantiere nel rapportino')
      return
    }

    const timbratureDelCantiere = timbrature.filter(
      (t) => t.cantiere === cantiereRapporto && t.data === oggi
    )

    if (timbratureDelCantiere.length === 0) {
      alert('Nessuna timbratura trovata oggi per questo cantiere')
      return
    }

    const mappaOperai = new Map<string, number>()

    timbratureDelCantiere.forEach((t) => {
      const nome = t.operaio_nome?.trim()
      if (!nome) return

      const entrata = parseOra(t.ora_entrata)
      const uscita = parseOra(t.ora_uscita)

      if (entrata === null) return

      let minutiLavorati = 0
      if (uscita !== null && uscita >= entrata) {
        minutiLavorati = uscita - entrata
      }

      const attuale = mappaOperai.get(nome) || 0
      mappaOperai.set(nome, attuale + minutiLavorati)
    })

    const nomiOperai = Array.from(mappaOperai.keys())

    if (nomiOperai.length === 0) {
      alert('Nessun operaio valido trovato nelle timbrature di oggi')
      return
    }

    const totaleMinuti = Array.from(mappaOperai.values()).reduce((a, b) => a + b, 0)
    const totaleOreNumero = totaleMinuti / 60

    const dettaglioOre = Array.from(mappaOperai.entries())
      .map(([nome, minuti]) => `${nome}: ${(minuti / 60).toFixed(2)} h`)
      .join(' | ')

    setOperai(nomiOperai.join(', '))
    setNumeroPresenti(String(nomiOperai.length))
    setOre(totaleOreNumero.toFixed(2))
    setOrePerOperaio(dettaglioOre)
    setData(oggi)

    alert('Rapportino compilato automaticamente dalle timbrature')
  }

  const preparaModificaCantiere = (nome: string) => {
    setCantiereDaModificare(nome)
    setNuovoNomeCantiere(nome)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const salvaModificaCantiere = async () => {
    const matches = cantieri.filter(c => c.nome === cantiereDaModificare && c.id)
    const nuovoNome = nuovoNomeCantiere.trim()
    if (matches.length !== 1 || !nuovoNome || nuovoNome === cantiereDaModificare) {
      alert('Seleziona un cantiere identificato da UUID e un nuovo nome valido')
      return
    }
    const { error } = await supabase.rpc('rinomina_cantiere_legacy_senza_allegati', {
      p_cantiere_id: matches[0].id,
      p_nome_atteso: cantiereDaModificare,
      p_nuovo_nome: nuovoNome,
      p_modalita: 'legacy',
      p_dati: {},
    })
    if (error) { alert(error.message); return }
    if (cantiereRapporto === cantiereDaModificare) setCantiereRapporto(nuovoNome)
    if (cantiereFoto === cantiereDaModificare) setCantiereFoto(nuovoNome)
    if (cantiereTimbratura === cantiereDaModificare) setCantiereTimbratura(nuovoNome)
    if (filtroCantiere === cantiereDaModificare) setFiltroCantiere(nuovoNome)
    if (cantiereScheda === cantiereDaModificare) setCantiereScheda(nuovoNome)
    setCantiereDaModificare('')
    setNuovoNomeCantiere('')
    await caricaCantieri()
    await caricaRapportini()
    await caricaFotoCantiere()
    await caricaTimbrature()
    await caricaEconomia()
    await caricaAcconti()
    alert('Cantiere modificato correttamente')
  }


const modificaNomeCantiereScheda = async () => {
  if (!cantiereSelezionatoDaId?.id) return
  const { id, nome } = cantiereSelezionatoDaId
  const nuovoNome = prompt('Modifica nome cantiere', nome || '')?.trim()
  if (!nuovoNome || nuovoNome === nome) return
  const { error } = await supabase.rpc('rinomina_cantiere_legacy_senza_allegati', {
    p_cantiere_id: id, p_nome_atteso: nome, p_nuovo_nome: nuovoNome,
    p_modalita: 'scheda', p_dati: {},
  })
  if (error) { alert(error.message); return }
  if (String(cantiereIdScheda) === String(id)) setCantiereScheda(nuovoNome)
  await caricaCantieri()
}

const salvaClassificazione: SalvaClassificazione = async (id, prima, destinazione, stato, conferma) => {
  const { data, error } = await supabase.rpc('salva_classificazione_cantiere', {
    p_id: id, p_attesa_destinazione: prima.destinazione_amministrativa ?? null,
    p_attesa_fase: prima.fase_lavori ?? null, p_attesa_concluso: prima.lavori_conclusi ?? null,
    p_destinazione: destinazione, p_stato: stato, p_conferma_destinazione: conferma,
  })
  if (error?.code === '40001') {
    throw Error('Classificazione modificata in un’altra sessione. Ricarica il cantiere prima di riprovare.')
  }
  if (error || data?.id !== id) throw Error('Classificazione non salvata. Verifica i permessi.')
  const classificazione = {
    destinazione_amministrativa: data.destinazione_amministrativa,
    fase_lavori: data.fase_lavori,
    lavori_conclusi: data.lavori_conclusi,
  }
  setCantieri(correnti => correnti.map(c => c.id === id ? { ...c, ...classificazione } : c))
  if (cantiereRegistroEdit === id && Boolean(prima.lavori_conclusi) !== Boolean(classificazione.lavori_conclusi)) {
    setCantiereRegistroConcluso(Boolean(classificazione.lavori_conclusi))
  }
}

const renderClassificazione = (c?: Cantiere | null) => c?.id && (
  <ClassificazioneCantiereForm
    key={JSON.stringify([c.id, c.destinazione_amministrativa, c.fase_lavori, c.lavori_conclusi])}
    id={c.id} corrente={c} salva={salvaClassificazione} />
)

const preparaModificaRegistroCantiere = (c: Cantiere) => {
  setCantiereRegistroEdit(c.id || null)
  setCantiereRegistroNome(c.nome || '')
  setCantiereRegistroPreventivo(String(c.preventivo || ''))
  setCantiereRegistroInizio(c.data_inizio_lavori || '')
  setCantiereRegistroFine(c.data_fine_lavori || '')
  setCantiereRegistroConcluso(Boolean(c.lavori_conclusi))
}

const annullaModificaRegistroCantiere = () => {
  setCantiereRegistroEdit(null)
  setCantiereRegistroNome('')
  setCantiereRegistroPreventivo('')
  setCantiereRegistroInizio('')
  setCantiereRegistroFine('')
  setCantiereRegistroConcluso(false)
}

const salvaModificaRegistroCantiere = async (id?: string) => {
  if (!id) return
  const c = cantieri.find(c => c.id === id)
  if (!c) { alert('Ricarica il cantiere prima di modificarlo'); return }
  const nuovoNome = cantiereRegistroNome.trim()
  const { error } = await supabase.rpc('rinomina_cantiere_legacy_senza_allegati', {
    p_cantiere_id: id, p_nome_atteso: c.nome, p_nuovo_nome: nuovoNome,
    p_modalita: 'registro',
    p_dati: {
      preventivo: parseImporto(cantiereRegistroPreventivo),
      data_inizio_lavori: cantiereRegistroInizio || null,
      data_fine_lavori: cantiereRegistroFine || null,
      lavori_conclusi: cantiereRegistroConcluso,
    },
  })
  if (error) { alert(error.message); return }
  if (String(cantiereIdScheda) === String(id)) setCantiereScheda(nuovoNome)
  annullaModificaRegistroCantiere()
  await caricaCantieri()
  await caricaEconomia()
  alert('Cantiere aggiornato')
}

const salvaModificaRegistroPreventivo = async (id?: string) => {
  if (!id) return

  const preventivo = preventivi.find(p => p.id === id)
  if (!preventivo || approvazioneInCorso(preventivo)) {
    alert('Verifica lo stato del preventivo nel Registro.')
    return
  }
  const haVoci = Array.isArray(preventivo.json_voci_ai) && preventivo.json_voci_ai.length > 0
  const testata = { cantiere: preventivoRegistroCantiere, nome_file: preventivoRegistroNomeFile, note: preventivoRegistroNote }
  const ok = await eseguiOperazionePreventivo(async () => {
    if (haVoci) {
      verificaImporto(preventivo)
      const p = await salvaVersione(supabase, { ...preventivo, id }, { ...testata, json_voci_ai: preventivo.json_voci_ai })
      aggiornaRevisioneVisibile(p)
    } else {
      const { data, error } = await supabase.from('preventivi_cantiere')
        .update({ ...testata, importo_totale: parseImporto(preventivoRegistroImporto) })
        .eq('id', id).is('json_voci_ai->0', null).select('id').single()
      if (error || data?.id !== id) throw Error(error?.message || 'Modifica non confermata. Riapri il Registro.')
    }
    return true
  })
  if (!ok) return
  setPreventivoRegistroEdit(null)
  setPreventivoRegistroCantiere('')
  setPreventivoRegistroNomeFile('')
  setPreventivoRegistroImporto('')
  setPreventivoRegistroNote('')

  await caricaEconomia()
  alert('Preventivo aggiornato')
}


const eliminaPreventivoCantiere = async (id?: string) => {
  if (!id) return

  if (!confirm('Vuoi eliminare questo preventivo?')) return

  try {
    const avviso = await eliminaPreventivoConFile(supabase, id)
    if (avviso) alert(avviso)
    await caricaEconomia()
    if (!avviso) alert('Preventivo eliminato completamente')
  } catch (error: any) {
    alert(error.message || 'Errore eliminazione preventivo')
  }
}



  const eliminaCantiere = async (_nome: string, idCantiere: string) => {
    if (preflightInCorso.current || invioEliminazioneCantiere.current || eliminazioneCantiere) return
    const cantiere = cantieri.find(c => c.id === idCantiere)
    if (!cantiere?.id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cantiere.id) || cantieriEliminatiRef.current.has(cantiere.id)) {
      alert('Cantiere non identificato da un UUID valido. Ricarica l’elenco.')
      return
    }
    preflightInCorso.current = true
    const esito = await richiediPreflight(supabase, 'cantiere', cantiere.id)
    preflightInCorso.current = false
    if (!eliminazioneConsentita(esito)) { setEsitoPreflight(esito); return }
    focusPrimaEliminazione.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setTestoConfermaCantiere('')
    setErroreEliminazioneCantiere('')
    setEsitoEliminazioneCantiere('')
    setEliminazioneCantiere({ id: cantiere.id, nome: cantiere.nome, fase: 1 })
  }

  const chiudiEliminazioneCantiere = () => {
    if (invioEliminazioneCantiere.current) return
    dialogEliminazioneCantiere.current?.close()
    setEliminazioneCantiere(null)
    setTestoConfermaCantiere('')
    setErroreEliminazioneCantiere('')
    focusPrimaEliminazione.current?.focus()
  }

  const eseguiEliminazioneCantiere = async () => {
    if (invioEliminazioneCantiere.current || !eliminazioneCantiere || eliminazioneCantiere.fase !== 2 || testoConfermaCantiere !== 'ELIMINA') return
    const { id, nome } = eliminazioneCantiere
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      setErroreEliminazioneCantiere('UUID del cantiere mancante o non valido.')
      return
    }
    invioEliminazioneCantiere.current = true
    setEliminazioneCantiereInCorso(true)
    setErroreEliminazioneCantiere('')
    let eliminazioneConfermata = false
    try {
      const { data, error } = await supabase.rpc('elimina_cantiere_definitivamente', { p_cantiere_id: id, p_conferma: 'ELIMINA' })
      if (error) throw error
      const risposta = Array.isArray(data) && data.length === 1 ? data[0] : null
      if (!risposta || risposta.eliminato !== true || risposta.cantiere_id !== id) {
        throw new Error('Risposta di eliminazione non confermata. Ricarica l’elenco per verificare lo stato del cantiere.')
      }
      eliminazioneConfermata = true
      cantieriEliminatiRef.current.add(id)
      dialogEliminazioneCantiere.current?.close()
      setEliminazioneCantiere(null)
      setTestoConfermaCantiere('')
      setErroreEliminazioneCantiere('')

      // Solo reset locale DOPO la conferma server: nessuna cancellazione applicativa qui.
      const resta = (riga: unknown) => !riga || typeof riga !== 'object' || (riga as { cantiere_id?: unknown }).cantiere_id !== id
      setCantieri(correnti => correnti.filter(c => c.id !== id))
      setPreventivi(correnti => correnti.filter(resta))
      setPreventivoLavorazioni(correnti => correnti.filter(resta))
      setSalLavorazioni(correnti => correnti.filter(resta))
      setRapportini(correnti => correnti.filter(resta))
      setFotoCantiere(correnti => correnti.filter(resta))
      setTimbrature(correnti => correnti.filter(resta))
      setMaterialiCantiere(correnti => correnti.filter(resta))
      setAttrezziCantiere(correnti => correnti.filter(resta))
      setAccontiCantiere(correnti => correnti.filter(resta))
      setPagamentiFornitori(correnti => correnti.filter(resta))
      setFattureEmesse(correnti => correnti.filter(resta))
      setIncassiNonFatturati(correnti => correnti.filter(resta))
      setRigheFatturaAperta(correnti => correnti.filter(resta))
      setRigheFatturaDaAssegnare(correnti => correnti.filter(resta))
      setRigheMaterialiFatture(correnti => correnti.filter(resta))
      setRigheAttrezzatureFatture(correnti => correnti.filter(resta))
      setFotoRapportinoAperte(correnti => correnti.filter(resta))
      setFotoCantiereSelezionate(correnti => correnti.filter(fotoId => !fotoCantiere.some(foto => foto.id === fotoId && !resta(foto))))
      if (fotoFullscreen && !resta(fotoFullscreen)) setFotoFullscreen(null)
      if (preventivoInModifica && preventivi.some(p => p.id === preventivoInModifica && !resta(p))) setPreventivoInModifica(null)
      if (materialeInModifica && materialiCantiere.some(m => m.id === materialeInModifica && !resta(m))) setMaterialeInModifica(null)
      if (attrezzoInModifica && attrezziCantiere.some(a => a.id === attrezzoInModifica && !resta(a))) setAttrezzoInModifica(null)
      if (rapportinoInModifica && rapportini.some(r => r.id === rapportinoInModifica && !resta(r))) resetFormRapportino()
      if (preventivoAiGenerato?.id && preventivi.some(p => p.id === preventivoAiGenerato.id && !resta(p))) setPreventivoAiGenerato(null)
      if (cantiereRapporto === nome) { resetFormRapportino(); setFotoRapportinoAperte([]); setPopupFotoRapportino(false) }
      if (cantiereFoto === nome) setCantiereFoto('')
      if (cantiereTimbratura === nome) setCantiereTimbratura('')
      if (cantierePresenzaManuale === nome) setCantierePresenzaManuale('')
      if (cantiereMassivoFattura === nome) setCantiereMassivoFattura('')
      if (cantiereDaModificare === nome) setCantiereDaModificare('')
      if (filtroCantiere === nome) setFiltroCantiere('')
      if (cantiereGrafico === nome) setCantiereGrafico('')
      if (filtroTimbratureCantiere === nome) setFiltroTimbratureCantiere('')
      if (filtroFattureCantiere === nome) setFiltroFattureCantiere('')
      if (salCantiere === nome) { setSalCantiere(''); setSalDescrizione(''); setSalImportoPrevisto(''); setSalPercentuale(''); setSalNote('') }
      if (salFotoCantiere === nome) setSalFotoCantiere('')
      if (cantiereRegistroEdit === id) annullaModificaRegistroCantiere()
      if (cantiereSchedaSelezionato === id) setCantiereSchedaSelezionato(null)
      if (rapportinoRegistroCantiere === nome) { setRapportinoRegistroEdit(null); setRapportinoRegistroCantiere('') }
      if (timbraturaRegistroCantiere === nome) { setTimbraturaRegistroEdit(null); setTimbraturaRegistroCantiere('') }
      if (preventivoRegistroCantiere === nome) { setPreventivoRegistroEdit(null); setPreventivoRegistroCantiere('') }
      if (preventivoAiGenerato?.cantiere_id === id) setPreventivoAiGenerato(null)
      if (preventivoGeneratoId && preventivi.some(p => p.id === preventivoGeneratoId && (p as unknown as { cantiere_id?: string }).cantiere_id === id)) setPreventivoGeneratoId(null)
      if (analisiPreventivoRef.current?.cantiereId === id) analisiPreventivoRef.current = null
      if (String(contestoEliminazioneSal.current.cantiereIdScheda) === id) {
        setCantiereIdScheda('')
        setCantiereScheda('')
        setPreventivoInModifica(null)
        setMaterialeInModifica(null)
        setAttrezzoInModifica(null)
        setFotoFullscreen(null)
        setFotoCantiereSelezionate([])
        setFotoDaCaricare([])
        setFotoCantiereTemp([])
        setPopupFotoCantiere(false)
        setPopupCategoriaFotoCantiere(false)
        setCameraFotoCantiereAttiva(false)
        setCameraFotoCantiereFullscreen(false)
        setCameraCantiereAttiva(false)
        setCameraCantiereFullscreen(false)
        setFileAnalisiDocumento(null)
        setNomeFileAnalisiDocumento('')
        setTestoEstrattoDocumento('')
        setVociAnalizzate([])
        setFilePathAnalisi(null)
        setFileUrlAnalisi(null)
        setFileTipoAnalisi(null)
        setFilePreventivo(null)
        setFileMateriale(null)
        setFileAttrezzo(null)
        setMostraDettaglioMateriali(false)
        setMostraDettaglioAttrezzi(false)
        setMostraDettaglioManodopera(false)
        setPagineAperte(correnti => [...correnti.filter(p => !['cantieri-scheda', 'cantieri-analisi', 'cantieri-economia'].includes(p)), ...(!correnti.includes('cantieri-elenco') ? ['cantieri-elenco'] : [])])
        setSezioneAttiva('cantieri')
        setSottoSezioneCantieri('elenco')
      }
      await caricaCantieri(true)
      await Promise.all([caricaEconomia(), caricaSalLavorazioni(), caricaPreventivoLavorazioni(), caricaRapportini(), caricaFotoCantiere(), caricaTimbrature(), caricaAcconti(), caricaPagamentiFornitori(), caricaFattureEmesse(), caricaIncassiNonFatturati(), caricaRigheMaterialiFatture(), caricaRigheAttrezzatureFatture()])
      setEsitoEliminazioneCantiere('Cantiere eliminato definitivamente. Elenco aggiornato.')
    } catch (error) {
      const dettaglio = error && typeof error === 'object' ? error as Record<string, unknown> : {}
      const message = typeof dettaglio.message === 'string' ? dettaglio.message : 'Eliminazione non verificabile. Ricarica l’elenco prima di riprovare.'
      console.error('Eliminazione cantiere', { code: dettaglio.code ?? null, message, details: dettaglio.details ?? null, hint: dettaglio.hint ?? null })
      if (eliminazioneConfermata) setEsitoEliminazioneCantiere('Cantiere eliminato, ma aggiornamento dell’elenco non riuscito: ' + message)
      else setErroreEliminazioneCantiere('Eliminazione non riuscita: ' + message)
    } finally {
      invioEliminazioneCantiere.current = false
      setEliminazioneCantiereInCorso(false)
    }
  }

const salvaRapportino = async () => {
  if (!cantiereRapporto || !data) {
    alert('Compila almeno cantiere e data')
    return
  }

  const corrispondenzeCantiere = cantieri.filter(
    (item) => item.nome === cantiereRapporto
  )

  if (
    corrispondenzeCantiere.length !== 1 ||
    !corrispondenzeCantiere[0]?.id
  ) {
    alert(
      'Impossibile identificare un cantiere univoco per il rapportino. Seleziona nuovamente il cantiere.'
    )
    return
  }

  if (fotoRapportinoTemp.length) {
    try {
      await controllaDestinazione(utente.id)
    } catch {
      alert('Prima di salvare il rapportino con foto, collega la cartella sul PC da Impostazioni → Backup foto.')
      return
    }
  }

  const cantiereSelezionato = corrispondenzeCantiere[0]

  const operaiValidi = squadraRapportinoPreparata.filter(
    (o) => typeof o.id === 'string' && o.id.trim().length > 0 && o.nome.trim().length > 0 && o.ore > 0
  )

  const costoManodoperaRapportino = operaiValidi.reduce(
    (tot, o) => tot + o.ore * Number(o.costo_orario || 0),
    0
  )

  const oreTotali = operaiValidi.reduce(
    (tot, o) => tot + o.ore,
    0
  )

  const riepilogoOperai =
    operaiValidi
      .map(
        (o) =>
          `${o.nome} (${o.ora_inizio || '-'} / ${o.ora_fine || '-'} - ${
            o.ore
          }h)`
      )
      .join(', ')

  const nuovoRapportino = {
  cantiere_id: cantiereSelezionato.id,
  cantiere: cantiereSelezionato.nome,
  data,
    ore: String(oreTotali),
    note,
    operai: riepilogoOperai,
    costo_manodopera: costoManodoperaRapportino,
    materiali,
    quantita_materiali: quantitaMateriali,
    costo_materiali: costoMateriali,
  }

  const { data: rapportinoCreato, error } = await supabase
    .from('rapportini')
    .insert([nuovoRapportino])
    .select('id')
    .single()

  if (error) {
    alert('Errore salvataggio rapportino: ' + error.message)
    return
  }

  if (!rapportinoCreato?.id) {
    alert('Rapportino salvato, ma impossibile identificare il record creato.')
    await caricaRapportini()
    return
  }

  const rapportinoId = String(rapportinoCreato.id)

  if (operaiValidi.length > 0) {
    const timbratureDaSalvare = operaiValidi.map((o) => ({
  rapportino_id: rapportinoId,
  operaio_id: o.id,
  operaio_nome: o.nome,
  cantiere_id: cantiereSelezionato.id,
  cantiere: cantiereSelezionato.nome,
  data,
  ora_entrata: o.ora_inizio || null,
  ora_uscita: o.ora_fine || null,
  pausa_minuti: Number(o.pausa_minuti || 0),
  stato: 'da rapportino',
}))

    const { error: erroreTimbrature } = await supabase
      .from('timbrature')
      .insert(timbratureDaSalvare)

    if (erroreTimbrature) {
      alert(
        'Rapportino salvato, ma errore inserimento timbrature: ' +
          erroreTimbrature.message
      )
      return
    }
  }

  setUltimoRapportino({ ...nuovoRapportino, id: rapportinoId })

 if (fotoRapportinoTemp.length > 0) {
  const risultatoFoto = await salvaFotoRapportinoInStorage(cantiereRapporto, rapportinoId)

  if (!risultatoFoto.success) {
    alert('Rapportino salvato, ma errore foto: ' + risultatoFoto.error)
    return
  }
}
  setFotoRapportinoTemp([])
  setNotaFotoRapportino('')
  setPopupFotoRapportino(false)
  setOperaiRapportinoTemp([])

  resetFormRapportino()

 await caricaRapportini()
await caricaTimbrature()
await caricaFotoCantiere()
await caricaEconomia()

  alert('Rapportino salvato e timbrature aggiornate')
}

const generaPdfSopralluogo = async (
  sopralluogo: Sopralluogo,
  contestoPdf?: ContestoPdfSopralluogo
) => {
  if (contestoPdf && (contestoPdf.sopralluogoId !== sopralluogo.id || contestoPdf.foto.some(f => f.sopralluogo_id !== sopralluogo.id))) throw Error('UUID contesto PDF non corrispondente')
  const firmaPdf = contestoPdf ? contestoPdf.firma : firmaCliente
  const pdf = new jsPDF()

  let y = 18

const personalizzato = testataPdf(pdf, modelloDocumenti, 'Scheda sopralluogo tecnico')
if (!personalizzato) {
  pdf.setFontSize(22)
  pdf.text('ARTECNA', 20, y)

  pdf.setFontSize(11)
  pdf.text('Impresa edile - Scheda sopralluogo tecnico', 20, y + 7)
}

pdf.setFontSize(9)
pdf.text(
  `Generato il: ${new Date().toLocaleDateString('it-IT')}`,
  150,
  personalizzato ? 33 : y
)

y += 18

pdf.setDrawColor(180)
pdf.line(20, y, 190, y)

y += 12

pdf.setFontSize(15)
pdf.text('DATI CLIENTE', 20, y)

y += 10

pdf.setFontSize(12)

  pdf.text(
    `Cliente: ${sopralluogo.cliente || '-'}`,
    20,
    y
  )

  y += 8

  pdf.text(
    `Telefono: ${sopralluogo.telefono || '-'}`,
    20,
    y
  )

  y += 8

  pdf.text(
    `Indirizzo: ${sopralluogo.indirizzo || '-'}`,
    20,
    y
  )

  y += 8

  pdf.text(
    `Data: ${sopralluogo.data_sopralluogo || '-'}`,
    20,
    y
  )

  y += 12

  pdf.setFontSize(14)

  pdf.text('NOTE SOPRALLUOGO', 20, y)

  y += 8

  pdf.setFontSize(11)

  const note = pdf.splitTextToSize(
    sopralluogo.note || '-',
    170
  )

  pdf.text(note, 20, y)

  y += note.length * 6 + 10

  let fotoDelSopralluogo: readonly FotoSopralluogo[]
  try {
    fotoDelSopralluogo = contestoPdf ? contestoPdf.foto :
      await fotoDocumentoSopralluogo(supabase, sopralluogo.id || '', 'pdf')
  } catch {
    alert('Impossibile leggere le foto del sopralluogo. PDF non generato.')
    return
  }

if (fotoDelSopralluogo.length > 0) {
  if (y > 230) {
    pdf.addPage()
    y = 20
  }

  pdf.setFontSize(15)
  pdf.text('DOCUMENTAZIONE FOTOGRAFICA', 20, y)

  y += 10
}




  for (const foto of fotoDelSopralluogo) {
    if (y > 230) {
      pdf.addPage()
      y = 20
    }

    try {
      pdf.addImage(
        foto.immagine_base64,
        'JPEG',
        20,
        y,
        70,
        50
      )

      y += 55

      if (foto.nota) {
        pdf.setFontSize(10)

        const testoFoto =
          pdf.splitTextToSize(
            foto.nota,
            160
          )

        pdf.text(testoFoto, 20, y)

        y += testoFoto.length * 5 + 5
      }
    } catch (err) {
      console.error(err)
    }
  }

if (firmaPdf) {
  if (y > 220) {
    pdf.addPage()
    y = 20
  }
  pdf.setFontSize(14)

  pdf.text('FIRMA CLIENTE', 20, y)

  y += 10

  try {
    pdf.addImage(
      firmaPdf,
      'PNG',
      20,
      y,
      70,
      35
    )

    y += 45
  } catch (err) {
    console.error(err)
  }
}



const paginePdf = contestoPdf ? contestoPdf.pagine : appuntiRefs.current.map(ref => ref?.getCanvas()?.toDataURL('image/png')).filter(Boolean)
if (paginePdf.length > 0) {
  paginePdf.forEach((img: string, index: number) => {
    if (!img) return

    pdf.addPage()

    pdf.setFontSize(16)

    pdf.text(
      `Appunti sopralluogo - Pagina ${index + 1}`,
      20,
      20
    )

    pdf.addImage(
      img,
      'PNG',
      10,
      30,
      190,
      250
    )
  })
}



  pdf.save(
    `Sopralluogo_${sopralluogo.cliente}.pdf`
  )
}




const normalizzaDataFotoRapportino = (valore?: string | null) =>
  String(valore || '').slice(0, 10)

const fotoCollegataAlRapportino = (
  foto: FotoCantiere,
  rapportino: Rapportino
) => {
  const fotoRapportinoId = (foto as any).rapportino_id

  if (fotoRapportinoId && rapportino.id) {
    return String(fotoRapportinoId) === String(rapportino.id)
  }

  const stessoCantiere =
    String(foto.cantiere || '').trim() ===
    String(rapportino.cantiere || '').trim()
  const stessaData =
    normalizzaDataFotoRapportino(foto.data_foto) ===
    normalizzaDataFotoRapportino(rapportino.data)
  const categoriaCompatibile =
    !foto.categoria ||
    String(foto.categoria).toLowerCase() === 'rapportino'

  return stessoCantiere && stessaData && categoriaCompatibile
}

const generaPdfRapportinoFotografico = (r: Rapportino, disponibili = fotoCantiere) => {
  const doc = new jsPDF('p', 'mm', 'a4')

  const fotoDelRapportino = disponibili.filter((f) =>
    fotoCollegataAlRapportino(f, r)
  )

  if (!testataPdf(doc, modelloDocumenti, 'Rapportino fotografico di cantiere')) {
    doc.setFillColor(15, 23, 42)
    doc.rect(0, 0, 210, 28, 'F')

    doc.setTextColor(255, 255, 255)
    doc.setFontSize(18)
    doc.text('ARTECNA', 15, 12)

    doc.setFontSize(11)
    doc.text('Rapportino fotografico di cantiere', 15, 20)
  }

doc.setTextColor(15, 23, 42)
doc.setFontSize(11)

doc.text(`Cantiere: ${r.cantiere}`, 15, 38)
doc.text(`Data: ${r.data}`, 15, 45)

doc.setDrawColor(203, 213, 225)
doc.line(15, 50, 195, 50)
  doc.setFontSize(12)

  doc.text('Descrizione lavori:', 15, 60)

 const testoPulito = String(r.note || '-')
  .replace(/[^\x00-\x7F]/g, '')

const note = doc.splitTextToSize(
  testoPulito,
  180
)
  doc.setFontSize(10)
 doc.text(note, 15, 68)

let y = 68 + note.length * 5 + 8

  if (r.operai) {
    doc.setFontSize(12)
    doc.text('Operai presenti:', 15, y)
    y += 7

    const testoOperai = doc.splitTextToSize(r.operai, 180)
    doc.setFontSize(10)
    doc.text(testoOperai, 15, y)
    y += testoOperai.length * 5 + 8
  }

  if (fotoDelRapportino.length === 0) {
    doc.text('Nessuna foto collegata al rapportino.', 15, y)
  }

  fotoDelRapportino.forEach((foto, index) => {
    if (y > 210) {
      doc.addPage()
      y = 20
    }

    try {
      doc.setFontSize(11)
      doc.text(`Foto ${index + 1}`, 15, y)
      y += 5

    const props = doc.getImageProperties(foto.immagine_base64)

const maxWidth = 140
const maxHeight = 100

const ratio = Math.min(
  maxWidth / props.width,
  maxHeight / props.height
)

const pdfWidth = props.width * ratio
const pdfHeight = props.height * ratio

const x = 15 + (140 - pdfWidth) / 2

doc.addImage(
  foto.immagine_base64,
  'JPEG',
  x,
  y,
  pdfWidth,
  pdfHeight
)

y += pdfHeight + 10

     

      if (foto.nota) {
        const notaFotoPulita = String(
  foto.nota || ''
).replace(/[^\x00-\x7F]/g, '')

const notaFoto = doc.splitTextToSize(
  notaFotoPulita,
  180
)
        doc.setFontSize(9)
        doc.text(notaFoto, 15, y)
        y += notaFoto.length * 5 + 6
      }
    } catch {
      doc.text(`Foto ${index + 1} non inseribile nel PDF`, 15, y)
      y += 8
    }
  })
if (y > 230) {
  doc.addPage()
  y = 25
}

doc.setDrawColor(203, 213, 225)
doc.line(15, y, 195, y)
y += 10

doc.setFontSize(12)
doc.text('Riepilogo rapportino', 15, y)
y += 8

doc.setFontSize(10)
doc.text(`Cantiere: ${r.cantiere || '-'}`, 15, y)
y += 6
doc.text(`Data: ${r.data || '-'}`, 15, y)
y += 6
doc.text(`Ore totali: ${r.ore || '-'}`, 15, y)
y += 6

if (r.operai) {
  const operaiPuliti = String(r.operai)
    .replace(/[^\x00-\x7F]/g, '')

  const testoOperai = doc.splitTextToSize(
    operaiPuliti,
    180
  )

  doc.text(testoOperai, 15, y)
  y += testoOperai.length * 5 + 10
}

doc.setFontSize(10)
doc.text('Firma impresa', 25, 275)
doc.line(20, 268, 85, 268)

doc.text('Firma cliente / D.L.', 125, 275)
doc.line(120, 268, 185, 268)

const nomeFile = `Rapportino_fotografico_${String(r.cantiere || 'cantiere')
  .replace(/\s+/g, '_')
  .replace(/[^\w-]/g, '')}_${String(r.data || 'data')}.pdf`

doc.save(nomeFile)
 
}


const generaPdfSalFotografico = () => {
  if (!salFotoCantiere || !salFotoMese) {
    alert('Seleziona cantiere e mese')
    return
  }

  const doc = new jsPDF('p', 'mm', 'a4')

  const rapportiniDelMese = rapportini
    .filter(
      (r) =>
        r.cantiere === salFotoCantiere &&
        String(r.data || '').startsWith(salFotoMese)
    )
    .sort((a, b) =>
      String(a.data || '').localeCompare(String(b.data || ''))
    )

  if (rapportiniDelMese.length === 0) {
    alert('Nessun rapportino trovato per questo cantiere/mese')
    return
  }

  if (!testataPdf(doc, modelloDocumenti, 'SAL fotografico di cantiere')) {
    doc.setFillColor(15, 23, 42)
    doc.rect(0, 0, 210, 30, 'F')

    doc.setTextColor(255, 255, 255)
    doc.setFontSize(18)
    doc.text('ARTECNA', 15, 13)

    doc.setFontSize(11)
    doc.text('SAL fotografico di cantiere', 15, 22)
  }

  doc.setTextColor(15, 23, 42)
  doc.setFontSize(11)
  doc.text(`Cantiere: ${salFotoCantiere}`, 15, 42)
  doc.text(`Periodo: ${salFotoMese}`, 15, 49)

  let y = 62

const fotoGiaInserite = new Set<string>()

  rapportiniDelMese.forEach((r, index) => {
    if (index > 0) {
      doc.addPage()
      y = 20
    }

    doc.setFontSize(13)
    doc.text(`Data: ${r.data || '-'}`, 15, y)
    y += 8

    const notePulite = String(r.note || '-')
      .replace(/[^\x00-\x7F]/g, '')

    const note = doc.splitTextToSize(notePulite, 180)
    doc.setFontSize(10)
    doc.text(note, 15, y)
    y += note.length * 5 + 8

    const fotoGiorno = fotoCantiere.filter(
      (f) =>
        f.cantiere === r.cantiere &&
        String(f.data_foto || '') === String(r.data || '')
    )

    if (fotoGiorno.length === 0) {
      doc.text('Nessuna foto collegata a questa data.', 15, y)
      y += 8
    }

    fotoGiorno.forEach((foto, i) => {
const chiaveFoto =
  String(foto.id || foto.immagine_base64.slice(0, 40))

if (fotoGiaInserite.has(chiaveFoto)) {
  return
}

fotoGiaInserite.add(chiaveFoto)
      if (y > 220) {
        doc.addPage()
        y = 20
      }

      try {
        const props = doc.getImageProperties(foto.immagine_base64)

        const maxWidth = 140
        const maxHeight = 95

        const ratio = Math.min(
          maxWidth / props.width,
          maxHeight / props.height
        )

        const pdfWidth = props.width * ratio
        const pdfHeight = props.height * ratio
        const x = 15 + (140 - pdfWidth) / 2

        doc.setFontSize(10)
        doc.text(`Foto ${i + 1}`, 15, y)
        y += 5

        doc.addImage(
          foto.immagine_base64,
          'JPEG',
          x,
          y,
          pdfWidth,
          pdfHeight
        )

        y += pdfHeight + 8
      } catch {
        doc.text(`Foto ${i + 1} non inseribile`, 15, y)
        y += 8
      }
    })
  })

  if (y > 235) {
    doc.addPage()
    y = 30
  }

  doc.setDrawColor(203, 213, 225)
  doc.line(15, y, 195, y)
  y += 12

  doc.setFontSize(12)
  doc.text('Riepilogo SAL fotografico', 15, y)
  y += 8

  doc.setFontSize(10)
  doc.text(`Cantiere: ${salFotoCantiere}`, 15, y)
  y += 6
  doc.text(`Periodo: ${salFotoMese}`, 15, y)
  y += 6
  doc.text(`Giornate documentate: ${rapportiniDelMese.length}`, 15, y)

  doc.text('Firma impresa', 25, 275)
  doc.line(20, 268, 85, 268)

  doc.text('Firma cliente / D.L.', 125, 275)
  doc.line(120, 268, 185, 268)

  const nomeFile = `SAL_fotografico_${salFotoCantiere
    .replace(/\s+/g, '_')
    .replace(/[^\w-]/g, '')}_${salFotoMese}.pdf`

  doc.save(nomeFile)
}






  const preparaModificaRapportino = (r: Rapportino, scorriInAlto = true) => {
    if (!richiedi('rapportini')) return
    if ((r.versione_prestazioni ?? 0) >= 1) {
      if (!r.id || !r.cantiere_id || !r.data) { alert('Contesto Rapportino incompleto'); return }
      setEditorRapportinoDesktop({ cantiereId: r.cantiere_id, data: r.data, rapportinoId: r.id })
      return
    }
    setSquadraRapportino([])
    setOperaiRapportinoModificati(false)
    setOperaiRapportinoTemp([])
    setPopupOperaiRapportino(false)
    setRapportinoInModifica(r.id || null)
    setCantiereRapporto(r.cantiere ?? '')
    setData(r.data ?? '')
    setOre(r.ore ?? '')
    setNote(r.note ?? '')
    setOperai(r.operai ?? '')
    setNumeroPresenti(r.numero_presenti ?? '')
    setOrePerOperaio(r.ore_per_operaio ?? '')
    setMateriali(r.materiali ?? '')
    setQuantitaMateriali(r.quantita_materiali ?? '')
    setCostoMateriali(r.costo_materiali ?? '')
    if (scorriInAlto) window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const aggiornaRapportino = async () => {
    if (!rapportinoInModifica) {
      alert('Nessun rapportino selezionato')
      return
    }

    if (rapportini.find(r => r.id === rapportinoInModifica)?.versione_prestazioni === 1) {
      alert('Rapportino strutturato: aggiornamento legacy non consentito. Usa il portale Mobile.')
      return
    }

   if (!cantiereRapporto || !data) {
  alert('Compila almeno cantiere e data')
  return
}

    const aggiornamentoOperai = operaiRapportinoModificati
      ? {
          operai: operaiRapportinoTemp
            .filter((o) => o.nome && o.ore > 0)
            .map(
              (o) =>
                `${o.nome} (${o.ora_inizio || '-'} / ${o.ora_fine || '-'} - ${o.ore}h)`
            )
            .join(', '),
          ore: String(
            operaiRapportinoTemp.reduce((tot, o) => tot + o.ore, 0)
          ),
          costo_manodopera: operaiRapportinoTemp.reduce(
            (tot, o) => tot + o.ore * o.costo_orario,
            0
          ),
        }
      : {}

    const { error } = await supabase
      .from('rapportini')
      .update({
  cantiere: cantiereRapporto,
  data,
  note,
  numero_presenti: numeroPresenti,
  ore_per_operaio: orePerOperaio,
  materiali,
  quantita_materiali: quantitaMateriali,
  costo_materiali: costoMateriali,
  ...aggiornamentoOperai,
})
      .eq('id', rapportinoInModifica)

    if (error) {
      alert('Errore aggiornamento rapportino: ' + error.message)
      return
    }

    resetFormRapportino()
    await caricaRapportini()
    alert('Rapportino aggiornato')
  }


const eliminaFotoCantiere = async (id?: string) => {
  if (!id) return
  if (fotoCantiere.find(f => f.id === id)?.allegato_v1_id !== null) {
    alert('Foto gestita dal protocollo Allegati o non verificata. Nessuna foto eliminata.')
    return
  }

  const conferma = confirm(fotoCantiere.find(f => f.id === id)?.thumbnail_url?.includes('/storage/v1/object/authenticated/')
    ? 'Rimuovere l’anteprima dalla galleria? L’originale resta sul disco. Per cancellare solo una copia scaricata usa la cartella Download.'
    : 'Eliminare questa foto?')

  if (!conferma) return

  const foto = fotoCantiere.find(f => f.id === id)
  if ((foto?.thumbnail_url ?? foto?.file_url)?.includes('/storage/v1/object/authenticated/')) {
    try {
      await eliminaPrivata(supabase, foto)
    } catch (e) {
      await caricaFotoCantiere()
      alert(e instanceof Error ? e.message : 'Verifica la galleria prima di riprovare.')
      return
    }
  } else {
    const { error } = await supabase.from('foto_cantiere').delete().eq('id', id)
    if (error) {
      alert('Errore eliminazione foto: ' + error.message)
      return
    }
  }

  await caricaFotoCantiere()

  if (
    fotoFullscreen &&
    String(fotoFullscreen.id) === String(id)
  ) {
    setFotoFullscreen(null)
  }

  alert('Foto eliminata')
}

const eliminaFotoRapportino = async (foto: any) => {
  if (foto?.allegato_v1_id !== null) {
    alert('Foto gestita dal protocollo Allegati o non verificata. Nessuna foto eliminata.')
    return
  }
  if (!foto?.id) {
    alert('Errore eliminazione foto: record foto non valido')
    return
  }

  const conferma = confirm(
    'Eliminare questa foto dal rapportino e dalla galleria cantiere?'
  )

  if (!conferma) return

  if ((foto.thumbnail_url ?? foto.file_url)?.includes('/storage/v1/object/authenticated/')) {
    try {
      await eliminaPrivata(supabase, foto)
      setFotoRapportinoAperte(fotoCorrenti => fotoCorrenti.filter(f => f.id !== foto.id))
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Verifica la galleria prima di riprovare.')
    }
    await caricaFotoCantiere()
    return
  }

  if (foto.file_path) {
    try {
      const { error: erroreStorage } = await supabase.storage
        .from(FOTO_CANTIERE_BUCKET)
        .remove([foto.file_path])

      if (erroreStorage) {
        alert('Errore eliminazione file Storage: ' + erroreStorage.message)
        return
      }
    } catch (errore) {
      const messaggio = errore instanceof Error ? errore.message : 'errore di rete'
      alert('Errore eliminazione file Storage: ' + messaggio)
      return
    }
  }

  const { error } = await supabase
    .from('foto_cantiere')
    .delete()
    .eq('id', foto.id)

  if (error) {
    alert('Errore eliminazione record foto: ' + error.message)
    return
  }

  setFotoRapportinoAperte((fotoCorrenti) =>
    fotoCorrenti.filter(
      (fotoCorrente) => String(fotoCorrente.id) !== String(foto.id)
    )
  )

  await caricaFotoCantiere()
}




  const eliminaRapportino = async (id?: string) => {
    if (rapportini.find(r => r.id === id)?.versione_prestazioni === 1) {
      alert('L’eliminazione completa di un Rapportino strutturato V1 non è disponibile. Prestazioni e collegamenti sono conservati; usa il portale Mobile per modificare le righe.')
      return
    }
    if (!id || !confirm('Vuoi eliminare questo rapportino?')) return
    const { error } = await supabase.rpc('elimina_rapportino_legacy_senza_allegati', {
      p_rapportino_id: id,
    })
    if (error) { alert(error.message); return }
    await caricaRapportini()
    await caricaFotoCantiere()
    alert('Rapportino eliminato')
  }

  const gestisciFileImmagine = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onloadend = () => {
      const risultato = reader.result
      if (typeof risultato === 'string') {
        setImmagineBase64(risultato)
      }
    }
    reader.readAsDataURL(file)
  }


  const usaPosizioneAttuale = () => {
    if (!navigator.geolocation) {
      alert('Geolocalizzazione non supportata dal browser')
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude.toFixed(6)
        const lng = position.coords.longitude.toFixed(6)
        setGeolocalizzazione(`${lat}, ${lng}`)
      },
      () => {
        alert('Impossibile ottenere la posizione')
      }
    )
  }

const aggiornaCategoriaFotoSelezionate = async () => {
  if (fotoCantiereSelezionate.some(id => fotoCantiere.find(f => f.id === id)?.allegato_v1_id !== null)) {
    alert('La selezione contiene foto Rapportino V1 o non verificate. Nessuna categoria modificata.')
    return
  }
  if (fotoCantiereSelezionate.length === 0) {
    alert('Seleziona almeno una foto')
    return
  }

  const { error } = await supabase
    .from('foto_cantiere')
    .update({ categoria: categoriaFotoMultipla })
    .in('id', fotoCantiereSelezionate)

  if (error) {
    alert('Errore aggiornamento categorie: ' + error.message)
    return
  }

  setFotoCantiere((prev) =>
    prev.map((f) =>
      f.id && fotoCantiereSelezionate.includes(f.id)
        ? { ...f, categoria: categoriaFotoMultipla }
        : f
    )
  )

  setFotoCantiereSelezionate([])
  await caricaFotoCantiere()

  alert('Categoria aggiornata per le foto selezionate')
}

const gestisciFilePreventivo = async (e: React.ChangeEvent<HTMLInputElement>) => {
  const file = e.target.files?.[0] || null
  setFilePreventivo(file)
  setNomeFilePreventivo(file ? file.name : '')

  if (!file) {
    alert('Nessun file selezionato')
    return
  }

  const nome = file.name.toLowerCase()

  alert(`File selezionato: ${file.name}`)

  try {
    if (nome.endsWith('.xlsx') || nome.endsWith('.xls')) {
      alert('Sto leggendo un file Excel')
      await leggiExcelPreventivo(file)
      alert('Lettura Excel completata')
    } else if (nome.endsWith('.pdf')) {
      alert('Sto leggendo un file PDF')
      await provaImportoDaPdf(file)
      alert('Lettura PDF completata')
    } else if (
      nome.endsWith('.jpg') ||
      nome.endsWith('.jpeg') ||
      nome.endsWith('.png') ||
      nome.endsWith('.webp')
    ) {
      alert('Sto leggendo un’immagine')
      await provaImportoDaImmagine(file)
      alert('Lettura immagine completata')
    } else {
      alert('Formato file non supportato')
    }
  } catch (error) {
    console.error('ERRORE PREVENTIVO:', error)
    alert('Errore durante la lettura del file preventivo')
  }
} 


const salvaMaterialeManuale = async () => {
  if (!cantiereScheda || !materialeManualeDescrizione.trim()) {
    alert('Inserisci cantiere e descrizione')
    return
  }

  const quantita = Number(materialeManualeQuantita || 0)
  const prezzo = Number(materialeManualePrezzo || 0)

  const totale = quantita * prezzo

  const { error } = await supabase
    .from('materiali_cantiere')
    .insert([
      {
        cantiere: cantiereScheda,
        descrizione: materialeManualeDescrizione,
        quantita,
        prezzo_unitario: prezzo,
        totale,
        fornitore: materialeManualeFornitore || 'Magazzino',
        nota: materialeManualeNota,
        data_documento: new Date()
          .toISOString()
          .slice(0, 10),
        nome_file: 'Inserimento manuale',
      },
    ])

  if (error) {
    alert('Errore salvataggio materiale: ' + error.message)
    return
  }

  setMaterialeManualeDescrizione('')
  setMaterialeManualeQuantita('1')
  setMaterialeManualePrezzo('')
  setMaterialeManualeFornitore('Magazzino')
  setMaterialeManualeNota('')

  await caricaEconomia()

  alert('Materiale inserito')
}




const gestisciFileMateriale = async (e: React.ChangeEvent<HTMLInputElement>) => {
  const file = e.target.files?.[0] || null
  setFileMateriale(file)
  setNomeFileMateriale(file ? file.name : '')

  if (!file) return

  const nome = file.name.toLowerCase()

  try {
    if (nome.endsWith('.xlsx') || nome.endsWith('.xls')) {
      await leggiExcelMateriale(file)
    } else if (nome.endsWith('.pdf')) {
      await provaMaterialeDaPdf(file)
    } else if (
      nome.endsWith('.jpg') ||
      nome.endsWith('.jpeg') ||
      nome.endsWith('.png') ||
      nome.endsWith('.webp')
    ) {
      await provaMaterialeDaImmagine(file)
    }
  } catch (error) {
    console.error(error)
    alert('Errore durante la lettura del file materiale')
  }
}

const gestisciFileAttrezzo = async (e: React.ChangeEvent<HTMLInputElement>) => {
  const file = e.target.files?.[0] || null
  setFileAttrezzo(file)
  setNomeFileAttrezzo(file ? file.name : '')

  if (!file) return

  const nome = file.name.toLowerCase()

  try {
    if (nome.endsWith('.xlsx') || nome.endsWith('.xls')) {
      await leggiExcelAttrezzo(file)
    } else if (nome.endsWith('.pdf')) {
      await provaAttrezzoDaPdf(file)
    } else if (
      nome.endsWith('.jpg') ||
      nome.endsWith('.jpeg') ||
      nome.endsWith('.png') ||
      nome.endsWith('.webp')
    ) {
      await provaAttrezzoDaImmagine(file)
    }
  } catch (error) {
    console.error(error)
    alert('Errore durante la lettura del file attrezzo')
  }
}

const leggiExcelPreventivo = async (file: File) => {
  const arrayBuffer = await file.arrayBuffer()
  const workbook = XLSX.read(arrayBuffer, { type: 'array' })
  const firstSheetName = workbook.SheetNames[0]
  const worksheet = workbook.Sheets[firstSheetName]
  const rows: any[] = XLSX.utils.sheet_to_json(worksheet, { header: 1 })

  let importoTrovato: number | null = null

  for (const row of rows) {
    if (!Array.isArray(row)) continue

    for (const cell of row) {
      if (typeof cell === 'number' && cell > 0) {
        if (importoTrovato === null || cell > importoTrovato) {
          importoTrovato = cell
        }
      }

      if (typeof cell === 'string') {
        const match = cell.replace(/\./g, '').replace(',', '.').match(/\d+(\.\d+)?/)
        if (match) {
          const valore = parseFloat(match[0])
          if (!isNaN(valore) && valore > 0) {
            if (importoTrovato === null || valore > importoTrovato) {
              importoTrovato = valore
            }
          }
        }
      }
    }
  }

  if (importoTrovato !== null) {
    setImportoPreventivo(String(importoTrovato.toFixed(2)))
  }
}

const leggiExcelMateriale = async (file: File) => {
  const arrayBuffer = await file.arrayBuffer()
  const workbook = XLSX.read(arrayBuffer, { type: 'array' })
  const firstSheetName = workbook.SheetNames[0]
  const worksheet = workbook.Sheets[firstSheetName]
  const rows: any[] = XLSX.utils.sheet_to_json(worksheet, { header: 1 })

  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 2) continue

    const descrizione = row[0] ? String(row[0]) : ''
    const quantita = row[1] ? String(row[1]) : ''
    const prezzo = row[2] ? String(row[2]) : ''

    if (descrizione && !descrizioneMateriale) {
      setDescrizioneMateriale(descrizione)
      setQuantitaMaterialeEconomia(quantita)
      setPrezzoMaterialeEconomia(prezzo)
      break
    }
  }
}

const leggiPdfTesto = async (file: File, computo?: {
  attiva: () => boolean
  avanzamento: (pagina: number, totale: number) => void
  pagineOcr: number[]
}) => {
  // Anche il rendering delle scansioni richiede le API compatibili,
  // non solo il worker. Il browser conserva i moduli già caricati.
  const pdfjsLib: typeof import('pdfjs-dist') = computo
    ? await import('pdfjs-dist/legacy/build/pdf.mjs')
    : await import('pdfjs-dist/build/pdf.min.mjs')
  const arrayBuffer = await file.arrayBuffer()
  pdfjsLib.GlobalWorkerOptions.workerSrc = computo
    ? new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href
    : '/pdf.worker.min.mjs'
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise
  let testoCompleto = ''

  try {
    if (computo) {
      const risultato = await leggiComputoPdf(pdf, computo)
      computo.pagineOcr.push(...risultato.pagineOcr)
      return risultato.testo
    }
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum)
      const textContent = await page.getTextContent()
      testoCompleto += ' ' + textContent.items.map(item => 'str' in item ? item.str : '').join(' ')
    }
    return testoCompleto
  } finally {
    await pdf.destroy()
  }
}
const leggiTestoDaImmagine = async (file: File) => {
  const result = await Tesseract.recognize(file, 'ita+eng', {
    logger: (m) => {
      if (m.status === 'recognizing text') {
        console.log(`OCR: ${Math.round(m.progress * 100)}%`)
      }
    },
  })

  return result.data.text || ''
}

const analisiPreventivoRef = useRef<{ file: File; cantiereId: string; sopralluogoId?: string; pronta: boolean; archiviazioneKey?: string; salvato?: EsitoArchiviazionePreventivo } | null>(null)
const archiviazioneAnalisiRef = useRef(false)
const selezionaPreventivoContrattuale = async (cantiereId: string, preventivoId: string) => {
  if (!cantiereSelezionatoDaId?.id || cantiereSelezionatoDaId.id !== cantiereId) {
    throw new Error('Il cantiere della Scheda non coincide. Riapri Documenti.')
  }
  const salvato = await impostaPreventivoContrattuale(supabase, cantiereId, preventivoId)
  setCantieri(correnti => correnti.map(c => c.id === salvato.id
    ? { ...c, preventivo_contrattuale_id: salvato.preventivo_contrattuale_id } : c))
  await caricaCantieri()
}

// Decimal multiplication and half-up rounding: avoids binary ties such as 1.005.
const calcolaImportoRigaPreventivo = (quantita: number, prezzo: number): number => {
  if (!Number.isFinite(quantita) || quantita <= 0 || !Number.isFinite(prezzo) || prezzo < 0) {
    throw new Error('Impossibile calcolare il totale: quantità o prezzo non validi.')
  }
  const decimale = (valore: number) => {
    const [mantissa, esponente = '0'] = valore.toString().toLowerCase().split('e')
    const [intero, frazione = ''] = mantissa.split('.')
    return { coefficiente: BigInt(intero + frazione), scala: frazione.length - Number(esponente) }
  }
  const q = decimale(quantita)
  const p = decimale(prezzo)
  const prodotto = q.coefficiente * p.coefficiente
  const scalaCentesimi = q.scala + p.scala - 2
  const dieci = BigInt(10)
  const divisore = scalaCentesimi > 0 ? dieci ** BigInt(scalaCentesimi) : BigInt(1)
  const centesimi = scalaCentesimi > 0
    ? (prodotto + divisore / BigInt(2)) / divisore
    : prodotto * dieci ** BigInt(-scalaCentesimi)
  const importo = Number(`${centesimi / BigInt(100)}.${(centesimi % BigInt(100)).toString().padStart(2, '0')}`)
  if (!Number.isFinite(importo)) throw new Error('Impossibile calcolare un totale finito per la lavorazione.')
  return importo
}

const archiviaPreventivoAnalizzato = async (file: File, cantiereId: string) => {
  const analisi = analisiPreventivoRef.current
  const cantiere = cantiereSelezionatoDaId
  const uuidValido = (valore: unknown): valore is string => typeof valore === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valore)
  if (!analisi?.pronta || analisi.file !== file || fileAnalisiDocumento !== file ||
      !uuidValido(cantiereId) || analisi.cantiereId !== cantiereId || cantiere?.id !== cantiereId ||
      !fileUrlAnalisi || !filePathAnalisi || !fileTipoAnalisi) {
    throw new Error('Analisi non disponibile per questo file e cantiere.')
  }
  if (archiviazioneAnalisiRef.current) throw new Error('Archiviazione già in corso.')
  if (analisi.salvato) return analisi.salvato
  const tipoDocumento = fileTipoAnalisi
  if (tipoDocumento !== 'pdf' && tipoDocumento !== 'excel' && tipoDocumento !== 'img') {
    throw new Error('Tipo documento non valido. Analizza un PDF, un Excel o un’immagine.')
  }
  const importo = parseImporto(importoRilevatoDocumento)
  if (!Number.isFinite(importo) || importo <= 0) throw new Error('Inserisci un totale valido maggiore di zero.')
  if (!vociAnalizzate.length) throw new Error('Nessuna lavorazione importabile. Analizza un documento con lavorazioni valide.')
  if (vociAnalizzate.some(controlloRichiesto)) throw new Error('Verifica prima le quantità e le unità di misura segnalate.')
  const righe = vociAnalizzate.map((voce, indice) => {
    const descrizione = voce.descrizione?.trim()
    const unita = voce.unita?.trim()
    const quantita = voce.quantita
    const prezzo = voce.prezzo
    if (!descrizione || !unita || typeof quantita !== 'number' || !Number.isFinite(quantita) || quantita <= 0 ||
        typeof prezzo !== 'number' || !Number.isFinite(prezzo) || prezzo < 0) {
      throw new Error(`Lavorazione ${indice + 1}: descrizione, UM, quantità o prezzo non validi.`)
    }
    const totale = voce.totale == null || voce.contestoTecnicoDocumento?.quantitaConfermata
      ? calcolaImportoRigaPreventivo(quantita, prezzo) : voce.totale
    if (typeof totale !== 'number' || !Number.isFinite(totale) || totale < 0) {
      throw new Error(`Lavorazione ${indice + 1}: importo non valido.`)
    }
    return { descrizione, unita_misura: unita, quantita, prezzo_unitario: prezzo, importo_previsto: totale }
  })

  // One key per analyzed session, retained after every failed/uncertain request.
  if (!analisi.archiviazioneKey) analisi.archiviazioneKey = crypto.randomUUID()
  const key = analisi.archiviazioneKey
  const messaggiRpc: Record<string, string> = {
    P2041: 'Sessione non valida. Verifica di essere autenticato.',
    P2042: 'Cantiere non disponibile o non autorizzato.',
    P2043: 'Dati del documento non validi.',
    P2044: 'Lavorazioni non valide. Verifica i dati analizzati.',
    P2045: 'Importo di una lavorazione incoerente con quantità e prezzo.',
    P2046: 'Chiave già associata a un payload differente. Verifica il precedente tentativo prima di avviare una nuova analisi.',
    P2047: 'Il risultato precedentemente archiviato è alterato o incompleto. Verifica il preventivo senza reinviarlo.',
    P2048: 'Conflitto durante l’archiviazione. Riprova.',
    P2049: 'Archiviazione bloccata dalla protezione dei metadati di idempotenza.',
  }
  archiviazioneAnalisiRef.current = true
  try {
    let risposta
    try {
      risposta = await supabase.rpc('archivia_preventivo_strutturato', {
        p_cantiere_id: cantiereId,
        p_archiviazione_key: key,
        p_nome_file: file.name,
        p_file_path: filePathAnalisi,
        p_file_url: fileUrlAnalisi,
        p_file_tipo: tipoDocumento,
        p_anteprima_testo: testoEstrattoDocumento || null,
        p_importo_totale: importo,
        p_lavorazioni: righe,
      })
    } catch {
      throw new Error('Risposta di archiviazione non confermata. Riprova sullo stesso tentativo senza cambiare file o dati.')
    }
    const { data, error } = risposta
    if (error) {
      throw new Error(messaggiRpc[error.code] || 'Archiviazione non confermata. Riprova sullo stesso tentativo senza cambiare file o dati.')
    }
    const esito = Array.isArray(data) && data.length === 1 ? data[0] : null
    if (!esito || !uuidValido(esito.preventivo_id) || esito.cantiere_id !== cantiereId ||
        esito.archiviazione_key !== key || esito.numero_lavorazioni !== righe.length ||
        typeof esito.importo_totale !== 'number' || !Number.isFinite(esito.importo_totale) || esito.importo_totale <= 0 ||
        typeof esito.riutilizzato !== 'boolean') {
      throw new Error('Risposta di archiviazione non valida o incompleta. Verifica il preventivo; un nuovo tentativo manterrà la stessa chiave.')
    }
    const risultato: EsitoArchiviazionePreventivo = {
      id: esito.preventivo_id, importo: esito.importo_totale, voci: esito.numero_lavorazioni,
    }
    analisi.salvato = risultato
    setMostraPreventiviCantiere(true)
    try { await caricaEconomia() } catch { console.error('Aggiornamento elenco preventivi non riuscito.') }
    try { await caricaPreventivoLavorazioni() } catch { console.error('Aggiornamento elenco lavorazioni non riuscito.') }
    return risultato
  } finally {
    archiviazioneAnalisiRef.current = false
  }
}

const strutturaPreventivoEsistente = async (
  preventivoId: string,
  cantiereId: string,
) => {
  const analisi = analisiPreventivoRef.current
  const cantiere = cantiereSelezionatoDaId

  const uuidValido = (valore: unknown): valore is string =>
    typeof valore === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valore)

  if (
    !analisi?.pronta ||
    !uuidValido(preventivoId) ||
    !uuidValido(cantiereId) ||
    analisi.cantiereId !== cantiereId ||
    cantiere?.id !== cantiereId
  ) {
    throw new Error('Analisi non disponibile per questo preventivo e cantiere.')
  }

  if (!vociAnalizzate.length) {
    throw new Error('Nessuna lavorazione importabile.')
  }

  if (vociAnalizzate.some(controlloRichiesto)) throw new Error('Verifica prima le quantità e le unità di misura segnalate.')
  const righe = vociAnalizzate.map((voce, indice) => {
    const descrizione = voce.descrizione?.trim()
    const unita = voce.unita?.trim()
    const quantita = voce.quantita
    const prezzo = voce.prezzo

    if (
      !descrizione ||
      !unita ||
      typeof quantita !== 'number' ||
      !Number.isFinite(quantita) ||
      quantita <= 0 ||
      typeof prezzo !== 'number' ||
      !Number.isFinite(prezzo) ||
      prezzo < 0
    ) {
      throw new Error(
        `Lavorazione ${indice + 1}: descrizione, UM, quantità o prezzo non validi.`,
      )
    }

    const totale = calcolaImportoRigaPreventivo(quantita, prezzo)

    if (
      typeof totale !== 'number' ||
      !Number.isFinite(totale) ||
      totale < 0
    ) {
      throw new Error(`Lavorazione ${indice + 1}: importo non valido.`)
    }

    return {
      descrizione,
      unita_misura: unita,
      quantita,
      prezzo_unitario: prezzo,
      importo_previsto: totale,
    }
  })

  const messaggiRpc: Record<string, string> = {
    P2050: 'Sessione utente non valida.',
    P2051: 'Preventivo o cantiere non disponibili.',
    P2052: 'Non sei autorizzato a modificare questo cantiere.',
    P2053: 'Le lavorazioni analizzate non sono valide.',
    P2054: 'Il preventivo è congelato da una variante approvata.',
    P2055: 'Il preventivo contiene già lavorazioni strutturate incoerenti.',
    P2056: 'Il totale delle lavorazioni non coincide con il totale del preventivo.',
    P2057: 'La strutturazione del preventivo non è stata completata.',
  }

  const { data, error } = await supabase.rpc(
    'struttura_preventivo_esistente',
    {
      p_preventivo_id: preventivoId,
      p_lavorazioni: righe,
    },
  )

  if (error) {
    throw new Error(
      messaggiRpc[error.code] ||
        'Impossibile strutturare il preventivo esistente.',
    )
  }

  const esito =
    Array.isArray(data) && data.length === 1
      ? data[0]
      : null

  if (
    !esito ||
    esito.preventivo_id !== preventivoId ||
    esito.cantiere_id !== cantiereId ||
    typeof esito.numero_lavorazioni !== 'number' ||
    esito.numero_lavorazioni < 1 ||
    typeof esito.importo_preventivo !== 'number' ||
    !Number.isFinite(esito.importo_preventivo) ||
    typeof esito.totale_lavorazioni !== 'number' ||
    !Number.isFinite(esito.totale_lavorazioni) ||
    typeof esito.riutilizzato !== 'boolean'
  ) {
    throw new Error('Risposta di strutturazione non valida.')
  }

  await caricaPreventivoLavorazioni()

  return {
    id: esito.preventivo_id as string,
    importo: esito.importo_preventivo as number,
    voci: esito.numero_lavorazioni as number,
    riutilizzato: esito.riutilizzato as boolean,
  }
}

const onConfermaVoce = (indice: number, quantita: number, unita: string, correzione?: CorrezioneScansione) => {
  const analisi = analisiPreventivoRef.current
  if (!analisi?.pronta || analisi.file !== fileAnalisiDocumento || archiviazioneAnalisiRef.current) return
  if (analisi.archiviazioneKey || analisi.salvato) {
    alert('Verifica l’esito dell’archiviazione prima di avviare una nuova analisi.')
    return
  }
  const aggiornate = vociAnalizzate.map((v, i) => i === indice ? confermaMisura(v, quantita, unita, correzione) : v)
  setVociAnalizzate(aggiornate)
  const precedente = sommaComputo(vociAnalizzate)
  if (!importoRilevatoDocumento || Math.abs(parseImporto(importoRilevatoDocumento) - precedente) < 0.005001) {
    const somma = sommaComputo(aggiornate)
    setImportoRilevatoDocumento(somma > 0 ? somma.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '')
  }
}

const caricaFileAnalisiDocumento = async (file: File, sopralluogoId = '', segnalaErrore = false) => {
  if (!file || invioAnalisiDocumento.current) return
  invioAnalisiDocumento.current = true
  setSopralluogoAnalisi(sopralluogoId)
  setProgressoAnalisiDocumento({ stato: 'in_corso', testo: 'Lettura del documento in corso…' })
  try {
    await analizzaDocumentoCantiere(file, sopralluogoId)
    if (analisiPreventivoRef.current?.file !== file || !analisiPreventivoRef.current.pronta) {
      throw new Error('Analisi non completata. Verifica il documento e riprova.')
    }
    setProgressoAnalisiDocumento({ stato: 'completata', testo: 'Analisi completata' })
  } catch (error) {
    const testo = error instanceof Error ? error.message : 'Errore durante l’analisi del documento'
    setProgressoAnalisiDocumento({ stato: 'errore', testo })
    if (segnalaErrore) throw error
  } finally { invioAnalisiDocumento.current = false }
}
const gestisciAzioneDocumento = (actionId: string) => {
  if (!documentInsightsDocumento) {
    alert('Analizza prima un documento.')
    return
  }

  const intent = buildDocumentWorkflowIntent(
    actionId as DocumentActionId,
    documentInsightsDocumento,
  )

  alert(`Workflow creato: ${intent.type}`)
}
const analizzaDocumentoCantiere = async (file: File, sopralluogoId: string) => {
  const sessioneAnalisi = { file, sopralluogoId, cantiereId: sopralluogoId ? '' : cantiereSelezionatoDaId?.id || '', pronta: false }
  analisiPreventivoRef.current = sessioneAnalisi
  setFileUrlAnalisi(null)
  setFilePathAnalisi(null)
  setFileTipoAnalisi(null)
  setVociAnalizzate([])
  setWarningsAnalisiExcel([])
  setImportoRilevatoDocumento('')
  setFileAnalisiDocumento(null)
  setNomeFileAnalisiDocumento('')
  setTestoEstrattoDocumento('')
  setDocumentInsightsDocumento(undefined)
  const fogli = await scegliFogli(file)
  if (!fogli) throw new Error('Selezione annullata. Nessun file caricato.')
  const excel = fogli.length ? await parseExcelDocument(file, fogli) : null
  if (excel) {
    const copie = fogliRipetuti(excel.rows)
    if (copie.length && !confirm(copie.join('\n') + '\nConteggiare tutti i fogli selezionati?')) {
      throw new Error('Selezione annullata. Nessun file caricato.')
    }
  }
  if (analisiPreventivoRef.current !== sessioneAnalisi) return
  setFileAnalisiDocumento(file)
  setNomeFileAnalisiDocumento(file.name)
const estensione = file.name.split('.').pop()?.toLowerCase() || 'file'

const nomePulito = file.name
  .replace(/\.[^/.]+$/, '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-zA-Z0-9_-]/g, '_')
  .replace(/_+/g, '_')
  .replace(/^_+|_+$/g, '')

const cantierePulito = (cantiereScheda || 'senza_cantiere')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-zA-Z0-9_-]/g, '_')
  .replace(/_+/g, '_')
  .replace(/^_+|_+$/g, '')
  .toUpperCase()

const fileName = `cantieri/${cantierePulito}/documenti/${Date.now()}_${nomePulito}.${estensione}`

const { error: uploadError } = await supabase.storage
  .from('preventivi')
  .upload(fileName, file)

if (uploadError) {
  alert('Errore upload file: ' + uploadError.message)
  return
}

const { data: urlData } = supabase.storage
  .from('preventivi')
  .getPublicUrl(fileName)

if (analisiPreventivoRef.current !== sessioneAnalisi) return
setFileUrlAnalisi(urlData.publicUrl)
setFilePathAnalisi(fileName)

if (estensione === 'pdf') setFileTipoAnalisi('pdf')
else if (estensione === 'xlsx' || estensione === 'xls') setFileTipoAnalisi('excel')
else if (['jpg', 'jpeg', 'png', 'webp'].includes(estensione)) setFileTipoAnalisi('img')
else setFileTipoAnalisi('altro')

const tipo = file.name.toLowerCase().includes('.pdf')
  ? 'pdf'
  : file.name.toLowerCase().includes('.xls')
  ? 'excel'
  : 'img'

// salva tipo
setFileTipoAnalisi(tipo)



  const nome = file.name.toLowerCase()

  try {
    setAnalisiInCorso(true)

    let testo = ''
const pagineOcr: number[] = []
let vociExcelStrutturate: VoceAnalizzata[] | null = null
   if (nome.endsWith('.pdf')) {
  testo = await leggiPdfTesto(file, {
    pagineOcr,
    attiva: () => analisiPreventivoRef.current === sessioneAnalisi,
    avanzamento: (pagina, totale) => {
      if (analisiPreventivoRef.current === sessioneAnalisi) setProgressoAnalisiDocumento({
        stato: 'in_corso', testo: 'Lettura della scansione sul dispositivo · pagina ' + pagina + ' di ' + totale,
        completati: pagina - 1, totale,
      })
    },
  })
  if (!testo.trim()) {
    throw new Error('PDF senza testo leggibile. Usa il computo Excel o un PDF con testo selezionabile.')
  }
}

 else if (
      nome.endsWith('.jpg') ||
      nome.endsWith('.jpeg') ||
      nome.endsWith('.png') ||
      nome.endsWith('.webp')
    ) {
      testo = await leggiTestoDaImmagine(file)
   } else if (excel) {
  const parsedDocument = excel
  setWarningsAnalisiExcel(parsedDocument.warnings)

  // Un valore trovato nel listino non è un prezzo scritto nel computo.
  // La ricerca usa le quantità e le unità già verificate, alla generazione.
  vociExcelStrutturate = parsedDocument.rows.filter(row => row.rowType === 'voce')
    .map(row => creaVoceAnalizzataExcel(row))
  testo = parsedDocument.rows
    .map((row) => row.rawText)
    .join('\n')
}

else {
      alert('Formato non supportato. Usa PDF, immagine o Excel.')
      return
    }

const pdfComputo = nome.endsWith('.pdf')
const testoPulito = pdfComputo || vociExcelStrutturate ? testo : testo.replace(/\|+/g, '|').replace(/\n\s*\n/g, '\n')
if (analisiPreventivoRef.current !== sessioneAnalisi) return
setTestoEstrattoDocumento(testoPulito || 'Nessun testo estratto')
const lette = vociExcelStrutturate ?? parsePreventivoItems(testoPulito, parseImporto, pdfComputo, pagineOcr)
// Una lavorazione può attraversare più pagine. Verificare anche la parte testuale dei PDF misti.
const vociDocumento = pagineOcr.length ? lette.map(segnalaScansione) : lette
if (pagineOcr.length) {
  setWarningsAnalisiExcel(['Pagine lette da scansione: ' + pagineOcr.join(', ') +
    '. Confronta il numero delle voci con il PDF. Puoi correggere codice, testo, quantità, unità e prezzo prima di confermare.'])
}
if (pdfComputo && !vociDocumento.length) {
  setWarningsAnalisiExcel(['Nessuna lavorazione riconosciuta. Verifica la tabella o carica il computo Excel.'])
}
const sommaVociDocumento = vociDocumento.length ? vociDocumento.reduce((sum, voce) =>
  sum + (voce.totale ?? Number(voce.quantita || 0) * Number(voce.prezzo || 0)), 0) : undefined
const documentProfile = buildDocumentProfileFromText(testoPulito, sommaVociDocumento)
if (testoPulito.trim()) {
  const documentInsights = buildDocumentInsights(documentProfile)

  setDocumentInsightsDocumento(documentInsights)
}

    if (vociExcelStrutturate) {
  setVociAnalizzate(vociExcelStrutturate)

  const totaleExcel = vociExcelStrutturate.reduce(
    (totale, voce) => totale + totaleVoceAnalizzata(voce),
    0,
  )

  if (totaleExcel > 0) {
    setImportoRilevatoDocumento(
      totaleExcel.toLocaleString('it-IT', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
    )
  }
} else {
  setVociAnalizzate(vociDocumento)

  const totaleDocumento =
    (pagineOcr.length ? undefined : documentProfile.total?.value) ??
    (
      typeof sommaVociDocumento === 'number' &&
      Number.isFinite(sommaVociDocumento) &&
      sommaVociDocumento > 0
        ? sommaVociDocumento
        : undefined
    )

  setImportoRilevatoDocumento(
    totaleDocumento?.toLocaleString('it-IT', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }) || '',
  )
}
    if (sessioneAnalisi && analisiPreventivoRef.current === sessioneAnalisi) sessioneAnalisi.pronta = true

  } catch (error) {
    if (analisiPreventivoRef.current !== sessioneAnalisi) return
    setWarningsAnalisiExcel([error instanceof Error && /^(?:PDF senza testo|OCR|Scansione|Impossibile leggere la scansione|Nessun testo leggibile)/.test(error.message)
      ? error.message : 'Lettura non riuscita. Controlla il formato del documento e riprova.'])
  } finally {
    setAnalisiInCorso(false)
  }
}
const provaImportoDaPdf = async (file: File) => {
  const testo = await leggiPdfTesto(file)
  const righe = testo
    .split(/\n|\r| {2,}/)
    .map((r) => r.trim())
    .filter(Boolean)

  let importoTrovato: number | null = null

  const priorita = [
    'totale preventivo',
    'totale documento',
    'totale complessivo',
    'totale da pagare',
    'importo totale',
    'totale',
  ]

  for (const chiave of priorita) {
    const riga = righe.find((r) => r.toLowerCase().includes(chiave))
    if (riga) {
      const numero = estraiNumeroEuro(riga)
      if (numero && numero > 0) {
        importoTrovato = numero
        break
      }
    }
  }

  if (importoTrovato === null) {
    const matches = testo.match(/\d{1,3}(?:\.\d{3})*(?:,\d{2})/g) || []
    let importoMaggiore = 0

    matches.forEach((m) => {
      const valore = parseFloat(m.replace(/\./g, '').replace(',', '.'))
      if (!isNaN(valore) && valore > importoMaggiore) {
        importoMaggiore = valore
      }
    })

    if (importoMaggiore > 0) {
      importoTrovato = importoMaggiore
    }
  }

  if (importoTrovato !== null) {
    setImportoPreventivo(importoTrovato.toFixed(2))
  }
}

const provaImportoDaImmagine = async (file: File) => {
  const testo = await leggiTestoDaImmagine(file)
  const righe = testo
    .split(/\n|\r/)
    .map((r) => r.trim())
    .filter(Boolean)

  let importoTrovato: number | null = null

  const priorita = [
    'totale preventivo',
    'totale documento',
    'totale complessivo',
    'totale da pagare',
    'importo totale',
    'totale',
  ]

  for (const chiave of priorita) {
    const riga = righe.find((r) => r.toLowerCase().includes(chiave))
    if (riga) {
      const numero = estraiNumeroEuro(riga)
      if (numero && numero > 0) {
        importoTrovato = numero
        break
      }
    }
  }

  if (importoTrovato === null) {
    const matches = testo.match(/\d{1,3}(?:\.\d{3})*(?:,\d{2})/g) || []
    let importoMaggiore = 0

    matches.forEach((m) => {
      const valore = parseFloat(m.replace(/\./g, '').replace(',', '.'))
      if (!isNaN(valore) && valore > importoMaggiore) {
        importoMaggiore = valore
      }
    })

    if (importoMaggiore > 0) {
      importoTrovato = importoMaggiore
    }
  }

  if (importoTrovato !== null) {
    setImportoPreventivo(importoTrovato.toFixed(2))
  }
}
const provaMaterialeDaImmagine = async (file: File) => {
  const testo = await leggiTestoDaImmagine(file)

  const righe = testo
    .split(/\n|\r/)
    .map((r) => r.trim())
    .filter(Boolean)

  const escluse = [
    'totale',
    'iva',
    'imponibile',
    'documento',
    'fattura',
    'data',
    'pagamento',
    'banca',
    'iban',
    'cliente',
    'fornitore',
  ]

  for (const riga of righe) {
    const rigaBassa = riga.toLowerCase()
    const daEscludere = escluse.some((parola) => rigaBassa.includes(parola))
    const matchNumero = riga.match(/\d+(?:[.,]\d+)?/)

    if (riga.length > 5 && matchNumero && !daEscludere) {
      setDescrizioneMateriale(riga.slice(0, 80))

      const numero = estraiNumeroEuro(riga)
      if (numero !== null) {
        setPrezzoMaterialeEconomia(numero.toFixed(2))
      }

      const qtaMatch = riga.match(/\b\d+(?:[.,]\d+)?\b/)
      if (qtaMatch) {
        setQuantitaMaterialeEconomia(qtaMatch[0].replace(',', '.'))
      }

      break
    }
  }
}
const provaMaterialeDaPdf = async (file: File) => {
  const testo = await leggiPdfTesto(file)

  const righe = testo
    .split(/[\n\r]+| {2,}/)
    .map((r) => r.trim())
    .filter(Boolean)

  const escluse = [
    'totale',
    'iva',
    'imponibile',
    'documento',
    'fattura',
    'data',
    'pagamento',
    'banca',
    'iban',
    'cliente',
    'fornitore',
  ]

  for (const riga of righe) {
    const rigaBassa = riga.toLowerCase()
    const daEscludere = escluse.some((parola) => rigaBassa.includes(parola))
    const matchNumero = riga.match(/\d+(?:[.,]\d+)?/)

    if (riga.length > 5 && matchNumero && !daEscludere) {
      setDescrizioneMateriale(riga.slice(0, 80))

      const numero = estraiNumeroEuro(riga)
      if (numero !== null) {
        setPrezzoMaterialeEconomia(numero.toFixed(2))
      }

      const qtaMatch = riga.match(/\b\d+(?:[.,]\d+)?\b/)
      if (qtaMatch) {
        setQuantitaMaterialeEconomia(qtaMatch[0].replace(',', '.'))
      }

      break
    }
  }
}

const estraiNumeroEuro = (testo: string): number | null => {
  if (!testo) return null

  // cerca numeri tipo: 1.234,56 oppure 1234,56 oppure 1234
  const matches = testo.match(/\d{1,3}(?:\.\d{3})*(?:,\d{2})|\d+(?:,\d{2})?/g)

  if (!matches || matches.length === 0) return null

  let valoreMaggiore = 0

  matches.forEach((m) => {
    const numero = parseFloat(m.replace(/\./g, '').replace(',', '.'))
    if (!isNaN(numero) && numero > valoreMaggiore) {
      valoreMaggiore = numero
    }
  })

  return valoreMaggiore > 0 ? valoreMaggiore : null
}
const leggiExcelAttrezzo = async (file: File) => {
  const arrayBuffer = await file.arrayBuffer()
  const workbook = XLSX.read(arrayBuffer, { type: 'array' })
  const firstSheetName = workbook.SheetNames[0]
  const worksheet = workbook.Sheets[firstSheetName]
  const rows: any[] = XLSX.utils.sheet_to_json(worksheet, { header: 1 })

  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 2) continue

    const descrizione = row[0] ? String(row[0]) : ''
    const quantita = row[1] ? String(row[1]) : ''
    const prezzo = row[2] ? String(row[2]) : ''

    if (descrizione && !descrizioneAttrezzo) {
      setDescrizioneAttrezzo(descrizione)
      setQuantitaAttrezzo(quantita)
      setPrezzoAttrezzo(prezzo)
      break
    }
  }
} 

const provaAttrezzoDaPdf = async (file: File) => {
  const testo = await leggiPdfTesto(file)

  const righe = testo
    .split(/[\n\r]+| {2,}/)
    .map((r) => r.trim())
    .filter(Boolean)

  const escluse = [
    'totale',
    'iva',
    'imponibile',
    'documento',
    'fattura',
    'data',
    'pagamento',
    'banca',
    'iban',
    'cliente',
    'fornitore',
  ]

  for (const riga of righe) {
    const rigaBassa = riga.toLowerCase()
    const daEscludere = escluse.some((parola) => rigaBassa.includes(parola))
    const matchNumero = riga.match(/\d+(?:[.,]\d+)?/)

    if (
      riga.length > 5 &&
      matchNumero &&
      !daEscludere
    ) {
      setDescrizioneAttrezzo(riga.slice(0, 80))
      break
    }
  }
}
const provaAttrezzoDaImmagine = async (file: File) => {
  const testo = await leggiTestoDaImmagine(file)

  const righe = testo
    .split(/\n|\r/)
    .map((r) => r.trim())
    .filter(Boolean)

  const escluse = [
    'totale',
    'iva',
    'imponibile',
    'documento',
    'fattura',
    'data',
    'pagamento',
    'banca',
    'iban',
    'cliente',
    'fornitore',
  ]

  for (const riga of righe) {
    const rigaBassa = riga.toLowerCase()
    const daEscludere = escluse.some((parola) => rigaBassa.includes(parola))
    const matchNumero = riga.match(/\d+(?:[.,]\d+)?/)

    if (
      riga.length > 5 &&
      matchNumero &&
      !daEscludere
    ) {
      setDescrizioneAttrezzo(riga.slice(0, 80))
      break
    }
  }
}


const FOTO_CANTIERE_BUCKET = 'preventivi'

const creaBlobFotoCantiere = (dataUrl: string) => {
  const separatore = dataUrl.indexOf(',')
  const intestazione = dataUrl.slice(0, separatore)

  if (separatore < 0 || !intestazione.startsWith('data:image/')) {
    throw new Error('Il file selezionato non contiene una foto valida')
  }

  const mimeType = intestazione.match(/^data:([^;]+)/)?.[1] || 'image/jpeg'
  const contenuto = dataUrl.slice(separatore + 1)
  const binario = intestazione.includes(';base64')
    ? atob(contenuto)
    : decodeURIComponent(contenuto)
  const bytes = new Uint8Array(binario.length)

  for (let indice = 0; indice < binario.length; indice += 1) {
    bytes[indice] = binario.charCodeAt(indice)
  }

  return new Blob([bytes], { type: mimeType })
}

const salvaFotoCantiere = async () => {
  let salvate: number
  let incompleto = false
  try {
    const contesto = contestoUploadFotoCantiere(cantiereSelezionatoDaId)
    salvate = await salvaFotoGalleria(supabase, {
      ...contesto, nota: notaFotoCantiere, categoria: categoriaFotoDaSalvare || categoriaFoto || 'durante',
      geolocalizzazione: geolocalizzazioneFoto, data_foto: new Date().toISOString().slice(0, 10),
    }, fotoDaCaricare.map(creaBlobFotoCantiere), nomeUnivocoFoto, () => { incompleto = true })
  } catch (errore) {
    alert(errore instanceof DOMException && errore.name === 'NotFoundError'
      ? 'File o cartella non trovati. Ricollega l’archivio in Impostazioni → Backup foto. Le foto restano in attesa.'
      : errore instanceof Error ? errore.message : 'Errore nel salvataggio privato delle foto.')
    return false
  }
  if (salvate) window.dispatchEvent(new Event('artecna-foto-salvate'))
  setFotoDaCaricare([])
  setNotaFotoCantiere('')
  setGeolocalizzazioneFoto('')
  setCategoriaFoto(categoriaFotoDaSalvare || 'durante')
  setPopupCategoriaFotoCantiere(false)

  await caricaFotoCantiere()

  const doppioni = fotoDaCaricare.length - salvate
  const esitoFoto = doppioni ? `Foto salvate: ${salvate} · Doppioni scartati: ${doppioni}` : 'Foto cantiere salvate'
  alert(incompleto ? esitoFoto + '. Confronto incompleto con gli originali non disponibili.' : esitoFoto)
  return true
}

type SalvataggioFotoRapportinoResult =
  | { success: true; numeroFoto: number }
  | { success: false; error: string }

const salvaFotoRapportinoInStorage = async (
  cantiereFoto: string,
  rapportinoId?: string
): Promise<SalvataggioFotoRapportinoResult> => {
  try {
    const corrispondenti = cantieri.filter(c => c.nome === cantiereFoto)
    const contesto = contestoUploadFotoCantiere(corrispondenti.length === 1 ? corrispondenti[0] : null)
    const numeroFoto = await salvaPrivate(supabase, {
      ...contesto, categoria: 'rapportino', nota: notaFotoRapportino, data_foto: data || new Date().toISOString().slice(0, 10),
      geolocalizzazione: geolocalizzazioneFoto, rapportino_id: rapportinoId ?? null,
    }, fotoRapportinoTemp.map(creaBlobFotoCantiere))
    window.dispatchEvent(new Event('artecna-foto-salvate'))
    return { success: true, numeroFoto }
  } catch (errore) {
    return { success: false, error: errore instanceof Error ? errore.message : 'Foto non salvate. Verifica la galleria.' }
  }
}

  const salvaPreventivo = async () => {
    if (!cantiereScheda || !importoPreventivo.trim()) {
      alert('Seleziona cantiere e inserisci importo')
      return
    }

    const importo = parseFloat(importoPreventivo.replace(',', '.'))

    if (isNaN(importo)) {
      alert('Importo non valido')
      return
    }

    const { error } = await supabase.from('preventivi_cantiere').insert([
      {
        cantiere: cantiereScheda,
        importo_totale: importo,

        note: notePreventivo.trim(),
        nome_file: nomeFilePreventivo.trim(),
      },
    ])

    if (error) {
      alert('Errore salvataggio preventivo: ' + error.message)
      return
    }

    setImportoPreventivo('')
    setNotePreventivo('')
    setNomeFilePreventivo('')

    await caricaEconomia()
    await caricaAcconti()
    alert('Preventivo salvato')
  }

const salvaFotoRapportino = async () => {
  if (fotoRapportinoTemp.length === 0) {
    alert('Carica o scatta almeno una foto')
    return
  }

  const cantiereFoto =
    cantiereRapporto ||
    cantiereScheda ||
    ultimoRapportino?.cantiere ||
    ''

  if (!cantiereFoto) {
    alert('Seleziona un cantiere prima di salvare le foto del rapportino')
    return
  }

  const risultatoFoto = await salvaFotoRapportinoInStorage(cantiereFoto)

  if (!risultatoFoto.success) {
    alert('Errore salvataggio foto rapportino: ' + risultatoFoto.error)
    return
  }

  setNote((prev) => {
    const testoFoto =
      `\n\n📸 Foto lavoro allegate: ${risultatoFoto.numeroFoto}` +
      (notaFotoRapportino
        ? `\nNota foto: ${notaFotoRapportino}`
        : '') +
      (geolocalizzazioneFoto
        ? `\nPosizione foto: ${geolocalizzazioneFoto}`
        : '')

    if (prev.includes('📸 Foto lavoro allegate:')) {
      return prev
    }

    return prev + testoFoto
  })

  setFotoRapportinoTemp([])
  setNotaFotoRapportino('')
  setPopupFotoRapportino(false)

  await caricaFotoCantiere()

  alert('Foto rapportino salvate nella galleria cantiere')
}

  const aggiungiMaterialeEconomia = async () => {
    if (!cantiereScheda || !descrizioneMateriale.trim()) {
      alert('Seleziona il cantiere nella scheda e inserisci la descrizione del materiale')
      return
    }

    const qta = parseFloat((quantitaMaterialeEconomia || '0').replace(',', '.'))
    const prezzo = parseFloat((prezzoMaterialeEconomia || '0').replace(',', '.'))

    const quantitaPulita = isNaN(qta) ? 0 : qta
    const prezzoPulito = isNaN(prezzo) ? 0 : prezzo
    

   const totale = estraiTotaleScontrino(testoEstrattoDocumento)

if (!totale) {
  alert('Totale non trovato')
  return
}


const { error } = await supabase.from('attrezzi_cantiere').insert([
  {
    cantiere: cantiereScheda,
    descrizione: nomeFileAnalisiDocumento || 'Scontrino attrezzo',
    quantita: 1,
    prezzo_unitario: estraiTotaleScontrino(testoEstrattoDocumento) || 0,
totale: estraiTotaleScontrino(testoEstrattoDocumento) || 0,
    fornitore: 'Documento analizzato',
    data_documento: oggi,
    nome_file: nomeFileAnalisiDocumento || 'Documento analizzato',
    nota: 'Importato automaticamente da scontrino',
  },
])

if (error) {
  alert('Errore salvataggio materiale: ' + error.message)
  return
}

setDescrizioneMateriale('')
setQuantitaMaterialeEconomia('')
setPrezzoMaterialeEconomia('')
setFornitoreMateriale('')
setDataDocumentoMateriale('')
setNomeFileMateriale('')

    await caricaEconomia()
    alert('Materiale aggiunto')
  }

  const aggiungiAttrezzo = async (modalita: 'documento' | 'manuale' = 'documento') => {
    const nomeCantiere = modalita === 'manuale' ? cantiereSelezionatoDaId?.nome : cantiereScheda
    if (!nomeCantiere || !descrizioneAttrezzo.trim()) {
      alert('Seleziona il cantiere nella scheda e inserisci la descrizione dell’attrezzo')
      return
    }
const manuale = modalita === 'manuale' ? calcolaAttrezzoManuale(quantitaAttrezzo, prezzoAttrezzo) : null
if (modalita === 'manuale' && !manuale) {
  alert('Inserisci una quantità numerica maggiore di zero e un prezzo numerico maggiore o uguale a zero. Il totale deve essere finito.')
  return
}
const totale = modalita === 'manuale' ? manuale!.totale : estraiTotaleScontrino(testoEstrattoDocumento)

if (modalita === 'documento' && !totale) {
  alert('Totale non trovato')
  return
}
    const qta = parseFloat((quantitaAttrezzo || '0').replace(',', '.'))
    const prezzo = parseFloat((prezzoAttrezzo || '0').replace(',', '.'))

    const quantitaPulita = manuale ? manuale.quantita : isNaN(qta) ? 0 : qta
    const prezzoPulito = manuale ? manuale.prezzo : isNaN(prezzo) ? 0 : prezzo


    const { error } = await supabase.from('attrezzi_cantiere').insert([
      {
        cantiere: nomeCantiere,
        descrizione: descrizioneAttrezzo.trim(),
        quantita: quantitaPulita,
        prezzo_unitario: prezzoPulito,
        totale,
        fornitore: fornitoreAttrezzo.trim(),
        data_documento: dataDocumentoAttrezzo || null,
        nome_file: nomeFileAttrezzo.trim(),
        nota: notaAttrezzo.trim(),
      },
    ])

    if (error) {
      alert('Errore salvataggio attrezzo: ' + error.message)
      return
    }

    setDescrizioneAttrezzo('')
    setQuantitaAttrezzo('')
    setPrezzoAttrezzo('')
    setFornitoreAttrezzo('')
    setDataDocumentoAttrezzo('')
    setNomeFileAttrezzo('')
    setNotaAttrezzo('')

    await caricaEconomia()
    alert('Attrezzo aggiunto')
  }

  const calcolaCostoTimbratura = (timbratura: Timbratura) => {
    const ore = calcolaOreNetteTimbratura(
      timbratura.ora_entrata,
      timbratura.ora_uscita,
      timbratura.pausa_minuti
    )

    const operaio = operaiAnagrafica.find((o) => o.nome === timbratura.operaio_nome)
    const costoOrario = Number(operaio?.costo_orario || 0)

    return ore * costoOrario
  }

  const preparaModificaPreventivo = (p: PreventivoCantiere) => {
    setPreventivoInModifica(p.id || null)
    setImportoPreventivoModifica(
      p.importo_totale !== undefined && p.importo_totale !== null
        ? String(p.importo_totale)
        : ''
    )
    setNotePreventivoModifica(p.note || '')
    setNomeFilePreventivoModifica(p.nome_file || '')
  }

  const annullaModificaPreventivo = () => {
    setPreventivoInModifica(null)
    setImportoPreventivoModifica('')
    setNotePreventivoModifica('')
    setNomeFilePreventivoModifica('')
  }

  const salvaModificaPreventivo = async () => {
    if (!preventivoInModifica) return

    const importo = parseFloat(importoPreventivoModifica.replace(',', '.'))
    if (isNaN(importo)) {
      alert('Importo preventivo non valido')
      return
    }

    const { error } = await supabase
      .from('preventivi_cantiere')
      .update({
        importo_totale: importo,
        note: notePreventivoModifica.trim(),
        nome_file: nomeFilePreventivoModifica.trim(),
      })
      .eq('id', preventivoInModifica)

    if (error) {
      alert('Errore modifica preventivo: ' + error.message)
      return
    }

    annullaModificaPreventivo()
    await caricaEconomia()
    alert('Preventivo modificato')
  }

  const preparaModificaMateriale = (m: MaterialeCantiere) => {
    setMaterialeInModifica(m.id || null)
    setDescrizioneMaterialeModifica(m.descrizione || '')
    setQuantitaMaterialeModifica(
      m.quantita !== undefined && m.quantita !== null ? String(m.quantita) : ''
    )
    setPrezzoMaterialeModifica(
      m.prezzo_unitario !== undefined && m.prezzo_unitario !== null
        ? String(m.prezzo_unitario)
        : ''
    )
    setFornitoreMaterialeModifica(m.fornitore || '')
    setDataDocumentoMaterialeModifica(m.data_documento || '')
    setNomeFileMaterialeModifica(m.nome_file || '')
  }

  const annullaModificaMateriale = () => {
    setMaterialeInModifica(null)
    setDescrizioneMaterialeModifica('')
    setQuantitaMaterialeModifica('')
    setPrezzoMaterialeModifica('')
    setFornitoreMaterialeModifica('')
    setDataDocumentoMaterialeModifica('')
    setNomeFileMaterialeModifica('')
  }

  const salvaModificaMateriale = async () => {
    if (!materialeInModifica) return

    const qta = parseFloat((quantitaMaterialeModifica || '0').replace(',', '.'))
    const prezzo = parseFloat((prezzoMaterialeModifica || '0').replace(',', '.'))

    const quantitaPulita = isNaN(qta) ? 0 : qta
    const prezzoPulito = isNaN(prezzo) ? 0 : prezzo
    const totale = quantitaPulita * prezzoPulito

    const { error } = await supabase
      .from('materiali_cantiere')
      .update({
        descrizione: descrizioneMaterialeModifica.trim(),
        quantita: quantitaPulita,
        prezzo_unitario: prezzoPulito,
        totale,
        fornitore: fornitoreMaterialeModifica.trim(),
        data_documento: dataDocumentoMaterialeModifica || null,
        nome_file: nomeFileMaterialeModifica.trim(),
      })
      .is('fattura_riga_id', null)
      .eq('id', materialeInModifica)

    if (error) {
      alert('Errore modifica materiale: ' + error.message)
      return
    }

    annullaModificaMateriale()
    await caricaEconomia()
    alert('Materiale modificato')
  }

  const preparaModificaAttrezzo = (a: AttrezzoCantiere) => {
    setAttrezzoInModifica(a.id || null)
    setDescrizioneAttrezzoModifica(a.descrizione || '')
    setQuantitaAttrezzoModifica(
      a.quantita !== undefined && a.quantita !== null ? String(a.quantita) : ''
    )
    setPrezzoAttrezzoModifica(
      a.prezzo_unitario !== undefined && a.prezzo_unitario !== null
        ? String(a.prezzo_unitario)
        : ''
    )
    setFornitoreAttrezzoModifica(a.fornitore || '')
    setDataDocumentoAttrezzoModifica(a.data_documento || '')
    setNomeFileAttrezzoModifica(a.nome_file || '')
    setNotaAttrezzoModifica(a.nota || '')
  }

  const annullaModificaAttrezzo = () => {
    setAttrezzoInModifica(null)
    setDescrizioneAttrezzoModifica('')
    setQuantitaAttrezzoModifica('')
    setPrezzoAttrezzoModifica('')
    setFornitoreAttrezzoModifica('')
    setDataDocumentoAttrezzoModifica('')
    setNomeFileAttrezzoModifica('')
    setNotaAttrezzoModifica('')
  }

  const salvaModificaAttrezzo = async () => {
    if (!attrezzoInModifica) return

    const qta = parseFloat((quantitaAttrezzoModifica || '0').replace(',', '.'))
    const prezzo = parseFloat((prezzoAttrezzoModifica || '0').replace(',', '.'))

    const quantitaPulita = isNaN(qta) ? 0 : qta
    const prezzoPulito = isNaN(prezzo) ? 0 : prezzo
    const totale = quantitaPulita * prezzoPulito

    const { error } = await supabase
      .from('attrezzi_cantiere')
      .update({
        descrizione: descrizioneAttrezzoModifica.trim(),
        quantita: quantitaPulita,
        prezzo_unitario: prezzoPulito,
        totale,
        fornitore: fornitoreAttrezzoModifica.trim(),
        data_documento: dataDocumentoAttrezzoModifica || null,
        nome_file: nomeFileAttrezzoModifica.trim(),
        nota: notaAttrezzoModifica.trim(),
      })
      .eq('id', attrezzoInModifica)

    if (error) {
      alert('Errore modifica attrezzo: ' + error.message)
      return
    }

    annullaModificaAttrezzo()
    await caricaEconomia()
    alert('Attrezzo modificato')
  }

  const generaPDF = () => {
    const r = ultimoRapportino || {
      cantiere: cantiereRapporto,
      data,
      ore,
      note,
      operai,
      numero_presenti: numeroPresenti,
      ore_per_operaio: orePerOperaio,
      materiali,
      quantita_materiali: quantitaMateriali,
      costo_materiali: costoMateriali,
    }

    if (!r.cantiere) {
      alert('Non ci sono dati da esportare')
      return
    }

    const doc = new jsPDF()
    let y = 20

    if (!testataPdf(doc, modelloDocumenti, '')) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(20)
      doc.text('ARTECNA', 20, y)

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(10)
      doc.text('Gestione cantieri e rapportini di lavoro', 20, y + 6)
    }

    doc.setLineWidth(0.6)
    doc.line(20, y + 10, 190, y + 10)

    y += 20

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(16)
    doc.text('RAPPORTINO GIORNALIERO DI CANTIERE', 20, y)

    y += 12

    doc.setFont('helvetica', 'bold')
    doc.text('Cantiere:', 20, y)
    doc.setFont('helvetica', 'normal')
    doc.text(String(r.cantiere || '-'), 45, y)

    doc.setFont('helvetica', 'bold')
    doc.text('Data:', 140, y)
    doc.setFont('helvetica', 'normal')
    doc.text(String(r.data || '-'), 155, y)

    y += 10

    doc.setFont('helvetica', 'bold')
    doc.text('Ore totali:', 20, y)
    doc.setFont('helvetica', 'normal')
    doc.text(String(r.ore || '-'), 45, y)

    y += 15

    doc.setFont('helvetica', 'bold')
    doc.text('OPERAI PRESENTI', 20, y)
    doc.line(20, y + 2, 80, y + 2)

    y += 10

    doc.setFont('helvetica', 'bold')
    doc.text('Nomi:', 20, y)
    doc.setFont('helvetica', 'normal')
    const operaiLines = doc.splitTextToSize(String(r.operai || '-'), 145)
    doc.text(operaiLines, 45, y)

    y += operaiLines.length * 6 + 4

    doc.setFont('helvetica', 'bold')
    doc.text('Numero presenti:', 20, y)
    doc.setFont('helvetica', 'normal')
    doc.text(String(r.numero_presenti || '-'), 55, y)

    doc.setFont('helvetica', 'bold')
    doc.text('Ore per operaio:', 100, y)
    doc.setFont('helvetica', 'normal')
    doc.text(String(r.ore_per_operaio || '-'), 140, y)

    y += 15

    doc.setFont('helvetica', 'bold')
    doc.text('MATERIALI USATI', 20, y)
    doc.line(20, y + 2, 85, y + 2)

    y += 10

    doc.setFont('helvetica', 'bold')
    doc.text('Materiali:', 20, y)
    doc.setFont('helvetica', 'normal')
    const materialiLines = doc.splitTextToSize(String(r.materiali || '-'), 140)
    doc.text(materialiLines, 50, y)

    y += materialiLines.length * 6 + 4

    doc.setFont('helvetica', 'bold')
    doc.text('Quantità:', 20, y)
    doc.setFont('helvetica', 'normal')
    doc.text(String(r.quantita_materiali || '-'), 40, y)

    doc.setFont('helvetica', 'bold')
    doc.text('Costo materiali:', 100, y)
    doc.setFont('helvetica', 'normal')
    doc.text(String(r.costo_materiali || '-'), 138, y)

    y += 15

    doc.setFont('helvetica', 'bold')
    doc.text('NOTE LAVORAZIONI', 20, y)
    doc.line(20, y + 2, 95, y + 2)

    y += 10

    doc.setFont('helvetica', 'normal')
    const noteLines = doc.splitTextToSize(String(r.note || '-'), 170)
    doc.text(noteLines, 20, y)

    y += noteLines.length * 6 + 20

    if (y < 240) {
      doc.setFont('helvetica', 'normal')
      doc.line(20, y, 80, y)
      doc.line(120, y, 180, y)
      doc.text('Firma impresa', 20, y + 7)
      doc.text('Firma cliente', 120, y + 7)
    }

    doc.save(`rapportino-${String(r.cantiere || 'artecna')}.pdf`)
  }

  const rapportiniFiltrati = filtroCantiere
    ? rapportini.filter((r) => r.cantiere === filtroCantiere)
    : rapportini

  const fotoFiltrate = filtroCantiere
    ? fotoCantiere.filter((f) => f.cantiere === filtroCantiere)
    : fotoCantiere

  const rapportiniScheda = cantiereScheda
    ? rapportini.filter((r) => r.cantiere === cantiereScheda)
    : []

  const fotoScheda = cantiereSelezionatoDaId
    ? fotoCantiere.filter((f) => fotoNelCantiere(f, cantiereSelezionatoDaId, cantieri))
    : []

  const timbratureOggi = timbrature.filter((t) => t.data === oggi)

  const operaiFiltrati = operaiAnagrafica.filter((o) => {
    const testo =
      `${o.nome || ''} ${o.telefono || ''} ${o.qualifica || ''} ${o.nota || ''} ${o.stato || ''}`.toLowerCase()
    return testo.includes(ricercaOperaio.toLowerCase())
  })

  const operaiAttivi = operaiAnagrafica.filter((o) => o.stato !== 'sospeso')

const cantieriAttivi = cantieri.filter((c) => !c.lavori_conclusi)

const totaleCantieri = cantieriAttivi.length
  const totaleRapportini = rapportini.length
  const totaleFoto = fotoCantiere.length
  const totaleOperai = operaiAnagrafica.length

  const rapportiniOggi = rapportini.filter((r) => r.data === oggi)
  const totaleRapportiniOggi = rapportiniOggi.length

  const oreTotaliOggi = rapportiniOggi.reduce((tot, r) => {
    const valore = parseFloat(String(r.ore).replace(',', '.'))
    return tot + (isNaN(valore) ? 0 : valore)
  }, 0)

  const costoTotaleTimbratureOggi = timbratureOggi.reduce((tot, t) => {
    return tot + calcolaCostoTimbratura(t)
  }, 0)

const costoPerCantiereOggi = () => {
  const risultato: { [key: string]: number } = {}

  timbratureOggi.forEach((t) => {
    const costo = calcolaCostoTimbratura(t)

    if (!risultato[t.cantiere]) {
      risultato[t.cantiere] = 0
    }


    risultato[t.cantiere] += costo
  })

  return risultato
}

const totaleAccontiCantiere = accontiCantiere
 .filter((a) => {
  if (a.cantiere !== cantiereScheda) return false

  if (
    economiaDataDa &&
    String(a.data_incasso || '') < economiaDataDa
  ) {
    return false
  }

  if (
    economiaDataA &&
    String(a.data_incasso || '') > economiaDataA
  ) {
    return false
  }

  return true
})
  .reduce((tot, a) => tot + Number(a.importo || 0), 0)


  const costoGiornalieroCantiereSelezionato = timbrature
    .filter((t) => t.cantiere === cantiereScheda && t.data === oggi)
    .reduce((tot, t) => tot + calcolaCostoTimbratura(t), 0)

const costoTotaleRapportino = operaiRapportino.reduce(
  (tot, o) => tot + o.ore * o.costo,
  0
)

const totaleFinaleRapportino =
  costoTotaleRapportino + Number(costoExtraRapportino || 0)

  const costoGiornalieroRapportino = timbrature
    .filter((t) => t.cantiere === cantiereRapporto && t.data === oggi)
    .reduce((tot, t) => tot + calcolaCostoTimbratura(t), 0)

  const ultimiCantieri = cantieri.slice(0, 5)
  const ultimiRapportini = rapportini.slice(0, 5)
  const ultimeFoto = fotoCantiere.slice(0, 4)

 const cantiereSelezionato = cantieri.find(
  (c) => c.nome === cantiereScheda
)

const totalePreventiviCaricati = preventivi
  .filter((p) => p.cantiere === cantiereScheda && p.natura !== 'integrativo')
  .reduce((tot, p) => {
    const valoreDaUsare =
      (p as any).importo_corretto &&
      String((p as any).importo_corretto).trim() !== ''
        ? (p as any).importo_corretto
        : p.importo_totale

    return tot + parseImporto(valoreDaUsare)
  }, 0)
const documentoAccordato = preventivi.find(p => p.id === cantiereSelezionatoDaId?.preventivo_contrattuale_id && p.accordo_contrattuale)
const baseAccordataScheda = documentoAccordato ? baseContrattuale(cantiereSelezionatoDaId, documentoAccordato) : null
const preventivoCantiere = documentoAccordato ? baseAccordataScheda?.importo ?? Number.NaN :
  totalePreventiviCaricati > 0
    ? totalePreventiviCaricati
    : Number(cantiereSelezionato?.preventivo || 0)

const contrattiBase = useMemo(() => {
  const perId = new Map(preventivi.map(p => [p.id, p]))
  return new Map(cantieri.flatMap(c => {
    const base = baseContrattuale(c, perId.get(c.preventivo_contrattuale_id ?? undefined))
    return c.id && base && c.destinazione_amministrativa !== 'archivio_acquisti_personali'
      ? [[c.id, base] as const] : []
  }))
}, [cantieri, preventivi])
const sessioneContratti = utente?.id
const lettoreContratti = useMemo(() => sessioneContratti ? creaLettoreContratti(supabase) : null, [sessioneContratti])
const statiContratti = useSyncExternalStore(
  lettoreContratti?.iscriviti ?? nessunaIscrizioneContratti,
  lettoreContratti?.snapshot ?? nessunoStatoContratti,
  nessunoStatoContratti,
)
useEffect(() => {
  lettoreContratti?.sincronizza([...contrattiBase].map(([cantiereId, base]) => ({ cantiereId, preventivoId: base.preventivoId })))
}, [lettoreContratti, contrattiBase])
useEffect(() => () => { lettoreContratti?.sincronizza([]) }, [lettoreContratti])
const contrattoBaseEconomia = contrattiBase.get(cantiereSelezionatoDaId?.id ?? '') ?? null
const letturaContrattoEconomia = contrattoBaseEconomia && cantiereSelezionatoDaId?.id
  ? statiContratti.get(chiaveContratto({ cantiereId: cantiereSelezionatoDaId.id, preventivoId: contrattoBaseEconomia.preventivoId }))
  : undefined
const calcolaContratto = (id?: string) => {
  const base = contrattiBase.get(id ?? '') ?? null
  return contrattoAggiornato(base, base && id ? statiContratti.get(chiaveContratto({ cantiereId: id, preventivoId: base.preventivoId })) : undefined)
}
const contrattoEconomia = calcolaContratto(cantiereSelezionatoDaId?.id)
const invalidaContrattoEconomia = () => {
  if (cantiereSelezionatoDaId?.id) lettoreContratti?.invalida(cantiereSelezionatoDaId.id)
}
const occorrenzeNomi = useMemo(() => {
  const conteggi = new Map<string, number>()
  for (const c of cantieri) conteggi.set(c.nome, (conteggi.get(c.nome) ?? 0) + 1)
  return conteggi
}, [cantieri])
const esitoCosto = (riga: { cantiere: string; cantiere_id?: string | null }, c: Cantiere) =>
  attribuzioneCosto(riga, c, occorrenzeNomi.get(c.nome) === 1)
const inclusoCostoEconomia = (riga: { cantiere: string; cantiere_id?: string | null }) =>
  cantiereSelezionatoDaId ? esitoCosto(riga, cantiereSelezionatoDaId) === 'inclusa' : riga.cantiere === cantiereScheda
const costiEconomiaAttribuibili = costiRegistratiDisponibili && (!cantiereSelezionatoDaId ||
  ![...materialiCantiere, ...attrezziCantiere, ...rapportini, ...timbrature].some(r => esitoCosto(r, cantiereSelezionatoDaId) === 'ambigua'))

const residuoDaIncassare =
  Number(preventivoCantiere || 0) - totaleAccontiCantiere
  const totaleMaterialiEconomia = materialiCantiere
  .filter((m) => {
    if (!inclusoCostoEconomia(m)) return false

    if (
      economiaDataDa &&
      String(m.data_documento || '') < economiaDataDa
    ) {
      return false
    }

    if (
      economiaDataA &&
      String(m.data_documento || '') > economiaDataA
    ) {
      return false
    }

    return true
  })
  .reduce((tot, m) => tot + Number(m.totale || 0), 0)


  const totaleAttrezziEconomia = attrezziCantiere
    .filter(inclusoCostoEconomia)
    .reduce((tot, a) => tot + Number(a.totale || 0), 0)
const totaleVociAnalizzate = vociAnalizzate.reduce((tot, voce) => {
  if (voce.quantita !== undefined && voce.prezzo !== undefined) {
    return tot + voce.quantita * voce.prezzo
  }
  return tot
}, 0)

const calcolaTotaleManodoperaCantiere = (nomeCantiere: string, selezionato = false) => {
 const timbratureContabili = timbrature
  .filter((t) => {
    if (!(selezionato ? inclusoCostoEconomia(t) : t.cantiere === nomeCantiere)) return false

    if (economiaDataDa && String(t.data || '') < economiaDataDa) {
      return false
    }

    if (economiaDataA && String(t.data || '') > economiaDataA) {
      return false
    }

    return true
  })

const rapportiniContabili = rapportini
  .filter((r) => {
    if (!(selezionato ? inclusoCostoEconomia(r) : r.cantiere === nomeCantiere)) return false

    if (economiaDataDa && String(r.data || '') < economiaDataDa) {
      return false
    }

    if (economiaDataA && String(r.data || '') > economiaDataA) {
      return false
    }

    return true
  })

return contabilizzaManodopera({
  rapportini: rapportiniContabili,
  timbrature: timbratureContabili,
  calcolaCostoOperativoTimbratura: calcolaCostoTimbratura,
}).costoTotaleManodoperaContabile

}

const totaleManodoperaCantiere = calcolaTotaleManodoperaCantiere(cantiereScheda, true)

const totaleCostiCantiere =
  totaleManodoperaCantiere +
  totaleMaterialiEconomia +
  totaleAttrezziEconomia +
  (includiVociAnalizzateNeiCosti ? totaleVociAnalizzate : 0)

const utileCantiere = preventivoCantiere - totaleCostiCantiere

const dashboardCantieri = cantieri.map(c => {
  let attribuibili = costiRegistratiDisponibili
  function pertinenti<T extends { cantiere: string; cantiere_id?: string | null }>(righe: T[]) {
    return righe.filter(r => {
      const esito = esitoCosto(r, c)
      if (esito === 'ambigua') attribuibili = false
      return esito === 'inclusa'
    })
  }
  const materiali = pertinenti(materialiCantiere)
  const costoMateriali = materiali.reduce((tot, m) => tot + Number(m.totale || 0), 0)
  const costoAttrezzi = pertinenti(attrezziCantiere).reduce((tot, a) => tot + Number(a.totale || 0), 0)
  const costoManodopera = contabilizzaManodopera({
    rapportini: pertinenti(rapportini),
    timbrature: pertinenti(timbrature),
    calcolaCostoOperativoTimbratura: calcolaCostoTimbratura,
  }).costoTotaleManodoperaContabile
  const costoTotale = attribuibili ? costoMateriali + costoAttrezzi + costoManodopera : null
  const contratto = calcolaContratto(c.id)
  return { ...c, id: c.id ?? '', contratto, costoTotale, costoManodopera, costoMateriali, costoAttrezzi,
    materialiBaseIds: materiali.map(m => m.id).filter((id): id is string => typeof id === 'string'),
    ...calcolaGestione(contratto.aggiornato, costoTotale) }
})
const gestioneSchedaEconomia = calcolaGestione(contrattoEconomia.aggiornato, costiEconomiaAttribuibili ? totaleCostiCantiere : null)
const accontiGestionali = cantiereSelezionatoDaId && accontiCaricati(statoAcconti)
  ? selezionaAcconti(accontiCantiere, cantiereSelezionatoDaId.nome, cantiereSelezionatoDaId.id)
    .reduce((tot, a) => tot + Number(a.importo || 0), 0) : null
const statoCantiere = dashboardCantieri.find(c => !!c.id && c.id === cantiereSelezionatoDaId?.id)

const calcolaOreTimbratura = (entrata?: string, uscita?: string) => {
  if (!entrata || !uscita) return '-'

  const [eh, em] = entrata.split(':').map(Number)
  const [uh, um] = uscita.split(':').map(Number)

  const minutiEntrata = eh * 60 + em
  const minutiUscita = uh * 60 + um
  const differenza = minutiUscita - minutiEntrata

  if (differenza <= 0) return '-'

  const ore = Math.floor(differenza / 60)
  const minuti = differenza % 60

  return minuti === 0 ? `${ore} ore` : `${ore}h ${minuti}m`
}

const minutiDaOra = (ora?: string) => {
  if (!ora) return 0

  const [h, m] = ora.split(':').map(Number)
  if (isNaN(h) || isNaN(m)) return 0

  return h * 60 + m
}

const calcolaOreNumero = (entrata?: string, uscita?: string) => {
  if (!entrata || !uscita) return 0

  const minutiEntrata = minutiDaOra(entrata)
  const minutiUscita = minutiDaOra(uscita)

  const diff = minutiUscita - minutiEntrata
  if (diff <= 0) return 0

  return diff / 60
}

const totaleOreOperaio = (operaio: string) => {
  return timbrature
    .filter((t) => t.operaio_nome === operaio)
    .reduce(
      (tot, t) =>
        tot + calcolaOreNetteTimbratura(t.ora_entrata, t.ora_uscita, t.pausa_minuti),
      0
    )
}



const riepilogoContratti = riepilogoContrattiHome(dashboardCantieri, statoCantieri === 'pronto')
const commercialiHome = riepilogoContratti.commerciali
const totaleCostiImpresa = statoCantieri !== 'pronto' || commercialiHome.some(c => c.costoTotale === null)
  ? null : commercialiHome.reduce((tot, c) => tot + (c.costoTotale ?? 0), 0)
const statoContrattiImpresa = statoCantieri === 'caricamento' || commercialiHome.some(c => c.contratto.stato === 'caricamento')
  ? 'Caricamento contratti…' : statoCantieri === 'errore' || commercialiHome.some(c => c.contratto.stato === 'errore')
    ? 'Lettura dei contratti non disponibile' : 'Totale contratti non determinabile'
const gruppiDashboard = Object.entries(gruppiHome).map(([gruppo, titolo]) => ({
  gruppo, titolo, cantieri: dashboardCantieri.filter(c => gruppoHome(c) === gruppo),
}))
const riepilogoHomeEconomia = <HomeEconomiaGeneraleCard
  client={supabase} materialiBaseIds={commercialiHome.flatMap(c => c.materialiBaseIds)} cardStyle={cardStyle}
  cantieriCommerciali={commercialiHome.map(c => c.id)}
  totalePreventiviImpresa={riepilogoContratti.complessivo} totaleCostiImpresa={totaleCostiImpresa}
  parziale={riepilogoContratti.parziale} nonDeterminabili={statoCantieri === 'pronto' ? riepilogoContratti.nonDeterminabili : null}
  daClassificare={statoCantieri === 'pronto' ? riepilogoContratti.daClassificare : null}
  statoContratti={statoContrattiImpresa} formatMoney={formatMoney} />
const classificaCantieri = commercialiHome.filter(c => gruppoHome(c) === 'in_corso')
  .sort((a, b) => (b.utile ?? -Infinity) - (a.utile ?? -Infinity))

const storicoUtileCantieri = cantieri.map((c) => {
  const preventivo = Number(c.preventivo || 0)

  const manodoperaGiorno = contabilizzaManodopera({
    rapportini: rapportini.filter(r => r.cantiere === c.nome && !!r.data && r.data <= dataStoricoUtile),
    timbrature: timbrature.filter(t => t.cantiere === c.nome && !!t.data && t.data <= dataStoricoUtile),
    calcolaCostoOperativoTimbratura: calcolaCostoTimbratura,
  }).costoTotaleManodoperaContabile

  const utileGiorno = preventivo - manodoperaGiorno

  return {
    nome: c.nome,
    preventivo,
    manodoperaGiorno,
    utileGiorno,
  }
})



  const margineCantiere =
    preventivoCantiere > 0
      ? ((utileCantiere / preventivoCantiere) * 100).toFixed(2)
      : '0.00'

 
  const buttonPrimary: CSSProperties = {
    padding: '10px 14px',
    backgroundColor: 'var(--ao-emphasis)',
    color: 'var(--ao-on-emphasis)',
    border: '1px solid var(--ao-emphasis-border)',
    borderRadius: 'var(--ao-radius-small)',
    cursor: 'pointer',
    fontWeight: 650,
  }

  const buttonSecondary: CSSProperties = {
    padding: '10px 14px',
    backgroundColor: 'var(--ao-surface)',
    color: 'var(--ao-text)',
    border: '1px solid var(--ao-border)',
    borderRadius: 'var(--ao-radius-small)',
    cursor: 'pointer',
    fontWeight: 650,
  }

  const badgeStyle = (stato?: string): CSSProperties => ({
    display: 'inline-block',
    padding: '4px 8px',
    borderRadius: 999,
    fontSize: 12,
    fontWeight: 700,
    marginLeft: 8,
    backgroundColor: stato === 'sospeso' ? 'var(--ao-negative-bg)' : 'var(--ao-positive-bg)',
    color: stato === 'sospeso' ? 'var(--ao-negative)' : 'var(--ao-positive)',
    border: stato === 'sospeso' ? '1px solid var(--ao-negative)' : '1px solid var(--ao-positive)',
  })
const togglePaginaAperta = (pagina: string) => {
  if (!pagineAperte.includes(pagina) && !richiedi(pagina)) return
  setPagineAperte((prev) =>
    prev.includes(pagina)
      ? prev.filter((p) => p !== pagina)
      : [...prev, pagina]
  )
}
const labelStyle = {
  display: 'block',
  fontSize: 13,
  color: '#cbd5e1',
  marginBottom: 4,
}

const sectionTitle = {
  marginTop: 8,
  marginBottom: 4,
  fontSize: 12,
  color: '#94a3b8',
}
const calcolaOre = (t: Timbratura) => {
  return calcolaOreNetteTimbratura(
    t.ora_entrata,
    t.ora_uscita,
    t.pausa_minuti
  )
}



const timbratureFiltrate = timbrature.filter((t) => {
  if (dataDa && t.data < dataDa) return false
  if (dataA && t.data > dataA) return false
  if (cantiereGrafico && t.cantiere !== cantiereGrafico) return false
  return true
})

const totaleCostoPeriodo = timbratureFiltrate.reduce((tot, t) => {
  return tot + calcolaCostoTimbratura(t)
}, 0)

const totaleOrePeriodo = timbratureFiltrate.reduce((tot, t) => {
  return tot + calcolaOre(t)
}, 0)

const totaleMaturatoOperai = timbrature.reduce((tot, t) => {
  return tot + calcolaCostoTimbratura(t)
}, 0)

const totalePagatoOperai = pagamentiOperai.reduce((tot, p) => {
  return tot + Number(p.importo || 0)
}, 0)

const residuoPagamentiOperai = totaleMaturatoOperai - totalePagatoOperai

const giorniAllaScadenzaPagamenti = scadenzaPagamentiOperai
  ? Math.ceil(
      (new Date(scadenzaPagamentiOperai).getTime() - new Date(oggi).getTime()) /
        (1000 * 60 * 60 * 24)
    )
  : null

const costoOperaiPerCantiere = timbrature.reduce((acc: any, t) => {
  const cantiere = t.cantiere || 'Senza cantiere'

  if (!acc[cantiere]) {
    acc[cantiere] = 0
  }

  acc[cantiere] += calcolaCostoTimbratura(t)

  return acc
}, {})


const situazioneCantieri = cantieri.map((c) => {
  const nome = c.nome

  const acconti = accontiCantiere
    .filter((a) => a.cantiere === nome)
    .reduce((tot, a) => tot + Number(a.importo || 0), 0)

  const costoOperai = timbrature
    .filter((t) => t.cantiere === nome)
    .reduce((tot, t) => tot + calcolaCostoTimbratura(t), 0)

  const costoMateriali = materialiCantiere
    .filter((m) => m.cantiere === nome)
    .reduce((tot, m) => tot + Number(m.totale || 0), 0)

  const costoAttrezzi = attrezziCantiere
    .filter((a) => a.cantiere === nome)
    .reduce((tot, a) => tot + Number(a.totale || 0), 0)

  const costiTotali =
    costoOperai + costoMateriali + costoAttrezzi

  const saldo =
    acconti - costiTotali


const preventivo =
  Number(c.preventivo || 0)

const stimaMateriali =
  preventivo * 0.28

const stimaManodopera =
  preventivo * 0.32

const stimaCostiTotali =
  stimaMateriali + stimaManodopera + costoAttrezzi

const utileStimato =
  preventivo - stimaCostiTotali

const differenzaCosti =
  stimaCostiTotali - costiTotali

  let stato = 'ok'

  if (saldo < 0) {
    stato = 'critico'
  } else if (saldo < costiTotali * 0.15) {
    stato = 'attenzione'
  }

  return {
    nome,
    acconti,
    costoOperai,
    costoMateriali,
    costoAttrezzi,
    costiTotali,
    saldo,
    stato,

preventivo,
stimaMateriali,
stimaManodopera,
stimaCostiTotali,
utileStimato,
differenzaCosti,
  }
})


const statoScadenzaPagamenti =
  giorniAllaScadenzaPagamenti === null
    ? 'nessuna'
    : giorniAllaScadenzaPagamenti < 0
    ? 'scaduto'
    : giorniAllaScadenzaPagamenti <= giorniPreavvisoPagamenti
    ? 'attenzione'
    : 'ok'

const aggiungiPresenzaManuale = async () => {
  if (!operaioPresenzaManuale || !cantierePresenzaManuale || !dataPresenzaManuale || !oraEntrataManuale) {
    alert('Compila operaio, cantiere, data e ora entrata')
    return
  }

const corrispondenzeCantiere = cantieri.filter(
  (item) => item.nome === cantierePresenzaManuale
)

if (
  corrispondenzeCantiere.length !== 1 ||
  !corrispondenzeCantiere[0]?.id
) {
  alert(
    'Impossibile identificare un cantiere univoco per la presenza. Seleziona nuovamente il cantiere.'
  )
  return
}

const cantiereSelezionato = corrispondenzeCantiere[0]

  const { error } = await supabase.from('timbrature').insert([
    {
      operaio_nome: operaioPresenzaManuale,
  cantiere_id: cantiereSelezionato.id,
  cantiere: cantiereSelezionato.nome,
  data: dataPresenzaManuale,
  ora_entrata: oraEntrataManuale,
  ora_uscita: oraUscitaManuale || null,
  stato: oraUscitaManuale ? 'chiuso' : 'aperto',
    },
  ])

  if (error) {
    alert('Errore inserimento presenza: ' + error.message)
    return
  }

  setOperaioPresenzaManuale('')
  setCantierePresenzaManuale('')
  setOraEntrataManuale('')
  setOraUscitaManuale('')

  await caricaTimbrature()
  alert('Presenza inserita')
}
const erroreTimbratura = (t: Timbratura) => {
  const entrata = parseOra(t.ora_entrata)
  const uscita = parseOra(t.ora_uscita)

  if (!t.ora_uscita || t.stato === 'aperto') {
    return '⚠️ Mancata uscita'
  }

  if (entrata !== null && uscita !== null && uscita < entrata) {
    return '🚨 Uscita precedente all’entrata'
  }

  const ore = calcolaOre(t)

  if (ore > 10) {
    return `⚠️ Ore eccessive: ${ore.toFixed(2)} h`
  }

  return ''
}
const eliminaFileDaStorage = async (filePath?: string | null) => {
  if (!filePath) return

  const { error } = await supabase.storage
    .from('preventivi')
    .remove([filePath])

  if (error) {
    console.error('Errore cancellazione Storage:', error.message)
    throw error
  }
}

const salvaDocumentoComeMaterialeUnico = async () => {
  if (!cantiereScheda) {
    alert('Seleziona prima un cantiere')
    return
  }

  if (!fileAnalisiDocumento) {
    alert('Seleziona prima un file')
    return
  }

  const importo = parseImporto(importoRilevatoDocumento)

  if (!importo || importo <= 0) {
    alert('Importo non valido')
    return
  }

  // 🔥 👇 INSERISCI QUI (PRIMA DELL'INSERT)

  const estensione = fileAnalisiDocumento.name.split('.').pop()?.toLowerCase() || 'file'

  let fileTipo = 'altro'
  if (estensione === 'pdf') fileTipo = 'pdf'
  if (estensione === 'xlsx' || estensione === 'xls') fileTipo = 'excel'
  if (['jpg', 'jpeg', 'png', 'webp'].includes(estensione)) fileTipo = 'img'

  const nomePulito = fileAnalisiDocumento.name
    .replace(/\.[^/.]+$/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')

  const cantierePulito = (cantiereScheda || 'senza_cantiere')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-zA-Z0-9_-]/g, '_')
  .replace(/_+/g, '_')
  .replace(/^_+|_+$/g, '')
  .toUpperCase()

const fileName = `cantieri/${cantierePulito}/documenti/${Date.now()}_${nomePulito}.${estensione}`

  const { error: uploadError } = await supabase.storage
    .from('preventivi')
    .upload(fileName, fileAnalisiDocumento)

  if (uploadError) {
    alert('Errore upload file: ' + uploadError.message)
    return
  }

  const { data } = supabase.storage
    .from('preventivi')
    .getPublicUrl(fileName)

  const fileUrl = data.publicUrl

  // 🔥 👇 DOPO L’UPLOAD → INSERT

  const { error } = await supabase.from('materiali_cantiere').insert([
    {
      cantiere: cantiereScheda,
      descrizione: nomeFileAnalisiDocumento || 'Documento analizzato',
      quantita: 1,
      prezzo_unitario: importo,
      totale: importo,
      fornitore: 'Documento analizzato',
      data_documento: oggi,
      nome_file: nomeFileAnalisiDocumento || 'Documento analizzato',

      file_url: fileUrl,
      file_tipo: fileTipo,
file_path: fileName,
      anteprima_testo: testoEstrattoDocumento,
    },
  ])

  if (error) {
    alert('Errore salvataggio materiale: ' + error.message)
    return
  }

  await caricaEconomia()
  alert('Documento salvato come materiale')
}

const voceMenuStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '8px 10px',
  borderRadius: 8,
  cursor: 'pointer',
}

const voceSinistra = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
}

const caricaImpostazioniSupabase = async (attiva: () => boolean) => {
  const { data, error } = await supabase
    .from('impostazioni_app')
    .select('chiave,valore')
    .in('chiave', ['fontFamily', 'fontSize', 'nomeApp', 'temaApp', 'modelloAiPredefinito', 'calendariFestiviV1'])

  if (!attiva()) return
  setModelloAiPredefinito(normalizzaModelloAi(data?.find(item => item.chiave === 'modelloAiPredefinito')?.valore))
  if (error) {
    console.error('Errore caricamento impostazioni:', error.message)
    return
  }

  const preferenza = data?.find(item => item.chiave === 'calendariFestiviV1')
  const letta = preferenza ? leggiCalendari(preferenza.valore) : null
  impostaFestivi(letta)
  abilitaFestivi(!preferenza || !!letta)
  data?.forEach((item) => {
    if (item.chiave === 'fontFamily') setFontFamily(item.valore || 'Inter')
    if (item.chiave === 'fontSize') setFontSize(Number(item.valore || 15))
    if (item.chiave === 'nomeApp') setNomeApp(item.valore || 'ARTECNA')
    if (item.chiave === 'temaApp') setTemaApp(item.valore || 'scuro')
  })
}

const salvaImpostazioneSupabase = async (chiave: string, valore: string) => {
  const { error } = await supabase
    .from('impostazioni_app')
    .upsert(
      { chiave, valore },
      { onConflict: 'chiave' }
    )

  if (error) {
    alert('Errore salvataggio impostazione: ' + error.message)
  }
  return !error
}

const salvaFatturaFornitore = async () => {
  // Prima di qualsiasi writer legacy: una TD04 viene soltanto importata come documento.
  if (fatturaTipoFile === 'xml') {
    let tipo: string
    try { tipo = leggiMetadatiFiscali(fatturaTestoOriginale).tipoDocumento }
    catch (e) { alert(e instanceof Error ? e.message : 'XML non disponibile'); return }
    if (tipo === 'TD04') {
      const esito = await importaFatturaSilenziosa({ fornitore: fatturaFornitore, partitaIva: fatturaPartitaIva,
        numero: fatturaNumero, data: fatturaData, totale: Number(fatturaTotale), nomeFile: fatturaNomeFile,
        tipoFile: 'xml', testoOriginale: fatturaTestoOriginale, tipoDocumento: tipo },
        righeFatturaDaAssegnare.map(r => ({ ...r, cantiere: '', categoria_economica: '' })))
      if (esito.stato === 'importata') { setRigheFatturaDaAssegnare([]); await caricaFattureFornitori(); alert('Nota di credito importata: da riconciliare. Nessun costo assegnato.') }
      else if (esito.stato === 'duplicato') alert('Documento già presente: aprilo dal Registro.')
      return
    }
  }

  if (!fatturaNumero || !fatturaData) {
  alert('Dati fattura incompleti: manca numero o data fattura')
  return
}

  if (righeFatturaDaAssegnare.length === 0) {
    alert('Nessuna riga da salvare')
    return
  }

  const totale = Number(String(fatturaTotale).replace(',', '.')) || 0

  const { data: duplicati, error: erroreDuplicati } = await supabase
    .from('fatture_fornitori')
    .select('id')
    .eq('partita_iva', fatturaPartitaIva || '')
    .eq('numero_fattura', fatturaNumero)
    .eq('data_fattura', fatturaData)
    .eq('importo_totale', totale)
    .limit(1)

  if (erroreDuplicati) {
    alert('Errore controllo duplicati: ' + erroreDuplicati.message)
    return
  }

  if (duplicati && duplicati.length > 0) {
    alert('Questa fattura risulta già caricata.')
    return
  }

  const righeAssegnate = righeFatturaDaAssegnare.filter((r) => r.cantiere)

for (const riga of righeAssegnate) {
  const totaleMateriale =
    Number(riga.totale_riga || 0)

  await supabase
    .from('materiali_cantiere')
    .insert({
      cantiere: riga.cantiere,
      descrizione: riga.descrizione,
      quantita: riga.quantita || 1,
      prezzo_unitario: riga.prezzo_unitario || 0,
      totale: Number(riga.totale_riga || 0),
      fornitore: fatturaFornitore,
      data_documento: fatturaData,
      nome_file: fatturaNomeFile,
      file_tipo: fatturaTipoFile,
      anteprima_testo: fatturaTestoOriginale,
    })
}

  if (righeAssegnate.length === 0) {
    alert('Assegna almeno una riga a un cantiere o a Generale impresa')
    return
  }

  const stato =
    righeAssegnate.length === righeFatturaDaAssegnare.length
      ? 'assegnata'
      : 'parzialmente_assegnata'

  const { data: fatturaInserita, error: erroreFattura } = await supabase
    .from('fatture_fornitori')
    .insert({
      fornitore: fatturaFornitore,
      partita_iva: fatturaPartitaIva,
      numero_fattura: fatturaNumero,
      data_fattura: fatturaData,
      tipo_documento: fatturaTipoFile === 'xml' ? leggiMetadatiFiscali(fatturaTestoOriginale).tipoDocumento || 'fattura' : 'fattura',
      importo_totale: totale,
      nome_file: fatturaNomeFile,
      tipo_file: fatturaTipoFile || 'xml',
      xml_testo: fatturaTipoFile === 'xml' ? fatturaTestoOriginale : null,
      pdf_testo: fatturaTipoFile === 'pdf' ? fatturaTestoOriginale : null,
      stato,
    })
    .select('id')
    .single()

  if (erroreFattura) {
    alert('Errore salvataggio fattura: ' + erroreFattura.message)
    return
  }

  const fatturaId = fatturaInserita.id

  const righeDaSalvare = righeAssegnate.map((r) => ({
  fattura_id: fatturaInserita.id,
  numero_riga: r.numero_riga,
  descrizione: r.descrizione,
  quantita: Number(r.quantita || 0),
  prezzo_unitario: Number(r.prezzo_unitario || 0),
  unita_misura: r.unita_misura || '',

  aliquota_iva: Number(r.aliquota_iva || 0),

  totale_riga: Number(r.totale_riga || 0),

  cantiere: r.cantiere,
  stato: r.cantiere ? 'assegnata' : 'da_assegnare',
}))

  const { error: erroreRighe } = await supabase
    .from('fatture_fornitori_righe')
    .insert(righeDaSalvare)

  if (erroreRighe) {
    alert('Errore salvataggio righe fattura: ' + erroreRighe.message)
    return
  }

  const materialiDaSalvare = righeAssegnate
    .filter((r) => r.cantiere !== 'Generale impresa')
    .map((r) => ({
      cantiere: r.cantiere,
      descrizione: `${fatturaFornitore} - ${r.descrizione}`,
     totale: Number(r.totale_riga || 0),
      data: fatturaData,
      nome_file: fatturaNomeFile,
      file_tipo: fatturaTipoFile || 'xml',
      anteprima_testo: `Fattura ${fatturaNumero} del ${fatturaData}`,
    }))
console.log('MATERIALI DA SALVARE:', materialiDaSalvare)
alert('Materiali da salvare in economia: ' + materialiDaSalvare.length)

  if (materialiDaSalvare.length > 0) {
    const { error: erroreMateriali } = await supabase
      .from('materiali_cantiere')
      .insert(materialiDaSalvare)

    if (erroreMateriali) {
      alert('Errore salvataggio materiali cantiere: ' + erroreMateriali.message)
      return
    }
  }


  const { error: errorePagamento } = await supabase.rpc('registra_debito_fornitore', {
    p_fattura: fatturaId,
    p_fornitore: null,
  })
  if (errorePagamento) {
    await caricaFattureFornitori()
    alert('Fattura registrata. Debito non registrato: ' + errorePagamento.message + '. Apri la fattura dal Registro per registrare il debito.')
    return
  }

  setFatturaFornitore('')
  setFatturaPartitaIva('')
  setFatturaNumero('')
  setFatturaData('')
  setFatturaTotale('')
  setFatturaNomeFile('')
  setFatturaTipoFile('')
  setFatturaTestoOriginale('')
  setRigheFatturaDaAssegnare([])
  setCantiereMassivoFattura('')

  await caricaEconomia()
  await caricaPagamentiFornitori()
  await caricaFattureFornitori()

  alert('Fattura salvata correttamente')
}

const importaFatturaSilenziosa = async (
  dati: {
    fornitore: string
    partitaIva?: string
    numero: string
    data: string
    totale: number
    nomeFile: string
    tipoFile: string
    testoOriginale?: string
    tipoDocumento?: string
  },
  righe: RigaFatturaDaAssegnare[]
) => {
  try {
    const tipoFiscale = dati.tipoFile === 'xml' && dati.testoOriginale
      ? leggiMetadatiFiscali(dati.testoOriginale).tipoDocumento : dati.tipoDocumento || ''
    const notaCredito = tipoFiscale === 'TD04'
    // Confronto su dati fiscali, nessuna associazione ricostruita dal nome.
    const { data: candidati, error: erroreDuplicato } = await supabase.from('fatture_fornitori')
      .select('id,tipo_documento,xml_testo,data_fattura,partita_iva,fornitore')
      .eq('numero_fattura', dati.numero).eq('data_fattura', dati.data)
    if (erroreDuplicato) throw erroreDuplicato
    if (candidati?.some(f => {
      const stessoFornitore = dati.partitaIva ? f.partita_iva === dati.partitaIva : f.fornitore === dati.fornitore
      const tipo = f.xml_testo ? leggiMetadatiFiscali(f.xml_testo).tipoDocumento : f.tipo_documento
      return stessoFornitore && (tipo || 'fattura') === (tipoFiscale || 'fattura')
    })) return { stato: 'duplicato' }

    // salva testata fattura
    const { data: fattura, error } = await supabase
      .from('fatture_fornitori')
      .insert({
        tipo_documento: tipoFiscale || 'fattura',
        fornitore: dati.fornitore,
        partita_iva: dati.partitaIva || '',
        numero_fattura: dati.numero,
        data_fattura: dati.data,
        importo_totale: dati.totale,
        nome_file: dati.nomeFile,
        tipo_file: dati.tipoFile,
        stato: 'da_assegnare',
        xml_testo: dati.tipoFile === 'xml' ? dati.testoOriginale || '' : '',
pdf_testo: dati.tipoFile === 'pdf' ? dati.testoOriginale || '' : '',
      })
      .select('id')
      .single()

    if (error || !fattura) {
      console.error('Errore importazione fattura silenziosa:', error)

alert(
  'Errore importazione fattura silenziosa:\n' +
    JSON.stringify(error, null, 2)
)
      return {
        stato: 'errore',
      }
    }

    // salva righe
    if (righe.length > 0) {
      const righeInsert = righe.map((r) => ({
        fattura_id: fattura.id,
        numero_riga: r.numero_riga,
        descrizione: r.descrizione,
        quantita: r.quantita ?? 1,
        prezzo_unitario: r.prezzo_unitario || 0,
        totale_riga: r.totale_riga || 0,
        aliquota_iva: r.aliquota_iva || 0,
        unita_misura: r.unita_misura || '',
categoria_economica: notaCredito ? '' : r.categoria_economica || '',
        cantiere: notaCredito ? '' : r.cantiere || '',
       stato:
  !notaCredito && (r.cantiere || r.categoria_economica)
    ? 'assegnata'
    : 'da_assegnare',
      }))

     const { error: erroreRighe } = await supabase
  .from('fatture_fornitori_righe')
  .insert(righeInsert)

if (erroreRighe) {
  const messaggioErrore = [
    erroreRighe.message,
    erroreRighe.details,
    erroreRighe.hint,
    erroreRighe.code,
  ]
    .filter(Boolean)
    .join('\n')

  alert(
    'Errore salvataggio righe import massivo:\n' +
      (messaggioErrore || 'Errore sconosciuto')
  )

  console.error('Errore righe import massivo:', {
    message: erroreRighe.message,
    details: erroreRighe.details,
    hint: erroreRighe.hint,
    code: erroreRighe.code,
  })

  return {
    stato: 'errore',
  }
}    }

    return {
      stato: 'importata',
    }
  } catch (errore) {
    console.error(errore)

    return {
      stato: 'errore',
    }
  }
}


const { campo: ordineFattureCampo, direzione: ordineFattureDirezione } = ordineFatture
const fattureOrdinate = [...fattureFornitori].sort((a: any, b: any) => {
  const valoreA = String(a[ordineFattureCampo] || '').toLowerCase()
  const valoreB = String(b[ordineFattureCampo] || '').toLowerCase()

  if (ordineFattureDirezione === 'asc') {
    return valoreA.localeCompare(valoreB)
  }

  return valoreB.localeCompare(valoreA)
})

const fattureEmesseOrdinate = [...fattureEmesse].sort((a: any, b: any) => {
  const campo = ordineFattureEmesseCampo

  let valoreA: any = a[campo] || ''
  let valoreB: any = b[campo] || ''

  if (
    campo === 'totale' ||
    campo === 'importo_incassato' ||
    campo === 'imponibile'
  ) {
    valoreA = Number(valoreA || 0)
    valoreB = Number(valoreB || 0)

    return ordineFattureEmesseDirezione === 'asc'
      ? valoreA - valoreB
      : valoreB - valoreA
  }

  valoreA = String(valoreA).toLowerCase()
  valoreB = String(valoreB).toLowerCase()

  return ordineFattureEmesseDirezione === 'asc'
    ? valoreA.localeCompare(valoreB)
    : valoreB.localeCompare(valoreA)
})
const ordinaRegistro = (
  campo: string,
  setCampo: any,
  setDirezione: any,
  campoAttuale: string
) => {
  if (campoAttuale === campo) {
    setDirezione((d: 'asc' | 'desc') =>
      d === 'asc' ? 'desc' : 'asc'
    )
  } else {
    setCampo(campo)
    setDirezione('asc')
  }
}

const elencoFotoPronto = () => {
  if (statoFoto === 'pronto') return true
  alert(statoFoto === 'errore'
    ? 'Aggiorna l’elenco delle foto prima di stampare.'
    : 'Attendi il caricamento delle foto prima di stampare.')
  return false
}

const originalePerStampa = async (foto: FotoCantiere) => {
  const signal = AbortSignal.timeout(60000)
  const blob = foto.allegato_v1_id === null && (foto.thumbnail_url ?? foto.file_url)?.includes('/storage/v1/object/authenticated/')
    ? await leggiPrivata(supabase, foto, signal)
    : await leggiStorico(supabase, foto, utente.id, signal)
  return new Promise<string>((resolve, reject) => {
    const lettore = new FileReader()
    lettore.onload = () => typeof lettore.result === 'string' ? resolve(lettore.result) : reject()
    lettore.onerror = () => reject()
    lettore.readAsDataURL(blob)
  })
}

const stampaRapportinoConFoto = async (r: Rapportino) => {
  if (!elencoFotoPronto()) return
  const disponibili: FotoCantiere[] = []
  try {
    for (const foto of fotoCantiere.filter(f => fotoCollegataAlRapportino(f, r))) {
      disponibili.push({ ...foto, immagine_base64: await originalePerStampa(foto) })
    }
    generaPdfRapportinoFotografico(r, disponibili)
  } catch {
    alert('Una foto non è disponibile. Verifica le foto del rapportino prima di stampare.')
  }
}

const esportaPdfFotoCantiere = async () => {
  if (!elencoFotoPronto()) return
  if (!cantiereScheda) {
    alert('Seleziona prima un cantiere')
    return
  }

  const fotoDelCantiere = cantiereSelezionatoDaId
    ? fotoCantiere.filter(f => fotoNelCantiere(f, cantiereSelezionatoDaId, cantieri))
    : []

  if (fotoDelCantiere.length === 0) {
    alert('Non ci sono foto da esportare per questo cantiere')
    return
  }

  const pdf = new jsPDF('p', 'mm', 'a4')
  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()

  const personalizzato = testataPdf(pdf, modelloDocumenti, 'Report fotografico cantiere')
  if (!personalizzato) {
    pdf.setFontSize(18)
    pdf.text('Report fotografico cantiere', 14, 18)
  }

  pdf.setFontSize(11)
  pdf.text(`Cantiere: ${cantiereScheda}`, 14, personalizzato ? 33 : 28)
  pdf.text(`Data esportazione: ${new Date().toLocaleDateString('it-IT')}`, 14, personalizzato ? 40 : 35)

  let y = 45

  let x = 14
let colonna = 0

for (const foto of fotoDelCantiere) {
  const cardWidth = 85
  const imageWidth = 75
  const maxImageHeight = 55

  if (y > 240) {
    pdf.addPage()
    y = 20
  }

  pdf.setDrawColor(220)
  pdf.roundedRect(x, y, cardWidth, 85, 3, 3)

  pdf.setFontSize(10)
 pdf.text(
  `Categoria: ${(foto.categoria || 'prima').toUpperCase()}`,
  x + 4,
  y + 8
)

 pdf.text(
  `Data: ${foto.data_foto || '-'}`,
  x + 4,
  y + 14
)

  const img = new Image()
  const originale = await originalePerStampa(foto).catch(() => '')
  const caricata = originale && await new Promise<boolean>((resolve) => {
    img.onload = () => resolve(true)
    img.onerror = () => resolve(false)
    img.src = originale
  })
  if (!caricata) {
    alert('Una foto non è disponibile per la stampa. Esportazione interrotta per evitare un report incompleto.')
    return
  }

 let imgWidth = imageWidth
let imgHeight = (img.height * imgWidth) / img.width

if (imgHeight > maxImageHeight) {
  imgHeight = maxImageHeight
  imgWidth = (img.width * imgHeight) / img.height
}

const imgX = x + 5 + (imageWidth - imgWidth) / 2

pdf.addImage(
  originale,
  'JPEG',
  imgX,
  y + 18,
  imgWidth,
  imgHeight
)

  const testoPulito = (
  foto.nota || 'Nessuna nota'
)
  .replace(/[^\x00-\x7F]/g, '')

const note = pdf.splitTextToSize(
  testoPulito,
  72
)

pdf.text(note, x + 4, y + 80)

  if (colonna === 0) {
    x = 110
    colonna = 1
  } else {
    x = 14
    colonna = 0
    y += 95
  }
}

  pdf.save(`report-foto-${cantiereScheda}.pdf`)
}


const eliminaAttrezzatura = async (a: any) => {
  if (!a.id) return

  if (!confirm('Sei sicuro di eliminare questa attrezzatura?')) return

  try {
    await eliminaFileDaStorage(a.file_path)
  } catch {
    alert('Errore cancellazione file da Storage')
    return
  }

  const { error } = await supabase
    .from('attrezzi_cantiere')
    .delete()
    .eq('id', a.id)

  if (error) {
    alert('Errore eliminazione: ' + error.message)
    return
  }

  await caricaEconomia()
}

const modificaAcconto = async (a: { id?: string }) => {
  if (a.id && utente?.id) setAccontoOperazione({ id: a.id, utenteId: utente.id })
}

const eliminaAcconto = async (a: any) => {
  const conferma = confirm('Eliminare questo acconto?')

  if (!conferma) return

  const { error } = await supabase
    .from('acconti_cantiere')
    .delete()
    .eq('id', a.id)

  if (error) {
    alert('Errore eliminazione acconto: ' + error.message)
    return
  }

  await caricaAcconti()

  alert('Acconto eliminato')
}


const aggiornaFatturaEmessa = async (id: string, patch: ModificheFattura, soloLettura = false): Promise<EsitoModifica> => {
  if (id !== fatturaEmessaAperta?.id) throw Error('Il documento aperto è cambiato: nessuna scrittura eseguita.')
  return modificaERicarica(supabase, id, patch, soloLettura, {
    applica: riga => setFattureEmesse(righe => righe.map(r => r.id === id ? { ...r, ...riga } : r)),
    invalida: () => window.dispatchEvent(new Event(EVENTO_FATTURE_AGGIORNATE)),
    rileggi: () => caricaFattureEmesse(true),
  })
}

const eliminaFatturaEmessa = async () => {
  if (!fatturaEmessaAperta?.id) return

  const conferma = confirm(
    `Vuoi eliminare la fattura emessa n. ${fatturaEmessaAperta.numero_fattura}?`
  )

  if (!conferma) return

  const { error } = await supabase
    .from('fatture_emesse')
    .delete()
    .eq('id', fatturaEmessaAperta.id)

  if (error) {
    alert('Errore eliminazione fattura: ' + error.message)
    return
  }

  await caricaFattureEmesse()

  setFatturaEmessaAperta(null)

  alert('Fattura eliminata')
}
 const moduloRapportinoCantiere = {
    onNuovoStrutturato: apriNuovoRapportinoStrutturato,
    cantiereRapporto, setCantiereRapporto, data, setData, note, setNote,
    materiali, setMateriali, quantitaMateriali, setQuantitaMateriali,
    costoMateriali, setCostoMateriali, salvaRapportino, aggiornaRapportino,
    rapportinoInModifica, cantieri, inputStyle, buttonPrimary, buttonSecondary,
    ascoltoRapportino, avviaDettaturaRapportino, fermaDettaturaRapportino,
    operaiAnagrafica, operaiRapportinoTemp, setOperaiRapportinoTemp,
    operaiRapportino: squadraRapportino,
    onChangeOperaiRapportino: cambiaSquadraRapportino,
    onApplicaOperaiRiconosciuti: rapportinoInModifica === null ? applicaProposteOperaiRiconosciutiDesktop : undefined,
    operaiRapportinoDisabilitati: rapportinoInModifica !== null,
    setPopupFotoRapportino, fotoCantiere, setFotoRapportinoAperte,
 }
 const origineFascicolo = filtroAttivita?.user === idUtenteImpostazioni && filtroAttivita?.posizioneFascicolo != null
   ? cantieri.find(c => c.id === filtroAttivita.site) : undefined
 const apriQuadernoCantiere = (id: string) => {
   const cantiere = cantieri.find(c => c.id === id)
   if (!cantiere?.id) return
   const collegati = sopralluoghiDelCantiere(cantiere, sopralluoghi, preventivi)
   let attivi: unknown = []
   try { attivi = JSON.parse(localStorage.getItem('artecna:sopralluoghi:in-lavorazione') || '[]') } catch { /* No active selection when preferences are unavailable. */ }
   const diretto = sopralluogoDiretto(collegati, attivi)
   setSopralluogoDaNotifica(null)
   setContestoQuadernoCantiere({ id: cantiere.id, nome: cantiere.nome, archivio: !diretto })
   setSopralluogoModificaId(null)
   setFotoSopralluoghi([])
   setSopralluogoAperto(diretto)
   setMostraElencoSopralluoghi(true)
   if (diretto) {
     setUltimoSopralluogo(diretto)
     setFirmaCliente(diretto.firma_cliente || '')
     setMostraGestioneFotoSopralluogo(false)
     setMostraFotoPreventivoSopralluogo(false)
     void caricaFotoSopralluoghi(diretto.id)
   }
   setSezioneAttiva(diretto ? 'sopralluoghi' : 'quaderno')
   setMenuAperto(null)
 }
 const cantieriDaNotifica = focusSopralluogoDaNotifica && sopralluogoAperto
   ? cantieri.filter(c => sopralluoghiDelCantiere(c, [sopralluogoAperto], preventivi).length > 0)
   : []
 const cantiereDaNotifica = cantieriDaNotifica.length === 1 ? cantieriDaNotifica[0] : undefined
 const contestoNavigazioneSopralluogo = cantiereDaNotifica?.id
   ? { id: cantiereDaNotifica.id, nome: cantiereDaNotifica.nome }
   : contestoQuadernoCantiere
 const tornaAlCantiereDaQuaderno = (contesto = contestoQuadernoCantiere) => {
   if (!contesto) return
   const cantiere = cantieri.find(c => c.id === contesto.id)
   setSopralluogoAperto(null)
   setContestoQuadernoCantiere(null)
   setCantiereIdScheda(cantiere?.id || '')
   setCantiereScheda(cantiere?.nome || '')
   setSottoSezioneCantieri(cantiere ? 'scheda' : 'elenco')
   setSezioneAttiva('cantieri')
 }
 const comandoSpostaFoto = sitoFoto?.id && idUtenteImpostazioni ? (
   <ImportaESposta key={idUtenteImpostazioni + ':' + sitoFoto.id}
     client={supabase} utente={idUtenteImpostazioni} sito={{ cantiere_id: sitoFoto.id, cantiere: sitoFoto.nome }}
     nomeUnivoco={nomeUnivocoFoto} categoria={categoriaFoto} nota={notaFotoCantiere}
     geolocalizzazione={geolocalizzazioneFoto} aggiorna={caricaFotoCantiere}
     preparaCopie={caricaFotoDaInput}
     motivoBlocco={fotoDaCaricare.length
       ? 'Per usare «Importa e sposta», salva le foto in attesa con «Classifica e salva» o rimuovile dalle anteprime.'
       : statoFoto === 'errore' ? 'Ricarica la galleria per usare «Importa e sposta».' : 'Attendi il caricamento della galleria.'}
     disabilitato={statoFoto !== 'pronto' || fotoDaCaricare.length > 0}
     buttonPrimary={buttonPrimary} buttonSecondary={buttonSecondary} />
 ) : null
 return (

















<Festivi dati={festivi} cantieri={cantieri}>
<CampiData />
{configuraFestivi && <ImpostazioniFestivi dati={festivi} cantieri={cantieri} locale={false}
  chiudi={() => apriFestivi(false)} salva={async v => {
    if (!festiviPronti || !await salvaImpostazioneSupabase('calendariFestiviV1', JSON.stringify(v))) return false
    impostaFestivi(v)
    return true
  }}/>}
<div className="ao-app-shell"
  style={{
    minHeight: '100vh',
    fontFamily: `${fontFamily}, var(--ao-font-fallback)`,
    fontSize: 'var(--ao-font-size)',
  }}
>

   <style>{`
  * {
    box-sizing: border-box;
  }

  body {
    margin: 0;
    background: var(--ao-page);
    color: var(--ao-text);
  }

  /* TESTO GENERALE */
  p, span, label {
    color: var(--ao-text);
  }

  h1, h2, h3 {
    color: var(--ao-text);
  }

  /* INPUT */
  input:not(.impostazioni-input),
select:not(.impostazioni-input),
textarea:not(.impostazioni-input) {
    width: 100%;
    padding: 12px;
    margin-bottom: 10px;
    background: var(--ao-surface) !important;
    color: var(--ao-text) !important;
    border: 1px solid var(--ao-border) !important;
    border-radius: 10px;
    font-size: inherit;
  }

  input::placeholder,
  textarea::placeholder {
    color: var(--ao-muted) !important;
  }

  input:focus,
  select:focus,
  textarea:focus {
    border-color: var(--ao-focus) !important;
    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.15);
  }

  /* SELECT */
  select {
    cursor: pointer;
  }

  /* BUTTON */
  button {
    min-height: 42px;
    font-size: inherit;
  }

  /* SIDEBAR (mantiene testo bianco lì) */
  /* Menu appearance is scoped in navigation.css. */

`}</style>




<ApplicationNavigation title={nomeApp} activeLabel={navigationLabel(sezioneAttiva, sezioneAttiva === 'cantieri' ? sottoSezioneCantieri : sezioneAttiva === 'operai' ? sottoSezioneOperai : sezioneAttiva === 'pagamenti' ? sottoSezionePagamenti : undefined)} mobile={isMobile} mobileOpen={menuMobileAperto} onMobileOpen={setMenuMobileAperto} expanded={sidebarAperta} onExpandedChange={setSidebarAperta} group={menuAperto} onGroupChange={setMenuAperto}>





  
{ idUtenteImpostazioni && <NavigationNotifications><CentroNotifiche key={idUtenteImpostazioni} client={supabase}
  stile={menuButtonStyle(false)} utente={idUtenteImpostazioni}
  onRegistro={chiamate.abilitato ? tab => {
    if (!richiedi('registro') || !richiedi('fatture-fornitori')) return
    setSezioneAttiva('registro')
    setRegistroTab(tab)
    setMenuAperto(null)
  } : undefined}
  onApriScadenza={apriScadenzaDaNotifica} onApriAgenda={apriAgendaDaNotifica} onApriSopralluogo={apriSopralluogoDaNotifica} onApriRapportino={apriRapportinoDaNotifica} onApriDebito={apriDebitoDaNotifica} onContatori={aggiornaBadgeNotifiche} destinazioneAssente={notificaNonDisponibile?.utente === idUtenteImpostazioni ? notificaNonDisponibile?.numero : undefined} /></NavigationNotifications> }
{menuAperto === 'impostazioni' && (
  <div className="ao-nav-preferences">
    <label style={labelStyle}>
      Font:
      <input
        value={fontFamily}
        onChange={(e) => setFontFamily(e.target.value)}
        placeholder="Scegli font"
        style={{
          marginTop: 4,
          padding: 6,
          borderRadius: 6,
          backgroundColor: '#1e293b',
          color: '#f3f4f6',
          border: '1px solid #334155',
          fontSize: 'inherit',
          width: '100%',
        }}
      />
    </label>

    <AppearanceLauncher />
    <button type="button" data-nav-leaf="true" aria-haspopup="dialog" style={buttonSecondary}
      onClick={() => festiviPronti ? apriFestivi(true) : alert('Impostazioni non disponibili. Ricarica l’app e riprova.')}>Festività dei calendari</button>
    <button type="button" data-nav-leaf="true" style={buttonSecondary}
      onClick={() => window.dispatchEvent(new Event('artecna:preferenze-notifiche'))}>Notifiche</button>
    <PulsanteTraffico />
    <BackupOnline db={supabase} utente={utente.id} nome={nomeApp} />
    <button type="button" style={buttonSecondary} onClick={() => setBackupFotoAperto(true)}>Backup foto</button>
<label style={{ color: 'white' }}>
  Intestazione:
  <input
    className="impostazioni-input"
    value={nomeApp}
    onChange={(e) => setNomeApp(e.target.value)}
    placeholder="Nome app"
    style={{
      width: '100%',
      padding: 8,
      borderRadius: 8,
      backgroundColor: '#0f172a',
      color: '#ffffff',
      border: '1px solid #475569',
      marginTop: 4,
    }}
  />
</label>
  </div>
)}

  <div className="ao-nav-menu">
    <PersonalizzaVoci area="menu" voci={vociPersonali.voci} />
    <VociMenu principale voci={vociPersonali.elenco}>
<button
      onClick={() => {
        setSezioneAttiva('home')
        setMenuAperto(null)
      }}
      style={menuButtonStyle(sezioneAttiva === 'home')}
     type="button" data-nav-item="home" title="Home" data-nav-leaf="true" aria-current={(sezioneAttiva === 'home') ? 'page' : undefined}>
      
 <NavIcon name="home"/><span className="ao-nav-text">Home</span> </button>


{chiamate.abilitato && !chiamate.errore.includes('titolare') && <button type="button" data-nav-item="interventi" data-nav-leaf="true"
  title="Interventi su chiamata" onClick={()=>{setMenuAperto(null);chiamate.apri()}}
  style={menuButtonStyle(chiamate.finestra!==undefined)}>
  <Phone size={19} strokeWidth={1.8} className="ao-nav-icon" aria-hidden="true"/>
  <span className="ao-nav-text">Interventi su chiamata</span>
</button>}
<button
  onClick={() => {
    setContestoQuadernoCantiere(null)
    setSopralluogoDaNotifica(null)
    setSopralluogoAperto(null)
    setSezioneAttiva('sopralluoghi')
    setMenuAperto(null)
  }}
  style={menuButtonStyle(sezioneAttiva === 'sopralluoghi')}
 type="button" data-nav-item="sopralluoghi" title="Sopralluoghi" data-nav-leaf="true" aria-current={(sezioneAttiva === 'sopralluoghi') ? 'page' : undefined}>
  
 <NavIcon name="sopralluoghi"/><span className="ao-nav-text">Sopralluoghi</span> <BadgeNotifiche count={notificheMenu?.utente === idUtenteImpostazioni ? notificheMenu?.sopralluoghi ?? 0 : 0} />
</button>


    <div data-menu-id="cantieri">
      <button
        onClick={() => {
          setMenuAperto(menuAperto === 'cantieri' ? null : 'cantieri')
          setSezioneAttiva('cantieri')
          const prima = vociPersonali.gruppo('cantieri')[0]?.id
          setSottoSezioneCantieri(prima === 'fascicolo' ? 'economia' : prima || 'elenco')
        }}
        style={menuButtonStyle(sezioneAttiva === 'cantieri')}
       type="button" data-nav-item="cantieri" title="Cantieri" data-nav-group="cantieri" aria-expanded={menuAperto === 'cantieri'} aria-controls="ao-group-cantieri" data-active={sezioneAttiva === 'cantieri'}>
        
 <NavIcon name="cantieri"/><span className="ao-nav-text">Cantieri</span> <NavChevron/>
      </button>

      {menuAperto === 'cantieri' && (
        <div className="ao-nav-submenu" id="ao-group-cantieri">
          <VociMenu voci={vociPersonali.gruppo('cantieri')}>
          <button
            onClick={() => {
              setSezioneAttiva('cantieri')
              setSottoSezioneCantieri('elenco')
            }}
            style={submenuButtonStyle(sottoSezioneCantieri === 'elenco')}
           type="button" data-nav-item="elenco" title="Elenco" data-nav-leaf="true" aria-current={sezioneAttiva === 'cantieri' && (sottoSezioneCantieri === 'elenco') ? 'page' : undefined}>
            
 <NavIcon name="elenco"/><span className="ao-nav-text">Elenco</span> </button>

          <button
            onClick={() => {
              setSezioneAttiva('cantieri')
              setSottoSezioneCantieri('scheda')
            }}
            style={submenuButtonStyle(sottoSezioneCantieri === 'scheda')}
           type="button" data-nav-item="scheda" title="Scheda cantiere" data-nav-leaf="true" aria-current={sezioneAttiva === 'cantieri' && (sottoSezioneCantieri === 'scheda') ? 'page' : undefined}>
            
 <NavIcon name="scheda"/><span className="ao-nav-text">Scheda cantiere</span> </button>

          <button
            onClick={() => {
              setSezioneAttiva('cantieri')
              setSottoSezioneCantieri('analisi')
            }}
            style={submenuButtonStyle(sottoSezioneCantieri === 'analisi')}
           type="button" data-nav-item="analisi" title="Analisi documento" data-nav-leaf="true" aria-current={sezioneAttiva === 'cantieri' && (sottoSezioneCantieri === 'analisi') ? 'page' : undefined}>
            
 <NavIcon name="analisi"/><span className="ao-nav-text">Analisi documento</span> </button>

          <button
            onClick={() => {
              setSezioneAttiva('cantieri')
              setSottoSezioneCantieri('economia')
            }}
            style={submenuButtonStyle(sottoSezioneCantieri === 'economia')}
           type="button" data-nav-item="fascicolo" title="Fascicolo cantiere" data-nav-leaf="true" aria-current={sezioneAttiva === 'cantieri' && (sottoSezioneCantieri === 'economia') ? 'page' : undefined}>
            
 <NavIcon name="fascicolo"/><span className="ao-nav-text">Fascicolo cantiere</span> </button>
          </VociMenu>
        </div>
      )}
    </div>

    {consentita('operai') && <div data-menu-id="operai">
      <button
        onClick={() => {
          setMenuAperto(menuAperto === 'operai' ? null : 'operai')
          setSezioneAttiva('operai')
          setSottoSezioneOperai(vociPersonali.gruppo('operai')[0]?.id || 'anagrafica')
        }}
        style={menuButtonStyle(sezioneAttiva === 'operai')}
       type="button" data-nav-item="operai" title="Operai" data-nav-group="operai" aria-expanded={menuAperto === 'operai'} aria-controls="ao-group-operai" data-active={sezioneAttiva === 'operai'}>
        
 <NavIcon name="operai"/><span className="ao-nav-text">Operai</span> <NavChevron/>
      </button>

      {menuAperto === 'operai' && (
        <div className="ao-nav-submenu" id="ao-group-operai">
          <VociMenu voci={vociPersonali.gruppo('operai')}>
          <button
            onClick={() => {
              setSezioneAttiva('operai')
              setSottoSezioneOperai('anagrafica')
            }}
            style={submenuButtonStyle(sottoSezioneOperai === 'anagrafica')}
           type="button" data-nav-item="anagrafica" title="Anagrafica" data-nav-leaf="true" aria-current={sezioneAttiva === 'operai' && (sottoSezioneOperai === 'anagrafica') ? 'page' : undefined}>
            
 <NavIcon name="anagrafica"/><span className="ao-nav-text">Anagrafica</span> </button>

          <button
            onClick={() => {
              setSezioneAttiva('operai')
              setSottoSezioneOperai('timbrature')
            }}
            style={submenuButtonStyle(sottoSezioneOperai === 'timbrature')}
           type="button" data-nav-item="timbrature" title="Timbrature" data-nav-leaf="true" aria-current={sezioneAttiva === 'operai' && (sottoSezioneOperai === 'timbrature') ? 'page' : undefined}>
            
 <NavIcon name="timbrature"/><span className="ao-nav-text">Timbrature</span> </button>

          <button
            onClick={() => {
              setSezioneAttiva('operai')
              setSottoSezioneOperai('presenze')
            }}
            style={submenuButtonStyle(sottoSezioneOperai === 'presenze')}
           type="button" data-nav-item="presenze" title="Presenze / costi" data-nav-leaf="true" aria-current={sezioneAttiva === 'operai' && (sottoSezioneOperai === 'presenze') ? 'page' : undefined}>
            
 <NavIcon name="presenze"/><span className="ao-nav-text">Presenze / costi</span> </button>
          </VociMenu>
        </div>
      )}
    </div>}

    {consentita('rapportini') && <button
      onClick={() => {
        setSezioneAttiva('rapportini')
        setMenuAperto(null)
      }}
      style={menuButtonStyle(sezioneAttiva === 'rapportini')}
     type="button" data-nav-item="rapportini" title="Rapportini" data-nav-leaf="true" aria-current={(sezioneAttiva === 'rapportini') ? 'page' : undefined}>
      
 <NavIcon name="rapportini"/><span className="ao-nav-text">Rapportini</span> <BadgeNotifiche count={notificheMenu?.utente === idUtenteImpostazioni ? notificheMenu?.rapportini ?? 0 : 0} />
    </button>}


{consentita('pagamenti') && <div data-menu-id="pagamenti">
      <button
        onClick={() =>
          setMenuAperto(menuAperto === 'pagamenti' ? null : 'pagamenti')
        }
        style={menuButtonStyle(sezioneAttiva === 'pagamenti')}
      type="button" data-nav-item="pagamenti" title="Pagamenti" data-nav-group="pagamenti" aria-expanded={menuAperto === 'pagamenti'} aria-controls="ao-group-pagamenti" data-active={sezioneAttiva === 'pagamenti'}>
  
 <NavIcon name="pagamenti"/><span className="ao-nav-text">Pagamenti</span> {' '}<BadgeNotifiche count={badgeFornitori} />
  {statoScadenzaPagamenti === 'attenzione' && <IconaApp nome="TriangleAlert" />}
  {statoScadenzaPagamenti === 'scaduto' && <IconaApp nome="CircleAlert" />}
  <NavChevron/>
</button>

      {menuAperto === 'pagamenti' && (
        <div className="ao-nav-submenu" id="ao-group-pagamenti">
          <VociMenu voci={vociPersonali.gruppo('pagamenti')}>
          <button
            onClick={() => {
              setSezioneAttiva('pagamenti')
              setSottoSezionePagamenti('operai')
            }}
            style={submenuButtonStyle(sottoSezionePagamenti === 'operai')}
           type="button" data-nav-item="pagamentiOperai" title="Pagamenti operai" data-nav-leaf="true" aria-current={sezioneAttiva === 'pagamenti' && (sottoSezionePagamenti === 'operai') ? 'page' : undefined}>
            
 <NavIcon name="pagamentiOperai"/><span className="ao-nav-text">Pagamenti operai</span> </button>

          <button
            onClick={() => {
              setSezioneAttiva('pagamenti')
              setSottoSezionePagamenti('fornitori')
            }}
            style={submenuButtonStyle(sottoSezionePagamenti === 'fornitori')}
           type="button" data-nav-item="fornitori" title="Pagamenti fornitori" data-nav-leaf="true" aria-current={sezioneAttiva === 'pagamenti' && (sottoSezionePagamenti === 'fornitori') ? 'page' : undefined}>
            
 <NavIcon name="fornitori"/><span className="ao-nav-text">Pagamenti fornitori</span> <BadgeNotifiche count={badgeFornitori} />
          </button>
          </VociMenu>
        </div>
      )}
    </div>}

    {consentita('economia') && <button
      onClick={() => {
        setSezioneAttiva('economia')
        setMenuAperto(null)
      }}
      style={menuButtonStyle(sezioneAttiva === 'economia')}
     type="button" data-nav-item="economia" title="Economia generale" data-nav-leaf="true" aria-current={(sezioneAttiva === 'economia') ? 'page' : undefined}>
 
    
 <NavIcon name="economia"/><span className="ao-nav-text">Economia generale</span> <BadgeNotifiche count={badgeScadenziario} />
    </button>}
{consentita('registro') && <button
  onClick={() => {
    setRegistroTab(vociPersonali.ingressoRegistro(registroTab))
    setSezioneAttiva('registro')
    setMenuAperto(null)
  }}
  style={menuButtonStyle(sezioneAttiva === 'registro')}
 type="button" data-nav-item="registro" title="Registro" data-nav-leaf="true" aria-current={(sezioneAttiva === 'registro') ? 'page' : undefined}>
  
 <NavIcon name="registro"/><span className="ao-nav-text">Registro</span> </button>}


<div data-menu-id="strumenti">
<button onClick={() => setMenuAperto(menuAperto === 'strumenti' ? null : 'strumenti')}
  style={menuButtonStyle(sezioneAttiva === 'quaderno' || sezioneAttiva === 'prezzari' || sezioneAttiva === 'creaPreventivo' || sezioneAttiva === 'creaPos' || sezioneAttiva === 'creaPimus')} type="button" data-nav-item="strumenti" title="Strumenti" data-nav-group="strumenti" aria-expanded={menuAperto === 'strumenti'} aria-controls="ao-group-strumenti" data-active={sezioneAttiva === 'quaderno' || sezioneAttiva === 'prezzari' || sezioneAttiva === 'creaPreventivo'}>
 <NavIcon name="strumenti"/><span className="ao-nav-text">Strumenti</span> <NavChevron/></button>
<div id="ao-group-strumenti" className="ao-nav-submenu">
<VociMenu voci={vociPersonali.gruppo('strumenti')}>
{menuAperto === 'strumenti' && consentita('creaPreventivo') && <button
  type="button" onClick={() => { setSezioneAttiva('creaPreventivo'); setMenuAperto(null) }}
  style={{ ...menuButtonStyle(sezioneAttiva === 'creaPreventivo'), paddingLeft: 28 }}
  data-nav-item="creaPreventivo" title="Crea preventivo" data-nav-leaf="true"
  aria-current={sezioneAttiva === 'creaPreventivo' ? 'page' : undefined}>
  <NavIcon name="creaPreventivo"/><span className="ao-nav-text">Crea preventivo</span>
</button>}
{menuAperto === 'strumenti' && (['creaPos', 'creaPimus'] as const).filter(consentita).map(voce => (
  <button key={voce} type="button" onClick={() => { setSezioneAttiva(voce); setMenuAperto(null) }}
    style={{ ...menuButtonStyle(sezioneAttiva === voce), paddingLeft: 28 }}
    data-nav-item={voce} title={voce === 'creaPos' ? 'Crea POS' : 'Crea PiMUS'} data-nav-leaf="true"
    aria-current={sezioneAttiva === voce ? 'page' : undefined}>
    <NavIcon name={voce}/><span className="ao-nav-text">{voce === 'creaPos' ? 'Crea POS' : 'Crea PiMUS'}</span>
  </button>
))}
{menuAperto === 'strumenti' && <button onClick={() => { setContestoQuadernoCantiere(null); setSezioneAttiva('quaderno'); setMenuAperto(null) }}
 style={{ ...menuButtonStyle(sezioneAttiva === 'quaderno'), paddingLeft: 28 }} type="button" data-nav-item="quaderno" title="Quaderno" data-nav-leaf="true" aria-current={(sezioneAttiva === 'quaderno') ? 'page' : undefined}>
 <NavIcon name="quaderno"/><span className="ao-nav-text">Quaderno</span> </button>}

{menuAperto === 'strumenti' && consentita('quaderno3D') && <button type="button" data-nav-item="quaderno3D" title="Quaderno 3D" data-nav-leaf="true"
  onClick={() => { if (!richiedi('quaderno3D')) return; setMenuAperto(null); setMostraQuaderno3D(true) }}
  style={{ ...menuButtonStyle(mostraQuaderno3D), paddingLeft: 28 }}>
  <NavIcon name="quaderno3D"/><span className="ao-nav-text">Quaderno 3D</span>
</button>}

{menuAperto === 'strumenti' && consentita('prezzari') && <button
  onClick={() => {
    setSezioneAttiva('prezzari')
    setMenuAperto(null)
  }}
  style={{ ...menuButtonStyle(sezioneAttiva === 'prezzari'), paddingLeft: 28 }}
 type="button" data-nav-item="prezzari" title="Prezzari" data-nav-leaf="true" aria-current={(sezioneAttiva === 'prezzari') ? 'page' : undefined}>
  
 <NavIcon name="prezzari"/><span className="ao-nav-text">Prezzari</span> </button>}
</VociMenu>
</div>
</div>

    {consentita('agenda') && <button
      onClick={() => {
        setAgendaDaNotifica(null)
        setSezioneAttiva('agenda')
        setMenuAperto(null)
      }}
      style={menuButtonStyle(sezioneAttiva === 'agenda')}
     type="button" data-nav-item="agenda" title="Agenda" data-nav-leaf="true" aria-current={(sezioneAttiva === 'agenda') ? 'page' : undefined}>
      
 <NavIcon name="agenda"/><span className="ao-nav-text">Agenda</span> <BadgeNotifiche count={notificheMenu?.utente === idUtenteImpostazioni ? notificheMenu?.agenda ?? 0 : 0} />
    </button>}
    {consentita('attivita') && <button
      onClick={() => {
        setFiltroAttivita(null)
        setSezioneAttiva('attivita')
        setMenuAperto(null)
      }}
      style={menuButtonStyle(sezioneAttiva === 'attivita')}
     type="button" data-nav-item="attivita" title="Attività" data-nav-leaf="true" aria-current={(sezioneAttiva === 'attivita') ? 'page' : undefined}>

      
 <NavIcon name="attivita"/><span className="ao-nav-text">Attività</span> </button>}
<div data-menu-id="multiple" style={{ marginTop: 10, padding: 8, borderTop: '1px solid #334155' }}>

<button
    onClick={() => setApriChecklist(!apriChecklist)}
    style={{
      width: '100%',
      padding: '8px',
      background: '#1e40af',
      color: 'white',
      border: 'none',
      borderRadius: 6,
      cursor: 'pointer',
      fontWeight: 600,
    }}
   type="button" data-nav-item="multiple" title="Apri più pagine" data-nav-expand="true" aria-expanded={apriChecklist} aria-controls="ao-multiple">

    
 <NavIcon name="multiple"/><span className="ao-nav-text">Apri più pagine</span> 
  </button>

 {apriChecklist && (
  <div className="ao-nav-preferences" id="ao-multiple">
    {([
      ['home', 'Home', 'home'],
      ['cantieri-elenco', 'Elenco cantieri', 'elenco'],
      ['cantieri-scheda', 'Scheda cantiere', 'scheda'],
      ['cantieri-analisi', 'Analisi documento', 'analisi'],
      ['cantieri-economia', 'Fascicolo cantiere', 'fascicolo'],
      ['operai-anagrafica', 'Anagrafica operai', 'anagrafica'],
      ['operai-timbrature', 'Timbrature', 'timbrature'],
      ['operai-presenze', 'Presenze / costi', 'presenze'],
      ['pagamenti-operai', 'Pagamenti operai', 'pagamentiOperai'],
      ['pagamenti-fornitori', 'Pagamenti fornitori', 'fornitori'],
      ['economia', 'Economia generale', 'economia'],
['prezzari', 'Prezzari', 'prezzari'],
      ['attivita', 'Attività', 'attivita'],
    ] as const).filter(([id]) => consentita(id) || pagineAperte.includes(id)).map(([key, testo, icona]) => (
      <label
        key={key}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: '8px 10px',
          borderRadius: 8,
          cursor: 'pointer',
          color: '#f8fafc',
          fontSize: 'inherit',
          backgroundColor: pagineAperte.includes(key) ? '#1e3a8a' : 'transparent',
        }}
      >
        <span><NavIcon name={icona} /> {testo}</span>

        <input
          type="checkbox"
          checked={pagineAperte.includes(key)}
          onChange={() => togglePaginaAperta(key)}
        />
      </label>
    ))}
  </div>
)}
</div> {/* CHIUSURA BOX CHECKLIST */}
    </VociMenu>

<button
  onClick={() => setMostraImpostazioni(!mostraImpostazioni)}
  style={buttonPrimary}
 type="button" data-nav-item="settings" title="Impostazioni" data-nav-expand="true" aria-expanded={mostraImpostazioni} aria-controls="ao-settings">
  
 <NavIcon name="settings"/><span className="ao-nav-text">Impostazioni</span> 
</button>

{mostraImpostazioni && (
  <div className="ao-nav-preferences" id="ao-settings">

    <label style={{ color: '#f3f4f6', fontSize: 13 }}>
      Font:
      <select
        value={fontFamily}
        onChange={(e) => {
  setFontFamily(e.target.value)
  salvaImpostazioneSupabase('fontFamily', e.target.value)
}}
        style={{
          marginLeft: 6,
          padding: 6,
          borderRadius: 6,
          backgroundColor: '#1e293b',
          color: '#f3f4f6',
          border: '1px solid #334155',
          fontSize: 13,
          cursor: 'pointer',
        }}
      >
        <option value="Inter">Inter</option>
        <option value="Arial">Arial</option>
        <option value="Helvetica">Helvetica</option>
        <option value="Avenir Next LT Pro Light">Avenir Next LT Pro Light</option>
        <option value="Microsoft JhengHei Light">Microsoft JhengHei Light</option>
        <option value="Verdana">Verdana</option>
      </select>
    </label>

    <AppearanceLauncher />
    <button type="button" data-nav-leaf="true" aria-haspopup="dialog" style={buttonSecondary}
      onClick={() => festiviPronti ? apriFestivi(true) : alert('Impostazioni non disponibili. Ricarica l’app e riprova.')}>Festività dei calendari</button>
    <button type="button" data-nav-leaf="true" style={buttonSecondary}
      onClick={() => window.dispatchEvent(new Event('artecna:preferenze-notifiche'))}>Notifiche</button>
    <PulsanteTraffico />
    <BackupOnline db={supabase} utente={utente.id} nome={nomeApp} />
    <button type="button" style={buttonSecondary} onClick={() => setBackupFotoAperto(true)}>Backup foto</button>
    <label style={{ color: '#f3f4f6', fontSize: 13 }}>
      Nome intestazione:
      <input
        className="impostazioni-input"
        value={nomeApp}
        onChange={(e) => {
  setNomeApp(e.target.value)
  salvaImpostazioneSupabase('nomeApp', e.target.value)
}}
        placeholder="Nome app"
      />
    </label>
<hr
  style={{
    borderColor: '#334155',
    margin: '10px 0',
  }}
/>

<div
  style={{
    padding: 10,
    border: '1px solid #334155',
    borderRadius: 8,
    background: '#0f172a',
  }}
>
  <div
    style={{
      color: '#f3f4f6',
      fontWeight: 600,
      marginBottom: 8,
    }}
  >
    <NavIcon name="strumenti" /> AI ARTECNA
  </div>

  <label
    style={{
      color: '#f3f4f6',
      fontSize: 13,
      display: 'block',
      marginBottom: 8,
    }}
  >
    Modello predefinito:

    <select
      value={modelloAiPredefinito}
      disabled={modelloAiInAggiornamento}
      onChange={async (e) => {
        const modello = normalizzaModelloAi(e.target.value)
        setSalvataggioModelloAi(true)
        try {
          if (await salvaImpostazioneSupabase('modelloAiPredefinito', modello)) setModelloAiPredefinito(modello)
        } catch {
          alert('Salvataggio del modello AI non riuscito.')
        } finally {
          setSalvataggioModelloAi(false)
        }
      }}
      style={{
        marginTop: 6,
        width: '100%',
        padding: 6,
        borderRadius: 6,
        backgroundColor: '#1e293b',
        color: '#f3f4f6',
        border: '1px solid #334155',
      }}
    >
      {modelliAiSelezionabili.map(modello => (
        <option key={modello.id} value={modello.id}>{modello.nome}</option>
      ))}
    </select>
  </label>

  <button
    onClick={() =>
      setMostraStoricoAi(!mostraStoricoAi)
    }
    style={{
      ...buttonSecondary,
      width: '100%',
      marginTop: 6,
    }}
  >
    <NavIcon name="attivita" /> Storico AI
  </button>
</div>
  </div>
)}




</div> {/* CHIUSURA GRID MENU */}
</ApplicationNavigation>
{dialogoFogli}

 <ContestoChiamate.Provider value={{...chiamate,
   onAgendaManutenzione: agendaRegistro.daManutenzione, manutenzioneDaAgenda: agendaRegistro.destinazione}}>
 {chiamate.abilitato && chiamate.finestra!==undefined &&
   <FinestraChiamate registro={chiamate}
    addetti={operaiAttivi.map(o => o.nome)}
    clienti={[...sopralluoghi.map(s=>s.cliente||''),...chiamate.interventi.map(i=>i.cliente)].filter(Boolean)}
    onFatture={()=>{
      if(!richiedi('registro')||!richiedi('fatture-fornitori'))return false
      setSezioneAttiva('registro')
      setRegistroTab('fatture-fornitori')
      setMenuAperto(null)
      return true
    }}
    onAgenda={agendaRegistro.daIntervento}
   />}
 <QuotePersonali.Provider value={quote}>
 <main id="area-lavoro-principale" tabIndex={-1} style={{ minWidth:0, overflowY:'auto', fontFamily:`${fontFamily}, var(--ao-font-fallback)`, fontSize:'var(--ao-font-size)' }}>




{!proiezione && (quote.errore || quote.indice) && <p role="alert">
  {ERRORE_QUOTE} <button type="button" onClick={uso.riprova}>Riprova la verifica</button>
</p>}

{accontoOperazione && authAccontiDisponibile && accontoOperazione.utenteId === utente?.id && <AccontoCompilazioneVista key={accontoOperazione.id ?? accontoOperazione.cantiereId} {...accontoOperazione} onChiudi={() => setAccontoOperazione(null)} onPersistito={caricaAcconti} />}
{editorRapportinoDesktop && (!editorRapportinoDesktop.daAttivita||editorDaAttivita) && <RapportinoDesktopDialogV1
  key={editorRapportinoDesktop.rapportinoId ?? 'nuovo'} {...editorRapportinoDesktop}
  cantieri={cantieri} operai={operaiAnagrafica.flatMap(o => o.id ? [{ id: o.id, nome: o.nome }] : [])}
  onClose={() => {
    setEditorRapportinoDesktop(null)
    if(editorDaAttivita)setSezioneAttiva('attivita')
  }}
  onSaved={() => { void caricaRapportini(); void caricaTimbrature() }}
  onLegacy={id => { const r = rapportini.find(r => r.id === id); if (r?.versione_prestazioni === 0) { setEditorRapportinoDesktop(null); setSezioneAttiva('rapportini'); preparaModificaRapportino(r) } }}
/>}

{popupFotoRapportino && (
  <PopupFotoRapportino
    buttonPrimary={buttonPrimary}
    buttonSecondary={buttonSecondary}
    fotoRapportinoTemp={fotoRapportinoTemp}
    setFotoRapportinoTemp={setFotoRapportinoTemp}
    notaFotoRapportino={notaFotoRapportino}
    setNotaFotoRapportino={setNotaFotoRapportino}
    cameraRapportinoAttiva={cameraRapportinoAttiva}
    setCameraRapportinoAttiva={setCameraRapportinoAttiva}
    fotoRapportinoFullscreen={fotoRapportinoFullscreen}
    setFotoRapportinoFullscreen={setFotoRapportinoFullscreen}
    geolocalizzazioneFoto={geolocalizzazioneFoto}
    ascoltoNoteFoto={ascoltoNoteFoto}
    webcamRapportinoRef={webcamRapportinoRef}
    caricaFotoRapportinoDaInput={caricaFotoRapportinoDaInput}
    rilevaPosizioneFoto={rilevaPosizioneFoto}
    salvaFotoRapportino={salvaFotoRapportino}
    scattaFotoRapportino={scattaFotoRapportino}
    avviaDettaturaNoteFoto={avviaDettaturaNoteFoto}
    fermaDettaturaNoteFoto={fermaDettaturaNoteFoto}
    setPopupFotoRapportino={setPopupFotoRapportino}
  />
)}

{popupOperaiRapportino && (
  <PopupOperaiRapportino
    operaiAnagrafica={operaiAnagrafica}
    operaiRapportinoTemp={operaiRapportinoTemp}
    setOperaiRapportinoTemp={(azione) => {
      if (rapportinoInModifica !== null) {
        setOperaiRapportinoModificati(true)
      }
      setOperaiRapportinoTemp(azione)
    }}
    inputStyle={inputStyle}
    buttonPrimary={buttonPrimary}
    buttonSecondary={buttonSecondary}
    formatMoney={formatMoney}
    setOperai={setOperai}
    setPopupOperaiRapportino={setPopupOperaiRapportino}
  />
)}

{fotoRapportinoAperte.length > 0 && (
  <PopupFotoRapportinoAperte
    fotoRapportinoAperte={fotoRapportinoAperte}
    setFotoRapportinoAperte={setFotoRapportinoAperte}
    onEliminaFotoRapportino={eliminaFotoRapportino}
    buttonSecondary={buttonSecondary}
  />
)}



{/* ================= MULTI PAGINE - LAYOUT AFFIANCATO PRO ================= */}
{modalitaMulti && pagineAperte.length > 0 && (
  <div
    style={{
      display: 'flex',
      gap: 16,
      overflowX: 'auto',
scrollBehavior: 'smooth',
WebkitOverflowScrolling: 'touch',
      paddingBottom: 12,
      marginBottom: 20,
    }}
  >
    {pagineAperte.includes('home') && (
      <div style={{ ...cardStyle, minWidth: 360, maxWidth: 420 }}>
        <h3><IconaApp nome="House" /> Home</h3>
        <p>Cantieri: {totaleCantieri}</p>
        <p>Operai: {totaleOperai}</p>
        <p>Rapportini: {totaleRapportini}</p>
      </div>
    )}

    {pagineAperte.includes('cantieri-economia') && (
      <div style={{ ...cardStyle, minWidth: 420, maxWidth: 480 }}>
        <h3><IconaApp nome="FolderOpen" /> Fascicolo cantiere</h3>
        <p>Cantiere: {cantiereSchedaDerivato || 'nessuno'}</p>
        <p>Contratto aggiornato: {contrattoEconomia.aggiornato === null ? contrattoEconomia.messaggio : formatMoney(contrattoEconomia.aggiornato)}</p>
        <p>Manodopera: {formatMoney(totaleManodoperaCantiere)}</p>
        <p>Materiali: {costiEconomiaAttribuibili ? formatMoney(totaleMaterialiEconomia) : 'Non disponibile'}</p>
        <p>Attrezzi: {formatMoney(totaleAttrezziEconomia)}</p>
        <p>
          <strong>
            Utile gestionale: {gestioneSchedaEconomia.utile === null ? 'Non disponibile' : formatMoney(gestioneSchedaEconomia.utile)}
          </strong>
        </p>
      </div>
    )}

  {pagineAperte.includes('operai-presenze') && (
  <HomePresenzeCostiCard
    cardStyle={cardStyle}
    costoTotaleTimbratureOggi={costoTotaleTimbratureOggi}
    presenzeOggi={timbratureOggi.length}
    formatMoney={formatMoney}
  />
)}
{pagineAperte.includes('pagamenti-operai') && (
  <HomePagamentiOperaiCard
    cardStyle={cardStyle}
    pagamentiOperai={pagamentiOperai}
    operaiAnagrafica={operaiAnagrafica}
  />
)}
    {pagineAperte.includes('pagamenti-fornitori') && (
      <div style={{ ...cardStyle, minWidth: 380, maxWidth: 440 }}>
        <h3><IconaApp nome="ReceiptText" /> Pagamenti fornitori</h3>
        <p>Fornitori registrati: {pagamentiFornitori.length}</p>
        <p>
          Totale:{' '}
          {formatMoney(
            pagamentiFornitori.reduce(
              (tot, p) => tot + parseImporto(p.importo_totale),
              0
            )
          )}
        </p>
      </div>
    )}

   {pagineAperte.includes('economia') && (
  riepilogoHomeEconomia
)}

    {pagineAperte.includes('attivita') && (
      <div style={{ ...cardStyle, minWidth: 360, maxWidth: 420 }}>
        <h3><IconaApp nome="CalendarDays" /> Attività</h3>
        <p>Agenda, scadenze, appuntamenti e promemoria.</p>
      </div>
    )}
  </div>
)}

   {pagineAperte.includes('operai-anagrafica') && (
  <HomeAnagraficaOperaiCard
    cardStyle={cardStyle}
    operaiAnagrafica={operaiAnagrafica}
    formatMoney={formatMoney}
  />
)}

   
  {pagineAperte.includes('rapportini') && (
  <HomeRapportiniCard
    cardStyle={cardStyle}
    totaleRapportini={totaleRapportini}
    totaleRapportiniOggi={totaleRapportiniOggi}
    oreTotaliOggi={oreTotaliOggi}
  />
)}
      {pagineAperte.includes('pagamenti-fornitori') && (
  <HomePagamentiFornitoriCard
    cardStyle={cardStyle}
    pagamentiFornitori={pagamentiFornitori}
    parseImporto={parseImporto}
    formatMoney={formatMoney}
  />
)}

    {pagineAperte.includes('attivita') && (
      <div style={cardStyle}>
        <h3><IconaApp nome="CalendarDays" /> Attività</h3>
        <p>Agenda, scadenze, appuntamenti e promemoria.</p>
      </div>
    )}
  
{/* ================= HOME ================= */}
{(
  pagineAperte.includes('home') ||
  (!modalitaMulti && sezioneAttiva === 'home')
) && (
  <>
  <HomeDashboardPanel
    client={supabase}
    operations={{oggi,totaleCantieri,totaleOperai,totaleRapportini,totaleRapportiniOggi,oreTotaliOggi,presenzeOggi:timbratureOggi.length,preventivi,sal:salLavorazioni,rapportini,sopralluoghi,badgeFornitori,badgeScadenziario,badgeAgenda:notificheMenu?.utente === idUtenteImpostazioni ? notificheMenu?.agenda ?? 0 : 0,notificationsAvailable:Boolean(idUtenteImpostazioni)}}
    onScadenza={apriScadenzaDaNotifica}
    onNavigate={destination => {
      if (!richiedi(destination)) return
      if(destination === 'notifiche') { if(idUtenteImpostazioni) document.querySelector<HTMLButtonElement>('.ao-nav-notifications>button:first-of-type')?.click(); return }
      if(destination === 'registro') setRegistroTab(vociPersonali.ingressoRegistro(registroTab))
      if(destination === 'preventivi') { setRegistroTab('preventivi'); setSezioneAttiva('registro'); return }
      if(destination === 'pagamenti-operai' || destination === 'pagamenti-fornitori') { setSottoSezionePagamenti(destination === 'pagamenti-operai' ? 'operai' : 'fornitori'); setSezioneAttiva('pagamenti'); return }
      if(destination === 'sopralluoghi') { setContestoQuadernoCantiere(null); setSopralluogoDaNotifica(null); setSopralluogoAperto(null) }
      if(destination === 'cantieri') setSottoSezioneCantieri('elenco')
      setSezioneAttiva(destination); setMenuAperto(null)
    }}
    cardStyle={cardStyle}
    buttonPrimary={buttonPrimary}
    buttonSecondary={buttonSecondary}
    assistenteAttivo={assistenteAttivo}
    avviaAssistenteVocale={avviaAssistenteVocale}
    fermaAssistenteVocale={fermaAssistenteVocale}
    classificaCantieri={classificaCantieri}
    formatMoney={formatMoney}
    mostraCantieriConclusi={mostraCantieriConclusi}
    setMostraCantieriConclusi={setMostraCantieriConclusi}
    cantieriConclusi={commercialiHome.filter(c => c.lavori_conclusi)}
    gruppi={statoCantieri === 'pronto' ? gruppiDashboard : undefined}
    apriCantiere={id => {
      const cantiere = cantieri.find(c => c.id === id)
      if (!cantiere) return
      setCantiereIdScheda(id)
      setCantiereScheda(cantiere.nome)
      setSottoSezioneCantieri('scheda')
      setSezioneAttiva('cantieri')
    }}
    riepilogo={!consentita('economia') || (modalitaMulti && pagineAperte.includes('economia')) ? undefined : riepilogoHomeEconomia}
  />
  <ChiamateHome/>
  </>
)}

{vistaCantieriAttiva === 'scheda' && cantiereSelezionatoDaId?.id && <section data-guida-contesto="ca-scheda">
  {consentita('attivita') && <button data-guida="ca-attivita-scheda" type="button" onClick={()=>{
    if(!idUtenteImpostazioni||!cantiereSelezionatoDaId.id)return
    setFiltroAttivita({user:idUtenteImpostazioni,site:cantiereSelezionatoDaId.id})
    if(modalitaMulti)setPagineAperte(prev=>prev.includes('attivita')?prev:[...prev,'attivita'])
    setSezioneAttiva('attivita')
  }}>Attività del cantiere</button>}
  {consentita('creaPreventivo') && <button data-guida="ca-nuovo-preventivo" type="button" onClick={() => setMostraManualeCantiere(v => !v)}><IconaApp nome="Plus" /> Nuovo preventivo manuale per questo Cantiere</button>}
  {mostraManualeCantiere && <PreventivoManualeFocus contesto={cantiereSelezionatoDaId.nome} onChiudi={() => setMostraManualeCantiere(false)}><PreventivoManualePanel key={cantiereSelezionatoDaId.id} db={supabase} cantieri={cantieri} cantiereId={cantiereSelezionatoDaId.id} chiudi={() => setMostraManualeCantiere(false)} salvato={caricaEconomia} excel={generaExcelDaPreventivoAi} /></PreventivoManualeFocus>}
</section>}
{/* ================= CANTIERI - ELENCO ================= */}
{vistaCantieriAttiva === 'elenco' && (
  <CantieriElencoPanel
    renderModificaCantiere={c => (  <RegistroCantieriPanel soloAzioni
    classificazione={renderClassificazione(c)}
    cantieri={[c]}
    registroCerca=""
    formatMoney={formatMoney}
    ordinaRegistro={ordinaRegistro}
    ordinaCantieriCampo={ordinaCantieriCampo}
    ordinaCantieriDirezione={ordinaCantieriDirezione}
    setOrdinaCantieriCampo={setOrdinaCantieriCampo}
    setOrdinaCantieriDirezione={setOrdinaCantieriDirezione}
    cantiereRegistroEdit={cantiereRegistroEdit}
    cantiereRegistroNome={cantiereRegistroNome}
    setCantiereRegistroNome={setCantiereRegistroNome}
    cantiereRegistroPreventivo={cantiereRegistroPreventivo}
    setCantiereRegistroPreventivo={setCantiereRegistroPreventivo}
    cantiereRegistroInizio={cantiereRegistroInizio}
    setCantiereRegistroInizio={setCantiereRegistroInizio}
    cantiereRegistroFine={cantiereRegistroFine}
    setCantiereRegistroFine={setCantiereRegistroFine}
    cantiereRegistroConcluso={cantiereRegistroConcluso}
    setCantiereRegistroConcluso={setCantiereRegistroConcluso}
    salvaModificaRegistroCantiere={salvaModificaRegistroCantiere}
    annullaModificaRegistroCantiere={annullaModificaRegistroCantiere}
    preparaModificaRegistroCantiere={preparaModificaRegistroCantiere}
    eliminaCantiere={eliminaCantiere}
    excelBox={excelBox}
    excelToolbar={excelToolbar}
    excelTable={excelTable}
    excelTh={excelTh}
    excelTd={excelTd}
    excelInput={excelInput}
    buttonPrimary={buttonPrimary}
    buttonSecondary={buttonSecondary}
  />)}
    cantieri={cantieri}
    preventivi={preventivi}
    ricercaCantiere={ricercaCantiere}
    setRicercaCantiere={setRicercaCantiere}
    nomeCantiere={nomeCantiere}
    setNomeCantiere={setNomeCantiere}
    preventivoCantiereInput={preventivoCantiereInput}
    setPreventivoCantiereInput={setPreventivoCantiereInput}
    aggiungiCantiere={aggiungiCantiere}
    mostraCantieriConclusi={mostraCantieriConclusi}
    setMostraCantieriConclusi={setMostraCantieriConclusi}
    ordinaCantieriCampo={ordinaCantieriCampo}
    ordinaCantieriDirezione={ordinaCantieriDirezione}
    cambiaOrdinamentoCantieri={cambiaOrdinamentoCantieri}
    setCantiereScheda={setCantiereScheda}
    setSottoSezioneCantieri={setSottoSezioneCantieri}
    setCantiereIdScheda={setCantiereIdScheda}
    eliminaCantiere={eliminaCantiere}
    formatMoney={formatMoney}
    cardStyle={cardStyle}
    excelTable={excelTable}
    excelTh={excelTh}
    excelTd={excelTd}
    buttonPrimary={buttonPrimary}
    buttonSecondary={buttonSecondary}
  />
)}

{vistaCantieriAttiva === 'scheda' && (
<>
<CantieriSchedaPanel
  classificazioneCantiere={renderClassificazione(cantiereSelezionatoDaId)}
  controlloRapportini={consentita('rapportini') && cantiereSelezionatoDaId?.id && <ControlloRapportini key={cantiereSelezionatoDaId.id}
    client={supabase} cantiere={cantiereSelezionatoDaId.id} chiuso={Boolean(cantiereSelezionatoDaId.lavori_conclusi)} />}
  progressoAnalisiDocumento={progressoAnalisiDocumento}
  timelinePanelProps={{ foto: fotoCantiere, rapportini, preventivi, acconti: accontiCantiere,
    presenze: timbrature, materiali: materialiCantiere, attrezzature: attrezziCantiere, formatMoney }}
  fascicoloPanelProps={{ foto: fotoCantiere, rapportini, preventivi, sal: salLavorazioni }}
  economiaPanelProps={{
    contrattoBase: contrattoBaseEconomia,
    letturaCondivisa: { stato: letturaContrattoEconomia, invalida: invalidaContrattoEconomia },
    costiAttribuibili: costiEconomiaAttribuibili,
    materialiBaseIds: materialiCantiere.filter(inclusoCostoEconomia).map(m => m.id),
    riepilogo: {
      preventivoCantiere,
      totaleManodoperaCantiere,
      totaleMaterialiEconomia,
      totaleAttrezziEconomia,
      totaleCostiCantiere,
      totaleAccontiCantiere,
      residuoDaIncassare,
      utileCantiere,
      margineCantiere,
      formatMoney,
    },
    periodo: {
      economiaDataDa,
      setEconomiaDataDa,
      economiaDataA,
      setEconomiaDataA,
      buttonSecondary,
    },
    costi: {
      mostraDettaglioManodopera,
      setMostraDettaglioManodopera,
      timbrature,
      totaleManodoperaCantiere,
      economiaDataDa,
      economiaDataA,
      ordineOperai,
      setOrdineOperai,
      direzioneOperai,
      setDirezioneOperai,
      excelTable,
      excelTh,
      excelTd,
      buttonSecondary,
      formatMoney,
      calcolaOre,
      calcolaOreNumero,
      calcolaCostoTimbratura,
      mostraDettaglioMateriali,
      setMostraDettaglioMateriali,
      totaleMaterialiEconomia,
      materialiCantiere,
      cercaMaterialeManuale,
      setCercaMaterialeManuale,
      materialeManualeDescrizione,
      setMaterialeManualeDescrizione,
      materialeManualeQuantita,
      setMaterialeManualeQuantita,
      materialeManualePrezzo,
      setMaterialeManualePrezzo,
      materialeManualeFornitore,
      setMaterialeManualeFornitore,
      materialeManualeNota,
      setMaterialeManualeNota,
      salvaMaterialeManuale,
      eliminaMaterialeCantiere,
      ordinaMateriali,
      ordineMaterialiCampo,
      ordineMaterialiDirezione,
      inputStyle,
      buttonPrimary,
      totaleCostiCantiere,
      utileCantiere,
      margineCantiere,
      mostraMaterialiCantiere,
      setMostraMaterialiCantiere,
      eliminaFileDaStorage,
      caricaEconomia,
      supabase,
      mostraAttrezziCantiere,
      setMostraAttrezziCantiere,
      attrezziCantiere,
      eliminaAttrezzatura,
    },
    sal: {
      cardStyle,
      cantieri,
      salCantiere,
      setSalCantiere,
      salDescrizione,
      setSalDescrizione,
      salImportoPrevisto,
      setSalImportoPrevisto,
      salPercentuale,
      setSalPercentuale,
      salNote,
      setSalNote,
      salvaSalLavorazione,
      buttonPrimary,
      buttonSecondary,
      supabase,
      caricaSalLavorazioni,
      caricaPreventivoLavorazioni,
      caricaEconomia,
      caricaCantieri,
      prevDescrizione,
      setPrevDescrizione,
      prevQuantita,
      setPrevQuantita,
      prevPrezzoUnitario,
      setPrevPrezzoUnitario,
      prevUnita,
      setPrevUnita,
      prevImporto,
      setPrevImporto,
      salvaLavorazionePreventivo,
      preventivi,
      preventivoLavorazioni,
      formatMoney,
      parseImporto,
      analizzaRigheDocumento,
      mostraConfrontoPdfSal,
      setMostraConfrontoPdfSal,
      lavorazioneEditId,
      setLavorazioneEditId,
      lavorazioneEditDescrizione,
      setLavorazioneEditDescrizione,
      lavorazioneEditImporto,
      setLavorazioneEditImporto,
      salLavorazioni,
      accontiCantiere,
      excelTable,
      excelTh,
      excelTd,
      eliminaSalLavorazione,
    },
    acconti: {
      statoAcconti,
      authAccontiDisponibile,
      caricaAcconti,
      totaleAccontiCantiere,
      residuoDaIncassare,
      mostraAcconti,
      setMostraAcconti,
      descrizioneAcconto,
      setDescrizioneAcconto,
      importoAcconto,
      setImportoAcconto,
      dataAcconto,
      setDataAcconto,
      metodoAcconto,
      setMetodoAcconto,
      notaAcconto,
      setNotaAcconto,
      salvaAcconto,
      accontiCantiere,
      economiaDataDa,
      economiaDataA,
      excelTable,
      excelTh,
      excelTd,
      buttonSecondary,
      formatMoney,
      modificaAcconto,
      eliminaAcconto,
    },
  }}
  documentiPanelProps={{
    selezionaPreventivoContrattuale,
    ricaricaContratto: caricaCantieri,
    caricaFilePreventivo,
    archiviaPreventivoAnalizzato,
strutturaPreventivoEsistente,
    correggiTotaleAnalisi: setImportoRilevatoDocumento,
    preventivi: {
      preventivoCantiere, mostraPreventiviCantiere, setMostraPreventiviCantiere,
      preventivi, setPreventivi, formatMoney, parseImporto, supabase, caricaEconomia, buttonSecondary,
    },
    analisi: {
      titolo: 'Carica / Analizza documento',
      progressoAnalisiDocumento,
      warningsAnalisiDocumento: warningsAnalisiExcel,
      fileAnalisiDocumento, nomeFileAnalisiDocumento, testoEstrattoDocumento,
      importoRilevatoDocumento, vociAnalizzate, onConfermaVoce, inputStyle,
      caricaFileAnalisiDocumento: (file: File) => caricaFileAnalisiDocumento(file, '', true),
      documentInsights: documentInsightsDocumento, onDocumentAction: gestisciAzioneDocumento,
    },
  }}
  fattureFornitori={fattureFornitori}
  richiediStoricoFatture={richiediStoricoFatture}
  righeMaterialiFatture={quote.indice ? soloAziendali(righeMaterialiFatture, quote.indice, 'id') : []}
  righeAttrezzatureFatture={quote.indice ? soloAziendali(righeAttrezzatureFatture, quote.indice, 'id') : []}
  attrezzaturePanelProps={{
    mostraAttrezziCantiere, setMostraAttrezziCantiere, attrezziCantiere, cantiereScheda,
    onElimina: eliminaAttrezzatura,
    modifica: {
      id: attrezzoInModifica,
      apri: preparaModificaAttrezzo,
      chiudi: annullaModificaAttrezzo,
      form: {
        descrizione: descrizioneAttrezzoModifica, setDescrizione: setDescrizioneAttrezzoModifica,
        quantita: quantitaAttrezzoModifica, setQuantita: setQuantitaAttrezzoModifica,
        prezzo: prezzoAttrezzoModifica, setPrezzo: setPrezzoAttrezzoModifica,
        fornitore: fornitoreAttrezzoModifica, setFornitore: setFornitoreAttrezzoModifica,
        data: dataDocumentoAttrezzoModifica, setData: setDataDocumentoAttrezzoModifica,
        nomeFile: nomeFileAttrezzoModifica, setNomeFile: setNomeFileAttrezzoModifica,
        nota: notaAttrezzoModifica, setNota: setNotaAttrezzoModifica,
        salva: salvaModificaAttrezzo,
      },
    },
    inputStyle, buttonPrimary, buttonSecondary, excelTable, excelTh, excelTd, formatMoney,
    form: {
      descrizione: descrizioneAttrezzo, setDescrizione: setDescrizioneAttrezzo,
      quantita: quantitaAttrezzo, setQuantita: setQuantitaAttrezzo,
      prezzo: prezzoAttrezzo, setPrezzo: setPrezzoAttrezzo,
      fornitore: fornitoreAttrezzo, setFornitore: setFornitoreAttrezzo,
      data: dataDocumentoAttrezzo, setData: setDataDocumentoAttrezzo,
      nomeFile: nomeFileAttrezzo, setNomeFile: setNomeFileAttrezzo,
      nota: notaAttrezzo, setNota: setNotaAttrezzo,
      salva: () => aggiungiAttrezzo('manuale'),
    },
  }}
  materialiPanelProps={{
    costiVerificabili: !!proiezione,
    mostraDettaglioMateriali, setMostraDettaglioMateriali, totaleMaterialiEconomia,
    materialiCantiere, cantiereScheda, economiaDataDa, economiaDataA,
    cercaMaterialeManuale, setCercaMaterialeManuale,
    materialeManualeDescrizione, setMaterialeManualeDescrizione,
    materialeManualeQuantita, setMaterialeManualeQuantita,
    materialeManualePrezzo, setMaterialeManualePrezzo,
    materialeManualeFornitore, setMaterialeManualeFornitore,
    materialeManualeNota, setMaterialeManualeNota,
    salvaMaterialeManuale, eliminaMaterialeCantiere, ordinaMateriali,
    ordineMaterialiCampo, ordineMaterialiDirezione,
    excelTable, excelTh, excelTd, inputStyle, buttonPrimary, buttonSecondary, formatMoney,
  }}
  operaiAnagrafica={operaiAnagrafica}
  timbrature={timbrature}
  calcolaOre={calcolaOre}
  calcolaOreNumero={calcolaOreNumero}
  calcolaCostoTimbratura={calcolaCostoTimbratura}
  ordineOperai={ordineOperai}
  setOrdineOperai={setOrdineOperai}
  direzioneOperai={direzioneOperai}
  setDirezioneOperai={setDirezioneOperai}
  excelTable={excelTable}
  excelTh={excelTh}
  excelTd={excelTd}
  economiaDataDa={economiaDataDa}
  setEconomiaDataDa={setEconomiaDataDa}
  economiaDataA={economiaDataA}
  setEconomiaDataA={setEconomiaDataA}
  calcolaTotaleManodoperaCantiere={calcolaTotaleManodoperaCantiere}
  resetFormRapportino={resetFormRapportino}
  preparaModificaRapportinoLocale={(r: Rapportino) => preparaModificaRapportino(r, false)}
  eliminaRapportino={eliminaRapportino}
  generaPdfRapportinoFotografico={stampaRapportinoConFoto}
  rapportinoFormProps={moduloRapportinoCantiere}
  setSezioneAttiva={setSezioneAttiva}
  setSottoSezioneCantieri={setSottoSezioneCantieri}
  togglePaginaAperta={togglePaginaAperta}
  setMostraAttrezziCantiere={setMostraAttrezziCantiere}
  modificaNomeCantiereScheda={modificaNomeCantiereScheda}
  cantiereSelezionatoDaId={cantiereSelezionatoDaId}
  apriQuadernoCantiere={apriQuadernoCantiere}
  quadernoInCaricamento={statoSopralluoghi === undefined || fontiLette.economia === undefined}
  cantiereNomeVisualizzato={cantiereSchedaDerivato}
  materialiCantiere={materialiCantiere}
  mostraDettaglioMateriali={mostraDettaglioMateriali}
  setMostraDettaglioMateriali={setMostraDettaglioMateriali}
  mostraDettaglioManodopera={mostraDettaglioManodopera}
  setMostraDettaglioManodopera={setMostraDettaglioManodopera}
  attrezziCantiere={attrezziCantiere}
  preventivi={preventivi}
  setCantiereIdScheda={setCantiereIdScheda}
  cantiereSelezionatoUnico={cantiereSelezionatoUnico}
  pagineAperte={pagineAperte}
  modalitaMulti={modalitaMulti}
  sezioneAttiva={sezioneAttiva}
  sottoSezioneCantieri={sottoSezioneCantieri}
  cardStyle={cardStyle}
  cantieri={cantieri}
  cantiereScheda={cantiereScheda}
  setCantiereScheda={setCantiereScheda}
  statoCantiere={statoCantiere}
  onCambioStatoVariante={invalidaContrattoEconomia}
  formatMoney={formatMoney}
  parseImporto={parseImporto}
  inputStyle={inputStyle}
  buttonPrimary={buttonPrimary}
  buttonSecondary={buttonSecondary}
  comandoSpostaFoto={comandoSpostaFoto}
  caricaFotoDaInput={caricaFotoDaInput}
  cameraFotoCantiereAttiva={cameraFotoCantiereAttiva}
  setCameraFotoCantiereAttiva={setCameraFotoCantiereAttiva}
  cameraFotoCantiereFullscreen={cameraFotoCantiereFullscreen}
  setCameraFotoCantiereFullscreen={setCameraFotoCantiereFullscreen}
  webcamFotoCantiereRef={webcamFotoCantiereRef}
  scattaFotoCantiere={scattaFotoCantiere}
  rilevaPosizioneFoto={rilevaPosizioneFoto}
  fotoDaCaricare={fotoDaCaricare}
  setFotoDaCaricare={setFotoDaCaricare}
  categoriaFoto={categoriaFoto}
  setCategoriaFoto={setCategoriaFoto}
  categoriaFotoDaSalvare={categoriaFotoDaSalvare}
  setCategoriaFotoDaSalvare={setCategoriaFotoDaSalvare}
  popupCategoriaFotoCantiere={popupCategoriaFotoCantiere}
  setPopupCategoriaFotoCantiere={setPopupCategoriaFotoCantiere}
  esportaPdfFotoCantiere={esportaPdfFotoCantiere}
  notaFotoCantiere={notaFotoCantiere}
  setNotaFotoCantiere={setNotaFotoCantiere}
  note={note}
  setNote={setNote}
  avviaDettatura={avviaDettatura}
  fotoCantiere={fotoCantiere}
  rapportini={rapportini}
  setFotoCantiere={setFotoCantiere}
  filtroFotoCantiere={filtroFotoCantiere}
  setFiltroFotoCantiere={setFiltroFotoCantiere}
  fotoCantiereSelezionate={fotoCantiereSelezionate}
  setFotoCantiereSelezionate={setFotoCantiereSelezionate}
  categoriaFotoMultipla={categoriaFotoMultipla}
  setCategoriaFotoMultipla={setCategoriaFotoMultipla}
  aggiornaCategoriaFotoSelezionate={aggiornaCategoriaFotoSelezionate}
  setFotoFullscreen={setFotoFullscreen}
  supabase={supabase}
  fotoStorageBucket={FOTO_CANTIERE_BUCKET}
  statoFoto={statoFoto}
  caricaFotoCantiere={caricaFotoCantiere}
  eliminaFotoCantiere={eliminaFotoCantiere}
  geolocalizzazioneFoto={geolocalizzazioneFoto}
  salvaFotoCantiere={salvaFotoCantiere}
/>
<details data-guida-contesto="ca-scheda" style={{ ...cardStyle, marginTop: 16, border: '1px solid #e2e8f0', borderRadius: 12 }}>
  <summary data-guida="ca-amministrazione" style={{ cursor: 'pointer', color: 'var(--ao-text)', fontWeight: 600 }}>Azioni amministrative</summary>
  <button data-guida="ca-elimina" type="button" style={{ ...buttonSecondary, color: '#b91c1c', border: '1px solid #fecaca', marginTop: 12 }}
    disabled={eliminazioneCantiereInCorso || !cantiereSelezionatoDaId?.id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cantiereSelezionatoDaId.id)}
    onClick={() => { if (cantiereSelezionatoDaId?.id) eliminaCantiere(cantiereSelezionatoDaId.nome, cantiereSelezionatoDaId.id) }}>
    Elimina definitivamente
  </button>
</details>
</>
)}
{esitoEliminazioneCantiere && <p role="status" style={{ color: '#334155', padding: 12 }}>{esitoEliminazioneCantiere}</p>}
{esitoPreflight && <PreflightEliminazioneDialog esito={esitoPreflight}
  onChiudi={() => setEsitoPreflight(null)}
  onSegnaConcluso={esitoPreflight.entita === 'cantiere' ? () => {
    const c = cantieri.find(c => c.id === esitoPreflight.id)
    if (!c) return
    preparaModificaRegistroCantiere(c)
    setCantiereRegistroConcluso(true)
    setSezioneAttiva('cantieri')
    setSottoSezioneCantieri('elenco')
    setEsitoPreflight(null)
  } : undefined} />}
{eliminazioneCantiere && (
  <dialog ref={dialogEliminazioneCantiere} aria-labelledby="titolo-eliminazione-cantiere" aria-describedby="descrizione-eliminazione-cantiere"
    onCancel={event => { event.preventDefault(); chiudiEliminazioneCantiere() }}
    style={{ border: '1px solid #cbd5e1', borderRadius: 16, padding: 24, maxWidth: 520, width: 'calc(100% - 32px)', boxSizing: 'border-box', color: '#0f172a' }}>
    <h2 id="titolo-eliminazione-cantiere" style={{ marginTop: 0 }}>Elimina definitivamente il cantiere?</h2>
    <p style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{eliminazioneCantiere.nome}</p>
    {eliminazioneCantiere.fase === 1 ? (
      <>
        <p id="descrizione-eliminazione-cantiere">Verifica completata: il cantiere può essere eliminato. L'operazione è irreversibile. Verranno eliminati SAL, preventivi, varianti, rapportini, foto e gli altri dati operativi appartenenti al cantiere. Documenti contabili obbligatori e dati condivisi saranno conservati. I file esclusivi saranno rimossi successivamente dal servizio di pulizia.</p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
          <button type="button" style={buttonSecondary} disabled={eliminazioneCantiereInCorso} onClick={chiudiEliminazioneCantiere}>Annulla</button>
          <button type="button" ref={continuaEliminazioneCantiere} style={buttonSecondary} disabled={eliminazioneCantiereInCorso}
            onClick={() => setEliminazioneCantiere(corrente => corrente ? { ...corrente, fase: 2 } : null)}>Continua</button>
        </div>
      </>
    ) : (
      <>
        <p id="descrizione-eliminazione-cantiere">Per confermare, scrivi ELIMINA.</p>
        <label htmlFor="conferma-eliminazione-cantiere">Conferma eliminazione</label>
        <input id="conferma-eliminazione-cantiere" ref={inputConfermaCantiere} value={testoConfermaCantiere}
          onChange={event => setTestoConfermaCantiere(event.target.value)} disabled={eliminazioneCantiereInCorso} autoComplete="off" spellCheck={false}
          style={{ ...inputStyle, display: 'block', width: '100%', boxSizing: 'border-box', marginTop: 8, marginBottom: 16 }} />
        {erroreEliminazioneCantiere && <p role="alert" style={{ color: '#b91c1c' }}>{erroreEliminazioneCantiere}</p>}
        {eliminazioneCantiereInCorso && <p role="status">Eliminazione in corso…</p>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
          <button type="button" style={buttonSecondary} disabled={eliminazioneCantiereInCorso} onClick={chiudiEliminazioneCantiere}>Annulla</button>
          <button type="button" disabled={eliminazioneCantiereInCorso || testoConfermaCantiere !== 'ELIMINA'}
            style={{ ...buttonSecondary, background: '#b91c1c', color: '#fff', opacity: eliminazioneCantiereInCorso || testoConfermaCantiere !== 'ELIMINA' ? 0.5 : 1 }}
            onClick={() => void eseguiEliminazioneCantiere()}>Elimina definitivamente</button>
        </div>
      </>
    )}
  </dialog>
)}

{/* ================= CANTIERI - ANALISI DOCUMENTO ================= */}
{vistaCantieriAttiva === 'analisi' && (
 <CantieriAnalisiDocumentoPanel
  cardStyle={cardStyle}
  cantieri={cantieri}
  cantiereAnalisiDocumento={cantiereScheda || ''}
  setCantiereAnalisiDocumento={setCantiereScheda}
  setCantiereIdScheda={setCantiereIdScheda}
  inputStyle={inputStyle}
  buttonSecondary={buttonSecondary}
  buttonPrimary={buttonPrimary}
  progressoAnalisiDocumento={progressoAnalisiDocumento}
  onConfermaVoce={onConfermaVoce}
  warningsAnalisiDocumento={warningsAnalisiExcel}
  caricaFileAnalisiDocumento={caricaFileAnalisiDocumento}
  fileAnalisiDocumento={fileAnalisiDocumento}
  nomeFileAnalisiDocumento={nomeFileAnalisiDocumento}
  testoEstrattoDocumento={testoEstrattoDocumento}
onDocumentAction={gestisciAzioneDocumento}
  importoRilevatoDocumento={importoRilevatoDocumento}
  vociAnalizzate={vociAnalizzate}
/>
)}

 {/* ================= CANTIERI - ECONOMIA CANTIERE ================= */}
{vistaCantieriAttiva === 'economia' && (
<CantieriEconomiaPanel
  cantiereSelezionatoDaId={cantiereSelezionatoDaId}
  rapportini={rapportini}
  rapportinoFormProps={moduloRapportinoCantiere}
  resetFormRapportino={resetFormRapportino}
  preparaModificaRapportinoLocale={(r: Rapportino) => preparaModificaRapportino(r, false)}
  eliminaRapportino={eliminaRapportino}
  generaPdfRapportinoFotografico={stampaRapportinoConFoto}
  scomposizioneEconomiaApprovata={letturaContrattoEconomia?.stato === 'verificato' ? letturaContrattoEconomia.scomposizione : null}
  ritornoAttivita={leggiRitornoFascicolo}
  apriAttivita={idUtenteImpostazioni && cantiereSelezionatoDaId?.id ? (posizioneFascicolo: number) => {
    if (!richiedi('attivita')) return
    setFiltroAttivita({ user: idUtenteImpostazioni, site: cantiereIdSelezionato, posizioneFascicolo })
    setSezioneAttiva('attivita')
  } : undefined}
  contrattoAggiornato={contrattoEconomia}
  costiAttribuibili={costiEconomiaAttribuibili}
  utileGestionale={gestioneSchedaEconomia.utile}
  margineGestionale={gestioneSchedaEconomia.margine}
  accontiGestionali={accontiGestionali}
  residuoGestionale={contrattoEconomia.aggiornato === null || accontiGestionali === null ? null : contrattoEconomia.aggiornato - accontiGestionali}
  progressoAnalisiDocumento={progressoAnalisiDocumento}
  cantiereNomeVisualizzato={cantiereSchedaDerivato}
  setCantiereIdScheda={setCantiereIdScheda}
  cantiereSelezionatoUnico={cantiereSelezionatoUnico}
  cardStyle={cardStyle}
  cantiereScheda={cantiereScheda}
  preventivoCantiere={preventivoCantiere}
  totaleCostiCantiere={totaleCostiCantiere}
  totaleAccontiCantiere={totaleAccontiCantiere}
  residuoDaIncassare={residuoDaIncassare}
  utileCantiere={utileCantiere}
  totaleManodoperaCantiere={totaleManodoperaCantiere}
  totaleMaterialiEconomia={totaleMaterialiEconomia}
  totaleAttrezziEconomia={totaleAttrezziEconomia}
  setMostraDettaglioManodopera={setMostraDettaglioManodopera}
  setMostraDettaglioMateriali={setMostraDettaglioMateriali}
  setMostraDettaglioAttrezzi={setMostraDettaglioAttrezzi}
  cantieri={cantieri}
  setCantiereScheda={setCantiereScheda}
  dragAttivo={dragAttivo}
  setDragAttivo={setDragAttivo}
  caricaFilePreventivo={caricaFilePreventivo}
  handleUploadPreventivo={handleUploadPreventivo}
  inputStyle={inputStyle}
  buttonSecondary={buttonSecondary}
  supabase={supabase}
  caricaCantieri={caricaCantieri}
  mostraPreventiviCantiere={mostraPreventiviCantiere}
  setMostraPreventiviCantiere={setMostraPreventiviCantiere}
  preventivi={preventivi}
  setPreventivi={setPreventivi}
  formatMoney={formatMoney}
  parseImporto={parseImporto}
  caricaEconomia={caricaEconomia}
  salCantiere={salCantiere}
  setSalCantiere={setSalCantiere}
  salDescrizione={salDescrizione}
  setSalDescrizione={setSalDescrizione}
  salImportoPrevisto={salImportoPrevisto}
  setSalImportoPrevisto={setSalImportoPrevisto}
  salPercentuale={salPercentuale}
  setSalPercentuale={setSalPercentuale}
  salNote={salNote}
  setSalNote={setSalNote}
  salvaSalLavorazione={salvaSalLavorazione}
  buttonPrimary={buttonPrimary}
  caricaSalLavorazioni={caricaSalLavorazioni}
  caricaPreventivoLavorazioni={caricaPreventivoLavorazioni}
  prevDescrizione={prevDescrizione}
  setPrevDescrizione={setPrevDescrizione}
  prevQuantita={prevQuantita}
  setPrevQuantita={setPrevQuantita}
  prevPrezzoUnitario={prevPrezzoUnitario}
  setPrevPrezzoUnitario={setPrevPrezzoUnitario}
  prevUnita={prevUnita}
  setPrevUnita={setPrevUnita}
  prevImporto={prevImporto}
  setPrevImporto={setPrevImporto}
  salvaLavorazionePreventivo={salvaLavorazionePreventivo}
  preventivoLavorazioni={preventivoLavorazioni}
  analizzaRigheDocumento={analizzaRigheDocumento}
  mostraConfrontoPdfSal={mostraConfrontoPdfSal}
  setMostraConfrontoPdfSal={setMostraConfrontoPdfSal}
  lavorazioneEditId={lavorazioneEditId}
  setLavorazioneEditId={setLavorazioneEditId}
  lavorazioneEditDescrizione={lavorazioneEditDescrizione}
  setLavorazioneEditDescrizione={setLavorazioneEditDescrizione}
  lavorazioneEditImporto={lavorazioneEditImporto}
  setLavorazioneEditImporto={setLavorazioneEditImporto}
  salLavorazioni={salLavorazioni}
  accontiCantiere={accontiCantiere}
  excelTable={excelTable}
  excelTh={excelTh}
  excelTd={excelTd}
  eliminaSalLavorazione={eliminaSalLavorazione}
  economiaDataDa={economiaDataDa}
  setEconomiaDataDa={setEconomiaDataDa}
  economiaDataA={economiaDataA}
  setEconomiaDataA={setEconomiaDataA}
  statoAcconti={statoAcconti}
  authAccontiDisponibile={authAccontiDisponibile}
  caricaAcconti={caricaAcconti}
  mostraAcconti={mostraAcconti}
  setMostraAcconti={setMostraAcconti}
  descrizioneAcconto={descrizioneAcconto}
  setDescrizioneAcconto={setDescrizioneAcconto}
  importoAcconto={importoAcconto}
  setImportoAcconto={setImportoAcconto}
  dataAcconto={dataAcconto}
  setDataAcconto={setDataAcconto}
  metodoAcconto={metodoAcconto}
  setMetodoAcconto={setMetodoAcconto}
  notaAcconto={notaAcconto}
  setNotaAcconto={setNotaAcconto}
  salvaAcconto={salvaAcconto}
  modificaAcconto={modificaAcconto}
  eliminaAcconto={eliminaAcconto}
  mostraDettaglioManodopera={mostraDettaglioManodopera}
  timbrature={timbrature}
  ordineOperai={ordineOperai}
  setOrdineOperai={setOrdineOperai}
  direzioneOperai={direzioneOperai}
  setDirezioneOperai={setDirezioneOperai}
  calcolaOre={calcolaOre}
  calcolaOreNumero={calcolaOreNumero}
  calcolaCostoTimbratura={calcolaCostoTimbratura}
  mostraDettaglioMateriali={mostraDettaglioMateriali}
  materialiCantiere={materialiCantiere}
  cercaMaterialeManuale={cercaMaterialeManuale}
  setCercaMaterialeManuale={setCercaMaterialeManuale}
  materialeManualeDescrizione={materialeManualeDescrizione}
  setMaterialeManualeDescrizione={setMaterialeManualeDescrizione}
  materialeManualeQuantita={materialeManualeQuantita}
  setMaterialeManualeQuantita={setMaterialeManualeQuantita}
  materialeManualePrezzo={materialeManualePrezzo}
  setMaterialeManualePrezzo={setMaterialeManualePrezzo}
  materialeManualeFornitore={materialeManualeFornitore}
  setMaterialeManualeFornitore={setMaterialeManualeFornitore}
  materialeManualeNota={materialeManualeNota}
  setMaterialeManualeNota={setMaterialeManualeNota}
  salvaMaterialeManuale={salvaMaterialeManuale}
  eliminaMaterialeCantiere={eliminaMaterialeCantiere}
  ordinaMateriali={ordinaMateriali}
  ordineMaterialiCampo={ordineMaterialiCampo}
  ordineMaterialiDirezione={ordineMaterialiDirezione}
  margineCantiere={margineCantiere}
  mostraMaterialiCantiere={mostraMaterialiCantiere}
  setMostraMaterialiCantiere={setMostraMaterialiCantiere}
  eliminaFileDaStorage={eliminaFileDaStorage}
  mostraAttrezziCantiere={mostraAttrezziCantiere}
  setMostraAttrezziCantiere={setMostraAttrezziCantiere}
  attrezziCantiere={attrezziCantiere}
  eliminaAttrezzatura={eliminaAttrezzatura}
  onConfermaVoce={onConfermaVoce}
  warningsAnalisiDocumento={warningsAnalisiExcel}
  caricaFileAnalisiDocumento={caricaFileAnalisiDocumento}
  fileAnalisiDocumento={fileAnalisiDocumento}
  nomeFileAnalisiDocumento={nomeFileAnalisiDocumento}
  testoEstrattoDocumento={testoEstrattoDocumento}
  importoRilevatoDocumento={importoRilevatoDocumento}
  vociAnalizzate={vociAnalizzate}
  comandoSpostaFoto={comandoSpostaFoto}
  caricaFotoDaInput={caricaFotoDaInput}
  cameraFotoCantiereAttiva={cameraFotoCantiereAttiva}
  setCameraFotoCantiereAttiva={setCameraFotoCantiereAttiva}
  cameraFotoCantiereFullscreen={cameraFotoCantiereFullscreen}
  setCameraFotoCantiereFullscreen={setCameraFotoCantiereFullscreen}
  webcamFotoCantiereRef={webcamFotoCantiereRef}
  scattaFotoCantiere={scattaFotoCantiere}
  rilevaPosizioneFoto={rilevaPosizioneFoto}
  fotoDaCaricare={fotoDaCaricare}
  setFotoDaCaricare={setFotoDaCaricare}
  categoriaFoto={categoriaFoto}
  setCategoriaFoto={setCategoriaFoto}
  categoriaFotoDaSalvare={categoriaFotoDaSalvare}
  setCategoriaFotoDaSalvare={setCategoriaFotoDaSalvare}
  popupCategoriaFotoCantiere={popupCategoriaFotoCantiere}
  setPopupCategoriaFotoCantiere={setPopupCategoriaFotoCantiere}
  esportaPdfFotoCantiere={esportaPdfFotoCantiere}
  notaFotoCantiere={notaFotoCantiere}
  setNotaFotoCantiere={setNotaFotoCantiere}
  note={note}
  setNote={setNote}
  avviaDettatura={avviaDettatura}
  fotoCantiere={fotoCantiere}
  setFotoCantiere={setFotoCantiere}
  filtroFotoCantiere={filtroFotoCantiere}
  setFiltroFotoCantiere={setFiltroFotoCantiere}
  fotoCantiereSelezionate={fotoCantiereSelezionate}
  setFotoCantiereSelezionate={setFotoCantiereSelezionate}
  categoriaFotoMultipla={categoriaFotoMultipla}
  setCategoriaFotoMultipla={setCategoriaFotoMultipla}
  aggiornaCategoriaFotoSelezionate={aggiornaCategoriaFotoSelezionate}
  setFotoFullscreen={setFotoFullscreen}
  fotoStorageBucket={FOTO_CANTIERE_BUCKET}
  statoFoto={statoFoto}
  caricaFotoCantiere={caricaFotoCantiere}
  eliminaFotoCantiere={eliminaFotoCantiere}
  geolocalizzazioneFoto={geolocalizzazioneFoto}
  salvaFotoCantiere={salvaFotoCantiere}
  setRegistroTab={setRegistroTab}
  setSezioneAttiva={setSezioneAttiva}
/>
)}

<BackupFoto utente={utente.id} aperto={backupFotoAperto} chiudi={() => setBackupFotoAperto(false)} />

<FotoFullscreenModal
  fotoFullscreen={fotoFullscreen}
  setFotoFullscreen={setFotoFullscreen}
/>

{/* ================= CREA PREVENTIVO ================= */}
{sezioneAttiva === 'creaPreventivo' && (
  <CreaPreventivoPanel db={supabase} cantieri={cantieri} contratti={contrattiBase}
    invalida={id => lettoreContratti?.invalida(id)} chiudi={() => setSezioneAttiva('home')}
    salvato={caricaEconomia} excel={generaExcelDaPreventivoAi} />
)}

{mostraQuaderno3D && <VistaQuaderno3D key={`quaderno-3d:${utente.id}`} chiudi={() => setMostraQuaderno3D(false)} />}
<PianiSicurezza key={`piani-sicurezza:${utente.id}`} utenteId={utente.id} db={supabase} cantieri={cantieri}
  attivo={sezioneAttiva === 'creaPos' ? 'pos' : sezioneAttiva === 'creaPimus' ? 'pimus' : null}
  chiudi={() => setSezioneAttiva('home')} />

{/* ================= PREZZARI ================= */}
{(
  pagineAperte.includes('prezzari') ||
  (!modalitaMulti && sezioneAttiva === 'prezzari')
) && (
  <><ListinoArtecnaPanel supabase={supabase} onSaved={async () => {
    await invalidaCatalogo(supabase, utente.id)
    setVersioneCatalogo(n => n + 1)
  }} />
  <PrezzarioSic24Panel supabase={supabase} />
  <PriceImportPanel supabase={supabase} /></>
)}

<OperaiContainer
  pagineAperte={pagineAperte}
  modalitaMulti={modalitaMulti}
  sezioneAttiva={sezioneAttiva}
  sottoSezioneOperai={sottoSezioneOperai}
  cardStyle={cardStyle}
  operaioInModifica={operaioInModifica}
  annullaModificaOperaio={annullaModificaOperaio}
  salvaModificaOperaio={salvaModificaOperaio}
  nomeOperaioModifica={nomeOperaioModifica}
  setNomeOperaioModifica={setNomeOperaioModifica}
  telefonoOperaioModifica={telefonoOperaioModifica}
  setTelefonoOperaioModifica={setTelefonoOperaioModifica}
  qualificaOperaioModifica={qualificaOperaioModifica}
  setQualificaOperaioModifica={setQualificaOperaioModifica}
  pinOperaioModifica={pinOperaioModifica}
  setPinOperaioModifica={setPinOperaioModifica}
  costoOrarioOperaioModifica={costoOrarioOperaioModifica}
  setCostoOrarioOperaioModifica={setCostoOrarioOperaioModifica}
  statoOperaioModifica={statoOperaioModifica}
  setStatoOperaioModifica={setStatoOperaioModifica}
  notaOperaioModifica={notaOperaioModifica}
  setNotaOperaioModifica={setNotaOperaioModifica}
  nomeOperaio={nomeOperaio}
  setNomeOperaio={setNomeOperaio}
  telefonoOperaio={telefonoOperaio}
  setTelefonoOperaio={setTelefonoOperaio}
  qualificaOperaio={qualificaOperaio}
  setQualificaOperaio={setQualificaOperaio}
  pinOperaio={pinOperaio}
  setPinOperaio={setPinOperaio}
  costoOrarioOperaio={costoOrarioOperaio}
  setCostoOrarioOperaio={setCostoOrarioOperaio}
  aggiungiOperaio={aggiungiOperaio}
  operaiFiltrati={operaiFiltrati}
  badgeStyle={badgeStyle}
  formatMoney={formatMoney}
  preparaModificaOperaio={preparaModificaOperaio}
  cambiaStatoOperaio={cambiaStatoOperaio}
  cambiaAccessoPortale={cambiaAccessoPortale}
  eliminaOperaio={eliminaOperaio}
  buttonPrimary={buttonPrimary}
  buttonSecondary={buttonSecondary}
  timbraturaInModifica={timbraturaInModifica}
  dataTimbraturaModifica={dataTimbraturaModifica}
  setDataTimbraturaModifica={setDataTimbraturaModifica}
  oraEntrataModifica={oraEntrataModifica}
  setOraEntrataModifica={setOraEntrataModifica}
  oraUscitaModifica={oraUscitaModifica}
  setOraUscitaModifica={setOraUscitaModifica}
  setTimbraturaInModifica={setTimbraturaInModifica}
  setStatoTimbraturaModifica={setStatoTimbraturaModifica}
  parseOra={parseOra}
  salvaModificaTimbratura={salvaModificaTimbratura}
  operaioTimbratura={operaioTimbratura}
  setOperaioTimbratura={setOperaioTimbratura}
  cantiereTimbratura={cantiereTimbratura}
  setCantiereTimbratura={setCantiereTimbratura}
  pinTimbratura={pinTimbratura}
  setPinTimbratura={setPinTimbratura}
  operaiAttivi={operaiAttivi}
  cantieri={cantieri}
  timbratureOggi={timbratureOggi}
  timbraEntrataConPin={timbraEntrataConPin}
  timbraUscitaConPin={timbraUscitaConPin}
  eliminaTimbratura={eliminaTimbratura}
  calcolaCostoTimbratura={calcolaCostoTimbratura}
  dataPresenzaManuale={dataPresenzaManuale}
  setDataPresenzaManuale={setDataPresenzaManuale}
  operaioPresenzaManuale={operaioPresenzaManuale}
  setOperaioPresenzaManuale={setOperaioPresenzaManuale}
  cantierePresenzaManuale={cantierePresenzaManuale}
  setCantierePresenzaManuale={setCantierePresenzaManuale}
  oraEntrataManuale={oraEntrataManuale}
  setOraEntrataManuale={setOraEntrataManuale}
  oraUscitaManuale={oraUscitaManuale}
  setOraUscitaManuale={setOraUscitaManuale}
  operaiAnagrafica={operaiAnagrafica}
  aggiungiPresenzaManuale={aggiungiPresenzaManuale}
  dataDa={dataDa}
  setDataDa={setDataDa}
  dataA={dataA}
  setDataA={setDataA}
  cantiereGrafico={cantiereGrafico}
  setCantiereGrafico={setCantiereGrafico}
  inputStyle={inputStyle}
  timbrature={timbrature}
  totaleCostoPeriodo={totaleCostoPeriodo}
  totaleOrePeriodo={totaleOrePeriodo}
  calcolaOre={calcolaOre}
  costoPerCantiereOggi={costoPerCantiereOggi}
  erroreTimbratura={erroreTimbratura}
/>

{/* ================= RAPPORTINI ================= */}
{sezioneAttiva === 'rapportini' && <StatoElencoFoto stato={statoFoto} ricarica={caricaFotoCantiere} />}
{sezioneAttiva === 'rapportini' && (
<RapportiniPanel
    destinazioneNotifica={filtroRapportinoNotifica}
    onRimuoviDestinazione={() => { setRapportinoDaNotifica(null); chiudiScadenzaDaNotifica() }}
    cardStyle={cardStyle}
    rapportiniFiltrati={filtroRapportinoNotifica ? rapportini : rapportiniFiltrati}
    fotoCantiere={fotoCantiere}
    setFotoRapportinoAperte={setFotoRapportinoAperte}
    onNuovoStrutturato={apriNuovoRapportinoStrutturato}
    preparaModificaRapportino={preparaModificaRapportino}
    eliminaRapportino={eliminaRapportino}
    generaPdfRapportinoFotografico={stampaRapportinoConFoto}
    cantiereRapporto={cantiereRapporto}
    setCantiereRapporto={setCantiereRapporto}
    data={data}
    setData={setData}
    note={note}
    setNote={setNote}
    materiali={materiali}
    setMateriali={setMateriali}
    quantitaMateriali={quantitaMateriali}
    setQuantitaMateriali={setQuantitaMateriali}
    costoMateriali={costoMateriali}
    setCostoMateriali={setCostoMateriali}
    salvaRapportino={salvaRapportino}
    aggiornaRapportino={aggiornaRapportino}
    rapportinoInModifica={rapportinoInModifica}
    cantieri={cantieri}
    inputStyle={inputStyle}
    buttonPrimary={buttonPrimary}
    buttonSecondary={buttonSecondary}
    ascoltoRapportino={ascoltoRapportino}
    avviaDettaturaRapportino={avviaDettaturaRapportino}
    fermaDettaturaRapportino={fermaDettaturaRapportino}
    operaiAnagrafica={operaiAnagrafica}
    operaiRapportino={squadraRapportino}
    onChangeOperaiRapportino={cambiaSquadraRapportino}
    onApplicaOperaiRiconosciuti={rapportinoInModifica === null ? applicaProposteOperaiRiconosciutiDesktop : undefined}
    operaiRapportinoDisabilitati={rapportinoInModifica !== null}
    operaiRapportinoTemp={operaiRapportinoTemp}
    setOperaiRapportinoTemp={setOperaiRapportinoTemp}
    setPopupFotoRapportino={setPopupFotoRapportino}
  />
)}

<div hidden={sezioneAttiva !== 'quaderno'}>
 {sezioneAttiva === 'quaderno' && contestoQuadernoCantiere?.archivio && (
   <div style={{ padding: 16, overflowWrap: 'anywhere' }}>
     <button type="button" style={buttonSecondary} onClick={() => tornaAlCantiereDaQuaderno()}>
       <IconaApp nome="ArrowLeft" /> Torna al cantiere
     </button>
     <p><strong>{contestoQuadernoCantiere.nome}</strong> · {statoSopralluoghi && fontiLette.economia
       ? 'Nessun sopralluogo collegato. Scegli un progetto dall’archivio.'
       : 'Collegamenti non verificabili. Puoi scegliere un progetto dall’archivio.'}</p>
   </div>
 )}
 <QuadernoProgettiPanel supabase={supabase} attivo={sezioneAttiva === 'quaderno'} buttonPrimary={buttonPrimary} buttonSecondary={buttonSecondary} />
</div>
{/* ================= SOPRALLUOGHI ================= */}
{sezioneAttiva === 'sopralluoghi' && (
  <SopralluoghiContainer
    onApriPdf={(id: string) => { if (sopralluoghi.some(s => String(s.id) === id)) setPdfSopralluogoId(id) }}
    onApriPreventivo={(id: string) => {
      if (!sopralluoghi.some(s => String(s.id) === id)) return
      const salvato = preventivi.some(p => p.id && String(p.sopralluogo_id) === id)
      if (richiedi(salvato ? 'registro' : 'creaPreventivo')) setPreventivoSopralluogoId(id)
    }}
    key={contestoQuadernoCantiere?.id || 'generale'}
    contestoCantiere={contestoNavigazioneSopralluogo}
    focusSopralluogoDaNotifica={focusSopralluogoDaNotifica}
    tornaAlCantiere={() => {
      if (focusSopralluogoDaNotifica) {
        setSopralluogoDaNotifica(null)
        chiudiScadenzaDaNotifica()
      }
      tornaAlCantiereDaQuaderno(contestoNavigazioneSopralluogo)
    }}
    cardStyle={cardStyle}
    clienteSopralluogo={clienteSopralluogo}
    setClienteSopralluogo={setClienteSopralluogo}
    telefonoSopralluogo={telefonoSopralluogo}
    setTelefonoSopralluogo={setTelefonoSopralluogo}
    indirizzoSopralluogo={indirizzoSopralluogo}
    setIndirizzoSopralluogo={setIndirizzoSopralluogo}
    geolocalizzazioneSopralluogo={geolocalizzazioneSopralluogo}
    setGeolocalizzazioneSopralluogo={setGeolocalizzazioneSopralluogo}
    rilevaGeolocalizzazioneSopralluogo={rilevaGeolocalizzazioneSopralluogo}
    dataSopralluogo={dataSopralluogo}
    setDataSopralluogo={setDataSopralluogo}
    oraSopralluogo={oraSopralluogo}
    setOraSopralluogo={setOraSopralluogo}
    promemoriaSopralluogo={promemoriaSopralluogo}
    setPromemoriaSopralluogo={setPromemoriaSopralluogo}
    tipoLavoroSopralluogo={tipoLavoroSopralluogo}
    setTipoLavoroSopralluogo={setTipoLavoroSopralluogo}
    noteSopralluogo={noteSopralluogo}
    setNoteSopralluogo={setNoteSopralluogo}
    salvaSopralluogo={salvaSopralluogo}
    inputStyle={inputStyle}
    buttonPrimary={buttonPrimary}
    buttonSecondary={buttonSecondary}
    sopralluoghi={contestoNavigazioneSopralluogo
      ? sopralluoghiDelCantiere(cantieri.find(c => c.id === contestoNavigazioneSopralluogo.id) || { id: contestoNavigazioneSopralluogo.id }, sopralluoghi, preventivi)
      : sopralluoghi}
    mostraElencoSopralluoghi={mostraElencoSopralluoghi}
    setMostraElencoSopralluoghi={setMostraElencoSopralluoghi}
    setUltimoSopralluogo={setUltimoSopralluogo}
    setSopralluogoAperto={(record: Sopralluogo | null) => {
      if (sopralluogoDaNotifica) {
        setSopralluogoDaNotifica(null)
        chiudiScadenzaDaNotifica()
      }
      setSopralluogoAperto(record)
    }}
    setFirmaCliente={setFirmaCliente}
    setMostraGestioneFotoSopralluogo={setMostraGestioneFotoSopralluogo}
    setMostraFotoPreventivoSopralluogo={setMostraFotoPreventivoSopralluogo}
    setFotoSopralluoghi={setFotoSopralluoghi}
    eliminaSopralluogo={eliminaSopralluogo}
    supabase={supabase}
    sopralluogoAperto={sopralluogoDaNotifica && sopralluogoDaNotifica.utente !== idUtenteImpostazioni ? null : sopralluogoAperto}
sopralluogoModificaId={sopralluogoModificaId}
    setSopralluogoModificaId={setSopralluogoModificaId}
    coloreStatoSopralluogo={coloreStatoSopralluogo}
    firmaRef={firmaRef}
    mostraFirmaCliente={mostraFirmaCliente}
    setMostraFirmaCliente={setMostraFirmaCliente}
    altezzaFirma={altezzaFirma}
    setAltezzaFirma={setAltezzaFirma}
    coloreFirma={coloreFirma}
    spessoreFirma={spessoreFirma}
    mostraAppuntiSopralluogo={mostraAppuntiSopralluogo}
    setMostraAppuntiSopralluogo={setMostraAppuntiSopralluogo}
    pagineAppunti={pagineAppunti}
    setPagineAppunti={setPagineAppunti}
    paginaFullscreen={paginaFullscreen}
    setPaginaFullscreen={setPaginaFullscreen}
    appuntiRefs={appuntiRefs}
    mostraTavolozzaFirma={mostraTavolozzaFirma}
    setMostraTavolozzaFirma={setMostraTavolozzaFirma}
    setColoreFirma={setColoreFirma}
    setSpessoreFirma={setSpessoreFirma}
    mostraGestioneFotoSopralluogo={mostraGestioneFotoSopralluogo}
    mostraFotoPreventivoSopralluogo={mostraFotoPreventivoSopralluogo}
    setPopupFotoSopralluogo={setPopupFotoSopralluogo}
    fotoSopralluoghi={fotoSopralluoghi}
    fotoSopralluogoSelezionate={fotoSopralluogoSelezionate}
    setFotoSopralluogoSelezionate={setFotoSopralluogoSelezionate}
    setFotoFullscreen={setFotoFullscreen}
    caricaFotoSopralluoghi={caricaFotoSopralluoghi}
    preventivoAiGenerato={preventivoAiGenerato}
    generaPreventivoAiDaSopralluogo={generaPreventivoAiDaSopralluogo}
generaPreventivoDaDocumentoAnalizzato={modelloAiInAggiornamento ? undefined : generaPreventivoDaDocumentoAnalizzato}
generaPreventivoDaSopralluogo={generaPreventivoDaSopralluogo}
    apriPreventivoAiGeneratoInModifica={apriPreventivoAiGeneratoInModifica}
    convertiSopralluogoInCantiere={convertiSopralluogoInCantiere}
    generaPdfSopralluogo={generaPdfSopralluogo}
    popupFotoSopralluogo={popupFotoSopralluogo}
    cameraSopralluogoAttiva={cameraSopralluogoAttiva}
    setCameraSopralluogoAttiva={setCameraSopralluogoAttiva}
    cameraSopralluogoFullscreen={cameraSopralluogoFullscreen}
    setCameraSopralluogoFullscreen={setCameraSopralluogoFullscreen}
    webcamSopralluogoRef={webcamSopralluogoRef}
    scattaFotoSopralluogo={scattaFotoSopralluogo}
    fotoSopralluogoTemp={fotoSopralluogoTemp}
    setFotoSopralluogoTemp={setFotoSopralluogoTemp}
    notaFotoSopralluogo={notaFotoSopralluogo}
    setNotaFotoSopralluogo={setNotaFotoSopralluogo}
    salvaFotoSopralluogo={salvaFotoSopralluogo}
documentIntelligence={{
  verificaRichiesta: vociAnalizzate.some(controlloRichiesto),
  onConfermaVoce,
  progressoAnalisiDocumento: !analisiDiQuestoSopralluogo ? null : progressoAnalisiDocumento?.stato === 'in_corso' && analisiInCorso
    ? progressoAnalisiDocumento.totale ? progressoAnalisiDocumento : { ...progressoAnalisiDocumento, testo: 'Lettura e analisi delle lavorazioni...' }
    : progressoAnalisiDocumento?.stato === 'completata'
      ? { ...progressoAnalisiDocumento, testo: 'Analisi completata — Voci individuate: ' + vociAnalizzate.length }
      : progressoAnalisiDocumento,
  accettaExcel: true,
  warningsAnalisiDocumento: warningsAnalisiExcel,
  documentInsights: analisiDiQuestoSopralluogo ? documentInsightsDocumento : undefined,
  fileAnalisiDocumento: analisiDiQuestoSopralluogo ? fileAnalisiDocumento : null,
  nomeFileAnalisiDocumento: analisiDiQuestoSopralluogo ? nomeFileAnalisiDocumento : '',
  testoEstrattoDocumento,
  importoRilevatoDocumento,
  vociAnalizzate: analisiDiQuestoSopralluogo ? vociAnalizzate : [],
  caricaFileAnalisiDocumento: (file: File) => caricaFileAnalisiDocumento(file, String(sopralluogoAperto?.id || '')),
onDocumentAction: gestisciAzioneDocumento,
  inputStyle,
}}
  />
)}

<PagamentiContainer
  debitoDaNotifica={debitoDaNotifica?.utente === idUtenteImpostazioni ? debitoDaNotifica : undefined}
  pagineAperte={pagineAperte}
  modalitaMulti={modalitaMulti}
  sezioneAttiva={sezioneAttiva}
  sottoSezionePagamenti={sottoSezionePagamenti}

  cardStyle={cardStyle}

  buttonPrimary={buttonPrimary}
  buttonSecondary={buttonSecondary}

  excelTable={excelTable}
  excelTh={excelTh}
  excelTd={excelTd}

  formatMoney={formatMoney}
  calcolaOreNumero={calcolaOreNumero}
  totaleOreOperaio={totaleOreOperaio}
  calcolaOre={calcolaOre}
  calcolaCostoTimbratura={calcolaCostoTimbratura}
  parseOra={parseOra}

  totaleMaturatoOperai={totaleMaturatoOperai}
  totalePagatoOperai={totalePagatoOperai}
  residuoPagamentiOperai={residuoPagamentiOperai}
  scadenzaPagamentiOperai={scadenzaPagamentiOperai}
  statoScadenzaPagamenti={statoScadenzaPagamenti}
  giorniAllaScadenzaPagamenti={giorniAllaScadenzaPagamenti}

  costoOperaiPerCantiere={costoOperaiPerCantiere}
  situazioneCantieri={situazioneCantieri}
  cantieri={cantieri}
  timbrature={timbrature}
  operaiAnagrafica={operaiAnagrafica}
  pagamentiOperai={pagamentiOperai}

  mostraValutazioneFondi={mostraValutazioneFondi}
  setMostraValutazioneFondi={setMostraValutazioneFondi}
  mostraCostiPresenze={mostraCostiPresenze}
  setMostraCostiPresenze={setMostraCostiPresenze}
  mostraRiepilogoOperai={mostraRiepilogoOperai}
  setMostraRiepilogoOperai={setMostraRiepilogoOperai}

  pagamentiDataDa={pagamentiDataDa}
  setPagamentiDataDa={setPagamentiDataDa}
  pagamentiDataA={pagamentiDataA}
  setPagamentiDataA={setPagamentiDataA}

  operaioPagamento={operaioPagamento}
  setOperaioPagamento={setOperaioPagamento}
  importoPagamento={importoPagamento}
  setImportoPagamento={setImportoPagamento}
  dataPagamento={dataPagamento}
  setDataPagamento={setDataPagamento}
  metodoPagamento={metodoPagamento}
  setMetodoPagamento={setMetodoPagamento}
  notaPagamento={notaPagamento}
  setNotaPagamento={setNotaPagamento}

  salvaPagamentoOperaio={salvaPagamentoOperaio}
  preparaPagamentoRapidoOperaio={preparaPagamentoRapidoOperaio}
/>

{/* ================= ECONOMIA GENERALE ================= */}
{(
  pagineAperte.includes('economia') ||
  (!modalitaMulti && sezioneAttiva === 'economia')
) && (
  <EconomiaGeneralePanel
    onApriFattura={id => {
      if (!richiedi('registro')) return
      setSezioneAttiva('registro')
      setRegistroTab('fatture-fornitori')
      if (fatturaApertaId) {
        if (fatturaApertaId !== id) alert('Hai già una fattura aperta. Chiudila prima di aprirne un’altra.')
        return
      }
      void apriFatturaFornitore(id)
    }}
    scadenzaDaNotifica={scadenzaDaNotifica}
    onChiudiScadenzaDaNotifica={chiudiScadenzaDaNotifica}
    onDestinazioneNotificaAssente={tornaAlCentroNotifiche}
    badgeScadenziario={badgeScadenziario}
    onApri={destinazione => {
      if (!richiedi(destinazione === 'pagamenti-operai' ? 'pagamenti' : 'registro') || !richiedi(destinazione)) return
      if (destinazione === 'pagamenti-operai') {
        setSezioneAttiva('pagamenti')
        setSottoSezionePagamenti('operai')
      } else {
        setSezioneAttiva('registro')
        setRegistroTab(destinazione)
      }
    }}
    client={supabase}
    cardStyle={cardStyle}
    fattureEmesse={fattureEmesse}
    fattureFornitori={fattureFornitori}
    accontiCantiere={accontiCantiere}
    cantieri={cantieri}
    speseImpresa={speseImpresa}
    speseVerificabili={!!proiezione}
    formatMoney={formatMoney}
    filtroSpeseImpresa={filtroSpeseImpresa}
    setFiltroSpeseImpresa={setFiltroSpeseImpresa}
    tabellaSpeseImpresaAperta={tabellaSpeseImpresaAperta}
    setTabellaSpeseImpresaAperta={setTabellaSpeseImpresaAperta}
    ordineSpeseCampo={ordineSpeseCampo}
    ordineSpeseDirezione={ordineSpeseDirezione}
    ordinaSpeseImpresa={ordinaSpeseImpresa}
    inputStyle={inputStyle}
    buttonSecondary={buttonSecondary}
    excelTable={excelTable}
    excelTh={excelTh}
    excelTd={excelTd}
  />
)}
{sezioneAttiva === 'sopralluoghi' && pdfSopralluogoId && <PdfSopralluogoFocus key={pdfSopralluogoId} sopralluogo={sopralluoghi.find(s => s.id === pdfSopralluogoId) as Sopralluogo & { id: string }} db={supabase} generaPdf={(s, contesto) => generaPdfSopralluogo(s as Sopralluogo, contesto)} onChiudi={() => setPdfSopralluogoId(null)} />}
{/* ================= REGISTRO ================= */}
{(sezioneAttiva === 'registro' || (sezioneAttiva === 'sopralluoghi' && preventivoSopralluogoId)) && (
  <PreventivoSopralluogoFocus formatMoney={formatMoney} key={preventivoSopralluogoId || 'registro'} sopralluogo={preventivoSopralluogoId ? sopralluoghi.find(s => String(s.id) === preventivoSopralluogoId) : undefined} preventivi={preventivi}
    onChiudi={() => setPreventivoSopralluogoId(null)}
    iniziale={preventivoSopralluogoId ? <SopralluogoAzioniPreventivo sopralluogoAperto={sopralluoghi.find(s => String(s.id) === preventivoSopralluogoId)} preventivoAiGenerato={null} generaPreventivoDaSopralluogo={generaPreventivoDaSopralluogo} generaPreventivoAiDaSopralluogo={generaPreventivoAiDaSopralluogo} apriPreventivoAiGeneratoInModifica={apriPreventivoAiGeneratoInModifica} convertiSopralluogoInCantiere={convertiSopralluogoInCantiere} generaPdfSopralluogo={generaPdfSopralluogo} buttonPrimary={buttonPrimary} soloPreventivo /> : null}>
  {(documentoIngresso) => <RegistroPanel
    key={documentoIngresso?.id || 'registro'}
    documentoIngresso={documentoIngresso}
    apriAnagraficaOperai={() => { setSezioneAttiva('operai'); setSottoSezioneOperai('anagrafica') }}
    apriElencoCantieri={() => { setSezioneAttiva('cantieri'); setSottoSezioneCantieri('elenco') }}
    setSezioneAttiva={setSezioneAttiva}
    ricaricaPreventivi={caricaEconomia}
    preventivoOccupato={preventivoOccupato}
  sezioneAttiva={preventivoSopralluogoId ? 'registro' : sezioneAttiva}
  registroTab={preventivoSopralluogoId ? 'preventivi' : registroTab}
  setRegistroTab={setRegistroTab}
  registroCerca={registroCerca}
  setRegistroCerca={setRegistroCerca}
  registroFiltroDataDa={registroFiltroDataDa}
  setRegistroFiltroDataDa={setRegistroFiltroDataDa}
  registroFiltroDataA={registroFiltroDataA}
  setRegistroFiltroDataA={setRegistroFiltroDataA}
  setRegistroFiltroNome={setRegistroFiltroNome}
  registroFiltroCantiere={registroFiltroCantiere}
  setRegistroFiltroCantiere={setRegistroFiltroCantiere}
  cantieriRegistroDisponibili={cantieriRegistroDisponibili}
salvaRevisionePreventivoAi={salvaRevisionePreventivoAi}

  cantieri={cantieri}
  statoCantieri={statoCantieri}
  preventivi={preventivi}
  rapportini={rapportini}
  timbratureFiltrateRegistro={timbratureFiltrateRegistro}
  pagamentiOperai={pagamentiOperai}

  fattureFornitori={fattureFornitori}
  fattureOrdinate={fattureOrdinate}
  righeFatturaDaAssegnare={righeFatturaDaAssegnare}
  righeFatturaAperta={righeFatturaAperta}
 

  mostraRevisionePreventivoAi={mostraRevisionePreventivoAi}
  mostraRegistroPreventiviCaricati={mostraRegistroPreventiviCaricati}
  setMostraRegistroPreventiviCaricati={setMostraRegistroPreventiviCaricati}

  cantiereRegistroEdit={cantiereRegistroEdit}
  cantiereRegistroNome={cantiereRegistroNome}
  setCantiereRegistroNome={setCantiereRegistroNome}
  cantiereRegistroPreventivo={cantiereRegistroPreventivo}
  setCantiereRegistroPreventivo={setCantiereRegistroPreventivo}
  cantiereRegistroInizio={cantiereRegistroInizio}
  setCantiereRegistroInizio={setCantiereRegistroInizio}
  cantiereRegistroFine={cantiereRegistroFine}
  setCantiereRegistroFine={setCantiereRegistroFine}
  cantiereRegistroConcluso={cantiereRegistroConcluso}
  setCantiereRegistroConcluso={setCantiereRegistroConcluso}

  preventivoRegistroEdit={preventivoRegistroEdit}
  setPreventivoRegistroEdit={setPreventivoRegistroEdit}
  preventivoRegistroCantiere={preventivoRegistroCantiere}
  setPreventivoRegistroCantiere={setPreventivoRegistroCantiere}
  preventivoRegistroNomeFile={preventivoRegistroNomeFile}
  setPreventivoRegistroNomeFile={setPreventivoRegistroNomeFile}
  preventivoRegistroImporto={preventivoRegistroImporto}
  setPreventivoRegistroImporto={setPreventivoRegistroImporto}
  preventivoRegistroNote={preventivoRegistroNote}
  setPreventivoRegistroNote={setPreventivoRegistroNote}

  rapportinoRegistroEdit={rapportinoRegistroEdit}
  rapportinoRegistroData={rapportinoRegistroData}
  setRapportinoRegistroData={setRapportinoRegistroData}
  rapportinoRegistroCantiere={rapportinoRegistroCantiere}
  setRapportinoRegistroCantiere={setRapportinoRegistroCantiere}
  rapportinoRegistroOperaio={rapportinoRegistroOperaio}
  setRapportinoRegistroOperaio={setRapportinoRegistroOperaio}
  rapportinoRegistroOre={rapportinoRegistroOre}
  setRapportinoRegistroOre={setRapportinoRegistroOre}
  rapportinoRegistroDescrizione={rapportinoRegistroDescrizione}
  setRapportinoRegistroDescrizione={setRapportinoRegistroDescrizione}

  timbraturaRegistroEdit={timbraturaRegistroEdit}
  timbraturaRegistroData={timbraturaRegistroData}
  setTimbraturaRegistroData={setTimbraturaRegistroData}
  timbraturaRegistroOperaio={timbraturaRegistroOperaio}
  setTimbraturaRegistroOperaio={setTimbraturaRegistroOperaio}
  timbraturaRegistroCantiere={timbraturaRegistroCantiere}
  setTimbraturaRegistroCantiere={setTimbraturaRegistroCantiere}
  timbraturaRegistroEntrata={timbraturaRegistroEntrata}
  setTimbraturaRegistroEntrata={setTimbraturaRegistroEntrata}
  timbraturaRegistroUscita={timbraturaRegistroUscita}
  setTimbraturaRegistroUscita={setTimbraturaRegistroUscita}
  timbraturaRegistroPausa={timbraturaRegistroPausa}
  setTimbraturaRegistroPausa={setTimbraturaRegistroPausa}

  pagamentoOperaioRegistroEdit={pagamentoOperaioRegistroEdit}
  pagamentoOperaioRegistroNome={pagamentoOperaioRegistroNome}
  setPagamentoOperaioRegistroNome={setPagamentoOperaioRegistroNome}
  pagamentoOperaioRegistroImporto={pagamentoOperaioRegistroImporto}
  setPagamentoOperaioRegistroImporto={setPagamentoOperaioRegistroImporto}
  pagamentoOperaioRegistroData={pagamentoOperaioRegistroData}
  setPagamentoOperaioRegistroData={setPagamentoOperaioRegistroData}
  pagamentoOperaioRegistroMetodo={pagamentoOperaioRegistroMetodo}
  setPagamentoOperaioRegistroMetodo={setPagamentoOperaioRegistroMetodo}
  pagamentoOperaioRegistroNota={pagamentoOperaioRegistroNota}
  setPagamentoOperaioRegistroNota={setPagamentoOperaioRegistroNota}

  ordinaRegistro={ordinaRegistro}
  ordinaCantieriCampo={ordinaCantieriCampo}
  ordinaCantieriDirezione={ordinaCantieriDirezione}
  setOrdinaCantieriCampo={setOrdinaCantieriCampo}
  setOrdinaCantieriDirezione={setOrdinaCantieriDirezione}
  ordinaPreventiviCampo={ordinaPreventiviCampo}
  ordinaPreventiviDirezione={ordinaPreventiviDirezione}
  setOrdinaPreventiviCampo={setOrdinaPreventiviCampo}
  setOrdinaPreventiviDirezione={setOrdinaPreventiviDirezione}
  ordinaRapportiniCampo={ordinaRapportiniCampo}
  ordinaRapportiniDirezione={ordinaRapportiniDirezione}
  setOrdinaRapportiniCampo={setOrdinaRapportiniCampo}
  setOrdinaRapportiniDirezione={setOrdinaRapportiniDirezione}
  ordinaTimbratureCampo={ordinaTimbratureCampo}
  ordinaTimbratureDirezione={ordinaTimbratureDirezione}
  setOrdinaTimbratureCampo={setOrdinaTimbratureCampo}
  setOrdinaTimbratureDirezione={setOrdinaTimbratureDirezione}
  ordinaPagamentiCampo={ordinaPagamentiCampo}
  ordinaPagamentiDirezione={ordinaPagamentiDirezione}
  setOrdinaPagamentiCampo={setOrdinaPagamentiCampo}
  setOrdinaPagamentiDirezione={setOrdinaPagamentiDirezione}

  operaiAnagrafica={operaiAnagrafica}
  calcolaOre={calcolaOre}
  calcolaCostoTimbratura={calcolaCostoTimbratura}
  calcolaOreTimbratura={calcolaOreTimbratura}
  parseImporto={parseImporto}
  formatMoney={formatMoney}

  salvaModificaRegistroCantiere={salvaModificaRegistroCantiere}
  annullaModificaRegistroCantiere={annullaModificaRegistroCantiere}
  preparaModificaRegistroCantiere={preparaModificaRegistroCantiere}
  eliminaCantiere={eliminaCantiere}

  generaExcelDaPreventivoAi={generaExcelDaPreventivoAi}
  approvaPreventivoAiECreaCantiere={approvaPreventivoAiECreaCantiere}
  salvaModificaRegistroPreventivo={salvaModificaRegistroPreventivo}
  eliminaPreventivoCantiere={eliminaPreventivoCantiere}

  salvaModificaRegistroRapportino={salvaModificaRegistroRapportino}
  annullaModificaRegistroRapportino={annullaModificaRegistroRapportino}
  preparaModificaRegistroRapportino={preparaModificaRegistroRapportino}
  eliminaRapportino={eliminaRapportino}

  salvaModificaRegistroTimbratura={salvaModificaRegistroTimbratura}
  annullaModificaRegistroTimbratura={annullaModificaRegistroTimbratura}
  preparaModificaRegistroTimbratura={preparaModificaRegistroTimbratura}
  eliminaTimbratura={eliminaTimbratura}

  salvaModificaRegistroPagamentoOperaio={salvaModificaRegistroPagamentoOperaio}
  annullaModificaRegistroPagamentoOperaio={annullaModificaRegistroPagamentoOperaio}
  preparaModificaRegistroPagamentoOperaio={preparaModificaRegistroPagamentoOperaio}
  eliminaPagamentoOperaio={eliminaPagamentoOperaio}

  messaggioAi={messaggioAi}
  descrizionePreventivoAi={descrizionePreventivoAi}
  setDescrizionePreventivoAi={setDescrizionePreventivoAi}
  vociPreventivoAi={vociPreventivoAi}
  setVociPreventivoAi={setVociPreventivoAi}
  vociPreventivoAiOriginali={vociPreventivoAiOriginali}
  setVociPreventivoAiOriginali={setVociPreventivoAiOriginali}
  preventivoAiGenerato={preventivoAiGenerato}
  setPreventivoAiGenerato={setPreventivoAiGenerato}
  versioneCatalogo={versioneCatalogo}
  memoriaRiferimento={memoriaPrezziValidi}
  calcolaMediaPrezziSimili={calcolaMediaPrezziSimili}
  verificaPrezzoAnomalo={verificaPrezzoAnomalo}
  miglioraVocePreventivoAi={miglioraVocePreventivoAi}
  salvaInMemoriaPrezzi={salvaInMemoriaPrezzi}
  generaExcelDefinitivoPreventivoAi={generaExcelDefinitivoPreventivoAi}
  setMostraRevisionePreventivoAi={setMostraRevisionePreventivoAi}

  fatturaXmlOriginale={fatturaTipoFile === 'xml' ? fatturaTestoOriginale : undefined}
  fatturaNomeFile={fatturaNomeFile}
  fatturaFornitore={fatturaFornitore}
  fatturaPartitaIva={fatturaPartitaIva}
  fatturaNumero={fatturaNumero}
  fatturaData={fatturaData}
  cantiereMassivoFattura={cantiereMassivoFattura}
  categoriaMassivaFattura={categoriaMassivaFattura}
  statoRegistroFornitori={statoRegistroFornitori}
  aggiornaRegistroFornitori={aggiornaElencoConQuote}
  filtroFattureFornitore={filtroFattureFornitore}
  setFiltroFattureFornitore={setFiltroFattureFornitore}
  setFiltroFattureStato={setFiltroFattureStato}
  filtroFattureStato={filtroFattureStato}
  fatturaApertaId={fatturaApertaId}
  nascondiCantieriConclusiFatture={nascondiCantieriConclusiFatture}
  larghezzaDescrizioneFattura={larghezzaDescrizioneFattura}

  setFatturaFornitore={setFatturaFornitore}
  setFatturaPartitaIva={setFatturaPartitaIva}
  setFatturaNumero={setFatturaNumero}
  setFatturaData={setFatturaData}
  setFatturaTotale={setFatturaTotale}
  setFatturaNomeFile={setFatturaNomeFile}
  setFatturaTipoFile={setFatturaTipoFile}
  setFatturaTestoOriginale={setFatturaTestoOriginale}
  setRigheFatturaDaAssegnare={setRigheFatturaDaAssegnare}
  setRigheFatturaAperta={setRigheFatturaAperta}
  setCantiereMassivoFattura={setCantiereMassivoFattura}
  setCategoriaMassivaFattura={setCategoriaMassivaFattura}
  setFatturaApertaId={setFatturaApertaId}
  setNascondiCantieriConclusiFatture={setNascondiCantieriConclusiFatture}
  setLarghezzaDescrizioneFattura={setLarghezzaDescrizioneFattura}

  caricaFatturaXml={caricaFatturaXml}
  caricaFatturaPdf={caricaFatturaPdf}
  caricaFattureFornitori={caricaFattureFornitori}
  importaFatturaSilenziosa={importaFatturaSilenziosa}
  numeroXml={numeroXml}
  salvaFatturaFornitore={salvaFatturaFornitore}
  ordineFatture={ordineFatture}
  ordinaFatture={ordinaFatture}
  apriFatturaFornitore={apriFatturaFornitore}
  eliminaFatturaFornitore={eliminaFatturaFornitore}
  salvaModificheFatturaAperta={salvaModificheFatturaAperta}

  fattureEmesseOrdinate={fattureEmesseOrdinate}
  filtroFattureEmesse={filtroFattureEmesse}
  setFiltroFattureEmesse={setFiltroFattureEmesse}
  setNuovaFatturaEmessa={setNuovaFatturaEmessa}
  setPopupNuovaFatturaEmessa={setPopupNuovaFatturaEmessa}
  setFatturaEmessaAperta={setFatturaEmessaAperta}
  caricaFatturaEmessaPdf={caricaFatturaEmessaPdf}
  caricaFatturaEmessaXml={caricaFatturaEmessaXml}
  caricaFattureEmesse={caricaFattureEmesse}
  ordinaFattureEmesse={ordinaFattureEmesse}

  popupNuovaFatturaEmessa={popupNuovaFatturaEmessa}
  nuovaFatturaEmessa={nuovaFatturaEmessa}
  salvaNuovaFatturaEmessa={salvaNuovaFatturaEmessa}
  fatturaEmessaAperta={fatturaEmessaAperta}
  aggiornaFatturaEmessa={aggiornaFatturaEmessa}
  eliminaFatturaEmessa={eliminaFatturaEmessa}

  cardStyle={cardStyle}
  inputStyle={inputStyle}
  excelBox={excelBox}
  excelToolbar={excelToolbar}
  excelTable={excelTable}
  excelTh={excelTh}
  excelTd={excelTd}
  excelInput={excelInput}
  buttonPrimary={buttonPrimary}
  buttonSecondary={buttonSecondary}
/>}
  </PreventivoSopralluogoFocus>
)}

{/* ================= AGENDA / TIME ENGINE ================= */}
{idUtenteImpostazioni && sezioneAttiva === 'agenda' && (
  <AgendaContainer avvioRegistro={agendaRegistro.avvio}
    onApriIntervento={chiamate.disponibile ? chiamate.apri : undefined}
    onApriManutenzione={chiamate.disponibile ? (id,scadenza)=>{
      if (!richiedi('registro') || !richiedi('fatture-fornitori') || !richiedi('manutenzioni')) return
      agendaRegistro.seleziona(id,scadenza)
      setSezioneAttiva('registro')
      setRegistroTab('manutenzioni')
      setMenuAperto(null)
    } : undefined}
    onApriAttivita={consentita('attivita') ? id=>{
    setFiltroAttivita({user:idUtenteImpostazioni,site:'',focus:id})
    if(modalitaMulti)setPagineAperte(prev=>prev.includes('attivita')?prev:[...prev,'attivita'])
    setSezioneAttiva('attivita')
  } : undefined} key={idUtenteImpostazioni} user={idUtenteImpostazioni} operai={operaiAnagrafica}
    attivitaDaNotifica={agendaDaNotifica?.utente === idUtenteImpostazioni ? agendaDaNotifica?.id : undefined}
    sopralluoghi={sopralluoghi}
    cantieri={cantieri}
    preventivi={preventivi}
    cardStyle={cardStyle}
    buttonPrimary={buttonPrimary}
    buttonSecondary={buttonSecondary}
  />
)}

{/* ================= ATTIVITÀ ================= */}
{sezioneAttiva === 'attivita' && origineFascicolo?.id && (
  <IntestazioneSezioneFascicolo cantiere={origineFascicolo.nome} torna={() => {
    ritornoAttivitaFascicolo.current = filtroAttivita?.posizioneFascicolo ?? null
    setCantiereIdScheda(origineFascicolo.id ?? '')
    setCantiereScheda(origineFascicolo.nome)
    setSottoSezioneCantieri('economia')
    setSezioneAttiva('cantieri')
    setFiltroAttivita(null)
  }} />
)}
{(
  editorDaAttivita || pagineAperte.includes('attivita') ||
  ((!modalitaMulti || !!origineFascicolo) && sezioneAttiva === 'attivita')
) && <AttivitaPanel user={idUtenteImpostazioni} cantieri={cantieri} operai={operaiAnagrafica}
  actuals={fontiCosti.rapportini && fontiCosti.timbrature && fontiCosti.operai
    ? reportHours(rapportini, timbrature, operaiAnagrafica, cantieri)
    : undefined}
  key={(idUtenteImpostazioni||'')+':'+(filtroAttivita?.focus||filtroAttivita?.site||'')}
  focusId={filtroAttivita?.user===idUtenteImpostazioni?filtroAttivita?.focus:undefined}
  initialSite={filtroAttivita?.user===idUtenteImpostazioni?filtroAttivita?.site:undefined}
  reportOpen={editorDaAttivita}
  openReport={consentita('rapportini') ? (task,daAttivita)=>{
    if(!idUtenteImpostazioni||editorRapportinoDesktop||rapportinoInModifica||task.absence)return false
    setRapportinoDaNotifica(null)
    setMenuAperto(null)
    setEditorRapportinoDesktop({
      utenteOrigine:idUtenteImpostazioni,daAttivita,data:task.day,
      cantiereId:task.site&&cantieri.some(c=>c.id===task.site)?task.site:undefined,
    })
    setSezioneAttiva('rapportini')
    return true
  } : undefined}
  openAgenda={consentita('agenda') ? apriAgendaDaNotifica : undefined}
  openSite={id=>{
    const c=cantieri.find(t=>t.id===id)
    if(!c)return
    setCantiereIdScheda(id)
    setCantiereScheda(c.nome)
    setSottoSezioneCantieri('scheda')
    if(modalitaMulti)setPagineAperte(prev=>prev.includes('cantieri-scheda')?prev:[...prev,'cantieri-scheda'])
    setSezioneAttiva('cantieri')
  }}
/>}
 </main>
 </QuotePersonali.Provider>
 </ContestoChiamate.Provider>
    </div>
 </Festivi>
  )
}
