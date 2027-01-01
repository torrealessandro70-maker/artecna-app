'use client'
import { Bell } from 'lucide-react'
import DateLabel from '../design/final/DateLabel';
import RiconciliazioneUnificata, { RiconciliazioneAzione } from './RiconciliazioneUnificata'


import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import NotificheDispositivo, { type RegistroAvviso } from './NotificheDispositivo'
import VistaOperativa from './VistaOperativa'
import CollegaIncassoPanel from './CollegaIncassoPanel'
import { supabase } from '../../lib/supabaseClient'
import { osservaRientro } from '../hooks/rientro'
import styles from './CentroNotifiche.module.css'

type Client = { rpc: (name: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string } | null }> }
type Riga = { id: string; titolo: string; messaggio: string; priorita: string; modulo: string; published_at: string; data_evento?: string; read_at: string | null; attiva: boolean }
type Preferenze = { generali: boolean; in_app: boolean; scadenziario: boolean; anticipi: number[]; agenda?: boolean; anticipi_agenda?: number[]; sopralluoghi?: boolean; rapportini?: boolean; pagamenti_fornitori?: boolean; anticipi_pagamenti_fornitori?: number[]; anticipi_sopralluoghi?: number[]; fatture_da_emettere?: boolean; anticipi_fatture_da_emettere?: number[]; revisione: number }
export type DestinazioneRapportino = { cantiere_id: string; giorno_lavoro: string; bozza_id?: string | null }
type Destinazione = { azione: string; record_id: string } & Partial<DestinazioneRapportino>
type AccontoFiscale = {
  stato: string
  termine: string | null
  giorni_residui: number | null
  data_fiscale: string | null
  fatture: { id: string; numero: string | null; tipo: string | null; esito: string | null }[]
}
type PropostaFiscale = {
  cantiere_id: string
  data_fiscale: string
  importo: number
  fatture: { id: string; numero: string; cliente: string; data: string; imponibile: number | null; iva: number | null; totale: number; disponibile: number; collegata: number; esito: string; tipo: string | null }[]
}
const valutaEuro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' })
type Contatori = { totale: number; scadenziario: number; agenda?: number; sopralluoghi?: number; rapportini?: number; pagamenti_fornitori?: number; fatture_da_emettere?: number }
const vuoti: Contatori = { totale: 0, scadenziario: 0 }
const filtri = { tutte: 'Tutte', da_leggere: 'Da leggere', urgenti: 'Scadute / urgenti' }
const moduli: Record<string, string> = { scadenziario: 'Scadenziario', agenda: 'Agenda', sopralluoghi: 'Sopralluoghi', rapportini: 'Rapportini', pagamenti_fornitori: 'Pagamenti fornitori', fatture_da_emettere: 'Fatture da emettere' }
const canali = { generali: 'Notifiche generali', in_app: 'Notifiche in-app', scadenziario: 'Scadenziario' } as const
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const dataRoma = new Intl.DateTimeFormat('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' })
const nonDisponibile = 'Destinazione non disponibile.'

async function rpc<T>(client: Client, nome: string, args?: Record<string, unknown>): Promise<T> {
  const richiesta = client.rpc(nome, args)
  // Una richiesta di sola lettura bloccata non deve sospendere gli aggiornamenti successivi.
  if (nome === 'contatori_notifiche' && 'abortSignal' in richiesta && typeof richiesta.abortSignal === 'function'
    && typeof AbortSignal.timeout === 'function') richiesta.abortSignal(AbortSignal.timeout(60_000))
  const { data, error } = await richiesta
  if (error) throw new Error(error.code === '40001'
    ? 'Preferenze modificate in un’altra sessione. Rileggi prima di salvare.'
    : 'Operazione non confermata. Rileggi prima di riprovare.')
  return data as T
}

export function BadgeNotifiche({ count }: { count: number }) {
  return count > 0 ? <span className={styles.badge} aria-label={count + ' elementi con avvisi da leggere'}>{count}</span> : null
}

