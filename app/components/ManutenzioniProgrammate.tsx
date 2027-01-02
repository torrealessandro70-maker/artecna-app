'use client'

import PromemoriaRegistro from './PromemoriaRegistro'

import { daIndirizzo } from '../schedule/festivita'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { IconaApp } from '../design/IconaApp'
import type { DestinazioneManutenzione } from './agenda/useAgendaRegistro'
import type { Intervento } from '../engines/interventi/chiamate'
import {
  bozzaAvviso, canaliAvviso, completaPiano, nuovoPiano, oggiRoma, statoPiano,
  type ArchivioManutenzioni, type PianoManutenzione,
} from '../engines/interventi/manutenzioni'
import css from './InterventiChiamata.module.css'

type Props = {
  archivio: ArchivioManutenzioni
  interventi: readonly Intervento[]
  onIntervento: (p: PianoManutenzione) => void
  onAgenda?: (p: PianoManutenzione) => void
  daAgenda?: DestinazioneManutenzione
}

type Operazione = 'nuova' | 'modifica' | 'avviso' | 'eseguita' | 'sospendi' | 'riprendi'
type Scelta = { tipo: Operazione; piano: PianoManutenzione }
type Stato = ReturnType<typeof statoPiano>

const stati = {
  scaduta: 'Scaduta', in_scadenza: 'In scadenza', futura: 'Programmata', sospesa: 'Sospesa',
} satisfies Record<Stato, string>
const titoli = {
  nuova: 'Nuova manutenzione', modifica: 'Modifica manutenzione', avviso: 'Avviso al cliente',
  eseguita: 'Registra manutenzione eseguita', sospendi: 'Sospendi manutenzione', riprendi: 'Riprendi manutenzione',
}
const data = (iso: string) => iso.split('-').reverse().join('/')
const avvisato = (p: PianoManutenzione) => Boolean(p.prossima && p.avvisata === p.prossima)
const frequenza = (n: number) => n === 1 ? 'Ogni mese' : 'Ogni ' + n + ' mesi'

function Modifica({ piano, interventi, salva }: {
  piano: PianoManutenzione
  interventi: readonly Intervento[]
  salva: ArchivioManutenzioni['salva']
}) {
  const [p, setP] = useState(piano)
  const [origine, setOrigine] = useState('')
  function importa(id: string) {
    const i = interventi.find(voce => voce.id === id)
    if (!i) return
    setOrigine(id)
    setP({ ...p, cliente: i.cliente, telefono: i.telefono, indirizzo: i.indirizzo, email: '', lavoro: i.descrizione })
  }
  function conferma(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const campi = new FormData(e.currentTarget)
    const cambiata = p.prossima !== piano.prossima || p.cliente.trim() !== piano.cliente
    void salva({
      ...p, cliente: p.cliente.trim(), lavoro: p.lavoro.trim(), telefono: p.telefono.trim(),
      email: p.email.trim(), indirizzo: p.indirizzo.trim(), mesi: Number(campi.get('mesi')),
      anticipo: Number(campi.get('anticipo')), avvisata: cambiata ? '' : piano.avvisata,
    })
  }
  const troppoLungo = p.cliente.length > 160 || p.telefono.length > 60 || p.indirizzo.length > 250 || p.lavoro.length > 350
  return <form className={css.campi} onSubmit={conferma}>
    {interventi.length > 0 && <label className={css.largo}>Copia da un intervento (facoltativo)
      <select value={origine} onChange={e => importa(e.target.value)}>
        <option value="" disabled>Scegli intervento</option>
        {interventi.map(i => <option key={i.id} value={i.id}>{data(i.giorno)} · {i.cliente} · {i.numero}</option>)}
      </select>
      <span className={css.nota}>La scelta sostituisce i dati cliente e il lavoro. Controlla la descrizione prima di usarla nei messaggi.</span>
    </label>}
    <label>Cliente<input value={p.cliente} maxLength={160} required onChange={e => setP({ ...p, cliente: e.target.value })} /></label>
    <label>Telefono (facoltativo)<input type="tel" value={p.telefono} maxLength={60} onChange={e => setP({ ...p, telefono: e.target.value })} /></label>
    <label>Email (facoltativa)<input type="email" value={p.email} maxLength={254} onChange={e => setP({ ...p, email: e.target.value })} /></label>
    <label className={css.largo}>Indirizzo (facoltativo)<input value={p.indirizzo} maxLength={250} onChange={e => setP({ ...p, indirizzo: e.target.value })} /></label>
    <label className={css.largo}>Lavoro
      <textarea required placeholder="Es. manutenzione caldaia" rows={2} maxLength={350} value={p.lavoro} onChange={e => setP({ ...p, lavoro: e.target.value })} />
    </label>
    {troppoLungo && <p role="alert" className={css.largo}>Accorcia i dati copiati. Sono ammessi 160 caratteri per cliente, 60 per telefono, 250 per indirizzo e 350 per lavoro.</p>}
    <label>Prossima scadenza<input type="date" required value={p.prossima} data-festivi-comune={daIndirizzo(p.indirizzo)?.comune} onChange={e => setP({ ...p, prossima: e.target.value })} /></label>
    <label>Ripeti ogni (mesi)<input type="number" name="mesi" required min={1} max={120} defaultValue={p.mesi} /></label>
    <label>Anticipo avviso (giorni)<input type="number" name="anticipo" required min={0} max={365} defaultValue={p.anticipo} /></label>
    <p className={css.largo + ' ' + css.nota}>L’anticipo evidenzia la scadenza nel registro e regola l’avviso automatico. Dopo il salvataggio, scegli «Avviso da · Ripeti» per personalizzarlo. La frequenza del lavoro resta separata.</p>
    <div className={css.largo + ' ' + css.azioni}>
      <button type="submit" data-visual-action="primary" disabled={troppoLungo || !p.cliente.trim() || !p.lavoro.trim()}>Salva manutenzione</button>
    </div>
  </form>
}

