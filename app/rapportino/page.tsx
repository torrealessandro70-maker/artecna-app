'use client'

import { CalendariDispositivo, PulsanteFestiviLocale } from '../schedule/ImpostazioniFestivi'
import { sedeArtecna } from '../schedule/festivita'
import BrandLogo from '../branding/BrandLogo'
import { IconaApp } from '../design/IconaApp'
import { useRef, useState } from 'react'
import RapportinoForm from '../components/RapportinoForm'
import FotoRapportinoMobileV1 from '../components/FotoRapportinoMobileV1'
import { validaUUIDAllegato, validaDataAllegato } from '../engines/rapportini/contrattoAllegati'
import RapportinoStrutturatoEditorV1, { type CoordinatoreEditorRapportino } from '../components/RapportinoStrutturatoEditorV1'
import type { ReactNode } from 'react'
import { esitoCreazioneV1Valido } from '../engines/rapportini/salvataggioBozzaV1'
import { type StatoContestoRapportino } from '../engines/rapportini/useCoordinatoreRapportinoV1'
import { trasportoMobileRapportinoV1, trasportoMobileRapportinoConMateriali } from './trasportoMobileRapportinoV1'
import { letturaMaterialiValida } from '../engines/rapportini/validaLetturaMateriali'
import { vistaPrestazioniV1 } from '../engines/rapportini/materialiBozzaV1'
import RapportinoOperaiEditor from '../components/RapportinoOperaiEditor'
import type { OperaioRapportinoInput } from '../types'
import { preparaOperaiRapportino } from '../utils/rapportinoOperai'
import {
  applicaOperaiRiconosciuti,
  type PropostaOperaioRiconosciuto,
} from '../utils/applicaOperaiRiconosciuti'

type OperaioAccesso = {
  id: string
  nome: string
}

type OperaioDisponibile = {
  id: string
  nome: string
  costo_orario?: number
}

type CantiereAccesso = {
  id: string
  nome: string
}

function useStatoRapportinoPortale() {
  const [pin, setPin] = useState('')
  const [operaio, setOperaio] = useState<OperaioAccesso | null>(null)
const [fotoRapportino, setFotoRapportino] = useState<string[]>([])
  const [cantieri, setCantieri] = useState<CantiereAccesso[]>([])
  const [operaiDisponibili, setOperaiDisponibili] =
    useState<OperaioDisponibile[]>([])
  const [operaiRapportino, setOperaiRapportino] =
    useState<OperaioRapportinoInput[]>([])
const [rapportinoEsistente, setRapportinoEsistente] = useState<any>(null)
const [timbratureRapportino, setTimbratureRapportino] = useState<any[]>([])

  const [cantiereId, setCantiereId] = useState('')
  const [cantiereSelezionato, setCantiereSelezionato] =
    useState<CantiereAccesso | null>(null)

  const [statoRapportino, setStatoRapportino] = useState<StatoContestoRapportino | null>(null)
const [dataRapportino, setDataRapportino] = useState('')
  const richiestaStato = useRef(0)
  const controlloInCorso = useRef(false)
  const salvataggioInCorso = useRef(false)
  const [salvataggioAttivo, setSalvataggioAttivo] = useState(false)
  const [messaggioSalvataggio, setMessaggioSalvataggio] = useState('')
  const dataLeggibile = (data: string) => data.split('-').reverse().join('/')
  const [errore, setErrore] = useState('')
  const [accessoInCorso, setAccessoInCorso] = useState(false)
  const [statoInCorso, setStatoInCorso] = useState(false)
  const [mostraForm, setMostraForm] = useState(false)
  const [messaggioApplicazioneOperai, setMessaggioApplicazioneOperai] = useState('')
const [note, setNote] = useState('')
const [materiali, setMateriali] = useState('')
const [quantitaMateriali, setQuantitaMateriali] = useState('')
const [costoMateriali, setCostoMateriali] = useState('')
const [fotoRapportinoAperte, setFotoRapportinoAperte] = useState<any[]>([])
const operaiRapportinoPreparati = preparaOperaiRapportino(operaiRapportino)
  .sort((a, b) =>
    operaiDisponibili.findIndex((item) => item.id === a.id) -
    operaiDisponibili.findIndex((item) => item.id === b.id)
  )



 const cambiaControllo = (attivo: boolean) => { controlloInCorso.current = attivo }
 const cambiaSalvataggio = (attivo: boolean) => { salvataggioInCorso.current = attivo }
 const invalidaRichiesta = () => { richiestaStato.current += 1 }
 return { cambiaControllo, cambiaSalvataggio, invalidaRichiesta, pin, setPin, operaio, setOperaio, fotoRapportino, setFotoRapportino, cantieri, setCantieri, operaiDisponibili, setOperaiDisponibili, operaiRapportino, setOperaiRapportino, rapportinoEsistente, setRapportinoEsistente, timbratureRapportino, setTimbratureRapportino, cantiereId, setCantiereId, cantiereSelezionato, setCantiereSelezionato, statoRapportino, setStatoRapportino, dataRapportino, setDataRapportino, richiestaStato, controlloInCorso, salvataggioInCorso, salvataggioAttivo, setSalvataggioAttivo, messaggioSalvataggio, setMessaggioSalvataggio, dataLeggibile, errore, setErrore, accessoInCorso, setAccessoInCorso, statoInCorso, setStatoInCorso, mostraForm, setMostraForm, messaggioApplicazioneOperai, setMessaggioApplicazioneOperai, note, setNote, materiali, setMateriali, quantitaMateriali, setQuantitaMateriali, costoMateriali, setCostoMateriali, fotoRapportinoAperte, setFotoRapportinoAperte, operaiRapportinoPreparati }
}

