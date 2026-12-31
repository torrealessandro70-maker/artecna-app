'use client'

import { useIntestazione } from '../modello/Contesto'
import { useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Download, FileText, FolderOpen, Printer, RefreshCw, Save, Sparkles } from 'lucide-react'
import type { Cantiere } from '../types'
import { leggiFonti, terminiConfermati, type FontiPiano } from '../engines/piani-sicurezza/fonti'
import { leggiBozzaAI } from '../engines/piani-sicurezza/genera'
import { scaricaWord, stampaPiano } from '../engines/piani-sicurezza/esporta'
import {
  apriCopia, creaBozza, documento, fase, redazione, salvaCopia, schede, titoli,
  type Bozza, type Campi, type Scheda, type TipoPiano,
} from '../engines/piani-sicurezza/piano'
import ControlliPiani from './ControlliPiani'
import { esamina, conEsame, registroVuoto, type Conferme } from '../engines/piani-sicurezza/controlli'
import FotoPiani from './FotoPiani'
import AttestatiPiani from './AttestatiPiani'
import AssistentePiani from './AssistentePiani'
import { domanda, suggerimenti, attivitaPreviste, type Proposte } from '../engines/piani-sicurezza/suggerimenti'
import VistaOperativa from './VistaOperativa'
import css from './PianiSicurezza.module.css'

type Props = {
  utenteId: string
  db: SupabaseClient
  cantieri: readonly Cantiere[]
  attivo: TipoPiano | null
  chiudi: () => void
}

type Condivisi = { id: string, campi: Campi }
type Collegamento = { altro?: Condivisi, comunica: (v?: Condivisi) => void }

export default function PianiSicurezza(props: Props) {
  const [pos, aggiornaPos] = useState<Condivisi>()
  const [pimus, aggiornaPimus] = useState<Condivisi>()
  return <>
    <Piano {...props} tipo="pos" altro={pimus} comunica={aggiornaPos} />
    <Piano {...props} tipo="pimus" altro={pos} comunica={aggiornaPimus} />
  </>
}

function Piano({ attivo, utenteId, tipo, cantieri, db, chiudi, altro, comunica }: Props & Collegamento & { tipo: TipoPiano }) {
  const [id, seleziona] = useState('')
  const [revisione, aggiorna] = useState(0)
  const [modificato, modifica] = useState(false)
  const [registroPendente, proteggi] = useState(false)
  const [occupato, occupa] = useState(false)
  const attiva = attivo === tipo
  const sigla = tipo === 'pos' ? 'POS' : 'PiMUS'
  const guida = tipo === 'pos' ? 'po-' : 'pi-'
  const elenco = cantieri.filter(c => c.id && c.destinazione_amministrativa !== 'archivio_acquisti_personali')
    .sort((a, b) => a.nome.localeCompare(b.nome, 'it'))
  const sito = elenco.find(c => c.id === id)
  const sostituisci = () => !(modificato || registroPendente) ||
    window.confirm('I dati non salvati del piano o del registro riservato andranno persi. Continuare?')

  useEffect(() => {
    if (!modificato) return
    const avvisa = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true }
    window.addEventListener('beforeunload', avvisa)
    return () => window.removeEventListener('beforeunload', avvisa)
  }, [modificato])

  if (!attiva && !sito) return null
  return <VistaOperativa visibile={attiva} titolo={'Crea ' + sigla} contesto={titoli[tipo]}
    icona="ClipboardList" onChiudi={chiudi} etichettaRitorno="Torna alla Home">
    <div className={css.piano} data-guida-scope={tipo}>
      <div className={css.carta}>
        <div className={css.azioni}>
          <label className={css.selettore}>Seleziona il cantiere
            <select data-guida={guida + 'cantiere'} aria-label="Seleziona il cantiere" value={sito ? id : ''} disabled={occupato} onChange={e => {
              if (sostituisci()) { seleziona(e.target.value); modifica(false); proteggi(false) }
            }}>
              <option value="">Scegli dall’elenco…</option>
              {elenco.map(c => <option key={c.id} value={c.id}>{c.nome}
                {elenco.some(a => a.id !== c.id && a.nome === c.nome) && ' · ' + c.id?.slice(-8)}
              </option>)}
            </select>
          </label>
          {sito && <button data-guida={guida + 'ricarica'} type="button" disabled={occupato} onClick={() => {
            if (sostituisci()) { modifica(false); proteggi(false); aggiorna(n => n + 1) }
          }}><RefreshCw />Ricarica dati</button>}
        </div>
        {!sito && <p>{elenco.length
          ? 'La scheda si compila con i dati disponibili. Potrai controllarli e chiedere all’AI una prima stesura.'
          : 'Nessun cantiere disponibile. Controlla l’elenco Cantieri.'}</p>}
      </div>
      {sito && <Editor key={id + '-' + revisione} db={db} tipo={tipo} sito={sito} attiva={attiva} utenteId={utenteId} id={id} sigla={sigla} altro={altro} comunica={comunica}
        proteggi={proteggi} modificato={modificato} modifica={modifica} occupato={occupato} occupa={occupa} />}
    </div>
  </VistaOperativa>
}

