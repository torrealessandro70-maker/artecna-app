'use client'

import { oreRapportino } from './oreRapportino'
import { IconaApp } from '../design/IconaApp'
import {
  useEffect,
  useState,
  type CSSProperties,
  type Dispatch,
  type SetStateAction,
} from 'react'
import type { Cantiere, Operaio, OperaioRapportinoInput } from '../types'
import type { PropostaOperaioRiconosciuto } from '../utils/applicaOperaiRiconosciuti'
import RapportinoForm, {
  type OperaioRapportinoTemp,
} from './RapportinoForm'
import RapportiniTable from './RapportiniTable'
import StaffView from './StaffView'
import LinkRapportiniMobile from './LinkRapportiniMobile'
import { supabase } from '../../lib/supabaseClient'

type Props = {
  destinazioneNotifica?: { cantiere_id: string; giorno_lavoro: string } | null
  onRimuoviDestinazione?: () => void
  onNuovoStrutturato?: (cantiereId?: string) => void
  cardStyle: CSSProperties
  rapportiniFiltrati: any[]
  fotoCantiere: any[]
  setFotoRapportinoAperte: (foto: any[]) => void
  preparaModificaRapportino: (rapportino: any) => void
  eliminaRapportino: (id?: string) => void | Promise<void>
  generaPdfRapportinoFotografico: (
    rapportino: any
  ) => void | Promise<void>
  cantiereRapporto: string
  setCantiereRapporto: (cantiere: string) => void
  data: string
  setData: (data: string) => void
  note: string
  setNote: (note: string) => void
  materiali: string
  setMateriali: (materiali: string) => void
  quantitaMateriali: string
  setQuantitaMateriali: (quantita: string) => void
  costoMateriali: string
  setCostoMateriali: (costo: string) => void
  salvaRapportino: () => void | Promise<void>
  aggiornaRapportino: () => void | Promise<void>
  rapportinoInModifica: string | null
  cantieri: Cantiere[]
  inputStyle: CSSProperties
  buttonPrimary: CSSProperties
  buttonSecondary: CSSProperties
  ascoltoRapportino: boolean
  avviaDettaturaRapportino: () => void
  fermaDettaturaRapportino: () => void
  operaiAnagrafica: Operaio[]
  operaiRapportino: readonly OperaioRapportinoInput[]
  onChangeOperaiRapportino: (operai: OperaioRapportinoInput[]) => void
  onApplicaOperaiRiconosciuti?: (proposte: readonly PropostaOperaioRiconosciuto[]) => void
  operaiRapportinoDisabilitati?: boolean
  operaiRapportinoTemp: OperaioRapportinoTemp[]
  setOperaiRapportinoTemp: Dispatch<
    SetStateAction<OperaioRapportinoTemp[]>
  >
  setPopupFotoRapportino: (aperto: boolean) => void
}