export default function RapportinoOperaiPage() {
 const stato = useStatoRapportinoPortale()
 const { operaio, cantiereId, cantiereSelezionato, dataRapportino, operaiDisponibili, statoRapportino, richiestaStato, controlloInCorso, salvataggioInCorso, statoInCorso, salvataggioAttivo, setStatoRapportino, setStatoInCorso, setSalvataggioAttivo, setMostraForm, setErrore, setMessaggioSalvataggio } = stato
 return <RapportinoStrutturatoEditorV1 canale="portale" cantiereId={cantiereId} data={dataRapportino}
   rapportinoId={statoRapportino?.rapportinoId} trasporto={trasportoMobileRapportinoConMateriali}
   contesto={{
      autorizzato: !!operaio, cantiereId, cantiereSelezionatoId: cantiereSelezionato?.id, dataRapportino,
      operaiDisponibili, statoRapportino, richiestaStato, controlloInCorso, salvataggioInCorso,
      statoInCorso, salvataggioAttivo, setStatoRapportino, setStatoInCorso, setSalvataggioAttivo,
      setMostraForm, setErrore, setMessaggioSalvataggio,
    }} onClose={() => setMostraForm(false)}>
   {({ coordinatore, editor }) => <RapportinoPortaleContenuto stato={stato} coordinatore={coordinatore} editor={editor} />}
 </RapportinoStrutturatoEditorV1>
}