type EditorProps = Collegamento & {
  attiva: boolean, utenteId: string, proteggi: (v: boolean) => void,
  db: SupabaseClient, tipo: TipoPiano, sito: Cantiere, id: string, sigla: string,
  modificato: boolean, modifica: (v: boolean) => void, occupato: boolean, occupa: (v: boolean) => void,
}

function Editor({ db, tipo, proteggi, attiva, utenteId, sito, id, sigla, modificato, modifica, occupato, occupa, altro, comunica }: EditorProps) {
  // Il componente è legato alla chiave utente, tipo e cantiere. Un aggiornamento
  // dell'elenco generale non deve sovrascrivere una bozza in lavorazione.
  const origine = useRef(sito)
  const intestazione = useIntestazione()
  // I dati proposti inizialmente restano modificabili. Un nuovo modello non
  // deve sostituire né i campi già compilati né quelli di una copia riaperta.
  const modelloIniziale = useRef(intestazione)
  const guida = tipo === 'pos' ? 'po-' : 'pi-'
  const [fonti, impostaFonti] = useState<FontiPiano | null>(null)
  const [bozza, impostaBozza] = useState<Bozza | null>(null)
  const [errore, segnala] = useState('')
  const [stato, informa] = useState('')
  const [copia, daFile] = useState(false)
  const [conferme, verifica] = useState<Conferme>({})
  const [registro, aggiornaRegistro] = useState(registroVuoto)
  const [foto, impostaFoto] = useState<string[]>([])
  const [conferma, confermaInvio] = useState(false)
  const [primaAttiva, memorizzaAttiva] = useState(attiva)
  const [generando, genera] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const lock = useRef(false)
  const attesa = useRef<AbortController | null>(null)
  useEffect(() => {
    let attuale = true
    leggiFonti(db, origine.current, modelloIniziale.current).then(dati => {
      if (!attuale) return
      impostaFonti(dati)
      impostaBozza(creaBozza(tipo, dati))
    }).catch(() => {
      if (attuale) segnala('Lettura del cantiere non riuscita. Ricarica i dati.')
    })
    return () => { attuale = false; attesa.current?.abort() }
  }, [db, tipo])

  function cambiaFoto(valori: string[]) {
    confermaInvio(false)
    impostaFoto(valori)
  }
  if (primaAttiva !== attiva) {
    memorizzaAttiva(attiva)
    if (!attiva) confermaInvio(false)
  }
  const campiCondivisi = bozza?.campi
  useEffect(() => {
    if (campiCondivisi) comunica({ id, campi: campiCondivisi })
    return () => comunica(undefined)
  }, [campiCondivisi, comunica, id])

  if (!bozza || !fonti) return errore ? <p role="alert">{errore}</p>
    : <p role="status">Raccolgo i dati del cantiere…</p>
  const dati = bozza
  const fontiAttuali = fonti
  const proposte = suggerimenti(tipo, dati, fonti.avvisi, altro?.id === id ? altro.campi : undefined)
  const previste = tipo === 'pos' ? attivitaPreviste(dati.campi) : []
  const aggiunta = terminiConfermati(dati.campi, dati.tecnico)
  const testoIntegrato = [dati.tecnico, aggiunta].filter(Boolean).join('\n')
  const esame = esamina(tipo, dati, registro, conferme)
  const documentoAttuale = conEsame(documento(tipo, dati, fontiAttuali), esame, dati.campi.referente)
  const controlliAperti = esame.mancanti.length + esame.verifiche.filter(v => !v.confermato).length

  function aggiorna(valori: Partial<Bozza>) {
    if (!valori.riscontri) verifica({})
    impostaBozza({ ...dati, ...valori })
    modifica(true)
    segnala('')
    informa('')
  }
  function aggiornaCampi(valori: Campi) {
    aggiorna({ campi: { ...dati.campi, ...valori } })
  }
  async function esegui(azione: () => Promise<void>, messaggio: string) {
    if (lock.current) return
    lock.current = true
    occupa(true)
    segnala('')
    informa('')
    try { await azione() }
    catch { segnala(messaggio) }
    finally { lock.current = false; occupa(false) }
  }
  async function prepara() {
    if (foto.length && (!conferma || foto.length > 3)) return
    const immagini = foto.length ? { foto, conferma_foto: true } : {}
    confermaInvio(false)
    const controller = new AbortController()
    attesa.current = controller
    const timer = window.setTimeout(() => controller.abort(), 65000)
    genera(true)
    try {
      const sessione = await db.auth.getSession()
      const token = sessione.data.session?.access_token
      if (!token || sessione.error) { segnala('Sessione non disponibile. Accedi di nuovo.'); return }
      const risposta = await fetch('/api/bozza-sicurezza', {
        method: 'POST', signal: controller.signal, cache: 'no-store',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo, cantiere_id: id, testo: dati.tecnico.trim(), ...immagini }),
      })
      const json = await risposta.json()
      if (!risposta.ok) {
        segnala(typeof json?.error === 'string' ? json.error : 'Bozza non disponibile. Riprova.')
        return
      }
      if (json?.tipo !== tipo || json?.cantiere_id !== id.toLowerCase()) throw Error()
      aggiorna({ proposta: redazione(leggiBozzaAI(json.bozza)) })
    } finally { window.clearTimeout(timer); genera(false); attesa.current = null }
  }
  async function apri(f: File) {
    if (f.size > 5000000) throw Error()
    const contenuto = apriCopia(await f.text(), tipo, id, origine.current.nome)
    if (!window.confirm('Aprire la copia locale al posto della scheda attuale? Le modifiche non salvate andranno perse.')) return
    cambiaFoto([])
    verifica({})
    impostaBozza(contenuto.bozza)
    impostaFonti({ campi: {}, tecnico: '', fonti: contenuto.fonti, avvisi: contenuto.avvisi })
    daFile(true)
    modifica(false)
    informa('Copia aperta. Per ripartire dai dati attuali del cantiere usa Ricarica dati.')
  }
  async function salva() {
    const blob = new Blob([salvaCopia(tipo, id, dati, fontiAttuali)], { type: 'application/json' })
    if (blob.size > 5000000) throw Error()
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = (intestazione.originale ? 'ARTECNA-' : '') + sigla + '-' + sito.nome.replace(/[^\p{L}\p{N}.-]+/gu, '-').slice(0, 80) + '-bozza.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(link.href), 5000)
    modifica(false)
    informa('Download avviato. Conserva il file JSON in una cartella riservata e verifica il salvataggio.')
  }

  return <>
    <div className={css.carta}>
      <div className={css.riga}>
        <h3 data-guida={guida + 'fonti'}>{copia ? 'Copia locale' : 'Dati raccolti'} · {fonti.fonti.length} fonti</h3>
        <span className={css.stato}>{esame.pronto ? 'Piano pronto per la verifica del tecnico' : 'In preparazione · ' + controlliAperti + ' controlli aperti'}</span>
        <button data-guida={guida + 'vai-controlli'} type="button" onClick={() => document.getElementById('controlli-' + tipo)?.focus()}>
          {esame.pronto ? 'Rivedi i riscontri' : 'Vai ai controlli'}
        </button>
      </div>
      <p>{fonti.fonti.join(' · ')}</p>
      {fonti.avvisi.length > 0 && <details className={css.avvisi} open={!esame.pronto}>
        <summary data-guida={guida + 'avvisi'}>{esame.pronto ? 'Avvisi esaminati' : 'Punti da verificare'} ({fonti.avvisi.length})</summary>
        <ul>{fonti.avvisi.map((a, i) => <li key={i}>{a}</li>)}</ul>
      </details>}
      <p className={css.nota}>{tipo === 'pos'
        ? 'Completa con il datore di lavoro i rischi e le misure di ogni fase.'
        : 'La persona competente deve verificare la configurazione sul libretto, sul disegno e sull’eventuale progetto.'}
        {' '}
        <a target="_blank" rel="noopener noreferrer" href={'https://www.gazzettaufficiale.it/eli/gu/2009/09/29/226/so/177/sg/pdf#page=' + (tipo === 'pos' ? 159 : 192)}>
          D.Lgs. 81/08 · {tipo === 'pos' ? 'All. XV, § 3.2' : 'All. XXII'}
        </a>
      </p>
    </div>

    <AssistentePiani utenteId={utenteId} key={copia ? 'locale' : 'app'} tipo={tipo} dati={dati} proposte={proposte}
      occupato={occupato} aggiorna={aggiorna} esegui={esegui} />

    <AttestatiPiani riepilogo={aggiornaRegistro} proteggi={proteggi} verifica={verifica} tipo={tipo} id={id} utenteId={utenteId} dati={dati} occupato={occupato} esegui={esegui} aggiorna={aggiornaCampi} />

    <div className={css.carta}>
      <h3>Prima stesura con AI</h3>
      {!!fonti.daIntegrare?.length && <details className={css.avvisi}>
        <summary>Voci da sintetizzare nel testo tecnico ({fonti.daIntegrare.length})</summary>
        <p>Restano nella scheda locale. Riporta sotto solo i dettagli tecnici che vuoi far considerare all’AI.</p>
        <ul>{fonti.daIntegrare.map((v, i) => <li key={i}>{v}</li>)}</ul>
      </details>}
      <p>Rivedi i termini riconosciuti e aggiungi i dettagli tecnici. Togli nomi, contatti e prezzi. Premendo il pulsante invii all’AI il testo qui sotto e solo le foto che selezioni e confermi. I campi del piano e i documenti restano separati.</p>
      {aggiunta && !dati.proposta && <div className={css.proposta}>
        <p>{aggiunta}</p>
        <div className={css.azioni}>
          <button data-guida={guida + 'integra'} type="button" disabled={occupato || testoIntegrato.length > 16000}
            onClick={() => aggiorna({ tecnico: testoIntegrato })}>Aggiungi al testo tecnico</button>
        </div>
      </div>}
      <label>Testo tecnico per l’AI
        <textarea data-guida={guida + 'tecnico'} rows={5} maxLength={16000} disabled={occupato || !!dati.proposta} value={dati.tecnico}
          placeholder={tipo === 'pos' ? 'Indica attività, fasi, macchine e interferenze note…' : 'Indica le caratteristiche documentate del ponteggio e dell’area…'}
          onChange={e => aggiorna({ tecnico: e.target.value })} />
      </label>
      <FotoPiani guida={guida} db={db} id={id} utenteId={utenteId} foto={foto} cambia={cambiaFoto} conferma={conferma}
        confermaInvio={confermaInvio} occupato={occupato || !!dati.proposta} esegui={esegui} />
      <div className={css.riga}>
        <button data-guida={guida + 'genera'} type="button" className={css.primario} disabled={occupato || !!dati.proposta || (foto.length ? !conferma : !dati.tecnico.trim()) || dati.tecnico.length > 16000}
          onClick={() => esegui(prepara, 'Generazione non riuscita. La scheda è intatta. Riprova o prosegui a mano.')}>
          <Sparkles />{generando ? 'Preparo la bozza…' : 'Prepara bozza con AI'}
        </button>
        <span className={css.nota}>{dati.tecnico.length.toLocaleString('it-IT')} / 16.000</span>
      </div>
      {dati.proposta && <div className={css.proposta}>
        <h4>Proposta AI da rivedere</h4>
        <p className={css.testo}>{dati.proposta}</p>
        <div className={css.azioni}>
          <button data-guida={guida + 'inserisci'} type="button" className={css.primario} disabled={occupato} onClick={() => {
            if (dati.campi.redazione && !window.confirm('Sostituire la sintesi già inserita, comprese le tue modifiche?')) return
            aggiorna({ campi: { ...dati.campi, redazione: dati.proposta }, proposta: '' })
            informa('Sintesi inserita. Puoi modificarla prima di esportare.')
          }}>Inserisci nella bozza</button>
          <button data-guida={guida + 'scarta'} type="button" disabled={occupato} onClick={() => aggiorna({ proposta: '' })}>Scarta proposta</button>
        </div>
      </div>}
      {dati.campi.redazione !== undefined && <label>Sintesi tecnica da verificare
        {/^\s*Verifiche aperte\s*$/im.test(dati.campi.redazione) && <span className={css.nota}>
          Risolvi i quesiti e sostituisci la sezione «Verifiche aperte» con gli esiti prima di presentare il piano.
        </span>}
        <textarea data-guida={guida + 'sintesi'} rows={12} value={dati.campi.redazione} disabled={occupato}
          onChange={e => aggiornaCampi({ redazione: e.target.value })} />
      </label>}
      {errore && <p role="alert" className={css.avvisi}>{errore}</p>}
      <p role="status">{stato}</p>
    </div>

    <div className={css.carta}>
      <div className={css.riga}>
        <h3>Bozza {sigla}</h3>
        <span className={css.nota}>{modificato ? 'Modifiche non salvate' : 'Solo sul dispositivo'}</span>
      </div>
      <p>Salva una copia JSON per riprendere il lavoro. Per riaprirla seleziona lo stesso cantiere e lo stesso piano. Il file contiene dati personali.</p>
      <div className={css.azioni}>
        <button data-guida={guida + 'salva'} type="button" disabled={occupato} onClick={() => esegui(salva, 'Salvataggio non riuscito. Verifica le dimensioni della bozza (massimo 5 MB).')}><Save />Salva bozza</button>
        <input hidden ref={file} type="file" accept=".json,application/json" aria-label="File della bozza" onChange={e => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void esegui(() => apri(f), 'File non valido. Usa una bozza dello stesso cantiere e dello stesso piano, fino a 5 MB.')
        }} />
        <button data-guida={guida + 'apri'} type="button" disabled={occupato} onClick={() => file.current?.click()}><FolderOpen />Apri bozza</button>
      </div>
      {schede[tipo].map((s, i) => <Gruppo key={s.titolo} guida={guida} scheda={s} dati={dati.campi} aggiorna={aggiornaCampi}
        iniziale={i === 0} bloccato={occupato} proposte={proposte} />)}
      {tipo === 'pos' && <>
        {previste.length > 0 && previste.length <= 100 && dati.fasi.length === 1 &&
          !Object.values(dati.fasi[0]).some(v => v.trim()) &&
          <div className={css.azioni}>
            <button data-guida="po-crea-fasi" type="button" disabled={occupato} onClick={() => aggiorna({ fasi: previste.map(attivita => ({ attivita })) })}>
              Crea fasi dalle lavorazioni ({previste.length})
            </button>
            <span className={css.nota}>Una fase per voce. Controlla attività, rischi e misure.</span>
          </div>}
        {dati.fasi.map((valori, i) => <Gruppo key={i} guida={guida} faseDiLavoro scheda={{ ...fase, titolo: fase.titolo + ' ' + (i + 1) }}
          dati={valori} iniziale={i > 0 && i === dati.fasi.length - 1} bloccato={occupato}
          aggiorna={v => aggiorna({ fasi: dati.fasi.map((f, j) => i === j ? { ...f, ...v } : f) })}
          rimuovi={dati.fasi.length > 1 ? () => {
            if (window.confirm('Eliminare questa fase dalla bozza?')) aggiorna({ fasi: dati.fasi.filter((_, j) => j !== i) })
          } : undefined} />)}
        <button data-guida="po-aggiungi-fase" type="button" disabled={occupato || dati.fasi.length >= 100}
          onClick={() => aggiorna({ fasi: [...dati.fasi, {}] })}>+ Aggiungi fase</button>
      </>}
    </div>

    <ControlliPiani tipo={tipo} esame={esame} occupato={occupato} riferimento={(k, v) => {
      aggiorna({ riscontri: { ...dati.riscontri, [k]: v } })
      verifica(prev => ({ ...prev, [k]: false }))
    }} conferma={(k, v) => verifica(prev => ({ ...prev, [k]: v }))} />

    <div className={css.carta}>
      <details>
        <summary data-guida={guida + 'anteprima'}>Anteprima del documento</summary>
        {documentoAttuale.sezioni.map(s => <div key={s.titolo}>
          <h4>{s.titolo}</h4>
          {s.righe.map((r, i) => <p key={i} className={css.testo}><strong>{r.etichetta}</strong>{'\n'}{r.valore.trim() || 'Da completare'}</p>)}
        </div>)}
      </details>
      <p>{dati.proposta ? 'Inserisci o scarta la proposta AI prima di esportare.' : esame.pronto ? 'Il documento include i riscontri confermati.' : 'La stampa riepiloga anche i controlli ancora aperti.'}</p>
      <div className={css.azioni}>
        <button data-guida={guida + 'word'} type="button" disabled={occupato || !!dati.proposta} onClick={() => esegui(() => scaricaWord(documentoAttuale, intestazione), 'Download Word non riuscito. Riprova.')}><Download />Scarica Word</button>
        <button data-guida={guida + 'stampa'} type="button" disabled={occupato || !!dati.proposta} onClick={() => esegui(async () => stampaPiano(documentoAttuale, intestazione), 'Consenti l’apertura della finestra di stampa e riprova.')}><Printer />Stampa / Salva PDF</button>
      </div>
      {errore && <p className={css.avvisi}>{errore}</p>}
    </div>
  </>
}

