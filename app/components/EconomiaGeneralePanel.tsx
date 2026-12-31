'use client'

import { AggiornamentoEconomia } from '../design-system/AggiornamentoEconomia'
import { CantieriGestione } from '../design-system/useGestione'
import { useMemo, useRef, useState, type CSSProperties, type Dispatch, type SetStateAction } from 'react'

import { SezioneAutomezzi } from '../design-system/DashboardEconomia'
import CostiAutomezzi from './CostiAutomezzi'
import CostiFornitoriRettificati from './CostiFornitoriRettificati'
import RiepilogoDittaPanel, { type DestinazioneEconomia } from './RiepilogoDittaPanel'
import CostiGeneraliImpresaSummary, { type SpesaImpresa } from './CostiGeneraliImpresaSummary'
import VistaOperativa from './VistaOperativa'
import type { ClientAttribuzioni } from '../engines/contabilita-ditta/attribuzioni'
import type { ClientLettura } from '../engines/contabilita-ditta/lettura'
import EconomiaSpeseImpresaPanel from './EconomiaSpeseImpresaPanel'
import ScadenziarioPersistentePanel from './ScadenziarioPersistentePanel'
import type { ClientDocumentiFiscali } from '../engines/contabilita-ditta/documentiFiscali'
import IncassiFatturazionePanel from './IncassiFatturazionePanel'
import BluenextIntegrato from './BluenextIntegrato'
import type { LetturaContiIncassi } from '../engines/contabilita-ditta/contiDaVerificare'
import { periodoPreset } from '../engines/contabilita-ditta/riepilogo'

type Props = {
  scadenzaDaNotifica?: string
  onChiudiScadenzaDaNotifica?: () => void
  onDestinazioneNotificaAssente?: () => void
  badgeScadenziario?: number
  onApriFattura?: (id: string) => void
  onApri?: (destinazione: DestinazioneEconomia) => void
  client: ClientLettura & ClientAttribuzioni & Partial<Pick<ClientDocumentiFiscali, 'storage'>>
  cardStyle: CSSProperties
  fattureEmesse: unknown[]
  fattureFornitori: unknown[]
  accontiCantiere: unknown[]
  cantieri: unknown[]
  speseImpresa: SpesaImpresa[]
  speseVerificabili?: boolean
  formatMoney: (n: number) => string
  filtroSpeseImpresa: string
  setFiltroSpeseImpresa: Dispatch<SetStateAction<string>>
  tabellaSpeseImpresaAperta: boolean
  setTabellaSpeseImpresaAperta: Dispatch<SetStateAction<boolean>>
  ordineSpeseCampo: string
  ordineSpeseDirezione: 'asc' | 'desc'
  ordinaSpeseImpresa: (campo: string) => void
  inputStyle: CSSProperties
  buttonSecondary: CSSProperties
  excelTable: CSSProperties
  excelTh: CSSProperties
  excelTd: CSSProperties
}