function Avviso({ piano, salva }: { piano: PianoManutenzione; salva: ArchivioManutenzioni['salva'] }) {
  const [testo, setTesto] = useState(() => bozzaAvviso(piano))
  const link = canaliAvviso(piano, testo)
  const fatto = avvisato(piano)
  return <>
    <p>{[piano.telefono, piano.email].filter(Boolean).join(' · ') || 'Nessun recapito salvato'}</p>
    <label>Anteprima modificabile<textarea value={testo} rows={5} onChange={e => setTesto(e.target.value)} /></label>
    <p className={css.nota}>Controlla destinatario e testo. Il pulsante apre l’app scelta, dove potrai confermare l’invio. Poi segna qui il cliente come avvisato.</p>
    <div className={css.azioni}>
      {!testo.trim() ? <p>Scrivi il messaggio per scegliere il canale.</p> : <>
        {link.sms && <a className={css.collegamento} href={link.sms}>Apri SMS</a>}
        {link.whatsapp && <a className={css.collegamento} href={link.whatsapp} target="_blank" rel="noopener noreferrer">Apri WhatsApp</a>}
        {link.email && <a className={css.collegamento} href={link.email}>Apri email</a>}
        {!link.sms && !link.whatsapp && !link.email && <p className={css.avviso}>Aggiungi un recapito valido con «Modifica».</p>}
      </>}
    </div>
    <div className={css.azioni}>
      <button type="button" onClick={() => void salva({ ...piano, avvisata: fatto ? '' : piano.prossima })}>
        {fatto ? 'Annulla segnalazione di avviso' : 'Segna cliente avvisato'}
      </button>
    </div>
  </>
}

function Eseguita({ piano, oggi, salva }: { piano: PianoManutenzione; oggi: string; salva: ArchivioManutenzioni['salva'] }) {
  const [giorno, setGiorno] = useState(oggi)
  let prossimo: PianoManutenzione | undefined
  if (giorno && giorno <= oggi && giorno > piano.ultima) {
    try {
      prossimo = completaPiano(piano, giorno)
    } catch {
      // Una data parziale o non valida non deve avanzare la scadenza.
    }
  }
  return <>
    <label>Data di esecuzione<input type="date" required value={giorno} data-festivi-comune={daIndirizzo(piano.indirizzo)?.comune} max={oggi} onChange={e => setGiorno(e.target.value)} /></label>
    <p aria-live="polite">{prossimo
      ? 'Nuova scadenza dal giorno di esecuzione · ' + data(prossimo.prossima)
      : 'Scegli una data valida fino a oggi' + (piano.ultima ? ', successiva al ' + data(piano.ultima) : '') + '.'}</p>
    <p className={css.nota}>Aggiorna solo la scadenza. Nessun intervento o incasso viene registrato.</p>
    <div className={css.azioni}>
      <button type="button" disabled={!prossimo} data-visual-action="primary" onClick={() => prossimo && void salva(prossimo)}>Conferma esecuzione</button>
    </div>
  </>
}