function Gruppo({ guida, faseDiLavoro, scheda, dati, aggiorna, bloccato, iniziale, rimuovi, proposte = {} }: {
  guida: string, faseDiLavoro?: boolean, proposte?: Proposte
  scheda: Scheda, dati: Campi, aggiorna: (v: Campi) => void, bloccato: boolean, iniziale: boolean, rimuovi?: () => void
}) {
  const presenti = scheda.campi.filter(([k]) => dati[k]?.trim()).length
  const gruppo = faseDiLavoro ? 'fase' : scheda.campi[0][0]
  return <details className={css.gruppo} open={iniziale} data-guida-gruppo={faseDiLavoro || undefined}>
    <summary data-guida={guida + 'gruppo-' + gruppo}><FileText /> {scheda.titolo} <span className={css.nota}> · {presenti}/{scheda.campi.length} campi compilati</span></summary>
    <div className={css.griglia}>
      {scheda.campi.map(([k, nome, lungo]) => {
        const opzioni = !dati[k]?.trim() ? proposte[k] || [] : []
        const unico = opzioni.length === 1 ? opzioni[0] : undefined
        const attributi = {
          'data-guida': guida + (faseDiLavoro ? 'fase-' + k : k === 'cantiere' ? 'nome-cantiere' : k),
          disabled: bloccato, value: dati[k] || '', 'aria-label': nome,
          placeholder: unico?.valore || (opzioni.length ? 'Più valori disponibili. Scegline uno.' : domanda(k, nome)),
          title: unico ? 'Doppio clic per usare il dato da ' + unico.fonte : domanda(k, nome),
          onDoubleClick: () => { if (!bloccato && unico) aggiorna({ [k]: unico.valore }) },
          onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => aggiorna({ [k]: e.target.value }),
        }
        return <div key={k} className={lungo && css.lungo}>
          <label>{nome}
            {lungo
              ? <textarea {...attributi} rows={k === 'lavorazioni' ? 6 : 3} />
              : <input {...attributi} readOnly={k === 'cantiere'} />}
          </label>
          {opzioni.map((p, i) => <div key={i} className={css.riga}>
            <div className={css.estratto}>
              <span className={css.nota}>{p.fonte}</span>
              {(!unico || p.valore.length > 42) && <details><summary>Vedi il dato</summary><p className={css.testo}>{p.valore}</p></details>}
            </div>
            <button data-guida={guida + 'usa'} type="button" disabled={bloccato} onClick={() => aggiorna({ [k]: p.valore })}>Usa</button>
          </div>)}
        </div>
      })}
      {rimuovi && <button data-guida="po-rimuovi-fase" type="button" disabled={bloccato} onClick={rimuovi}>Elimina fase</button>}
    </div>
  </details>
}