function RapportinoPortaleContenuto({ stato, coordinatore, editor }: {
 stato: ReturnType<typeof useStatoRapportinoPortale>; coordinatore: CoordinatoreEditorRapportino; editor: ReactNode
}) {
 const { cambiaControllo, cambiaSalvataggio, invalidaRichiesta, pin, setPin, operaio, setOperaio, fotoRapportino, setFotoRapportino, cantieri, setCantieri, operaiDisponibili, setOperaiDisponibili, operaiRapportino, setOperaiRapportino, rapportinoEsistente, setRapportinoEsistente, timbratureRapportino, setTimbratureRapportino, cantiereId, setCantiereId, cantiereSelezionato, setCantiereSelezionato, statoRapportino, setStatoRapportino, dataRapportino, setDataRapportino, richiestaStato, controlloInCorso, salvataggioInCorso, salvataggioAttivo, setSalvataggioAttivo, messaggioSalvataggio, setMessaggioSalvataggio, dataLeggibile, errore, setErrore, accessoInCorso, setAccessoInCorso, statoInCorso, setStatoInCorso, mostraForm, setMostraForm, messaggioApplicazioneOperai, setMessaggioApplicazioneOperai, note, setNote, materiali, setMateriali, quantitaMateriali, setQuantitaMateriali, costoMateriali, setCostoMateriali, setFotoRapportinoAperte, operaiRapportinoPreparati } = stato
  const { bozzaV1, conflittoV1, conflittoV1Ref, salvatoV1, setSalvatoV1, riletturaV1Fallita,
    invalidaV1, invalidaVarianti, rileggiSalvatoV1, apriNuovoV1, apriModificaV1, riceviLetturaV2 } = coordinatore

  const applicaProposteOperaiRiconosciuti = (
    proposte: readonly PropostaOperaioRiconosciuto[]
  ) => {
    if (statoInCorso) return
    const anagrafica = operaiDisponibili.map(({ id, nome, costo_orario }) => ({
      id, nome, costo_orario,
    }))
    const risultato = applicaOperaiRiconosciuti(operaiRapportino, proposte, anagrafica)
    setOperaiRapportino(risultato.operai)
    const daVerificare = risultato.esiti.some((esito) =>
      esito.stato === 'conflitto' || esito.stato === 'escluso' || esito.orariDaCompletare
    )
    setMessaggioApplicazioneOperai(daVerificare
      ? 'Applicazione completata con elementi da verificare: controlla gli operai e gli orari. I conflitti non sono stati applicati.'
      : 'Operai riconosciuti applicati.')
  }

  const accedi = async () => {
    const pinPulito = pin.trim()

    if (!pinPulito || accessoInCorso) return

    setErrore('')
    setAccessoInCorso(true)

    try {
      const risposta = await fetch('/api/rapportino/accesso', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
  pin: pinPulito,
}),
      })

      const risultato = await risposta.json()

      if (!risposta.ok) {
        setErrore(risultato?.error || 'Accesso non riuscito')
        return
      }

      setOperaio(risultato.operaio)
      setOperaiDisponibili(
        (Array.isArray(risultato.operai) ? risultato.operai : []).filter(
          (item: OperaioDisponibile) =>
            typeof item?.id === 'string' && item.id.trim().length > 0
        )
      )
      setCantieri(risultato.cantieri || [])

      setCantiereId('')
      setCantiereSelezionato(null)
      setStatoRapportino(null)
      setOperaiRapportino([])
      setMostraForm(false)
      setPin('')
    } catch {
      setErrore('Connessione non disponibile')
    } finally {
      setAccessoInCorso(false)
    }
  }

  const invalidaRapportino = () => {
    invalidaV1()
    invalidaRichiesta()
    cambiaControllo(false)
    setStatoInCorso(false)
    setStatoRapportino(null)
    setRapportinoEsistente(null)
    setTimbratureRapportino([])
    setMostraForm(false)
    setOperaiRapportino([])
    setNote('')
    setMateriali('')
    setQuantitaMateriali('')
    setCostoMateriali('')
    setFotoRapportino([])
    setFotoRapportinoAperte([])
    setMessaggioApplicazioneOperai('')
  }

  const controllaRapportino = async (cantiere: CantiereAccesso, data: string) => {
    invalidaRapportino()
    const richiesta = richiestaStato.current
    cambiaControllo(true)
    setStatoInCorso(true)
    setErrore('')
    try {
      let risposta = await trasportoMobileRapportinoConMateriali.leggiStatoV2!({ cantiere_id: cantiere.id, data: data || undefined })
      let risultato = await risposta.json()
      if (richiesta !== richiestaStato.current) return
      if (!risposta.ok) {
        setErrore(risultato?.error || 'Impossibile controllare il rapportino')
        return
      }
      if (!letturaMaterialiValida(risultato, { cantiere_id: cantiere.id, data: data || risultato?.data })) {
        setErrore('Stato del Rapportino non valido: ripeti il controllo')
        return
      }
      if (risultato.versione_prestazioni === 0) {
        // Il selettore autorevole V2 decide l’UUID; V0 continua a leggere il dettaglio legacy.
        const idV0 = risultato.rapportino_id, dataV0 = risultato.data
        risposta = await trasportoMobileRapportinoV1.leggiStato({ cantiere_id: cantiere.id, data: dataV0, rapportino_id: idV0 })
        risultato = await risposta.json()
        if (richiesta !== richiestaStato.current) return
        if (!risposta.ok) { setErrore(risultato?.error || 'Impossibile controllare il rapportino'); return }
        if (risultato.versione_prestazioni !== 0 || risultato.rapportino?.id !== idV0 || risultato.data !== dataV0) {
          setErrore('Stato del Rapportino non valido: ripeti il controllo'); return
        }
      } else if (risultato.versione_prestazioni === 1) {
        if (!riceviLetturaV2(risultato, richiesta, { cantiere_id: cantiere.id, data: risultato.data })) {
          setErrore('Dettaglio strutturato non valido: ripeti il controllo'); return
        }
        const d = risultato.dettaglio
        risultato = { presente: true, versione_prestazioni: 1, data: d.data,
          rapportino: { id: d.rapportino_id, data: d.data }, timbrature: [], strutturato: vistaPrestazioniV1(d) }
      } else risultato = { presente: false, versione_prestazioni: null, data: risultato.data, rapportino: null, timbrature: [] }
      if (!risultato.data || (data && risultato.data !== data)
        || (risultato.rapportino && risultato.rapportino.data !== risultato.data)) {
        setErrore('Data del Rapportino non coerente: ripeti il controllo')
        return
      }
      const versione = risultato.versione_prestazioni
      if (!((versione === null && risultato.presente === false && risultato.rapportino === null)
        || ((versione === 0 || versione === 1) && risultato.presente === true && risultato.rapportino?.id))) {
        setErrore('Stato del Rapportino non valido: ripeti il controllo')
        return
      }
      if (versione === 1 && (!esitoCreazioneV1Valido(risultato.strutturato, { cantiere_id: cantiere.id, data: risultato.data,
        rapportino_id: risultato.rapportino.id }) || risultato.strutturato.rapportino_id !== risultato.rapportino.id)) {
        setErrore('Dettaglio strutturato non valido: ripeti il controllo')
        return
      }
      setSalvatoV1(versione === 1 ? risultato.strutturato : null)
      setDataRapportino(risultato.data)
      setCantiereSelezionato(cantiere)
      setStatoRapportino({
        cantiereId: cantiere.id, richiesta, data: risultato.data,
        presente: Boolean(risultato.presente),
        versionePrestazioni: versione,
        rapportinoId: risultato.rapportino?.id ? String(risultato.rapportino.id) : undefined,
        revisione: versione === 1 ? risultato.strutturato.revisione : undefined,
      })
      setRapportinoEsistente(versione === 0 ? risultato.rapportino : null)
      setTimbratureRapportino(versione === 0 && Array.isArray(risultato.timbrature) ? risultato.timbrature : [])
    } catch {
      if (richiesta === richiestaStato.current) setErrore('Connessione non disponibile')
    } finally {
      if (richiesta === richiestaStato.current) {
        cambiaControllo(false)
        setStatoInCorso(false)
      }
    }
  }

  const continua = async () => {
    if (!cantiereId || salvataggioInCorso.current) return
    const cantiere = cantieri.find(item => item.id === cantiereId)
    if (!cantiere) { setErrore('Cantiere non valido'); return }
    if (salvatoV1 && !conflittoV1Ref.current && salvatoV1.cantiere_id === cantiereId && salvatoV1.data === dataRapportino) {
      if (controlloInCorso.current || statoRapportino?.richiesta !== richiestaStato.current) return
      await rileggiSalvatoV1(salvatoV1, statoRapportino.richiesta)
      return
    }
    setMessaggioSalvataggio('')
    setCantiereSelezionato(cantiere)
    await controllaRapportino(cantiere, dataRapportino)
  }

  const cambiaDataRapportino = (nuovaData: string) => {
    if (salvataggioInCorso.current) return
    setDataRapportino(nuovaData)
    setMessaggioSalvataggio('')
    setErrore('')
    invalidaRapportino()
    const cantiere = cantieri.find(item => item.id === cantiereId)
    if (cantiere && nuovaData) void controllaRapportino(cantiere, nuovaData)
  }