export default function ManutenzioniProgrammate({ archivio, interventi, onIntervento, onAgenda, daAgenda }: Props) {
  const { piani, errore, caricamento, ricarica } = archivio
  const [oggi, setOggi] = useState(oggiRoma)
  const [ricerca, setRicerca] = useState('')
  const [filtro, setFiltro] = useState<Stato | ''>('')
  const [scelta, setScelta] = useState<Scelta>()
  const [inCorso, setInCorso] = useState(false)
  const [problema, setProblema] = useState('')
  const [esito, setEsito] = useState('')
  const blocco = useRef(false)
  const titolo = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const aggiorna = () => setOggi(oggiRoma())
    const timer = window.setInterval(aggiorna, 60000)
    window.addEventListener('focus', aggiorna)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', aggiorna)
    }
  }, [])
  useEffect(() => {
    if (scelta || esito || daAgenda?.id) titolo.current?.focus()
  }, [scelta, esito, daAgenda?.id])

  function apri(tipo: Operazione, piano: PianoManutenzione) {
    setEsito('')
    setProblema('')
    setScelta({ tipo, piano })
  }

  async function salva(p: PianoManutenzione) {
    if (blocco.current || !scelta || caricamento) return
    blocco.current = true
    setInCorso(true)
    setProblema('')
    try {
      await archivio.salva(p)
      if (scelta.tipo === 'nuova') {
        daAgenda?.chiudi()
        setRicerca('')
        setFiltro('')
      }
      setEsito(p.cliente + ' · ' + (scelta.tipo === 'avviso'
        ? (avvisato(p) ? 'Cliente segnato come avvisato.' : 'Segnalazione annullata.')
        : p.attiva ? 'Manutenzione salvata. Prossima scadenza ' + data(p.prossima) + '.' : 'Manutenzione sospesa.'))
      setScelta(undefined)
    } catch (e) {
      setProblema(e instanceof Error ? e.message : 'Salvataggio non confermato. Controlla il registro prima di riprovare.')
    } finally {
      blocco.current = false
      setInCorso(false)
    }
  }

  if (scelta) {
    const { tipo, piano } = scelta
    const cambiata = tipo !== 'nuova' && !piani.some(p => p.id === piano.id && p.revisione === piano.revisione)
    return <section className={css.area} aria-label="Scheda manutenzione">
      <div className={css.testata}>
        <h3 ref={titolo} tabIndex={-1}>{titoli[tipo]}</h3>
        <button type="button" disabled={inCorso} onClick={() => setScelta(undefined)}>Torna al registro</button>
      </div>
      {errore && <p role="alert">{errore}</p>}
      {cambiata && !inCorso && <p role="alert">La scheda è cambiata. Torna al registro e riaprila prima di procedere.</p>}
      {tipo !== 'nuova' && <p><strong>{piano.cliente}</strong> · {piano.lavoro} · Scadenza {data(piano.prossima)}</p>}
      <fieldset className={css.pannello} disabled={inCorso || caricamento || cambiata} aria-label={titoli[tipo]}>
        {(tipo === 'nuova' || tipo === 'modifica') && <Modifica piano={piano} salva={salva} interventi={tipo === 'nuova' ? interventi : []} />}
        {tipo === 'avviso' && !cambiata && <Avviso piano={piano} salva={salva} />}
        {tipo === 'eseguita' && <Eseguita piano={piano} oggi={oggi} salva={salva} />}
        {(tipo === 'sospendi' || tipo === 'riprendi') && <>
          <p>{piano.attiva ? 'La manutenzione rimarrà nel registro senza avvisi di scadenza.' : 'La manutenzione tornerà attiva con la scadenza salvata.'}</p>
          <button type="button" onClick={() => void salva({ ...piano, attiva: !piano.attiva })}>{piano.attiva ? 'Conferma sospensione' : 'Conferma riattivazione'}</button>
        </>}
      </fieldset>
      {problema && <p role="alert">{problema}</p>}
      {inCorso && <p role="status">Salvataggio in corso…</p>}
    </section>
  }

  const testo = ricerca.trim().toLocaleLowerCase('it')
  const trovati = piani.filter(p => daAgenda ? p.id === daAgenda.id : [p.cliente, p.indirizzo, p.lavoro, p.telefono, p.email]
    .some(campo => campo.toLocaleLowerCase('it').includes(testo)))
    .map(p => ({ p, stato: statoPiano(p, oggi) }))
  const elenco = trovati.filter(voce => daAgenda || !filtro || voce.stato === filtro)
    .sort((a, b) => a.p.prossima.localeCompare(b.p.prossima) || a.p.cliente.localeCompare(b.p.cliente, 'it'))

  return <section className={css.area} aria-label="Registro manutenzioni">
    <div className={css.testata}>
      <h3 ref={titolo} tabIndex={-1}>Manutenzioni programmate</h3>
      <div className={css.azioni}>
        <button type="button" disabled={caricamento} onClick={ricarica}>Ricarica</button>
        <button type="button" disabled={caricamento || Boolean(errore)} data-visual-action="primary" onClick={() => apri('nuova', nuovoPiano())}>Nuova manutenzione</button>
      </div>
    </div>
    {errore && <p role="alert">{errore}</p>}
    {caricamento && <p role="status">Caricamento manutenzioni…</p>}
    {esito && <p role="status" className={css.conferma}>{esito}</p>}
    {daAgenda ? <div className={css.azioni}>
      <strong>Manutenzione collegata all’Agenda</strong>
      <button type="button" onClick={daAgenda.chiudi}>Mostra tutte le manutenzioni</button>
    </div> : <div className={css.campi}>
      <label>Cerca manutenzioni<input type="search" placeholder="Cliente, lavoro, indirizzo o recapito" value={ricerca} onChange={e => setRicerca(e.target.value)} /></label>
      <label>Stato<select value={filtro} onChange={e => setFiltro(e.target.value as Stato | '')}>
        <option value="">Tutte ({trovati.length})</option>
        {Object.entries(stati).map(([k, nome]) => <option key={k} value={k}>{nome} ({trovati.filter(x => x.stato === k).length})</option>)}
      </select></label>
    </div>}
    {!caricamento && !errore && elenco.length === 0 && <p role="status">{daAgenda
      ? 'La manutenzione collegata non è disponibile nel registro.' : piani.length
      ? 'Nessuna manutenzione corrisponde alla ricerca.'
      : 'Programma il primo richiamo, per esempio la manutenzione di una caldaia. Puoi copiare i dati da un intervento già registrato.'}</p>}
    {elenco.map(({ p, stato }) => <article key={p.id} className={css.pannello} data-festivi-comune={daIndirizzo(p.indirizzo)?.comune}>
      {daAgenda?.scadenza && daAgenda.scadenza !== p.prossima &&
        <p role="status" className={css.avviso}>L’appuntamento si riferisce alla scadenza del {data(daAgenda.scadenza)}. Qui trovi la scheda aggiornata al {data(p.prossima)}.</p>}
      <div className={css.testata}>
        <h4>{p.cliente}</h4>
        <strong className={stato === 'scaduta' ? css.negativo : stato === 'in_scadenza' ? css.avviso : css.stato}>
          {stati[stato]} · <time dateTime={p.prossima}>{data(p.prossima)}</time>
        </strong>
      </div>
      <p>{p.lavoro}{p.indirizzo && ' · ' + p.indirizzo}</p>
      <p className={css.nota}>{frequenza(p.mesi)} · {p.anticipo === 0 ? 'Avviso il giorno stesso' : 'Anticipo di ' + p.anticipo + (p.anticipo === 1 ? ' giorno' : ' giorni')}
        {p.ultima && ' · Ultima esecuzione ' + data(p.ultima)}
        {avvisato(p) && <strong> · Cliente avvisato</strong>}
      </p>
      {p.attiva && !avvisato(p) && <PromemoriaRegistro tipo="manutenzioni" id={p.id} />}
      <div className={css.azioni}>
        {p.attiva && <>
          {onAgenda && <button type="button" onClick={() => onAgenda(p)}><IconaApp nome="CalendarDays" /> Apri in Agenda</button>}
          <button type="button" onClick={() => apri('avviso', p)}>{avvisato(p) ? 'Gestisci avviso' : 'Prepara avviso'}</button>
          <button type="button" onClick={() => onIntervento(p)}>Prepara intervento</button>
          <button type="button" onClick={() => apri('eseguita', p)}>Segna eseguita</button>
        </>}
        <button type="button" onClick={() => apri('modifica', p)}>Modifica</button>
        <button type="button" onClick={() => apri(p.attiva ? 'sospendi' : 'riprendi', p)}>{p.attiva ? 'Sospendi' : 'Riprendi'}</button>
      </div>
    </article>)}
  </section>
}
