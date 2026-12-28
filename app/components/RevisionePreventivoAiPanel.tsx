'use client'


import { totaleVociExcel, centesimiVariante } from '../engines/preventivo/excel-layout'
import { origineComputo } from '../engines/document-parser/controllo-computo'
import PulsanteGuida from '../guida/PulsanteGuida'
import { IconaApp } from '../design/IconaApp'
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import RiferimentiLocaliPrezzo from './RiferimentiLocaliPrezzo'
import { creaIndiceRiferimentiLocali, riferimentiLocaliDaVerificare } from '../engines/price-resolution/riferimenti-locali'
import { riepilogoPrezziDocumento, statoPrezzoDocumento } from '../engines/price-resolution/proposte-documento'
import RicercaPrezziPreventivo from './RicercaPrezziPreventivo'
import type { VoceBozza } from '../engines/preventivo-generation/revisione-variante'
import { confrontaBozza, creaConfrontoBozza } from '../engines/preventivo-generation/doppioni'
import { voceLibera } from '../engines/preventivo-generation/manuale'
import SceltaPrezzo from './SceltaPrezzo'
import { verificaRipetizioni } from '../engines/price-resolution/scelta-prezzo'
import PriceResolutionSummary from './PriceResolutionSummary'
import { modificaVoceDiagnostica, esitoDiagnosticaVoce } from '../engines/price-resolution/diagnostica-voce'
import PrezzoWebVoce from './PrezzoWebVoce'
import AnalisiPrezzoVoce from './AnalisiPrezzoVoce'
import { applicaAnalisiPrezzo } from '../engines/price-resolution/ai-price-analyst'
import type { EsitoWeb } from '../engines/price-resolution/web-fallback'
import { applicaPrezzoWeb, puoSalvarePrezzoInMemoria } from '../engines/price-resolution/web-fallback'
import type { PriceKnowledgeItem } from '../engines/price-resolution/types'
import type { ContrattoContext, OperazioneIntegrativa } from '../engines/preventivo-generation/contesto'
import {
  formatConfidence,
  getConfidenceBadge,
} from '../engines/confidence'

type EsitoCalcolo =
  | { valore: number; errore?: never }
  | { valore?: never; errore: string }

function calcolaEspressione(input: string): EsitoCalcolo {
  const formula = input.replace(/,/g, '.').replace(/\s+/g, '')
  if (!formula) return { errore: 'Inserisci un calcolo' }
  if (!/^[0-9.+\-*/()]+$/.test(formula)) {
    return { errore: 'Sono ammessi solo numeri e operatori + - * /' }
  }

  let posizione = 0

  const leggiNumero = (): number => {
    const inizio = posizione
    while (/[0-9.]/.test(formula[posizione] || '')) posizione += 1
    const testo = formula.slice(inizio, posizione)
    if (!testo || (testo.match(/\./g) || []).length > 1) {
      throw new Error('Numero non valido')
    }
    const numero = Number(testo)
    if (!Number.isFinite(numero)) throw new Error('Numero non valido')
    return numero
  }

  const leggiFattore = (): number => {
    if (formula[posizione] === '+') {
      posizione += 1
      return leggiFattore()
    }
    if (formula[posizione] === '-') {
      posizione += 1
      return -leggiFattore()
    }
    if (formula[posizione] === '(') {
      posizione += 1
      const valore = leggiEspressione()
      if (formula[posizione] !== ')') throw new Error('Parentesi non chiusa')
      posizione += 1
      return valore
    }
    return leggiNumero()
  }

  const leggiTermine = (): number => {
    let valore = leggiFattore()
    while (formula[posizione] === '*' || formula[posizione] === '/') {
      const operatore = formula[posizione]
      posizione += 1
      const operando = leggiFattore()
      if (operatore === '/' && operando === 0) throw new Error('Divisione per zero')
      valore = operatore === '*' ? valore * operando : valore / operando
    }
    return valore
  }

  function leggiEspressione(): number {
    let valore = leggiTermine()
    while (formula[posizione] === '+' || formula[posizione] === '-') {
      const operatore = formula[posizione]
      posizione += 1
      const operando = leggiTermine()
      valore = operatore === '+' ? valore + operando : valore - operando
    }
    return valore
  }

  try {
    const valore = leggiEspressione()
    if (posizione !== formula.length || !Number.isFinite(valore)) {
      return { errore: 'Formula non valida' }
    }
    return { valore: Number(valore.toFixed(6)) }
  } catch (errore) {
    return {
      errore: errore instanceof Error ? errore.message : 'Formula non valida',
    }
  }
}

const storicoVuoto: readonly PriceKnowledgeItem[] = []

type Props = {
  strumentiBozza?: { voci: readonly VoceBozza[] | null; genera?: () => void }
  assistenzaManuale?: boolean
  modificaBozza?: boolean
  descrizioneSalvata?: boolean
  manuale?: boolean
  storicoRiferimento?: readonly PriceKnowledgeItem[]
  integrativo?: ContrattoContext
  confermaInCorso?: boolean
  messaggioAi: string
  descrizionePreventivoAi: string
  setDescrizionePreventivoAi: (v: string) => void

  vociPreventivoAi: any[]
  setVociPreventivoAi: (v: any[]) => void
  vociPreventivoAiOriginali: any[]

  prezziRiferimento: readonly PriceKnowledgeItem[]
  memoriaRiferimento: readonly PriceKnowledgeItem[]
  calcolaMediaPrezziSimili: (descrizione: string, unitaMisura?: string) => number | null
  verificaPrezzoAnomalo: (descrizione: string, prezzo: number, unitaMisura?: string, media?: number | null) => string

  formatMoney: (v: any) => string
  miglioraVocePreventivoAi: (index: number, applica?: (testo: string) => void) => void | Promise<void>
  salvaInMemoriaPrezzi: (voce: any) => void | Promise<void>
  generaExcelDefinitivoPreventivoAi: () => void | Promise<void | boolean>
salvaRevisionePreventivoAi: () => void | Promise<void>

  preventivoRegistroCantiere: string
  setMostraRevisionePreventivoAi: (v: boolean) => void

  excelTable: CSSProperties
  excelTh: CSSProperties
  excelTd: CSSProperties
  buttonPrimary: CSSProperties
  buttonSecondary: CSSProperties
}