export default function EconomiaGeneralePanel({
  client,
  cantieri,
  scadenzaDaNotifica,
  onChiudiScadenzaDaNotifica,
  onDestinazioneNotificaAssente,
  badgeScadenziario,
  onApri,
  onApriFattura,
  fattureFornitori,
  cardStyle,
  speseImpresa,
  speseVerificabili = true,
  formatMoney,
  filtroSpeseImpresa,
  setFiltroSpeseImpresa,
  tabellaSpeseImpresaAperta,
  setTabellaSpeseImpresaAperta,
  ordineSpeseCampo,
  ordineSpeseDirezione,
  ordinaSpeseImpresa,
  inputStyle,
  buttonSecondary,
  excelTable,
  excelTh,
  excelTd,
}: Props) {
  const [costiAperti, setCostiAperti] = useState(false)
  const [scadenziarioAperto, setScadenziarioAperto] = useState(false)
  const [contiIncassi, setContiIncassi] = useState<LetturaContiIncassi | null>(null)
  const [periodoComune, setPeriodoComune] = useState(() => periodoPreset('anno', new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())))
  const listaCantieri = useMemo(() => cantieri.flatMap(c => {
    if (!c || typeof c !== 'object' || !('id' in c) || !('nome' in c) || typeof c.id !== 'string' || typeof c.nome !== 'string') return []
    return [{ id: c.id, nome: c.nome }]
  }), [cantieri])
  const ritornoCostiRef = useRef<HTMLButtonElement | null>(null)
  return (
    <div style={cardStyle}>
      <AggiornamentoEconomia>
      <CantieriGestione.Provider value={listaCantieri}>
      <SezioneAutomezzi.Provider value={
        <CostiAutomezzi client={client} periodo={periodoComune} fatture={fattureFornitori}
          apriFattura={onApriFattura} apriRegistro={onApri && (() => onApri('fatture-fornitori'))} />
      }>
      <RiepilogoDittaPanel client={client} onPeriodo={setPeriodoComune} importazioneMassiva={<BluenextIntegrato client={client} cantieri={Object.fromEntries(listaCantieri.map(c => [c.id, c.nome]))} onAggiorna={() => { window.dispatchEvent(new Event('artecna-fatture-emesse-aggiornate')); window.dispatchEvent(new Event('artecna-incassi-lordi-aggiornati')) }} />} contiIncassi={contiIncassi?.origine === client ? contiIncassi : null} onApri={onApri} onApriScadenziario={() => setScadenziarioAperto(true)} rigaCostiGenerali={
        !speseVerificabili ? <tr><th scope="row">Costi generali impresa</th><td colSpan={3}>Non verificabili</td></tr> :
        <CostiGeneraliImpresaSummary speseImpresa={speseImpresa} formatMoney={formatMoney} comeRiga
          onMostraDettaglio={event => { ritornoCostiRef.current = event.currentTarget; setCostiAperti(true) }} />
      } />
      </SezioneAutomezzi.Provider>
      </CantieriGestione.Provider>
      <IncassiFatturazionePanel client={client} onConti={setContiIncassi} periodoComune={periodoComune} compatta />
      <ScadenziarioPersistentePanel client={client} aperto={scadenziarioAperto || Boolean(scadenzaDaNotifica)}
        scadenzaDaNotifica={scadenzaDaNotifica} onDestinazioneNotificaAssente={onDestinazioneNotificaAssente} badgeScadenziario={badgeScadenziario}
        onChiudi={() => { setScadenziarioAperto(false); onChiudiScadenzaDaNotifica?.() }} />
      <details style={{ marginTop: 16 }}><summary style={{ cursor: 'pointer', fontWeight: 600 }}>Costi fornitori assegnati e rettifiche</summary>
        <CostiFornitoriRettificati client={client} />
      </details>
      </AggiornamentoEconomia>
      {costiAperti && speseVerificabili && <VistaOperativa icona="ChartNoAxesCombined" titolo="Costi generali impresa" etichettaRitorno="← Torna a Economia generale"
        onChiudi={() => setCostiAperti(false)} ritornoFocusRef={ritornoCostiRef}>
      <EconomiaSpeseImpresaPanel
        speseImpresa={speseImpresa}
        filtroSpeseImpresa={filtroSpeseImpresa}
        setFiltroSpeseImpresa={setFiltroSpeseImpresa}
        tabellaSpeseImpresaAperta={tabellaSpeseImpresaAperta}
        setTabellaSpeseImpresaAperta={setTabellaSpeseImpresaAperta}
        ordineSpeseCampo={ordineSpeseCampo}
        ordineSpeseDirezione={ordineSpeseDirezione}
        ordinaSpeseImpresa={ordinaSpeseImpresa}
        formatMoney={formatMoney}
        inputStyle={inputStyle}
        buttonSecondary={buttonSecondary}
        excelTable={excelTable}
        excelTh={excelTh}
        excelTd={excelTd}
      />
      </VistaOperativa>}
    </div>
  )
}