export default function CentroNotifiche({ client, stile, utente, onApriScadenza, onApriAgenda, onApriSopralluogo, onApriRapportino, onApriDebito, onRegistro, onContatori, destinazioneAssente }: {
  client: Client
  stile: CSSProperties
  utente: string
  destinazioneAssente?: number
  onApriScadenza: (id: string) => void
  onApriAgenda?: (id: string) => void
  onApriSopralluogo?: (id: string) => void
  onApriRapportino?: (dati: DestinazioneRapportino) => void
  onApriDebito?: (id: string) => void
  onRegistro?: (id: RegistroAvviso) => void
  onContatori: (value: Contatori) => void
}) {
  const [unificataId, setUnificataId] = useState<string | null>(null)
  const [fatturaDaCollegare, setFatturaDaCollegare] = useState<string | null>(null)
  const [riconciliazione, setRiconciliazione] = useState<PropostaFiscale | null>(null)
  const [acconto, setAcconto] = useState<string | null>(null)
  const [destinazioneFiscale, setDestinazioneFiscale] = useState<{ id: string; dati: AccontoFiscale | null } | null>(null)
  useEffect(() => {
    if (!acconto) return
    let attivo = true
    void rpc<AccontoFiscale>(client, 'leggi_destinazione_acconto_fiscale', { p_id: acconto })
      .then(dati => { if (attivo) setDestinazioneFiscale({ id: acconto, dati }) },
        () => { if (attivo) setDestinazioneFiscale({ id: acconto, dati: null }) })
    return () => { attivo = false }
  }, [acconto, client])
  const [vistaScelta, setVista] = useState<'centro' | 'preferenze' | null>(null)
  const [destinazioneGestita, setDestinazioneGestita] = useState<number>()
  const respinta = destinazioneAssente !== undefined && destinazioneAssente !== destinazioneGestita
  const vista = respinta ? 'centro' : vistaScelta
  const [extra, setExtra] = useState(0)
  const [contatori, setContatori] = useState(vuoti)
  const [soloFatture, setSoloFatture] = useState(false)
  const [filtro, setFiltro] = useState<keyof typeof filtri>('tutte')
  const [pagina, setPagina] = useState(0)
  const [righe, setRighe] = useState<Riga[] | null>(null)
  const [preferenze, setPreferenze] = useState<Preferenze | null>(null)
  const [errore, setErrore] = useState('')
  const [avviso, setAvviso] = useState('')
  const [occupata, setOccupata] = useState(false)
  const [rinvio, setRinvio] = useState<string | null>(null)
  const [giornoRinvio, setGiornoRinvio] = useState('')
  const [rilettura, setRilettura] = useState(0)
  const campanella = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    let ultima = 0
    async function leggi() {
      const id = ++ultima
      const prossimi = await rpc<Contatori>(client, 'contatori_notifiche').catch(() => vuoti)
      if (id !== ultima) return
      setContatori(prossimi)
      onContatori(prossimi)
    }
    const rientro = osservaRientro(leggi, { iniziale: true, intervallo: 60_000, online: false })
    // Un avviso appena ricevuto invalida anche una lettura ancora in volo.
    const rileggi = () => {
      rientro.annullaAttesa()
      if (!document.hidden) void leggi()
    }
    window.addEventListener('artecna:notifiche-rileggi', rileggi)
    return () => {
      ultima++
      rientro.chiudi()
      window.removeEventListener('artecna:notifiche-rileggi', rileggi)
    }
  }, [client, utente, onContatori, rilettura])

  const apriDestinazione = useCallback(async (id: string) => {
    if (!uuid.test(id)) return null
    const destinazione = await rpc<Destinazione | null>(client, 'risolvi_destinazione_notifica', { p_id: id })
    return destinazione && uuid.test(destinazione.record_id) &&
      (destinazione.azione === 'apri_scadenza_fiscale' || destinazione.azione === 'apri_attivita_agenda' || destinazione.azione === 'apri_sopralluogo' || destinazione.azione === 'apri_debito_fornitore' || destinazione.azione === 'apri_acconto_fiscale' ||
       (destinazione.azione === 'apri_rapportino_atteso' && uuid.test(destinazione.cantiere_id ?? '')
         && /^\d{4}-\d{2}-\d{2}$/.test(destinazione.giorno_lavoro ?? ''))) ? destinazione : null
  }, [client])

  const apriRecord = useCallback(({ azione, record_id, cantiere_id, giorno_lavoro, bozza_id }: Destinazione) => {
    if (azione === 'apri_attivita_agenda') onApriAgenda?.(record_id)
    else if (azione === 'apri_sopralluogo') onApriSopralluogo?.(record_id)
    else if (azione === 'apri_acconto_fiscale') { setDestinazioneFiscale(null); setAcconto(record_id) }
    else if (azione === 'apri_debito_fornitore') onApriDebito?.(record_id)
    else if (azione === 'apri_rapportino_atteso' && cantiere_id && giorno_lavoro) onApriRapportino?.({ cantiere_id, giorno_lavoro, bozza_id })
    else onApriScadenza(record_id)
  }, [onApriAgenda, onApriScadenza, onApriSopralluogo, onApriRapportino, onApriDebito])

  useEffect(() => {
    const id = new URL(window.location.href).searchParams.get('notifica')
    if (id === null) return
    let attivo = true
    void apriDestinazione(id).catch(() => null).then(record => {
      if (!attivo) return
      if (record) apriRecord(record)
      else { setAvviso(nonDisponibile); setVista('centro') }
    })
    return () => { attivo = false }
  }, [apriDestinazione, apriRecord])

  useEffect(() => {
    let attivo = true
    const fallita = () => { if (attivo) setErrore('Lettura non disponibile. Riprova con Rileggi.') }
    if (vista === 'centro') {
      void rpc<Riga[]>(client, 'lista_notifiche', { p_filtro: soloFatture ? 'fatture_da_emettere' : filtro, p_offset: pagina * 50 })
        .then(dati => { if (attivo) setRighe(dati) }, fallita)
    }
    if (vista === 'preferenze') {
      void rpc<Preferenze>(client, 'leggi_preferenze_notifiche')
        .then(dati => { if (attivo) setPreferenze(dati) }, fallita)
    }
    return () => { attivo = false }
  }, [client, filtro, pagina, rilettura, soloFatture, vista])

  const cambiaVista = useCallback((prossima: typeof vistaScelta) => {
    setUnificataId(null)
    setFatturaDaCollegare(null)
    setRiconciliazione(null)
    setDestinazioneGestita(destinazioneAssente)
    setAcconto(null)
    setVista(prossima)
  }, [destinazioneAssente])

  // Il centro è montato nel menu ma copre l'area di lavoro tramite un portale.
  // Anche scegliere di nuovo la pagina attiva deve togliere il portale.
  const ritornoCentro = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!vista || acconto || unificataId || fatturaDaCollegare) return
    ritornoCentro.current = campanella.current
    const menu = campanella.current?.closest('nav')
    if (!menu) return
    function scegliPagina(event: MouseEvent) {
      if (event.defaultPrevented || !(event.target instanceof Element)) return
      const voce = event.target.closest<HTMLButtonElement>('button[data-nav-item]')
      if (!voce || voce.disabled) return
      // Solo Cantieri e Operai aprono una pagina anche sul pulsante del gruppo.
      const { navLeaf, navGroup } = voce.dataset
      if (navLeaf !== 'true' && navGroup !== 'cantieri' && navGroup !== 'operai') return
      if (occupata) {
        event.preventDefault()
        event.stopPropagation()
        return
      }
      ritornoCentro.current = null
      cambiaVista(null)
    }
    menu.addEventListener('click', scegliPagina)
    return () => menu.removeEventListener('click', scegliPagina)
  }, [vista, acconto, unificataId, fatturaDaCollegare, occupata, cambiaVista])

  function ricarica() {
    setErrore('')
    setRighe(null)
    setPreferenze(null)
    setRilettura(n => n + 1)
  }

  function mostraAvvisi(prossima: 'centro' | 'preferenze') {
    setSoloFatture(false)
    setPagina(0)
    setFiltro('tutte')
    setAvviso('')
    cambiaVista(prossima)
    ricarica()
  }

  const apertura = useRef(mostraAvvisi)
  useEffect(() => { apertura.current = mostraAvvisi })
  useEffect(() => {
    const preferenze = () => apertura.current('preferenze')
    window.addEventListener('artecna:preferenze-notifiche', preferenze)
    const url = new URL(window.location.href)
    if (url.searchParams.get('avvisi') === '1') {
      url.searchParams.delete('avvisi')
      window.history.replaceState(window.history.state, '', url)
      apertura.current('centro')
    }
    return () => window.removeEventListener('artecna:preferenze-notifiche', preferenze)
  }, [])

  async function azione(riga: Riga, tipo: 'apri' | 'leggi' | 'archivia' | 'riconcilia') {
    setErrore('')
    setOccupata(true)
    try {
      if (tipo === 'apri' || tipo === 'riconcilia') {
        const id = await apriDestinazione(riga.id)
        if (!id || (tipo === 'riconcilia' && id.azione !== 'apri_acconto_fiscale')) {
          setAvviso(nonDisponibile)
          return
        }
        const url = new URL(window.location.href)
        url.searchParams.set('notifica', riga.id)
        window.history.replaceState(null, '', url)
        if (tipo === 'riconcilia') { setUnificataId(id.record_id); return }
        cambiaVista(null)
        setRiconciliazione(null)
        apriRecord(id)
        return
      }
      const modificata = await rpc<boolean>(client, 'aggiorna_stato_notifica', { p_id: riga.id, p_azione: tipo })
      if (!modificata) throw new Error('Notifica non disponibile. Rileggi il centro notifiche.')
      ricarica()
    } catch (error) {
      if (tipo === 'apri' || tipo === 'riconcilia') { setAvviso(nonDisponibile); setVista('centro') }
      else setErrore(error instanceof Error ? error.message : 'Operazione non confermata.')
    } finally { setOccupata(false) }
  }

  async function ricorda(id: string, giorni?: number) {
    const oggi = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
    const data = new Date(oggi + 'T00:00:00Z')
    if (giorni !== undefined) data.setUTCDate(data.getUTCDate() + giorni)
    setOccupata(true)
    setErrore('')
    setAvviso('')
    try {
      const salvato = await rpc<boolean>(client, 'rinvia_notifica', { p_id: id, p_giorno: giorni === undefined ? giornoRinvio : data.toISOString().slice(0, 10) })
      if (!salvato) throw new Error()
      setRinvio(null)
      setAvviso('Promemoria rinviato.')
      ricarica()
    } catch {
      setErrore('Rinvio non disponibile. Verifica il termine e lo stato dell’avviso.')
    } finally { setOccupata(false) }
  }

  async function salva(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!preferenze || occupata) return
    setErrore('')
    setOccupata(true)
    try {
      await rpc(client, 'salva_preferenze_notifiche', {
        p_revisione: preferenze.revisione, p_generali: preferenze.generali,
        p_in_app: preferenze.in_app, p_scadenziario: preferenze.scadenziario, p_anticipi: preferenze.anticipi,
        ...(preferenze.agenda === undefined ? {} : { p_agenda: preferenze.agenda, p_anticipi_agenda: preferenze.anticipi_agenda }),
        ...(preferenze.pagamenti_fornitori === undefined ? {} : { p_pagamenti_fornitori: preferenze.pagamenti_fornitori, p_anticipi_pagamenti_fornitori: preferenze.anticipi_pagamenti_fornitori }),
        ...(preferenze.fatture_da_emettere === undefined ? {} : { p_fatture_da_emettere: preferenze.fatture_da_emettere, p_anticipi_fatture_da_emettere: preferenze.anticipi_fatture_da_emettere }),
        ...(preferenze.rapportini === undefined ? {} : { p_rapportini: preferenze.rapportini }),
        ...(preferenze.sopralluoghi === undefined ? {} : { p_sopralluoghi: preferenze.sopralluoghi, p_anticipi_sopralluoghi: preferenze.anticipi_sopralluoghi }),
      })
      setAvviso('Preferenze salvate.')
      ricarica()
    } catch (error) {
      setPreferenze(null)
      setErrore(error instanceof Error ? error.message : 'Salvataggio non confermato.')
    } finally { setOccupata(false) }
  }

  const dispositivo = <NotificheDispositivo utente={utente} vista={acconto || (vista === 'centro' && (soloFatture || filtro === 'urgenti')) ? null : vista}
    onRegistro={onRegistro && !occupata ? id => {
      ritornoCentro.current = null
      cambiaVista(null)
      onRegistro(id)
    } : undefined}
    rilettura={rilettura} onApri={() => mostraAvvisi('centro')} onExtra={setExtra} />
  return <>
    {(!vista || acconto) && dispositivo}
    <button data-nav-leaf="true" className={styles.campanella} ref={campanella} type="button" style={stile} onClick={() => { setSoloFatture(false); setPagina(0); cambiaVista('centro'); setAvviso(''); ricarica() }}>
      <Bell size={18} aria-hidden="true" /> Centro notifiche <BadgeNotifiche count={contatori.totale + extra} />
    </button>
    {(contatori.fatture_da_emettere ?? 0) > 0 && <button data-nav-leaf="true" type="button" style={stile}
      onClick={() => { setSoloFatture(true); setPagina(0); cambiaVista('centro'); setAvviso(''); ricarica() }}>
      Fatture da emettere <BadgeNotifiche count={contatori.fatture_da_emettere ?? 0} />
    </button>}
    {acconto && <VistaOperativa icona="Bell" titolo="Stato fiscale dell’acconto" etichettaRitorno="← Chiudi"
      ritornoFocusRef={campanella} onChiudi={() => {
        const url = new URL(window.location.href)
        url.searchParams.delete('notifica')
        window.history.replaceState(null, '', url)
        cambiaVista('centro')
      }}>
      {destinazioneFiscale?.id !== acconto ? <p role="status">Caricamento…</p>
        : destinazioneFiscale.dati ? <>
          <p>{destinazioneFiscale.dati.stato}</p>
          <RiconciliazioneAzione client={client} accontoId={acconto} etichetta="Regolarizza" onConfermato={() => { ricarica() }} />
          {destinazioneFiscale.dati.data_fiscale && <p>Data fiscale <DateLabel value={destinazioneFiscale.dati.data_fiscale}/></p>}
          {destinazioneFiscale.dati.termine && <p>Termine ordinario {destinazioneFiscale.dati.termine} · Giorni residui {destinazioneFiscale.dati.giorni_residui}</p>}
          {riconciliazione && <section aria-label="Riconciliazione fatture">
            <h3>Riconciliazione fatture</h3>
            <p>Acconto {valutaEuro.format(riconciliazione.importo)} del <DateLabel value={riconciliazione.data_fiscale}/></p>
            <p>{riconciliazione.fatture.length > 1 ? 'Più documenti da confrontare.'
              : riconciliazione.fatture.length === 1 ? 'Verifica il documento proposto nel Registro.'
                : 'Nessuna proposta automatica. Verifica il Registro.'}</p>
            <ul>{riconciliazione.fatture.map(f => <li key={f.id}>
              {f.numero} · <DateLabel value={f.data}/> · {f.cliente} · {f.tipo ?? 'Tipo da verificare'} ·
              Imponibile {f.imponibile == null ? 'non disponibile' : valutaEuro.format(f.imponibile)} ·
              IVA {f.iva == null ? 'non disponibile' : valutaEuro.format(f.iva)} · Totale {valutaEuro.format(f.totale)} ·
              Quota disponibile {valutaEuro.format(f.disponibile)} · Già collegato {valutaEuro.format(f.collegata)} ·
              {f.esito === 'da_verificare' ? 'Fattura presente — SdI da verificare' : f.esito.replaceAll('_', ' ')}
              <RiconciliazioneAzione client={client} accontoId={acconto} fatturaId={f.id} etichetta="Regolarizza con questa fattura" />
            </li>)}</ul>
          </section>}
          <h3>Fatture collegate</h3>
          {destinazioneFiscale.dati.fatture.length === 0
            ? <p>Nessuna fattura collegata.</p>
            : <ul>{destinazioneFiscale.dati.fatture.map(fattura => <li key={fattura.id}>
              {[fattura.numero || 'Fattura senza numero', fattura.tipo, fattura.esito?.replaceAll('_', ' ')].filter(Boolean).join(' · ')}

          </li>)}</ul>}
        </> : <p role="alert">{nonDisponibile}</p>}
    </VistaOperativa>}
    {fatturaDaCollegare && acconto && riconciliazione && <CollegaIncassoPanel
      key={fatturaDaCollegare} client={supabase} fatturaId={fatturaDaCollegare}
      accontoIniziale={acconto} cantiereId={riconciliazione.cantiere_id}
      onChiudi={() => setFatturaDaCollegare(null)} onConfermato={async () => {
        const [dati, proposta] = await Promise.all([
          rpc<AccontoFiscale>(client, 'leggi_destinazione_acconto_fiscale', { p_id: acconto }),
          rpc<PropostaFiscale>(client, 'proponi_riconciliazione_acconto', { p_id: acconto }),
        ])
        setDestinazioneFiscale({ id: acconto, dati })
        setRiconciliazione(proposta)
        ricarica()
      }} />}
    {vista && !acconto && <VistaOperativa icona="Bell" titolo={vista === 'centro' ? 'Centro notifiche' : 'Impostazioni · Notifiche'} etichettaRitorno="← Chiudi"
      occupata={occupata} ritornoFocusRef={ritornoCentro} onChiudi={() => cambiaVista(null)}>
      <div className={styles.pannello}>
        {errore && <p role="alert">{errore}</p>}
        {(respinta || avviso) && <p role="status">{respinta ? nonDisponibile : avviso}</p>}
        <button type="button" onClick={ricarica} disabled={occupata}>Rileggi</button>
        {vista === 'centro' && <button type="button" onClick={() => mostraAvvisi('preferenze')} disabled={occupata}>Impostazioni notifiche</button>}
        {dispositivo}
        {vista === 'centro' ? <>
          <div className={styles.azioni} aria-label="Filtri notifiche">
            {Object.entries(filtri).map(([chiave, etichetta]) => <button type="button" key={chiave}
              aria-pressed={!soloFatture && chiave === filtro} disabled={occupata}
              onClick={() => { if (soloFatture || chiave !== filtro) { setSoloFatture(false); setRighe(null); setErrore(''); setPagina(0); setFiltro(chiave as keyof typeof filtri) } }}>{etichetta}</button>)}
          </div>
          {righe === null && !errore && <p role="status">Caricamento…</p>}
          {righe?.length === 0 && (!extra || soloFatture || filtro === 'urgenti') && <p>Nessuna notifica in questa vista.</p>}
          {righe && <ul className={styles.elenco}>{righe.map(riga => <li key={riga.id} data-read={Boolean(riga.read_at)} data-priority={riga.priorita} data-active={riga.attiva}>
            <strong>{riga.titolo}</strong> · {riga.priorita} · {riga.read_at ? 'Letta' : 'Non letta'}{!riga.attiva && ' · Storico'}
            <p>{riga.messaggio}</p>
            <p>{moduli[riga.modulo] ?? riga.modulo} · <time dateTime={riga.data_evento ?? riga.published_at}>{dataRoma.format(new Date(riga.data_evento ?? riga.published_at))}</time></p>
            <div className={styles.azioni}>
              <button type="button" disabled={occupata} onClick={() => void azione(riga, 'apri')}>Apri</button>
              {riga.attiva && riga.modulo === 'fatture_da_emettere' && <button type="button" disabled={occupata}
                onClick={() => void azione(riga, 'riconcilia')}>{riga.titolo.startsWith('Fattura presente') ? 'Verifica fiscale e collegamenti' : 'Regolarizza'}</button>}
              {!riga.read_at && <button type="button" disabled={occupata} onClick={() => void azione(riga, 'leggi')}>Segna letta</button>}
              {riga.attiva && !['alta', 'urgente'].includes(riga.priorita) && <button type="button" disabled={occupata}
                aria-expanded={rinvio === riga.id} onClick={() => { setRinvio(rinvio === riga.id ? null : riga.id); setGiornoRinvio('') }}>
                Ricordamelo
              </button>}
              <button type="button" disabled={occupata} onClick={() => void azione(riga, 'archivia')}>Archivia</button>
            </div>
              {rinvio === riga.id && <div className={styles.azioni}>
              <button type="button" disabled={occupata} onClick={() => void ricorda(riga.id, 1)}>Domani</button>
              <button type="button" disabled={occupata} onClick={() => void ricorda(riga.id, 3)}>Fra 3 giorni</button>
              <label>Data personalizzata <input type="date" value={giornoRinvio} onChange={event => setGiornoRinvio(event.target.value)} /></label>
              <button type="button" disabled={occupata || !giornoRinvio} onClick={() => void ricorda(riga.id)}>Conferma rinvio</button>
            </div>}
          </li>)}</ul>}
          <div className={styles.azioni}>
            {pagina > 0 && <button type="button" disabled={occupata} onClick={() => { setRighe(null); setPagina(pagina - 1) }}>Indietro</button>}
            {righe?.length === 50 && <button type="button" disabled={occupata} onClick={() => { setRighe(null); setPagina(pagina + 1) }}>Altre notifiche</button>}
          </div>
        </> : preferenze ? <form onSubmit={salva}>
          <fieldset disabled={occupata}>
            <legend>Canali e moduli</legend>
            {(Object.keys(canali) as (keyof typeof canali)[]).map(chiave => <label key={chiave}>
              <input type="checkbox" checked={preferenze[chiave]} onChange={event => setPreferenze({ ...preferenze, [chiave]: event.target.checked })} /> {canali[chiave]}
            </label>)}
          </fieldset>
          <fieldset disabled={occupata}>
            <legend>Avvisi Scadenziario</legend>
            {[30, 7, 3, 0].map(anticipo => <label key={anticipo}><input type="checkbox" checked={preferenze.anticipi.includes(anticipo)}
              onChange={event => setPreferenze({ ...preferenze, anticipi: event.target.checked ? [...preferenze.anticipi, anticipo] : preferenze.anticipi.filter(n => n !== anticipo) })} />
              {' '}{anticipo === 0 ? 'Giorno stesso' : anticipo + ' giorni prima'}
            </label>)}
            <p>Gli avvisi per le scadenze superate restano attivi se il modulo è abilitato.</p>
          </fieldset>
          {(['agenda', 'sopralluoghi', 'pagamenti_fornitori', 'fatture_da_emettere'] as const).map(modulo => {
            const anticipi = `anticipi_${modulo}` as const
            const attuali = preferenze[anticipi] ?? []
            return preferenze[modulo] === undefined ? null : <fieldset key={modulo} disabled={occupata}>
              <legend>Avvisi {moduli[modulo]}</legend>
              <label><input type="checkbox" checked={preferenze[modulo]}
                onChange={event => setPreferenze({ ...preferenze, [modulo]: event.target.checked })} /> {moduli[modulo]}</label>
              {(modulo === 'fatture_da_emettere' ? [7, 3, 1, 0] : modulo === 'pagamenti_fornitori' ? [7, 3, 0] : [1, 0]).map(anticipo => <label key={anticipo}>
                <input type="checkbox" checked={attuali.includes(anticipo)}
                  onChange={event => setPreferenze({ ...preferenze, [anticipi]: event.target.checked ? [...attuali, anticipo] : attuali.filter(n => n !== anticipo) })} />
                {' '}{anticipo === 0 ? 'Giorno stesso' : anticipo === 1 ? '1 giorno prima' : anticipo + ' giorni prima'}
              </label>)}
            </fieldset>
          })}
          {preferenze.rapportini !== undefined && <fieldset disabled={occupata}>
            <legend>Avvisi Rapportini</legend>
            <label><input type="checkbox" checked={preferenze.rapportini}
              onChange={event => setPreferenze({ ...preferenze, rapportini: event.target.checked })} /> Rapportini</label>
          </fieldset>}
          <button type="submit" disabled={occupata}>Salva preferenze</button>
        </form> : !errore && <p role="status">Caricamento…</p>}
      </div>
    </VistaOperativa>}
    {unificataId && <RiconciliazioneUnificata client={client} accontoId={unificataId} onChiudi={() => setUnificataId(null)} onConfermato={() => { ricarica() }} />}
  </>
}