export default function RevisionePreventivoAiPanel({
  strumentiBozza,
  assistenzaManuale = false,
  modificaBozza = false,
  descrizioneSalvata = false,
  manuale = false,
  storicoRiferimento = storicoVuoto,
  integrativo,
  confermaInCorso = false,
  messaggioAi,
  descrizionePreventivoAi,
  setDescrizionePreventivoAi,
  vociPreventivoAi,
  setVociPreventivoAi,
  vociPreventivoAiOriginali,
  prezziRiferimento,
  memoriaRiferimento,
  calcolaMediaPrezziSimili,
  verificaPrezzoAnomalo,
  formatMoney,
  miglioraVocePreventivoAi,
  salvaInMemoriaPrezzi,
  generaExcelDefinitivoPreventivoAi,
salvaRevisionePreventivoAi,
  preventivoRegistroCantiere,
  setMostraRevisionePreventivoAi,
  excelTable,
  excelTh,
  excelTd,
  buttonPrimary,
  buttonSecondary,
}: Props) {
  const [calcolatrice, setCalcolatrice] = useState<{
    indice: number
    formula: string
  } | null>(null)
  const formulaRef = useRef<HTMLInputElement>(null)
  const [webPerVoce, setWebPerVoce] = useState<Record<string, EsitoWeb | null>>({})
  const indiceCalcolatrice = calcolatrice?.indice


  useEffect(() => {
    if (indiceCalcolatrice === undefined) return
    formulaRef.current?.focus()
    formulaRef.current?.select()
  }, [indiceCalcolatrice])

  const undoStackRef = useRef<any[][]>([])
  const redoStackRef = useRef<any[][]>([])
  const vociCorrentiRef = useRef<any[]>(vociPreventivoAi)

  const clonaVoci = (voci: any[]) =>
    JSON.parse(JSON.stringify(voci)) as any[]

  useEffect(() => {
    vociCorrentiRef.current = vociPreventivoAi
  }, [vociPreventivoAi])

  const aggiornaVociConCronologia = (nuoveVoci: any[]) => {
    undoStackRef.current.push(clonaVoci(vociCorrentiRef.current))

    if (undoStackRef.current.length > 100) {
      undoStackRef.current.shift()
    }

    redoStackRef.current = []

    const copiaNuoveVoci = clonaVoci(nuoveVoci).map((v, i) => {
      if (!integrativo || modificaBozza) return v
      const keys = ['descrizione','unita_misura','quantita','prezzo_unitario','operazione','riferimento_preventivo_lavorazione_id']
      return keys.some(k => v[k] !== vociCorrentiRef.current[i]?.[k]) ? { ...v, revisione_confermata: false, da_verificare: true } : v
    })
    vociCorrentiRef.current = copiaNuoveVoci
    setVociPreventivoAi(copiaNuoveVoci)
  }

  const annullaModifica = () => {
    const statoPrecedente = undoStackRef.current.pop()
    if (!statoPrecedente) return

    redoStackRef.current.push(clonaVoci(vociCorrentiRef.current))

    const copiaStatoPrecedente = clonaVoci(statoPrecedente)
    vociCorrentiRef.current = copiaStatoPrecedente
    setVociPreventivoAi(copiaStatoPrecedente)
  }

  const ripristinaModifica = () => {
    const statoSuccessivo = redoStackRef.current.pop()
    if (!statoSuccessivo) return

    undoStackRef.current.push(clonaVoci(vociCorrentiRef.current))

    const copiaStatoSuccessivo = clonaVoci(statoSuccessivo)
    vociCorrentiRef.current = copiaStatoSuccessivo
    setVociPreventivoAi(copiaStatoSuccessivo)
  }

useEffect(() => {
  if (confermaInCorso) return
  const onKeyDown = (event: KeyboardEvent) => {
    const isCtrl = event.ctrlKey || event.metaKey

    if (!isCtrl) return

    if (event.key.toLowerCase() === 'z' && !event.shiftKey) {
      event.preventDefault()
      annullaModifica()
      return
    }

    if (
      event.key.toLowerCase() === 'y' ||
      (event.key.toLowerCase() === 'z' && event.shiftKey)
    ) {
      event.preventDefault()
      ripristinaModifica()
    }
  }

  window.addEventListener('keydown', onKeyDown)

  return () => {
    window.removeEventListener('keydown', onKeyDown)
  }
})

   const subTotale = integrativo ? totaleVociExcel(vociPreventivoAi, true) : vociPreventivoAi.reduce(
    (tot, voce) =>
      tot +
      Number(voce.quantita || 0) *
        Number(voce.prezzo_unitario || 0),
    0
  )

  const priceResolutionStatistics = vociPreventivoAi.reduce((stats, voce) => {
    stats[esitoDiagnosticaVoce(voce)] += 1
    return stats
  }, { resolved: 0, review: 0, unresolved: 0, modified: 0 })

  const mostraPriceResolutionSummary = vociPreventivoAi.length > 0
  const bozzaDocumento = vociPreventivoAi.some(voce => voce.bozzaDocumento)
  const riepilogoBozza = bozzaDocumento ? riepilogoPrezziDocumento(vociPreventivoAi) : undefined
  const suggerimenti = strumentiBozza?.voci
  const confronti = useMemo(() => suggerimenti?.length ? suggerimenti.map(creaConfrontoBozza(vociPreventivoAi)) : [],
    [suggerimenti, vociPreventivoAi])
  function aggiungiSuggerimento(v: VoceBozza) {
    if (confermaInCorso) return
    const correnti = vociCorrentiRef.current
    const verifica = confrontaBozza(v, correnti)
    if (verifica?.tipo === 'presente') return
    if (verifica) {
      const riga = correnti[verifica.numero - 1]
      if (!window.confirm(`Voce ${verifica.numero} già in bozza · ${riga.descrizione} (${riga.quantita} ${riga.unita_misura})\n\nProposta AI · ${v.descrizione} (${v.quantita} ${v.unita_misura})\n\nConfermi che è una lavorazione distinta da aggiungere? Per correggere una misura o un prezzo, annulla e modifica la riga esistente.`)) return
    }
    aggiornaVociConCronologia([...correnti, { ...v, daQuadernoAi: true }])
  }

  const ripetizioni = useMemo(() => verificaRipetizioni(vociPreventivoAi), [vociPreventivoAi])
  const indiceRiferimentiLocali = useMemo(() => creaIndiceRiferimentiLocali(prezziRiferimento, storicoRiferimento, memoriaRiferimento),
    [prezziRiferimento, storicoRiferimento, memoriaRiferimento])
  const riferimentiLocali = useMemo(() => vociPreventivoAi.map(voce =>
    riferimentiLocaliDaVerificare(voce, indiceRiferimentiLocali)), [vociPreventivoAi, indiceRiferimentiLocali])
  const vociConRiferimenti = riferimentiLocali.filter(r => r.length > 0).length

  const esitoCalcolo = calcolatrice
    ? calcolaEspressione(calcolatrice.formula)
    : null

  const apriCalcolatrice = (indice: number) => {
    setCalcolatrice({
      indice,
      formula: String(vociPreventivoAi[indice]?.quantita ?? 0),
    })
  }

  const applicaCalcolo = () => {
    if (!calcolatrice || esitoCalcolo?.valore === undefined) return
    const nuove = vociPreventivoAi.map((voce, indice) =>
      indice === calcolatrice.indice
        ? { ...voce, quantita: esitoCalcolo.valore }
        : voce
    )
    aggiornaVociConCronologia(nuove)
    setCalcolatrice(null)
  }

 const spostaVoce = (indice: number, direzione: -1 | 1) => {
  const destinazione = indice + direzione

  if (
    destinazione < 0 ||
    destinazione >= vociPreventivoAi.length
  ) {
    return
  }

  const nuove = [...vociPreventivoAi]

  ;[nuove[indice], nuove[destinazione]] = [
    nuove[destinazione],
    nuove[indice],
  ]

  aggiornaVociConCronologia(nuove)
}

   return (
    <div className="qw-surface qw-editor"
      style={{
        marginTop: 20,
        padding: 16,
        border: '1px solid var(--ao-border)',
        borderRadius: 'var(--ao-radius)',
        background: 'var(--ao-surface)',
      }}
    >
      <style>{`
        .analisi-prezzo-voce > summary::-webkit-details-marker { display: none; }
        .analisi-prezzo-chevron { display: inline-block; transition: transform 0.15s; }
        .analisi-prezzo-voce[open] > summary .analisi-prezzo-chevron { transform: rotate(90deg); }
      `}</style>
      <h3
        style={{
          fontSize: 28,
          marginBottom: 20,
        }}
      >
        {modificaBozza ? 'Modifica lavorazioni della bozza' : integrativo ? 'Revisione Preventivo Integrativo — delta della Variante' : assistenzaManuale ? 'Lavorazioni e prezzi' : manuale ? 'Preventivo manuale' : 'Revisione preventivo AI'}
      </h3>

      {strumentiBozza && <div style={{margin: '12px 0'}}>
        {strumentiBozza.genera && <>
          <p>Rivedi le voci salvate o aggiungine altre. Il preventivo base resta invariato.</p>
          <button type="button" onClick={strumentiBozza.genera}>Suggerisci voci con AI dal Quaderno e dalla variante</button>
          {confermaInCorso && <p role="status">Operazione in corso…</p>}
        </>}
        {strumentiBozza.voci && <section aria-label="Suggerimenti AI">
          {confronti.length > 0 && <p role="status">
            Già in bozza · {confronti.filter(c => c?.tipo === 'presente').length}
            {' · '}Da confrontare · {confronti.filter(c => c?.tipo === 'possibile').length}
            {' · '}Nuove proposte · {confronti.filter(c => !c).length}
          </p>}
          <p>I suggerimenti non si sommano automaticamente al totale. Aggiungi solo le lavorazioni mancanti.</p>
          {!strumentiBozza.voci.length && <p>Nessuna nuova lavorazione suggerita.</p>}
          {strumentiBozza.voci.map((v, i) => {
            const confronto = confronti[i]
            const presente = confronto?.tipo === 'presente'
            const riga = confronto && vociPreventivoAi[confronto.numero - 1]
            return <div key={i} style={{ marginBlock: 12, overflowWrap: 'anywhere' }}>
              <strong>{v.descrizione}</strong> · {v.quantita} {v.unita_misura} · {v.prezzo_unitario ? formatMoney(v.prezzo_unitario) : 'Da prezzare'} · {v.fonte_prezzo}
              {confronto && riga && <p style={{ marginBlock: 4 }}>
                {presente ? 'Voce' : 'Possibile doppione della voce'} {confronto.numero} · {riga.descrizione} · {riga.quantita} {riga.unita_misura} · {riga.prezzo_unitario ? formatMoney(riga.prezzo_unitario) : 'Da prezzare'}
              </p>}{' '}
              <button data-guida="pr-suggerimento" type="button" disabled={presente || confermaInCorso} onClick={() => aggiungiSuggerimento(v)}>
                {presente ? 'Già in bozza' : confronto ? 'Confronta con la voce ' + confronto.numero : 'Aggiungi alla bozza'}
              </button>
            </div>
          })}
        </section>}
      </div>}
      {mostraPriceResolutionSummary && (
        <div style={{ marginBottom: 16 }}>
          {modificaBozza ? <p role="status"><strong>{vociPreventivoAi.length} voci · {Number.isFinite(subTotale) ? formatMoney(subTotale) : 'Controlla i decimali'}</strong>
            {' · '}{vociPreventivoAi.filter(v => !v.prezzo_unitario || !v.quantita).length} da completare</p>
            : <PriceResolutionSummary statistics={priceResolutionStatistics} bozza={riepilogoBozza} />}
          {vociConRiferimenti > 0 && <p>Voci con riferimenti da confrontare in «Analisi prezzo» · {vociConRiferimenti}</p>}
          {ripetizioni.some(Boolean) && <p role="status">Possibili ripetizioni · {ripetizioni.filter(Boolean).length}. Verifica le righe segnalate prima di confermare.</p>}
        </div>
      )}

           {messaggioAi && (
        <div
          style={{
            marginBottom: 16,
            padding: 12,
            border: '1px solid #bfdbfe',
            borderRadius: 10,
            background: 'var(--ao-soft)',
            color: 'var(--ao-action)',
            fontWeight: 700,
          }}
        >
          {messaggioAi}
        </div>
      )}

      {modificaBozza && descrizioneSalvata && <label htmlFor="testo-integrativo">Descrizione dell’intervento nel Registro · Controlla che le misure corrispondano alle righe.</label>}
      {assistenzaManuale && <label htmlFor="descrizione-preventivo">Descrizione dell’intervento</label>}
      <textarea data-guida="pr-intervento" id={assistenzaManuale ? 'descrizione-preventivo' : modificaBozza ? 'testo-integrativo' : undefined} hidden={modificaBozza && !descrizioneSalvata}
        value={descrizionePreventivoAi}
        onChange={(e) => setDescrizionePreventivoAi(e.target.value)}
        style={{
          width: '100%',
          minHeight: 140,
          padding: 14,
          marginBottom: 15,
          fontSize: 18,
        }}
      />

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          marginBottom: 14,
          flexWrap: 'wrap',
        }}
      >
        <button data-guida="pr-annulla"
          type="button"
          onClick={annullaModifica}
          title="Annulla ultima modifica — Ctrl+Z"
          style={{
            ...buttonSecondary,
            minWidth: 120,
          }}
        >
          Annulla
        </button>

        <button data-guida="pr-ripristina"
          type="button"
          onClick={ripristinaModifica}
          title="Ripristina modifica — Ctrl+Y"
          style={{
            ...buttonSecondary,
            minWidth: 120,
          }}
        >
          Ripristina
        </button>

        <span
          style={{
            fontSize: 14,
            color: 'var(--ao-muted)',
          }}
        >
          Scorciatoie: Ctrl+Z / Ctrl+Y
        </span>
      </div>


      <div className="qw-table-scroll" tabIndex={0} role="region" aria-label="Lavorazioni del preventivo">
      <table className="qw-lines"
        style={{
          ...excelTable,
          width: '100%',
          fontSize: 18,
        }}
      >
        <thead>
          <tr>
            <th style={excelTh}>Descrizione</th>
            <th style={excelTh}>UM</th>
            <th style={excelTh}>Q.tà</th>
            <th style={excelTh}>Prezzo</th>
            <th style={excelTh}>Totale</th>
            {bozzaDocumento && <th style={excelTh}>Stato</th>}
            <th style={excelTh}>Azioni</th>
          </tr>
        </thead>

        <tbody>
          {vociPreventivoAi.map((voce, index) => {
              const media = calcolaMediaPrezziSimili(
                voce.descrizione || '', voce.unita_misura
              )

              const avviso = verificaPrezzoAnomalo(
                voce.descrizione || '',
                Number(voce.prezzo_unitario || 0), voce.unita_misura, media
              )

            const prodotto = Number(voce.quantita || 0) * Number(voce.prezzo_unitario || 0)
            const totale = integrativo ? centesimiVariante(Number(voce.quantita || 0), Number(voce.prezzo_unitario || 0)) / 100 : prodotto

const confidencePercent =
  Number(voce.priceResolution?.confidence || 0) * 100

const confidenceBadge =
  getConfidenceBadge(confidencePercent)

return (
  <Fragment key={index}>
  <tr>

               <td style={excelTd}>
  {manuale && !modificaBozza && <p>Origine prezzo: {voce.fonte_prezzo || 'Inserito manualmente'}
    {voce.riferimento_scelto && <> · Riferimento scelto: {voce.riferimento_scelto.codice} — {voce.riferimento_scelto.fonte} — {formatMoney(voce.riferimento_scelto.prezzo_unitario)} / {voce.riferimento_scelto.unita_misura}</>}
    {voce.priceResolutionInvalidated && ' · Modifica manuale: riferimento originale conservato'}</p>}
  {integrativo && !modificaBozza && <fieldset aria-label={`Operazione voce ${index + 1}`}>
    <label>Tipo operazione<select data-guida="va-operazione" value={voce.operazione || 'nuova'} onChange={e => {
      const operazione = e.target.value as OperazioneIntegrativa
      aggiornaVociConCronologia(vociPreventivoAi.map((v, i) => i === index ? { ...v, operazione,
        riferimento_preventivo_lavorazione_id: operazione === 'nuova' ? null : v.riferimento_preventivo_lavorazione_id,
        quantita: ['riduzione','eliminazione'].includes(operazione) ? -Math.abs(v.quantita) : Math.abs(v.quantita) } : v))
    }}><option value="nuova">Nuova</option><option value="aumento">Aumento</option><option value="riduzione">Riduzione</option><option value="eliminazione">Eliminazione del residuo</option></select></label>
    <label>Voce contrattuale<select data-guida="va-riferimento" disabled={voce.operazione === 'nuova'} value={voce.riferimento_preventivo_lavorazione_id ?? ''} onChange={e => {
      const ref = integrativo.voci.find(r => r.id === e.target.value)
      aggiornaVociConCronologia(vociPreventivoAi.map((v, i) => i === index ? { ...v, riferimento_preventivo_lavorazione_id: ref?.id ?? null,
        ...(ref ? { prezzo_unitario: ref.prezzo_unitario, unita_misura: ref.unita_misura, fonte_prezzo: 'Prezzo contratto',
          ...(v.operazione === 'eliminazione' ? { quantita: -(ref.quantita_riducibile ?? 0) } : {}) } : {}) } : v))
    }}><option value="">Da verificare — nessun riferimento certo</option>{integrativo.voci.map(r => <option key={r.id} value={r.id}>{r.id} — {r.descrizione}</option>)}</select></label>
    <p data-guida="va-delta">Delta economico: {Number.isFinite(totale) ? formatMoney(totale) : 'Massimo 6 decimali'} · Origine prezzo: {voce.fonte_prezzo || 'Da verificare'} · Confidenza: {confidencePercent.toFixed(0)}%</p>
    {voce.da_verificare && <p role="status">Da verificare</p>}
    <label><input data-guida="va-verificata" type="checkbox" checked={voce.revisione_confermata === true} onChange={e => aggiornaVociConCronologia(vociPreventivoAi.map((v, i) => i === index ? { ...v, revisione_confermata: e.target.checked, da_verificare: !e.target.checked } : v))} /> Ho verificato operazione, riferimento, quantità e prezzo</label>
  </fieldset>}
  {manuale && !modificaBozza && <p>Origine voce: {voce.daQuadernoAi ? 'Quaderno · proposta AI' : voce.riferimento_scelto ? 'da riferimento prezzi' : 'inserita manualmente'}</p>}
  {origineComputo(voce.contestoTecnicoDocumento) && <p style={{ color: 'var(--ao-muted)' }}>
    {origineComputo(voce.contestoTecnicoDocumento)}
    {voce.contestoTecnicoDocumento?.quantitaConfermata && ' · Quantità verificata in analisi'}
  </p>}
  {manuale && <label htmlFor={`descrizione-lavorazione-${index}`}>Descrizione lavorazione</label>}
  <textarea data-guida="pr-descrizione"
    id={manuale ? `descrizione-lavorazione-${index}` : undefined}
    value={voce.descrizione || ''}
    onChange={(e) => {
     const nuove = vociPreventivoAi.map((voce, i) =>
  i === index
    ? modificaVoceDiagnostica(voce, 'descrizione', e.target.value)
    : voce
)

aggiornaVociConCronologia(nuove)
    }}
    style={{
      width: '100%',
      minHeight: 90,
      fontSize: 17,
      padding: 10,
    }}
  />

  {modificaBozza && <p>Origine prezzo · {voce.fonte_prezzo || 'Da verificare'}</p>}
  {!voce.priceResolution && !(modificaBozza && voce.id_riga_bozza && !voce.priceResolutionInvalidated) && <p role="status" style={{ color: 'var(--ao-warning)', fontWeight: 600 }}>
    {voce.fonte_prezzo === 'Prezzo manuale' ? 'Prezzo manuale — da rivalutare' : voce.priceResolutionInvalidated ? 'Prezzo da rivalutare — voce modificata dopo la risoluzione' : 'Diagnostica non disponibile — prezzo da verificare'}
  </p>}

</td>

                <td style={excelTd}>
                  <input data-guida="pr-um"
                    value={voce.unita_misura || ''}
                    disabled={!!integrativo && voce.operazione !== 'nuova'}
                    onChange={(e) => {
                     const nuove = vociPreventivoAi.map((voce, i) =>
  i === index
    ? modificaVoceDiagnostica(voce, 'unita_misura', e.target.value)
    : voce
)

aggiornaVociConCronologia(nuove)
                    }}
                    style={{ width: 80 }}
                  />
                </td>

                <td
                  style={{ ...excelTd, cursor: 'pointer' }}
                  onClick={() => apriCalcolatrice(index)}
                  title="Tocca per aprire la calcolatrice"
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input data-guida="pr-quantita"
                      type="number"
                      value={voce.quantita || 0}
                      onClick={(event) => event.stopPropagation()}
                      onChange={(e) => {
                        const nuove = [...vociPreventivoAi]
                        nuove[index] = {
                          ...nuove[index],
                          quantita: Number(e.target.value),
                        }
                        aggiornaVociConCronologia(nuove)
                      }}
                      aria-label={`Quantità voce ${index + 1}`}
                      style={{ width: 80, minHeight: 44 }}
                    />
                    <button data-guida="pr-calcola"
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation()
                        apriCalcolatrice(index)
                      }}
                      aria-label={`Calcola quantità voce ${index + 1}`}
                      style={{
                        width: 44,
                        height: 44,
                        border: '1px solid #94a3b8',
                        borderRadius: 8,
                        background: 'var(--ao-soft)',
                        fontSize: 20,
                        cursor: 'pointer',
                      }}
                    >
                      ÷
                    </button>
                  </div>
                </td>

                <td style={excelTd}>
                  <input data-guida="pr-prezzo"
                    type="number"
                    value={voce.prezzo_unitario || 0}
                    aria-label={`Prezzo unitario voce ${index + 1}`}
                      disabled={!!integrativo && voce.operazione !== 'nuova'}
                    onChange={(e) => {
                     const nuove = vociPreventivoAi.map((voce, i) =>
  i === index
    ? modificaVoceDiagnostica(voce, 'prezzo_unitario', Number(e.target.value))
    : voce
)

aggiornaVociConCronologia(nuove)
                    }}
                    style={{ width: 100 }}
                  />
                </td>

                <td data-guida="pr-totale-voce" style={excelTd}>{Number.isFinite(totale) ? formatMoney(totale) : 'Massimo 6 decimali'}</td>
                {bozzaDocumento && <td style={{ ...excelTd, minWidth: 220, verticalAlign: 'top' }}>
                  <strong style={{ color: statoPrezzoDocumento(voce) === 'prezzo_affidabile' ? 'var(--ao-positive)' : ['prezzo_non_determinabile', 'stima_ai_sospesa', 'stima_ai_scartata', 'astensione_ai', 'batch_identity_invalid'].includes(statoPrezzoDocumento(voce)) ? 'var(--ao-negative)' : statoPrezzoDocumento(voce) === 'stima_ai_da_controllare' ? 'var(--ao-warning)' : 'var(--ao-warning)' }}>
                    {{ prezzo_documento: 'Prezzo del documento', prezzo_affidabile: 'Prezzo verificato', da_confrontare: 'Prezzo da scegliere', proposta_locale: 'Proposta locale — controllare', stima_ai_supportata: 'Stima AI supportata — proposta', stima_ai_da_controllare: 'Stima AI — controllare', astensione_ai: 'Astensione AI', batch_identity_invalid: 'Identità batch non valida', stima_ai_sospesa: 'Stima ARTECNA — sospesa da verificare', stima_ai_scartata: 'Stima ARTECNA — scartata', prezzo_non_determinabile: 'Prezzo non determinabile', modificato_utente: 'Modificato dall’utente' }[statoPrezzoDocumento(voce)]}
                  </strong>
                  {voce.erroreStimaDocumento && <p role="status">{voce.erroreStimaDocumento}</p>}
                  {voce.stimaPrezzoArtecna && <div style={{ fontSize: 13, overflowWrap: 'anywhere' }}>
                    <p>Stima AI originale: {formatMoney(voce.stimaPrezzoArtecna.prezzo_unitario_proposto)} / {voce.stimaPrezzoArtecna.unita_originale}</p>
                    <p>Supporto economico: {voce.stimaPrezzoArtecna.validazione_tecnica.supporto_economico === 'supportato' ? 'documentato — proposta provvisoria' : 'stima autonoma non documentata — controllare'}</p>
                    <p>Affidabilità AI: {voce.stimaPrezzoArtecna.affidabilita_ai || voce.stimaPrezzoArtecna.affidabilita}</p>
                    <p>Validazione tecnica: {voce.stimaPrezzoArtecna.validazione_tecnica?.stato || 'sospesa_da_verificare'}</p>
                    <ul>{voce.stimaPrezzoArtecna.validazione_tecnica?.motivi.map((m: string) => <li key={m}>{m}</li>)}</ul>
                    <p>Quantità strutturata: {voce.stimaPrezzoArtecna.quantita} · Quantità coperta dichiarata dall’AI: {voce.stimaPrezzoArtecna.quantita_coperta_dal_prezzo} · Totale proposto originale: {formatMoney(voce.stimaPrezzoArtecna.totale_riga_proposto)}</p>
                    <p>{voce.stimaPrezzoArtecna.motivazione}</p>
                    <details><summary>Base economica e componenti</summary>
                      <p>{voce.stimaPrezzoArtecna.unita_economica?.descrizione || 'Definizione strutturata dell’unità economica non disponibile nella risposta.'}</p>
                      {voce.stimaPrezzoArtecna.unita_economica && <p>Base documentale: {voce.stimaPrezzoArtecna.unita_economica.base_documentale}</p>}
                      {voce.stimaPrezzoArtecna.componenti_economiche?.length ? <ul>{voce.stimaPrezzoArtecna.componenti_economiche.map((c: { categoria: string; descrizione: string; importo_unitario: number; origine_costo?: { tipo: string; descrizione: string } }, i: number) => <li key={`${c.categoria}:${i}`}>
                        {c.categoria}: {c.descrizione} · {formatMoney(c.importo_unitario)}
                        {c.origine_costo && <p>Origine/assunzione del costo: {c.origine_costo.tipo} — {c.origine_costo.descrizione}</p>}
                      </li>)}</ul> : <p>Nessuna scomposizione economica disponibile.</p>}
                      {voce.stimaPrezzoArtecna.scorporo_fornitura && <p>Scorporo dichiarato: {voce.stimaPrezzoArtecna.scorporo_fornitura.riferimento_completo_id} meno {voce.stimaPrezzoArtecna.scorporo_fornitura.riferimento_materiale_id}; sola posa {formatMoney(voce.stimaPrezzoArtecna.scorporo_fornitura.costo_posa_unitario)}.</p>}
                    </details>
                    <details><summary>Riferimenti e limiti tecnici</summary>
                      <ul>{voce.stimaPrezzoArtecna.riferimenti_locali.map((r: { id: string; fonte: string; codice: string | null; descrizione: string; unita: string; prezzo: number; similarity?: number; classificazione?: string; compatibilita_um?: string; avvisi?: string[]; comprende_fornitura?: boolean }) => <li key={r.id}>
                        <strong>{r.fonte} · {r.codice || 'senza codice'}</strong>: {r.classificazione || 'solo_informativo'} · U.M. {r.unita} ({r.compatibilita_um || 'non verificabile'}) · {formatMoney(r.prezzo)} · Somiglianza {r.similarity === undefined ? 'non disponibile nel reperto' : `${(r.similarity * 100).toFixed(1)}%`}
                        <p>{r.descrizione}</p>
                        <p>{r.comprende_fornitura ? 'Comprende fornitura' : 'Fornitura non attestata'} · {voce.stimaPrezzoArtecna.riferimenti_utilizzati.includes(r.id) ? 'Consultato dall’AI' : 'Fornito come contesto'}</p>
                        <ul>{r.avvisi?.map(a => <li key={a}>{a}</li>)}</ul>
                      </li>)}</ul>
                    </details>
                    <ul>{voce.stimaPrezzoArtecna.avvisi.map((a: string) => <li key={a}>{a}</li>)}</ul>
                    <small>Matching originale invariato. {voce.stimaPrezzoArtecna.validazione_tecnica?.stato === 'accettata' ? 'Stima provvisoria applicata alla bozza, da controllare prima del salvataggio.' : 'Proposta consultabile: il prezzo sospeso/scartato non entra nel subtotale.'}</small>
                  </div>}
                  {voce.propostaPrezzoDocumento && <div style={{ fontSize: 13, overflowWrap: 'anywhere' }}>
                    <p>Proposta originale: {voce.propostaPrezzoDocumento.fonte_proposta} · {voce.propostaPrezzoDocumento.codice_riferimento || 'Nessun codice'} · {formatMoney(voce.propostaPrezzoDocumento.prezzo_proposto)} / {voce.propostaPrezzoDocumento.unita_misura}</p>
                    <p>Affidabilità proposta: {voce.propostaPrezzoDocumento.confidence} · Metodo: {voce.propostaPrezzoDocumento.metodo_proposta}</p>
                    <p>{voce.propostaPrezzoDocumento.motivazione}</p>
                    <ul>{voce.propostaPrezzoDocumento.avvisi.map((a: string) => <li key={a}>{a}</li>)}</ul>
                    <small>Matching originale: {voce.priceResolution?.strategy || 'invalidato dalla modifica'}. La proposta non è un match automatico.</small>
                  </div>}
                </td>}

                <td style={excelTd}>
                  <div
                    style={{
                      display: 'flex',
                      gap: 6,
                      alignItems: 'center',
                    }}
                  >
                    <button data-guida="pr-su"
                      type="button"
                      onClick={() => spostaVoce(index, -1)}
                      disabled={index === 0}
                      aria-label={`Sposta in alto la voce ${index + 1}`}
                      style={{
                        width: 44,
                        height: 44,
                        border: '1px solid #94a3b8',
                        borderRadius: 6,
                        background: 'var(--ao-surface)',
                        fontSize: 20,
                        cursor: index === 0 ? 'default' : 'pointer',
                        opacity: index === 0 ? 0.4 : 1,
                      }}
                    >
                      <IconaApp nome="ArrowUp" />
                    </button>

                    <button data-guida="pr-giu"
                      type="button"
                      onClick={() => spostaVoce(index, 1)}
                      disabled={index === vociPreventivoAi.length - 1}
                      aria-label={`Sposta in basso la voce ${index + 1}`}
                      style={{
                        width: 44,
                        height: 44,
                        border: '1px solid #94a3b8',
                        borderRadius: 6,
                        background: 'var(--ao-surface)',
                        fontSize: 20,
                        cursor:
                          index === vociPreventivoAi.length - 1
                            ? 'default'
                            : 'pointer',
                        opacity: index === vociPreventivoAi.length - 1 ? 0.4 : 1,
                      }}
                    >
                      <IconaApp nome="ArrowDown" />
                    </button>

                    <button data-guida="pr-migliora"
                      type="button"
                      disabled={manuale && !integrativo && !assistenzaManuale}
                      onClick={() => {
                        if (integrativo || assistenzaManuale) void miglioraVocePreventivoAi(index, testo => {
                          if (vociCorrentiRef.current[index] !== voce) return
                          aggiornaVociConCronologia(vociCorrentiRef.current.map((v, i) => i === index
                            ? modificaVoceDiagnostica(v, 'descrizione', testo) : v))
                        })
                        else if (!manuale) void miglioraVocePreventivoAi(index)
                      }}
                      style={{
                        background: 'var(--ao-warning-bg)',
                        color: 'var(--ao-warning)',
                        border: 'none',
                        borderRadius: 6,
                        padding: '6px 10px',
                        cursor: 'pointer',
                      }}
                    >
                      Migliora testo
                    </button>

                    <button data-guida="pr-rimuovi"
                      type="button"
                     onClick={() =>
  aggiornaVociConCronologia(
    vociPreventivoAi.filter((_, i) => i !== index)
  )
}
                      style={{
                        background: 'var(--ao-negative-bg)',
                        color: 'var(--ao-negative)',
                        border: 'none',
                        borderRadius: 6,
                        padding: '6px 10px',
                        cursor: 'pointer',
                      }}
                    >
                      Elimina
                    </button>
                  </div>
                </td>
              </tr>
              <tr>
                <td colSpan={bozzaDocumento ? 7 : 6} style={excelTd}>
  {(!integrativo || voce.operazione === 'nuova') && <SceltaPrezzo
    key={JSON.stringify([voce.descrizione, voce.unita_misura, voce.codice])}
    voce={voce} ripetizione={ripetizioni[index]}
    aggiorna={aggiornata => aggiornaVociConCronologia(vociPreventivoAi.map((v, i) => i === index ? aggiornata : v))} />}
  {avviso.startsWith('⚠') && <div style={{ color: 'var(--ao-warning)', fontWeight: 600, overflowWrap: 'anywhere' }}>
    <IconaApp nome="TriangleAlert" /> {avviso.replace(/^(?:⚠️?)\s*/, '')}
  </div>}
  <details className="analisi-prezzo-voce" style={{ marginTop: 8 }}>
    <summary data-guida="pr-analisi" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', listStyle: 'none', padding: '6px 10px', border: '1px solid var(--ao-border)', borderRadius: 6, background: 'var(--ao-soft)', color: 'var(--ao-text)', fontSize: 14, fontWeight: 600 }}>
      <span><IconaApp nome="Search" /> Analisi prezzo</span>
      <span className="analisi-prezzo-chevron" aria-hidden="true">›</span>
    </summary>
    <div style={{ marginTop: 10 }}>
        <strong style={{ fontSize: 20 }}>
          Memoria prezzi ARTECNA
        </strong>

        <div style={{ marginTop: 10, fontSize: 15, color: 'var(--ao-muted)' }}>
          La memoria prezzi confronta le lavorazioni del preventivo con i prezzi
          reali già usati da ARTECNA a Catania.
        </div>

                  <div style={{ marginTop: 6 }}>
                    Prezzo voce:{' '}
                    <strong>
                      {formatMoney(Number(voce.prezzo_unitario || 0))}
                    </strong>
                  </div>

                  <div>
                    Media ARTECNA/Catania:{' '}
                    <strong>
                      {media ? formatMoney(media) : 'Nessun dato sufficiente'}
                    </strong>
                  </div>

                  <div
                    style={{
                      marginTop: 6,
                      fontWeight: 700,
                      color: avviso.startsWith('⚠')
                        ? 'var(--ao-warning)'
                        : 'var(--ao-positive)',
                    }}
                  >
                    {/^(?:⚠|✅)/.test(avviso) ? <><IconaApp nome={avviso.startsWith('⚠') ? 'TriangleAlert' : 'CircleCheck'} /> {avviso.replace(/^(?:⚠️?|✅)\s*/, '')}</> : avviso || 'Nessun confronto disponibile'}
                  </div>

                  {voce.priceResolution?.manodoperaSic24 && <p style={{ fontSize: 12 }}>
                    Fonte: SIC24 · Prezzo completo: {voce.priceResolution.manodoperaSic24.prezzoCompleto} €/{voce.priceResolution.manodoperaSic24.unitaMisura}<br />
                    Incidenza manodopera: {voce.priceResolution.manodoperaSic24.percentualeManodopera}% · Quota manodopera: {voce.priceResolution.manodoperaSic24.prezzoManodopera} €/{voce.priceResolution.manodoperaSic24.unitaMisura}<br />
                    Metodo: {voce.priceResolution.manodoperaSic24.metodo}. Nessuna maggiorazione.
                  </p>}
                  {(!manuale || integrativo || assistenzaManuale) && voce.priceResolution?.status !== 'documento' && (!integrativo || voce.operazione === 'nuova') && (!voce.priceResolution?.matched || voce.priceResolution?.strategy === 'similarity') && <AnalisiPrezzoVoce
                    descrizione={voce.descrizione || ''} um={voce.unita_misura || ''} quantita={Number(voce.quantita || 0)} prezzo={Number(voce.prezzo_unitario || 0)}
                    prezzi={prezziRiferimento} memoria={memoriaRiferimento} webVerificato={webPerVoce[JSON.stringify([voce.descrizione,voce.unita_misura])]}
                    onUsa={(input,result)=>aggiornaVociConCronologia(vociCorrentiRef.current.map((v,i)=>i===index?applicaAnalisiPrezzo(v,input,result):v))} />}
                  {(!manuale || integrativo || assistenzaManuale) && voce.priceResolution?.status !== 'documento' && (!integrativo || voce.operazione === 'nuova') && !voce.priceResolution?.matched && <PrezzoWebVoce descrizione={voce.descrizione || ''} um={voce.unita_misura || ''} prezzi={prezziRiferimento} memoria={memoriaRiferimento}
                    onVerificato={result=>setWebPerVoce(correnti=>({...correnti,[JSON.stringify([voce.descrizione,voce.unita_misura])]:result}))}
                    onInterno={r => aggiornaVociConCronologia(vociCorrentiRef.current.map((v,i)=>i===index?{...v,...r,priceResolutionInvalidated:false}:v))}
                    onUsa={r => aggiornaVociConCronologia(vociCorrentiRef.current.map((v,i)=>i===index?applicaPrezzoWeb(v,r):v))} />}
                  {voce.webPriceApplied && voce.fonte_prezzo !== 'Prezzo manuale' && !voce.priceResolutionInvalidated && <div><p>Origine: Web — Prezzo da verificare. Nessuna maggiorazione automatica.</p>
                    {!integrativo && !manuale && <label><input data-guida="pr-conferma-web" type="checkbox" checked={voce.webMemoryConfirmed === true} onChange={e=>{
                      if(e.target.checked && !window.confirm('Confermare questo prezzo Web come riferimento da salvare nella memoria ARTECNA?'))return
                      aggiornaVociConCronologia(vociCorrentiRef.current.map((v,i)=>i===index?{...v,webMemoryConfirmed:e.target.checked}:v))
                    }} /> Conferma esplicita per salvare il prezzo Web in memoria ARTECNA</label>}</div>}
                  {media && voce.priceResolution?.status !== 'documento' && (!integrativo || voce.operazione === 'nuova') && (
  <button data-guida="pr-media" type="button"
    onClick={() => {
      const nuove = vociPreventivoAi.map((voce, i) =>
        i === index
          ? {
              ...modificaVoceDiagnostica(voce, 'prezzo_unitario', Number(media.toFixed(2))),
              fonte_prezzo: 'Media memoria scelta in revisione',
              priceResolution: undefined, priceResolutionInvalidated: true,
            }
          : voce
      )

      aggiornaVociConCronologia(nuove)
    }}
    style={{
      ...buttonSecondary,
      marginTop: 8,
      backgroundColor: 'var(--ao-action)',
      color: 'var(--ao-on-action)',
    }}
  >
    Usa media memoria prezzi
  </button>
)}

  {voce.priceResolution && voce.priceResolution.status !== 'documento' && voce.priceResolution.status !== 'suggested' &&
    voce.priceResolution.strategy !== 'selezione_manuale' && !voce.propostaPrezzoDocumento && !voce.stimaPrezzoArtecna && (
    <div
      style={{
        marginTop: 8,
        padding: 10,
        borderRadius: 8,
        background:
          voce.priceResolution.matched
            ? 'var(--ao-positive-bg)'
            : 'var(--ao-negative-bg)',
        border:
          voce.priceResolution.matched
            ? '1px solid var(--ao-positive)'
            : '1px solid var(--ao-negative)',
        fontSize: 14,
        lineHeight: 1.5,
      }}
    >

      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          marginBottom: 8,
          padding: '5px 9px',
          borderRadius: 999,
          background: `${confidenceBadge.color}18`,
          color: confidenceBadge.color,
          fontWeight: 800,
        }}
      >
        <IconaApp nome={confidenceBadge.reviewNeeded ? 'TriangleAlert' : 'CircleCheck'} />
        <span>{confidenceBadge.label}</span>
        <span>
          {formatConfidence(confidencePercent)}
        </span>
      </div>
      <div>
        <strong>Strategia dell’esito salvato:</strong>{' '}
        {voce.priceResolution.strategy}
      </div>

      <div>
        <strong>Affidabilità:</strong>{' '}
        {Math.round(
          Number(voce.priceResolution.confidence || 0) * 100,
        )}
        %
      </div>

      {voce.priceResolution.codiceRisolto && (
        <div>
          <strong>Codice trovato:</strong>{' '}
          {voce.priceResolution.codiceRisolto}
        </div>
      )}

      {voce.priceResolution.prezzoUnitarioRisolto !== undefined && (
        <div>
          <strong>Prezzo risolto:</strong>{' '}
          {formatMoney(
            voce.priceResolution.prezzoUnitarioRisolto,
          )}
        </div>
      )}

      {Array.isArray(voce.priceResolution.reasons) &&
        voce.priceResolution.reasons.length > 0 && (
          <div>
            <strong>Motivo:</strong>{' '}
            {voce.priceResolution.reasons.join(' ')}
          </div>
        )}

      {!voce.priceResolution.matched && (
        <div
          style={{
            marginTop: 6,
            fontWeight: 700,
            color: 'var(--ao-negative)',
          }}
        >
          Nessuna corrispondenza trovata
        </div>
      )}
    </div>
  )}
  <RiferimentiLocaliPrezzo riferimenti={riferimentiLocali[index]} propostaInBozza={Number(voce.prezzo_unitario) > 0} />
    </div>
  </details>
                </td>
              </tr>
  </Fragment>
            )
          })}
        </tbody>
      </table>
      </div>

      <div data-guida="pr-totale" className="qw-total" role="status" aria-label="Sub totale canonico del preventivo"
        style={{
          marginTop: 12,
          padding: 12,
          border: '1px solid var(--ao-border)',
          borderRadius: 8,
          background: 'var(--ao-soft)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: 20,
          fontWeight: 700,
        }}
      >
        <span>Sub totale preventivo</span>
        <span>{Number.isFinite(subTotale) ? formatMoney(subTotale) : 'Verifica quantità e prezzi'}</span>
      </div>

      {(manuale || integrativo) && <RicercaPrezziPreventivo prezzi={prezziRiferimento} memoria={memoriaRiferimento} storico={storicoRiferimento} aggiungi={voce => aggiornaVociConCronologia([...vociPreventivoAi, voce])} />}
      <div style={{ marginTop: 15, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <button data-guida={manuale ? 'pr-libera' : 'pr-aggiungi'}
          onClick={() =>
           aggiornaVociConCronologia([
  ...vociPreventivoAi,
  {
    ...(manuale ? voceLibera() : {}),
    descrizione: '',
    unita_misura: 'a corpo',
    quantita: 1,
    prezzo_unitario: 0,
    ...(integrativo ? { operazione: 'nuova', riferimento_preventivo_lavorazione_id: null, da_verificare: true, revisione_confermata: false } : {}),
  },
])
          }
          style={buttonSecondary}
        >
          {manuale ? <><IconaApp nome="Plus" /> Voce libera</> : <><IconaApp nome="Plus" /> Aggiungi voce</>}
        </button>

        <button data-guida="pr-originale"
          onClick={() => {
           aggiornaVociConCronologia(
  JSON.parse(JSON.stringify(vociPreventivoAiOriginali))
)

            alert('Versione originale ripristinata')
          }}
          style={{
            ...buttonSecondary,
            backgroundColor: 'var(--ao-action)',
            color: 'var(--ao-on-action)',
          }}
        >
          Ripristina originale
        </button>

       <button data-guida={modificaBozza ? 'va-salva-modifiche' : integrativo ? 'va-conferma' : 'pr-salva'} data-visual-action="primary"
  disabled={confermaInCorso}
  onClick={async () => {
    await salvaRevisionePreventivoAi()
  }}
  style={{
    ...buttonPrimary,
    backgroundColor: 'var(--ao-emphasis)',
  }}
>
  {modificaBozza ? 'Salva modifiche alla bozza' : integrativo ? 'Conferma Preventivo Integrativo e lavorazioni nella bozza' : 'Salva revisione'}
</button>

{!integrativo && <button data-guida="pr-excel" data-visual-action="primary"
  disabled={confermaInCorso}
  onClick={async () => {
    const primaEsportazione = await generaExcelDefinitivoPreventivoAi()
    if (!primaEsportazione || manuale) return
    for (const voce of vociPreventivoAi) {
      if (voce.priceResolution?.status === 'documento' || voce.priceResolution?.ricaricoPercentuale === 25 ||
          voce.priceResolution?.strategy === 'stima_scelta') continue
      if ((voce.propostaPrezzoDocumento || voce.stimaPrezzoArtecna) && !voce.priceResolutionInvalidated) continue
      if (!puoSalvarePrezzoInMemoria(voce)) continue
      await salvaInMemoriaPrezzi({
        descrizione: voce.descrizione || '',
        categoria: 'preventivo AI',
        unita_misura: voce.unita_misura || '',
        quantita: Number(voce.quantita || 0),
        prezzo_unitario: Number(voce.prezzo_unitario || 0),
        prezzo_totale:
          Number(voce.quantita || 0) *
          Number(voce.prezzo_unitario || 0),
        cantiere: preventivoRegistroCantiere || '',
        fonte: voce.webPriceApplied ? 'Web confermato dall’utente' : 'Preventivo AI esportato',
        note: voce.webPriceApplied ? JSON.stringify({ area: voce.webPrice.area, data_ricerca: voce.webPrice.data_ricerca, fonti: voce.webPrice.fonti.map((f: {url:string})=>f.url) }) : undefined,
        provincia: 'Catania',
      })
    }

  }}
  style={{
    ...buttonPrimary,
    backgroundColor: 'var(--ao-emphasis)',
  }}
>
  Salva e genera Excel definitivo
</button>}
        <button data-guida="pr-chiudi-revisione"
          onClick={() => setMostraRevisionePreventivoAi(false)}
          style={buttonSecondary}
        >
          Chiudi revisione
        </button>
      </div>

      {calcolatrice && (
        <div
          role="presentation"
          onClick={() => setCalcolatrice(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 12000,
            display: 'grid',
            placeItems: 'center',
            padding: 20,
            background: 'rgba(15,23,42,0.45)',
          }}
        >
          <div data-guida-scope="pr-calcolo"
            role="dialog"
            aria-modal="true"
            aria-labelledby="titolo-calcolatrice-quantita"
            onClick={(event) => event.stopPropagation()}
            style={{
              width: 'min(100%, 420px)',
              padding: 20,
              borderRadius: 'var(--ao-radius)',
              background: 'var(--ao-surface)',
              boxShadow: '0 20px 60px rgba(15,23,42,0.3)',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'space-between' }}>
              <h4 id="titolo-calcolatrice-quantita" style={{ margin: 0, fontSize: 22 }}>Calcola quantità</h4>
              <PulsanteGuida area="preventivi" contesto="pr-calcolo" />
            </div>
            <div style={{ marginTop: 8, color: 'var(--ao-muted)' }}>
              Valore attuale:{' '}
              <strong>{vociPreventivoAi[calcolatrice.indice]?.quantita ?? 0}</strong>
            </div>

            <label style={{ display: 'block', marginTop: 16, fontWeight: 700 }}>
              Formula
              <input data-guida="pr-formula"
                ref={formulaRef}
                value={calcolatrice.formula}
                inputMode="text"
                autoComplete="off"
                spellCheck={false}
                placeholder="Esempio: 2.4*3"
                onChange={(event) =>
                  setCalcolatrice((corrente) =>
                    corrente ? { ...corrente, formula: event.target.value } : null
                  )
                }
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && esitoCalcolo?.valore !== undefined) {
                    event.preventDefault()
                    applicaCalcolo()
                  }
                  if (event.key === 'Escape') setCalcolatrice(null)
                }}
                style={{
                  width: '100%',
                  minHeight: 54,
                  marginTop: 7,
                  padding: '12px 14px',
                  border: '2px solid #94a3b8',
                  borderRadius: 10,
                  fontSize: 21,
                }}
              />
            </label>

            <div
              aria-live="polite"
              style={{
                minHeight: 58,
                marginTop: 14,
                padding: 12,
                borderRadius: 10,
                background: esitoCalcolo?.errore ? 'var(--ao-negative-bg)' : 'var(--ao-positive-bg)',
                color: esitoCalcolo?.errore ? 'var(--ao-negative)' : 'var(--ao-positive)',
              }}
            >
              {esitoCalcolo?.errore ? (
                esitoCalcolo.errore
              ) : (
                <>
                  Risultato:{' '}
                  <strong style={{ fontSize: 22 }}>{esitoCalcolo?.valore}</strong>
                </>
              )}
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 10,
                marginTop: 18,
              }}
            >
              <button data-guida="pr-annulla-calcolo"
                type="button"
                onClick={() => setCalcolatrice(null)}
                style={{ ...buttonSecondary, minHeight: 50, padding: '11px 18px' }}
              >
                Annulla
              </button>
              <button data-guida="pr-applica" data-visual-action="primary"
                type="button"
                onClick={applicaCalcolo}
                disabled={esitoCalcolo?.valore === undefined}
                style={{
                  ...buttonPrimary,
                  minHeight: 50,
                  padding: '11px 20px',
                  opacity: esitoCalcolo?.valore === undefined ? 0.5 : 1,
                }}
              >
                Applica
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

