'use client'

import PromemoriaRegistro from '../PromemoriaRegistro'

import PulsanteGuida from '../../guida/PulsanteGuida'
import { IconaApp } from '../../design/IconaApp'
import { useState, type CSSProperties, type FormEvent } from 'react'
import {
  TIPI_ATTIVITA,
  aggiungiUnOra,
  dataLocale,
  type AttivitaAgenda,
  type OpzioneCollegamento,

  type TipoAttivita,
  type TipoCollegamento,
  type VoceChecklistAttivita,
} from './utils'

import {statusOf} from './bridge'
import {statuses,priorities, type Task} from '../attivitaModel'
import CrewFields, {collisionNotes, CollisionWarning} from '../CrewFields'

type Props = {
  tasks:Task[]
  operai:{id?:string;nome:string;stato?:string}[]
  issue:string
  busy:boolean
  aperto: boolean
  attivitaInModifica?: AttivitaAgenda | null
  bozzaIntervento?: AttivitaAgenda
  opzioniCollegamento: OpzioneCollegamento[]
  onChiudi: () => void
  onSalva: (attivita: AttivitaAgenda) => void
  buttonPrimary: CSSProperties
  buttonSecondary: CSSProperties
}

export default function PopupNuovaAttivita({
  aperto, operai, tasks, issue, busy,
  attivitaInModifica: originale = null, bozzaIntervento,
  opzioniCollegamento,
  onChiudi,
  onSalva,
  buttonPrimary,
  buttonSecondary,
}: Props) {
  // Mantieni anche la revisione mostrata all'apertura. Un aggiornamento
  // da un altro dispositivo non deve autorizzare il salvataggio dei dati vecchi.
  const [attivitaInModifica] = useState(originale || bozzaIntervento)
  const [modifica] = useState(!!originale)
  const collegamentoIniziale = attivitaInModifica?.collegamento
  const manutenzione = collegamentoIniziale?.tipo==='manutenzione'
  const daRegistro = manutenzione || collegamentoIniziale?.tipo==='intervento'
  // Dal registro può arrivare una scadenza corretta per lo stesso ciclo.
  // Mantieni data, ora, note e revisione dell'appuntamento già concordato.
  const collegamentoRegistro = manutenzione && bozzaIntervento?.collegamento?.tipo==='manutenzione' &&
    bozzaIntervento.collegamento.id===collegamentoIniziale.id && bozzaIntervento.collegamento.ciclo===collegamentoIniziale.ciclo
    ? bozzaIntervento.collegamento : collegamentoIniziale
  const valoreCollegamentoIniziale = collegamentoIniziale
    ? `${collegamentoIniziale.tipo}:${
        collegamentoIniziale.id || collegamentoIniziale.etichetta
      }`
    : ''
  const [titolo, setTitolo] = useState(attivitaInModifica?.titolo || '')
  const [descrizione, setDescrizione] = useState(
    attivitaInModifica?.descrizione || ''
  )
  const [checklist, setChecklist] = useState<VoceChecklistAttivita[]>(() =>
    (attivitaInModifica?.checklist || []).map((voce) => ({ ...voce }))
  )
  const [data, setData] = useState(attivitaInModifica?.data || dataLocale())
  const oraIniziale = attivitaInModifica?.ora || '09:00'
  const [ora, setOra] = useState(oraIniziale)
  const [oraFine, setOraFine] = useState(
    attivitaInModifica?.oraFine === '24:00' ? '23:59' : attivitaInModifica?.oraFine || aggiungiUnOra(oraIniziale)
  )
  const [erroreOrario, setErroreOrario] = useState('')
  const [tipo, setTipo] = useState<TipoAttivita>(
    attivitaInModifica?.tipo || 'Sopralluogo'
  )
  const [livello,setLivello]=useState(attivitaInModifica?statusOf(attivitaInModifica):0)
  const stato=livello===3?'completata':'da_fare'
  const [priorita,setPriorita]=useState(attivitaInModifica?.piano?.priorita||0)
  const [operaio,setOperaio]=useState(attivitaInModifica?.piano?.operaio||'')
  const [squadra,setSquadra]=useState<string[]>(attivitaInModifica?.piano?.squadra??[])
  const [tipoCollegamento, setTipoCollegamento] =
    useState<TipoCollegamento | ''>(collegamentoIniziale?.tipo || '')
  const [valoreCollegamento, setValoreCollegamento] = useState(
    valoreCollegamentoIniziale
  )

  if (!aperto) return null

  const opzioniDisponibili = tipoCollegamento
    ? opzioniCollegamento.filter((opzione) => opzione.tipo === tipoCollegamento)
    : []
  const opzioneInizialeMancante =
    collegamentoIniziale &&
    collegamentoIniziale.tipo === tipoCollegamento &&
    valoreCollegamentoIniziale &&
    !opzioniDisponibili.some(
      (opzione) => opzione.valore === valoreCollegamentoIniziale
    )
      ? {
          ...collegamentoIniziale,
          valore: valoreCollegamentoIniziale,
        }
      : null
  const opzioniFiltrate = opzioneInizialeMancante
    ? [...opzioniDisponibili, opzioneInizialeMancante]
    : opzioniDisponibili
  const checklistValida = checklist.filter((voce) => voce.testo.trim())
  const checklistCompletata =
    checklistValida.length > 0 && checklistValida.every((voce) => voce.completata)
  const fineEffettiva=attivitaInModifica?.oraFine==='24:00' && oraFine==='23:59' ? '24:00' : oraFine
  const minuti=(time:string)=>Number(time.slice(0,2))*60+Number(time.slice(3,5))
  const avvisi=collisionNotes({
    id:attivitaInModifica?.id||'', title:titolo, notes:descrizione, site:'', steps:[],
    worker:operaio, crew:squadra, status:livello, priority:priorita,
    day:data, time:ora, minutes:minuti(fineEffettiva)-minuti(ora)
  },tasks,operai)

  const salva = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!oraFine || oraFine < ora) {
      setErroreOrario("L'ora di fine non può essere precedente all'ora di inizio.")
      return
    }
    const opzione = opzioniFiltrate.find(
      (elemento) => elemento.valore === valoreCollegamento
    )

    onSalva({
      id: attivitaInModifica?.id || crypto.randomUUID(),
      titolo: titolo.trim(),
      descrizione: descrizione.trim(),
      data,
      ora,
      oraFine: fineEffettiva,
      tipo,
      stato,revisione:attivitaInModifica?.revisione,piano:{livello,priorita,operaio,squadra},
      checklist: checklistValida.map((voce) => ({
        ...voce,completata:livello===3||voce.completata,
        testo: voce.testo.trim(),
      })),
      collegamento: daRegistro ? collegamentoRegistro : opzione
        ? { tipo: opzione.tipo, id: opzione.id, etichetta: opzione.etichetta }
        : undefined,
      createdAt: attivitaInModifica?.createdAt || new Date().toISOString(),
    })
  }

  const stileCampo: CSSProperties = {
    width: '100%',
    minHeight: 50,
    padding: '11px 12px',
    border: '1px solid #cbd5e1',
    borderRadius: 10,
    background: '#fff',
    fontSize: 16,
  }

  return (
    <div
      className="ao-agenda-popup"
      role="presentation"
      onClick={onChiudi}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 12000,
        display: 'grid',
        placeItems: 'center',
        padding: 18,
        background: 'rgba(15,23,42,0.5)',
      }}
    >
      <form data-guida-scope="ag-form" data-festivi-cantiere={tipoCollegamento === 'cantiere'
        ? opzioniFiltrate.find(v => v.valore === valoreCollegamento)?.id : undefined}
        onSubmit={salva}
        onClick={(event) => event.stopPropagation()}
        style={{
          width: 'min(100%, 620px)',
          maxHeight: '92vh',
          overflowY: 'auto',
          padding: 22,
          borderRadius: 'var(--ao-radius)',
          background: 'var(--ao-surface)',
          boxShadow: '0 24px 70px rgba(15,23,42,0.3)',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 18 }}>
          <h2 style={{ margin: 0 }}>{modifica ? 'Modifica attività' : 'Nuova attività'}</h2>
          <PulsanteGuida area="agenda" contesto="ag-form" />
        </div>

        {bozzaIntervento && <p role="status" style={{marginBottom:14}}>
          {modifica ? (manutenzione ? 'Questa manutenzione' : 'Questo intervento')+' è già in Agenda. Qui puoi aggiornare l’appuntamento esistente.'
            : 'Controlla data, orari e note. L’appuntamento sarà registrato solo con «Salva attività».'}
        </p>}
        <div style={{ display: 'grid', gap: 14 }}>
          <label style={{ display: 'grid', gap: 6, fontWeight: 700 }}>
            Titolo
            <input
              data-guida="ag-titolo"
              value={titolo}
              onChange={(event) => setTitolo(event.target.value)}
              autoFocus
              required
              style={stileCampo}
            />
          </label>

          <section
            aria-labelledby="titolo-checklist-attivita"
            style={{
              padding: 14,
              border: '1px solid var(--ao-divider)',
              borderRadius: 12,
              background: 'var(--ao-soft)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                flexWrap: 'wrap',
              }}
            >
              <strong id="titolo-checklist-attivita" style={{ fontSize: 17 }}>
                <IconaApp nome="Check" /> Checklist
              </strong>
              <button
                type="button"
                data-guida="ag-voce"
                onClick={() =>
                  setChecklist((correnti) => [
                    ...correnti,
                    { id: crypto.randomUUID(), testo: '', completata: false },
                  ])
                }
                style={{
                  ...buttonSecondary,
                  minHeight: 46,
                  padding: '9px 14px',
                  fontWeight: 800,
                }}
              >
                <IconaApp nome="Plus" /> Nuova voce
              </button>
            </div>

            {checklist.length === 0 ? (
              <div style={{ marginTop: 10, color: 'var(--ao-muted)', fontSize: 14 }}>
                Nessuna voce. Aggiungi i passaggi operativi dell’attività.
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 9, marginTop: 12 }}>
                {checklist.map((voce, indice) => (
                  <div
                    key={voce.id}
                    style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                  >
                    <input
                      type="checkbox"
                      data-guida="ag-spunta"
                      checked={voce.completata}
                      onChange={(event) =>
                        setChecklist((correnti) =>
                          correnti.map((item) =>
                            item.id === voce.id
                              ? { ...item, completata: event.target.checked }
                              : item
                          )
                        )
                      }
                      aria-label={`Completa voce ${indice + 1}`}
                      style={{ width: 26, height: 26, flex: '0 0 26px' }}
                    />
                    <input
                      data-guida="ag-testo"
                      value={voce.testo}
                      onChange={(event) =>
                        setChecklist((correnti) =>
                          correnti.map((item) =>
                            item.id === voce.id
                              ? { ...item, testo: event.target.value }
                              : item
                          )
                        )
                      }
                      placeholder="Scrivi una voce..."
                      aria-label={`Testo voce ${indice + 1}`}
                      style={{ ...stileCampo, minWidth: 0, flex: 1 }}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setChecklist((correnti) =>
                          correnti.filter((item) => item.id !== voce.id)
                        )
                      }
                      data-guida="ag-togli"
                      aria-label={`Elimina voce ${indice + 1}`}
                      style={{
                        width: 46,
                        height: 46,
                        flex: '0 0 46px',
                        border: '1px solid var(--ao-negative)',
                        borderRadius: 9,
                        background: 'var(--ao-surface)',
                        color: 'var(--ao-negative)',
                        fontSize: 22,
                        cursor: 'pointer',
                      }}
                    >
                      <IconaApp nome="X" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {checklistCompletata && stato !== 'completata' && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                  marginTop: 12,
                  padding: 11,
                  border: '1px solid var(--ao-positive)',
                  borderRadius: 10,
                  background: 'var(--ao-positive-bg)',
                  color: 'var(--ao-positive)',
                }}
              >
                <span>Tutte le voci sono completate.</span>
                <button data-visual-action="primary"
                  type="button"
                  data-guida="ag-chiudi-lista"
                  onClick={() => setLivello(3)}
                  style={{
                    ...buttonPrimary,
                    minHeight: 44,
                    padding: '9px 13px',
                    background: 'var(--ao-emphasis)',
                  }}
                >
                  Completa attività
                </button>
              </div>
            )}
          </section>

          <label style={{ display: 'grid', gap: 6, fontWeight: 700 }}>
            Note
            <textarea
              data-guida="ag-note"
              value={descrizione}
              onChange={(event) => setDescrizione(event.target.value)}
              style={{ ...stileCampo, minHeight: 90, resize: 'vertical' }}
            />
          </label>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: 12,
            }}
          >
            <label style={{ display: 'grid', gap: 6, fontWeight: 700 }}>
              Data
              <input
                type="date"
                data-guida="ag-data"
                value={data}
                onChange={(event) => setData(event.target.value)}
                required
                style={stileCampo}
              />
            </label>
            <label style={{ display: 'grid', gap: 6, fontWeight: 700 }}>
              Ora inizio
              <input
                type="time"
                data-guida="ag-inizio"
                value={ora}
                onChange={(event) => {
                  const nuovaOra = event.target.value
                  setOra(nuovaOra)
                  setErroreOrario('')
                  if (!oraFine || oraFine < nuovaOra) {
                    setOraFine(aggiungiUnOra(nuovaOra))
                  }
                }}
                required
                style={stileCampo}
              />
            </label>
            <label style={{ display: 'grid', gap: 6, fontWeight: 700 }}>
              Ora fine
              <input
                type="time"
                data-guida="ag-fine"
                value={oraFine}
                onChange={(event) => {
                  setOraFine(event.target.value)
                  setErroreOrario('')
                }}
                required
                min={ora}
                aria-invalid={Boolean(erroreOrario)}
                style={stileCampo}
              />
            </label>
          </div>

          {daRegistro && collegamentoRegistro?.id &&
            <PromemoriaRegistro tipo={manutenzione?'manutenzioni':'interventi'} id={collegamentoRegistro.id}
              scadenza={collegamentoRegistro.scadenza} appuntamento={data+'T'+ora} />}

          {erroreOrario && (
            <div role="alert" style={{ color: 'var(--ao-negative)', fontWeight: 700 }}>
              {erroreOrario}
            </div>
          )}

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
              gap: 12,
            }}
          >
            <label style={{ display: 'grid', gap: 6, fontWeight: 700 }}>
              Tipo attività
              <select
                data-guida="ag-tipo"
                value={tipo}
                onChange={(event) => setTipo(event.target.value as TipoAttivita)}
                style={stileCampo}
              >
                {TIPI_ATTIVITA.map((valore) => (
                  <option key={valore} value={valore}>
                    {valore}
                  </option>
                ))}
              </select>
            </label>
            <label style={{ display: 'grid', gap: 6, fontWeight: 700 }}>
              {attivitaInModifica?.oraFine==='24:00'&&oraFine==='23:59'&&<small>Fine a mezzanotte conservata</small>}
              Stato
              <select
                data-guida="ag-stato"
                value={livello} style={stileCampo} onChange={e=>setLivello(+e.target.value)}>
                 {statuses.map((x,i)=><option key={i} value={i}>{x}</option>)}
               </select>
              </label>
              <label>Priorità
               <select style={stileCampo} data-guida="ag-priorita" value={priorita} onChange={e=>setPriorita(+e.target.value)}>
                {priorities.map((x,i)=><option key={i} value={i}>{x}</option>)}
               </select>
              </label>
          </div>
          <CrewFields workers={operai} worker={operaio} crew={squadra}
            onChange={(id,others)=>{setOperaio(id);setSquadra(others)}}/>
          <CollisionWarning notes={avvisi}/>

          {daRegistro && collegamentoRegistro ? <div style={{padding:12,background:'var(--ao-soft)'}}>
            <strong>{manutenzione ? 'Manutenzione collegata' : 'Intervento collegato'}</strong> · {collegamentoRegistro.etichetta}
            {manutenzione && <small style={{display:'block'}}>Scadenza nel registro del {collegamentoRegistro.scadenza?.split('-').reverse().join('/')}. Per aggiornare la prossima scadenza usa «Segna eseguita» nel registro.</small>}
            <small style={{display:'block'}}>Le modifiche in Agenda riguardano solo l’appuntamento. Per gli avvisi usa «Salva promemoria».</small>
          </div> : <fieldset
            style={{
              margin: 0,
              padding: 14,
              border: '1px solid var(--ao-divider)',
              borderRadius: 12,
            }}
          >
            <legend style={{ padding: '0 6px', fontWeight: 800 }}>
              Collegamento al Fascicolo (opzionale)
            </legend>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                gap: 12,
              }}
            >
              <label style={{ display: 'grid', gap: 6, fontWeight: 700 }}>
                Collega a
                <select
                  data-guida="ag-collega"
                  value={tipoCollegamento}
                  onChange={(event) => {
                    setTipoCollegamento(event.target.value as TipoCollegamento | '')
                    setValoreCollegamento('')
                  }}
                  style={stileCampo}
                >
                  <option value="">Nessun collegamento</option>
                  <option value="sopralluogo">Sopralluogo</option>
                  <option value="cantiere">Cantiere</option>
                  <option value="cliente">Cliente</option>
                  <option value="preventivo">Preventivo</option>
                </select>
              </label>

              {tipoCollegamento && (
                <label style={{ display: 'grid', gap: 6, fontWeight: 700 }}>
                  Fascicolo
                  <select
                    data-guida="ag-fascicolo"
                    value={valoreCollegamento}
                    onChange={(event) => setValoreCollegamento(event.target.value)}
                    style={stileCampo}
                  >
                    <option value="">Seleziona...</option>
                    {opzioniFiltrate.map((opzione) => (
                      <option key={opzione.valore} value={opzione.valore}>
                        {opzione.etichetta}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </fieldset>}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 10,
            flexWrap: 'wrap',
            marginTop: 20,
          }}
        >
          <button
            type="button"
            data-guida="ag-annulla"
            onClick={onChiudi}
            style={{ ...buttonSecondary, minHeight: 50, padding: '11px 18px' }}
          >
            Annulla
          </button>
          <button data-visual-action="primary"
            data-guida="ag-salva"
            type="submit" disabled={busy}
            style={{ ...buttonPrimary, minHeight: 50, padding: '11px 20px' }}
          >
            {modifica ? 'Salva modifiche' : 'Salva attività'}
          </button>
        </div>
        {issue&&<p role="alert">{issue}</p>}
      </form>
    </div>
  )
}