export default function RapportiniPanel({
  onNuovoStrutturato,
  cardStyle,
  rapportiniFiltrati,
  destinazioneNotifica,
  onRimuoviDestinazione,
  fotoCantiere,
  setFotoRapportinoAperte,
  preparaModificaRapportino,
  eliminaRapportino,
  generaPdfRapportinoFotografico,
  cantiereRapporto,
  setCantiereRapporto,
  data,
  setData,
  note,
  setNote,
  materiali,
  setMateriali,
  quantitaMateriali,
  setQuantitaMateriali,
  costoMateriali,
  setCostoMateriali,
  salvaRapportino,
  aggiornaRapportino,
  rapportinoInModifica,
  cantieri,
  inputStyle,
  buttonPrimary,
  buttonSecondary,
  ascoltoRapportino,
  avviaDettaturaRapportino,
  fermaDettaturaRapportino,
  operaiAnagrafica,
  operaiRapportino,
  onChangeOperaiRapportino,
  onApplicaOperaiRiconosciuti,
  operaiRapportinoDisabilitati,
  operaiRapportinoTemp,
  setOperaiRapportinoTemp,
  setPopupFotoRapportino,
}: Props) {
  const [mostraInserimento, setMostraInserimento] = useState(false)
  const [ricercaStorico, setRicercaStorico] = useState('')
  const [cantiereStorico, setCantiereStorico] = useState('')
  const cantieriStorico = Array.from(new Set(
    rapportiniFiltrati.map((rapportino) => String(rapportino.cantiere || '').trim()).filter(Boolean)
  ))
  const [dataDaStorico, setDataDaStorico] = useState('')
  const [dataAStorico, setDataAStorico] = useState('')
  const queryStorico = ricercaStorico.trim().toLowerCase()
  const adesso = new Date()
  const oggi = `${adesso.getFullYear()}-${String(adesso.getMonth() + 1).padStart(2, '0')}-${String(adesso.getDate()).padStart(2, '0')}`
  const rapportiniVisualizzati = rapportiniFiltrati.filter((rapportino) => {
    if (destinazioneNotifica) return rapportino.cantiere_id === destinazioneNotifica.cantiere_id
      && rapportino.data === destinazioneNotifica.giorno_lavoro
    const dataRapportino = String(rapportino.data || '')
    if (!queryStorico && !cantiereStorico && !dataDaStorico && !dataAStorico) return dataRapportino === oggi
    if (cantiereStorico && String(rapportino.cantiere || '').trim() !== cantiereStorico) return false
    if (dataDaStorico && dataRapportino < dataDaStorico) return false
    if (dataAStorico && dataRapportino > dataAStorico) return false
    return !queryStorico || [
      rapportino.cantiere, rapportino.note, rapportino.operai,
      rapportino.compilato_da_nome, rapportino.materiali,
    ].some((valore) => String(valore || '').toLowerCase().includes(queryStorico))
  })

  useEffect(() => {
    if (rapportinoInModifica !== null) {
      setMostraInserimento(true)
    }
  }, [rapportinoInModifica])

  const cantieriCoinvolti = new Set(
    rapportiniFiltrati
      .map((rapportino) => String(rapportino.cantiere || '').trim())
      .filter(Boolean)
  ).size

  const totaleOreRapportini = rapportiniFiltrati.reduce(
    (totale, rapportino) => {
      const ore = parseFloat(String(rapportino.ore || 0).replace(',', '.'))

      return totale + (Number.isNaN(ore) ? 0 : ore)
    },
    0
  )

  const rapportinoCorrente = rapportinoInModifica
    ? rapportiniFiltrati.find(
        (rapportino) => rapportino.id === rapportinoInModifica
      )
    : undefined

  return (
    <section className="staff-owner" style={cardStyle} data-guida-scope="rapportini">
      <h2><IconaApp nome="ClipboardList" /> Diario di Cantiere</h2>
      <p style={{ color: 'var(--ao-muted)' }}>
        Riepilogo operativo dei rapportini salvati per cantiere.
      </p>
      <LinkRapportiniMobile client={supabase} buttonPrimary={buttonPrimary} buttonSecondary={buttonSecondary} inputStyle={inputStyle} />

      <button data-visual-action="primary" data-guida="ra-nuovo"
        type="button"
        onClick={() => onNuovoStrutturato ? onNuovoStrutturato() : setMostraInserimento(true)}
        style={buttonPrimary}
      >
        <IconaApp nome="Plus" /> Aggiungi rapportino
      </button>

      {mostraInserimento && (
        <RapportinoForm
          cantiereRapporto={cantiereRapporto}
          setCantiereRapporto={setCantiereRapporto}
          data={data}
          setData={setData}
          compilatoDaNome={rapportinoCorrente?.compilato_da_nome}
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
          operaiRapportino={rapportinoInModifica === null ? operaiRapportino : undefined}
          onChangeOperaiRapportino={rapportinoInModifica === null ? onChangeOperaiRapportino : undefined}
          onApplicaOperaiRiconosciuti={rapportinoInModifica === null ? onApplicaOperaiRiconosciuti : undefined}
          operaiRapportinoDisabilitati={operaiRapportinoDisabilitati}
          operaiRapportinoTemp={operaiRapportinoTemp}
          setOperaiRapportinoTemp={setOperaiRapportinoTemp}
          setPopupFotoRapportino={setPopupFotoRapportino}
          fotoCantiere={fotoCantiere}
          setFotoRapportinoAperte={setFotoRapportinoAperte}
          onClose={() => setMostraInserimento(false)}
        />
      )}

      <div data-guida="ra-riepilogo"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
          gap: 12,
          margin: '18px 0',
        }}
      >
        <div
          style={{
            padding: 14,
            border: '1px solid var(--ao-divider)',
            borderRadius: 10,
            background: 'var(--ao-soft)',
          }}
        >
          <div style={{ color: 'var(--ao-muted)', fontSize: 13 }}>
            Numero rapportini
          </div>
          <strong style={{ display: 'block', marginTop: 4, fontSize: 22 }}>
            {rapportiniFiltrati.length}
          </strong>
        </div>

        <div
          style={{
            padding: 14,
            border: '1px solid var(--ao-divider)',
            borderRadius: 10,
            background: 'var(--ao-soft)',
          }}
        >
          <div style={{ color: 'var(--ao-muted)', fontSize: 13 }}>
            Cantieri coinvolti
          </div>
          <strong style={{ display: 'block', marginTop: 4, fontSize: 22 }}>
            {cantieriCoinvolti}
          </strong>
        </div>

        <div
          style={{
            padding: 14,
            border: '1px solid var(--ao-divider)',
            borderRadius: 10,
            background: 'var(--ao-soft)',
          }}
        >
          <div style={{ color: 'var(--ao-muted)', fontSize: 13 }}>
            Totale ore rapportini
          </div>
          <strong style={{ display: 'block', marginTop: 4, fontSize: 22 }}>
            {oreRapportino(totaleOreRapportini)}
          </strong>
        </div>
      </div>

      <div style={{ display: 'grid', gap: 10, marginBottom: 12 }}>
        <label style={{ display: 'grid', gap: 4 }}>
          Cerca rapportino
          <input
            type="search" data-guida="ra-cerca"
            value={ricercaStorico}
            onChange={(e) => setRicercaStorico(e.target.value)}
            style={{ ...inputStyle, width: '100%', boxSizing: 'border-box' }}
          />
        </label>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: 10 }}>
          <label style={{ display: 'grid', gap: 4 }}>
            Cantiere
            <select data-guida="ra-filtro-cantiere" value={cantiereStorico} onChange={(e) => setCantiereStorico(e.target.value)} style={inputStyle}>
              <option value="">Tutti i cantieri</option>
              {cantieriStorico.map((nome) => <option key={nome} value={nome}>{nome}</option>)}
            </select>
          </label>
          <label style={{ display: 'grid', gap: 4 }}>
            Da
            <input type="date" data-guida="ra-filtro-da" value={dataDaStorico} onChange={(e) => setDataDaStorico(e.target.value)} style={inputStyle} />
          </label>
          <label style={{ display: 'grid', gap: 4 }}>
            A
            <input type="date" data-guida="ra-filtro-a" value={dataAStorico} onChange={(e) => setDataAStorico(e.target.value)} style={inputStyle} />
          </label>
          <button type="button" data-guida="ra-reset" style={buttonSecondary} onClick={() => {
            setRicercaStorico('')
            setCantiereStorico('')
            setDataDaStorico('')
            setDataAStorico('')
          }}>
            Reset filtri
          </button>
        </div>
        <div style={{ color: 'var(--ao-muted)', fontSize: 13 }}>
          Rapportini visualizzati: {rapportiniVisualizzati.length}
        </div>
      </div>

      {destinazioneNotifica && <p role="status">
        Rapportini del cantiere · {destinazioneNotifica.giorno_lavoro}{' '}
        <button type="button" data-guida="ra-notifica" onClick={onRimuoviDestinazione}>Rimuovi filtro notifica</button>
      </p>}
      {rapportiniVisualizzati.length === 0 ? (
        <p>Nessun rapportino trovato</p>
      ) : (
      <StaffView scope="reports" label="Rapportini"><RapportiniTable
        rapportini={rapportiniVisualizzati}
        queryRicerca={ricercaStorico}
        mostraCantiere={true}
        fotoCantiere={fotoCantiere}
        setFotoRapportinoAperte={setFotoRapportinoAperte}
        onModifica={preparaModificaRapportino}
        eliminaRapportino={eliminaRapportino}
        generaPdfRapportinoFotografico={generaPdfRapportinoFotografico}
      /></StaffView>
      )}
    </section>
  )
}