const salvaRapportinoPortale = async () => {
  if (statoRapportino?.versionePrestazioni !== 0) {
    setErrore('Rapportino strutturato presente: modifica mobile non ancora disponibile')
    return
  }
  if (salvataggioInCorso.current || controlloInCorso.current || statoInCorso
    || !statoRapportino || statoRapportino.data !== dataRapportino
    || statoRapportino.richiesta !== richiestaStato.current
    || statoRapportino.cantiereId !== cantiereId
    || cantiereSelezionato?.id !== cantiereId) {
    setErrore('Attendi un controllo valido per il cantiere e la data selezionati')
    return
  }
if (!operaio || !cantiereSelezionato || !dataRapportino) {
  setErrore('Operaio, cantiere e data sono obbligatori')
  return
}
  const operaiValidi = operaiRapportinoPreparati.filter(
    (operaio) => operaio.nome && operaio.ore > 0
  )

 if (operaiValidi.length === 0) {

  setErrore('Inserisci gli orari di almeno un operaio')
  return
}

 const dataSalvata = dataRapportino
 const cantiereSalvato = cantiereSelezionato
 const contestoSalvataggio = richiestaStato.current
 cambiaSalvataggio(true)
 setSalvataggioAttivo(true)
 setMessaggioSalvataggio('')
 setErrore('')
setStatoInCorso(true)

try {
    const risposta = await fetch('/api/rapportino/salva', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        cantiereId: cantiereSelezionato.id,
rapportinoId: statoRapportino?.rapportinoId || undefined,
compilatoDaOperaioId: operaio.id,
compilatoDaNome: operaio.nome,
        data: dataSalvata,
        note,
        materiali,
        quantitaMateriali,
        operai: operaiValidi.map(({ id, nome, ora_inizio, ora_fine, pausa_minuti, ore }) => ({
          id, nome, ora_inizio, ora_fine, pausa_minuti, ore,
        })),
        foto: fotoRapportino,
      }),
    })

const testoRisposta = await risposta.text()

let risultato: any = {}

try {
  risultato = testoRisposta
    ? JSON.parse(testoRisposta)
    : {}
} catch {
  risultato = {
    error: testoRisposta || `Errore HTTP ${risposta.status}`,
  }
}

    

  if (!risposta.ok) {
  setErrore(
    `Errore ${risposta.status}: ` +
      (risultato?.error || 'Salvataggio rapportino non riuscito')
  )
  return
}

    if (contestoSalvataggio !== richiestaStato.current) return
    if (risultato.rapportino?.data !== dataSalvata) {
      invalidaRapportino()
      setErrore('Data salvata non coerente: ripeti il controllo')
      return
    }
    setDataRapportino(dataSalvata)
    setMessaggioSalvataggio('Rapportino del ' + dataLeggibile(dataSalvata) + ' salvato')
    await controllaRapportino(cantiereSalvato, dataSalvata)
  } catch {
    setErrore('Connessione non disponibile')
  } finally {
    cambiaSalvataggio(false)
    setSalvataggioAttivo(false)
    setStatoInCorso(false)
  }
}

  const esci = () => {
    if (salvataggioInCorso.current) return
    invalidaVarianti()
    invalidaRapportino()
    setMessaggioSalvataggio('')
    setOperaio(null)
    setCantieri([])
    setOperaiDisponibili([])
    setOperaiRapportino([])
    setCantiereId('')
    setCantiereSelezionato(null)
    setStatoRapportino(null)
    setMostraForm(false)
    setPin('')
    setErrore('')
setNote('')
setMateriali('')
setQuantitaMateriali('')
setCostoMateriali('')
  }

  return (
    <main className="ao-portale">
      <div className="ao-portale-scheda ao-portale-rapportino">
        <header className="ao-portale-testata">
          <BrandLogo />
          <h1><IconaApp nome="ClipboardList" /> Rapportino giornaliero</h1>
          <p>Portale operai ARTECNA</p>
        </header>

        {!operaio ? (
          <div className="ao-portale-campi">
            <label style={{ fontWeight: 700 }}>
              PIN operaio
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={pin}
                onChange={(event) => setPin(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    void accedi()
                  }
                }}
              />
            </label>

            {errore && (
              <div
                role="alert"
                style={{
                  padding: 10,
                  borderRadius: 8,
                  background: 'var(--ao-negative-bg)',
                  color: 'var(--ao-negative)',
                }}
              >
                {errore}
              </div>
            )}

            <button
              type="button"
              disabled={!pin.trim() || accessoInCorso}
              onClick={() => void accedi()}
              className="ao-portale-primario"
              style={{ cursor: accessoInCorso ? 'wait' : 'pointer' }}
            >
              {accessoInCorso ? 'Accesso...' : 'Accedi'}
            </button>
          </div>
        ) : (
          <CalendariDispositivo key={operaio.id} ambito={'portale.' + operaio.id} cantieri={cantieri} sede={sedeArtecna}>
          <div data-festivi-cantiere={cantiereId} style={{ display: 'grid', gap: 16, marginTop: 24 }}>
            <div
              style={{
                padding: 14,
                background: 'var(--ao-positive-bg)',
                border: '1px solid var(--ao-positive)',
                borderRadius: 10,
              }}
            >
{errore && (
  <div
    role="alert"
    style={{
      padding: 12,
      borderRadius: 8,
      background: 'var(--ao-negative-bg)',
      border: '1px solid var(--ao-negative)',
      color: 'var(--ao-negative)',
      fontWeight: 600,
    }}
  >
    {errore}
  </div>
)}
              <strong>{operaio.nome}</strong>
              <div style={{ color: 'var(--ao-positive)', marginTop: 4 }}>
                Accesso effettuato
              </div>
            </div>

            <label style={{ fontWeight: 700 }}>
              Cantiere
              <select
                value={cantiereId}
                disabled={salvataggioAttivo}
                onChange={(event) => {
                  if (salvataggioInCorso.current) return
                  invalidaVarianti()
                  invalidaRapportino()
                  setCantiereId(event.target.value)
                  setCantiereSelezionato(null)
                  setMessaggioSalvataggio('')
                  setErrore('')
                }}
                style={{
                  display: 'block',
                  width: '100%',
                  boxSizing: 'border-box',
                  marginTop: 6,
                  padding: 12,
                  minHeight: 48,
                  border: '1px solid var(--ao-border)',
                  borderRadius: 10,
                  background: 'var(--ao-surface)',
                  fontSize: 16,
                }}
              >
                <option value="">Seleziona cantiere...</option>

                {cantieri.map((cantiere) => (
                  <option key={cantiere.id} value={cantiere.id}>
                    {cantiere.nome}
                  </option>
                ))}
              </select>
            </label>

            <label style={{ fontWeight: 700 }}>
              Data del Rapportino
              <input type="date" value={dataRapportino} disabled={salvataggioAttivo}
                onChange={event => cambiaDataRapportino(event.target.value)}
                style={{ display: 'block', width: '100%', marginTop: 6, padding: 12, boxSizing: 'border-box' }} />
            </label>
            {messaggioSalvataggio && <p role="status">{messaggioSalvataggio}</p>}
            {riletturaV1Fallita && salvatoV1 && <button type="button" disabled={statoInCorso || salvataggioAttivo}
              onClick={() => { if (!controlloInCorso.current && !salvataggioInCorso.current && statoRapportino?.richiesta === richiestaStato.current)
                void rileggiSalvatoV1(salvatoV1, statoRapportino.richiesta) }}>
              Ripeti controllo Rapportino
            </button>}
           <button
  type="button"
  disabled={!cantiereId || statoInCorso || salvataggioAttivo}
  onClick={() => void continua()}
  style={{
    minHeight: 48,
    border: 0,
    borderRadius: 10,
    background: 'var(--ao-action)',
    color: 'var(--ao-on-action)',
    fontSize: 16,
    fontWeight: 700,
    opacity: cantiereId && !statoInCorso ? 1 : 0.6,
  }}
>
  {statoInCorso ? 'Controllo...' : 'Continua'}
</button>
{cantiereSelezionato && statoRapportino && (
  <div
    style={{
      padding: 16,
      borderRadius: 10,
      border: statoRapportino.presente
        ? '1px solid var(--ao-positive)'
        : '1px solid var(--ao-warning)',
      background: statoRapportino.presente
        ? 'var(--ao-positive-bg)'
        : 'var(--ao-warning-bg)',
    }}
  >
    <strong>{cantiereSelezionato.nome}</strong>

    <div
      style={{
        marginTop: 8,
        fontWeight: 700,
        color: statoRapportino.presente
          ? 'var(--ao-positive)'
          : 'var(--ao-warning)',
      }}
    >
      {statoRapportino.versionePrestazioni === 1
        ? 'Rapportino del ' + dataLeggibile(statoRapportino.data) + ' strutturato presente'
        : statoRapportino.presente
        ? 'Rapportino del ' + dataLeggibile(statoRapportino.data) + ' già inviato'
        : 'Rapportino del ' + dataLeggibile(statoRapportino.data) + ' non ancora inviato'}
    </div>

    {!statoRapportino.presente && !mostraForm && (
      <button
        type="button"
        onClick={apriNuovoV1}
        style={{
          width: '100%',
          minHeight: 48,
          marginTop: 14,
          border: 0,
          borderRadius: 10,
          background: 'var(--ao-action)',
          color: 'var(--ao-on-action)',
          fontSize: 16,
          fontWeight: 700,
          cursor: 'pointer',
        }}
      >
        Compila rapportino
      </button>
    )}
  </div>
)}

{statoRapportino &&
  statoRapportino.versionePrestazioni === 1 && salvatoV1 && !mostraForm && (
  <button type="button" disabled={statoInCorso || salvataggioAttivo || riletturaV1Fallita}
    onClick={apriModificaV1} style={{ minHeight: 44, padding: 12 }}>
    Apri / Modifica
  </button>
)}
{statoRapportino &&
  statoRapportino.presente &&
  statoRapportino.versionePrestazioni === 0 &&
  statoRapportino.rapportinoId &&
  !mostraForm && (
    <button
      type="button"
     onClick={() => {
  if (!rapportinoEsistente || statoRapportino.versionePrestazioni !== 0) return

  setNote(String(rapportinoEsistente.note || ''))
  setMateriali(String(rapportinoEsistente.materiali || ''))
  setQuantitaMateriali(
    String(rapportinoEsistente.quantita_materiali || '')
  )
const operaiRicostruiti: OperaioRapportinoInput[] = []

timbratureRapportino.forEach((timbratura) => {
  const operaioId = String(timbratura.operaio_id || '').trim()
  if (!operaioId) return

  const item = operaiDisponibili.find(
    (disponibile) => disponibile.id === operaioId
  )
  if (!item) return

  if (operaiRicostruiti.some((operaio) => operaio.id === item.id)) {
    return
  }

  operaiRicostruiti.push({
    id: item.id,
    nome: item.nome,
    ora_inizio: timbratura.ora_entrata || '',
    ora_fine: timbratura.ora_uscita || '',
    pausa_minuti: 0,
    costo_orario: item.costo_orario,
  })
})
setOperaiRapportino(operaiRicostruiti)
  setMessaggioApplicazioneOperai('')
  setMostraForm(true)
}}
      style={{
        width: '100%',
        minHeight: 48,
        marginTop: 14,
        border: 0,
        borderRadius: 10,
        background: 'var(--ao-action)',
        color: 'var(--ao-on-action)',
        fontSize: 16,
        fontWeight: 700,
        cursor: 'pointer',
      }}
    >
      Apri / Modifica rapportino
    </button>
  )}

{mostraForm && cantiereSelezionato && statoRapportino && statoRapportino.versionePrestazioni !== 0 && bozzaV1 && (
  editor
)}
{conflittoV1 && <button type="button" disabled={statoInCorso || salvataggioAttivo}
  onClick={() => { if (!salvataggioInCorso.current && !controlloInCorso.current) void continua() }}>
  Aggiorna stato e varianti
</button>}
{operaio && statoRapportino && statoRapportino.cantiereId === cantiereId && statoRapportino.data === dataRapportino
  && (statoRapportino.versionePrestazioni === 1 || bozzaV1) && (
  <FotoRapportinoMobileV1 key={operaio.id} operaioId={operaio.id}
    contesto={{ cantiere_id: validaUUIDAllegato(statoRapportino.cantiereId), data: validaDataAllegato(statoRapportino.data),
      rapportino_id: statoRapportino.versionePrestazioni === 1 && statoRapportino.rapportinoId
        ? validaUUIDAllegato(statoRapportino.rapportinoId) : null }}
    disabled={statoInCorso || salvataggioAttivo || conflittoV1 || riletturaV1Fallita} />
)}
{mostraForm &&
  cantiereSelezionato &&
  statoRapportino && statoRapportino.versionePrestazioni === 0 && (
    <section
      style={{
        display: 'grid',
        gap: 14,
        padding: 16,
        border: '1px solid var(--ao-border)',
        borderRadius: 12,
        background: 'var(--ao-surface)',
      }}
    >
      <div>
        <div
          style={{
            fontSize: 13,
            color: 'var(--ao-muted)',
          }}
        >
          Cantiere
        </div>
        <strong>{cantiereSelezionato.nome}</strong>
      </div>

      <div>
        <div
          style={{
            fontSize: 13,
            color: 'var(--ao-muted)',
          }}
        >
          Data
        </div>
        <strong>{statoRapportino.data}</strong>
      </div>

      <div>
        <div
          style={{
            fontSize: 13,
            color: 'var(--ao-muted)',
          }}
        >
          Compilato da
        </div>
        <strong>{operaio.nome}</strong>
      </div>
<RapportinoOperaiEditor
  operaiDisponibili={operaiDisponibili}
  value={operaiRapportino}
  onChange={setOperaiRapportino}
  disabled={statoInCorso}
/>
<section
  style={{
    display: 'grid',
    gap: 10,
    padding: 14,
    border: '1px solid var(--ao-divider)',
    borderRadius: 10,
    background: 'var(--ao-surface)',
  }}
>
  <strong>Foto del lavoro</strong>

  <input
    type="file"
    accept="image/*"
    capture="environment"
    multiple
    onChange={(event) => {
      const files = Array.from(event.target.files || [])

      files.forEach((file) => {
        const reader = new FileReader()

        reader.onload = () => {
          if (typeof reader.result !== 'string') return

          setFotoRapportino((correnti) => [
            ...correnti,
            reader.result as string,
          ])
        }

        reader.readAsDataURL(file)
      })

      event.target.value = ''
    }}
  />

  {fotoRapportino.length > 0 && (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gap: 8,
      }}
    >
      {fotoRapportino.map((foto, indice) => (
        <div key={indice} style={{ position: 'relative' }}>
          <img
            src={foto}
            alt={`Foto ${indice + 1}`}
            style={{
              width: '100%',
              aspectRatio: '1',
              objectFit: 'cover',
              borderRadius: 8,
            }}
          />

          <button aria-label={`Rimuovi foto ${indice + 1}`} title="Rimuovi foto" className="ao-portale-rimuovi"
            type="button"
            onClick={() =>
              setFotoRapportino((correnti) =>
                correnti.filter((_, i) => i !== indice)
              )
            }
            style={{
              position: 'absolute',
              top: 4,
              right: 4,
              width: 40,
              height: 40,
              borderRadius: '50%',
              border: 0,
              cursor: 'pointer',
            }}
          >
            <IconaApp nome="X" />
          </button>
        </div>
      ))}
    </div>
  )}
</section>
<RapportinoForm
  cantiereRapporto={cantiereSelezionato.nome}
  setCantiereRapporto={() => {}}
data={dataRapportino}
setData={cambiaDataRapportino}

  note={note}
  setNote={setNote}
  materiali={materiali}
  setMateriali={setMateriali}
  quantitaMateriali={quantitaMateriali}
  setQuantitaMateriali={setQuantitaMateriali}
  costoMateriali={costoMateriali}
  setCostoMateriali={setCostoMateriali}
  salvaRapportino={() => {}}
  aggiornaRapportino={() => {}}
  rapportinoInModifica={
  statoRapportino?.presente && statoRapportino.rapportinoId
    ? statoRapportino.rapportinoId
    : null
}
  cantieri={cantieri}
  inputStyle={{}}
  buttonPrimary={{}}
  buttonSecondary={{}}
  ascoltoRapportino={false}
  operaiAnagrafica={operaiDisponibili}
  operaiRapportinoTemp={operaiRapportinoPreparati.map((item) => ({
    nome: item.nome,
    ora_inizio: item.ora_inizio,
    ora_fine: item.ora_fine,
    ore: item.ore,
    costo_orario: 0,
  }))}
  setOperaiRapportinoTemp={() => {}}
  setPopupFotoRapportino={() => {}}
  fotoCantiere={[]}
  setFotoRapportinoAperte={setFotoRapportinoAperte}
  onClose={() => setMostraForm(false)}
  modalitaPortaleOperai
  salvataggioPortaleDisabilitato={statoInCorso || salvataggioAttivo}
  onSalvaPortale={salvaRapportinoPortale}
  onApplicaOperaiRiconosciuti={applicaProposteOperaiRiconosciuti}
  applicazioneOperaiDisabilitata={statoInCorso}
/>
{messaggioApplicazioneOperai && (
  <p role="status" style={{ margin: '12px 0', color: 'var(--ao-muted)' }}>
    {messaggioApplicazioneOperai}
  </p>
)}

      <div
        style={{
          padding: 14,
          borderRadius: 10,
          background: 'var(--ao-soft)',
          color: 'var(--ao-muted)',
        }}
      >
        Nel prossimo passaggio inseriremo operai presenti,
        orari, lavori eseguiti, materiali e foto.
      </div>

      <button
        type="button"
        onClick={() => setMostraForm(false)}
        style={{
          minHeight: 44,
          border: '1px solid var(--ao-border)',
          borderRadius: 10,
          background: 'var(--ao-surface)',
          fontWeight: 700,
        }}
      >
        Chiudi
      </button>
    </section>
 )}
            <button
              type="button"
              disabled={salvataggioAttivo}
              onClick={esci}
              style={{
                minHeight: 44,
                border: '1px solid var(--ao-border)',
                borderRadius: 10,
                background: 'var(--ao-surface)',
                fontWeight: 700,
              }}
            >
              Cambia operaio
            </button>
            <PulsanteFestiviLocale />
          </div>
          </CalendariDispositivo>
        )}
      </div>
    </main>
  )
}
