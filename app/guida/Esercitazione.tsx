'use client'

import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, ChevronLeft, ChevronRight, ClipboardList, MousePointer2, Pause, Play, RotateCcw } from 'lucide-react'
import type { Area } from './PulsanteGuida'
import { esempiG3 } from './esempiG3'
import { esempiG4, maturatoEsempio, avanzamento } from './esempiG4'
import { esempiPiani } from './esempiPiani'
import './esercitazione.css'

type Props = { area: Area; automatico: boolean; onFine: () => void }

export type Passaggio = {
  schermata: string
  titolo: string
  testo: string
  comando: string
  dati?: [string, string][]
  campo?: 'scelta' | 'durata' | 'ora' | 'pausa' | 'testo' | 'prezzo' | 'importo' | 'percentuale'
  risposta?: string
  alternativa?: string
}

// Le schede contengono solo esempi. Nessun comando richiama l'editor aziendale.
const lavoro = 'Posa del pavimento'
const cantiere = 'Villa Aurora'
const giorno = '28/12/2026'
const turno = '08:00 – 14:00'
const sito = { campo: 'scelta', comando: 'Cantiere', risposta: cantiere, alternativa: 'Casa Olmo' } as const
const luca = { campo: 'scelta', risposta: 'Luca', alternativa: 'Marco' } as const
const pausa: Passaggio = {
  schermata: 'Prestazione di Luca', titolo: 'Sottrai la pausa', comando: 'Pausa (minuti)',
  dati: [['Cantiere', cantiere], ['Ora da / Ora a', turno]], campo: 'pausa', risposta: '30',
  testo: 'Il turno dura 6 ore. Inserisci 30 minuti di pausa e osserva come cambia il totale.',
}
const salva: Passaggio = {
  schermata: 'Rapportino', titolo: 'Controlla le ore effettive', comando: 'Salva rapportino',
  dati: [['Cantiere', cantiere], ['Operaio', 'Luca'], ['Pausa', '30 minuti'], ['Ore', '5,5']],
  testo: '5,5 ore equivalgono a 5 ore e 30 minuti. Verifica la prestazione e prova a salvare il rapportino.',
}
const percorsi: Record<Area, Passaggio[]> = {
  ...esempiG3,
  ...esempiG4,
  ...esempiPiani,
  fattureFornitori: [
    { schermata: 'Righe fattura aperta', titolo: 'Seleziona solo le piastrelle', comando: 'Seleziona riga 1',
      dati: [['Riga 1', 'Piastrelle in gres'], ['Q.tà fattura', '12'], ['Già assegnata', '0'], ['Residuo', '12']],
      testo: 'Spunta solo la prima riga. I 12 m² di piastrelle sono tutti disponibili per il cantiere Villa Aurora.' },
    { schermata: 'Compilazione fattura', titolo: 'Completa l’unità di misura mancante',
      campo: 'scelta', comando: 'Override U.M. selezionate', risposta: 'MQ', alternativa: 'PZ',
      dati: [['U.M. riga 1', 'Scegli U.M.'], ['Quantità sul documento', '12 m²']],
      testo: 'L’unità manca nella riga. Scegli «MQ» perché il documento indica metri quadrati. Se la riga ha già l’unità corretta, puoi saltare questa correzione.' },
    { schermata: 'Compilazione fattura', titolo: 'Applica l’unità alla riga', comando: 'Applica U.M.',
      dati: [['Righe selezionate', '1'], ['Override U.M. selezionate', 'MQ']],
      testo: 'Premi «Applica U.M.». Controlla che nella colonna «U.M.» delle piastrelle compaia «MQ».' },
    { schermata: 'Compilazione fattura', titolo: 'Assegna il materiale direttamente al cantiere',
      campo: 'scelta', comando: 'Destinazione predefinita', risposta: 'Cantiere', alternativa: 'Lavori in economia',
      testo: 'Scegli «Cantiere». Per questa destinazione basta indicare il cantiere. La raccolta serve solo per «Lavori in economia».' },
    { ...sito, schermata: 'Compilazione fattura', titolo: 'Scegli Villa Aurora',
      dati: [['Destinazione predefinita', 'Cantiere']],
      testo: 'Apri l’elenco dei cantieri e scegli «Villa Aurora» tra i cantieri in corso.' },
    { schermata: 'Compilazione fattura', titolo: 'Applica la destinazione alla selezione', comando: 'Applica a tutte',
      dati: [['Righe selezionate', '1'], ['Cantiere', cantiere]],
      testo: '«Applica a tutte» agisce sulle righe selezionate. Hai spuntato solo le piastrelle, quindi le altre righe restano invariate.' },
    { schermata: 'Righe fattura aperta', titolo: 'Controlla la riga prima di salvare', comando: 'Salva e assegna selezionate',
      dati: [['Categoria', 'Materiali cantiere'], ['Destinazione', 'Cantiere'], ['Riferimento', cantiere], ['Q.tà da assegnare', '12 MQ']],
      testo: 'Verifica «Materiali cantiere», Villa Aurora e i 12 m². Qui il salvataggio è simulato. Nella fattura reale il comando avvia subito il salvataggio e l’assegnazione.' },
  ],
  agenda: [
    { schermata: 'Agenda', titolo: 'Apri la scheda completa', comando: 'Apri in Attività',
      dati: [['Attività', lavoro], ['Cantiere', cantiere], ['Responsabile', 'Luca'], ['Orario', turno]],
      testo: 'Scegli «Apri in Attività» per preparare il rapportino. «Modifica» apre solo l’appuntamento in Agenda.' },
    { schermata: 'Modifica attività', titolo: 'Prepara una bozza', comando: 'Crea rapportino',
      dati: [['Titolo', lavoro], ['Cantiere', cantiere], ['Inizio', '08:00'], ['Fine', '14:00']],
      testo: 'In fondo alla scheda scegli «Crea rapportino». Se ne esiste già uno per quel cantiere e giorno, puoi scegliere «Apri esistente». L’attività si salva a parte.' },
    pausa, salva,
  ],
  attivita: [
    { schermata: 'Attività', titolo: 'Pianifica il lavoro', comando: 'Nuova attività',
      testo: 'Parti da «Nuova attività». Puoi poi seguire il lavoro in Giornata, Bacheca o Squadre.' },
    { schermata: 'Nuova attività', titolo: 'Collega il cantiere', dati: [['Titolo', lavoro], ['Giorno', giorno]],
      ...sito, testo: 'Per la prova trovi già compilati titolo e giorno. Scegli «Villa Aurora» come cantiere.' },
    { schermata: 'Squadra', titolo: 'Assegna il lavoro', dati: [['Titolo', lavoro], ['Cantiere', cantiere]],
      ...luca, comando: 'Responsabile', testo: 'Seleziona Luca come responsabile. Nell’app puoi poi aggiungere altri operai alla squadra.' },
    { schermata: 'Nuova attività', titolo: 'Imposta la durata', comando: '6 h', campo: 'durata', risposta: '6',
      testo: 'Il lavoro inizia alle 08:00. Premi «6 h» per impostare la fine alle 14:00.' },
    { schermata: 'Nuova attività', titolo: 'Verifica la programmazione', comando: 'Salva attività',
      dati: [['Cantiere', cantiere], ['Responsabile', 'Luca'], ['Orario', turno], ['Durata (min)', '360']],
      testo: 'Se compaiono avvisi di sovrapposizione, controlla prima gli orari della squadra. Qui puoi simulare il salvataggio.' },
  ],
  rapportini: [
    { schermata: 'Rapportini', titolo: 'Apri un nuovo rapportino', comando: 'Aggiungi rapportino',
      testo: 'Scegli «Aggiungi rapportino» per registrare il lavoro di una giornata in cantiere.' },
    { schermata: 'Nuovo Rapportino strutturato', titolo: 'Scegli il cantiere', dati: [['Data', giorno]],
      ...sito, testo: 'Seleziona «Villa Aurora» e controlla la data. Usiamo il 28 dicembre 2026 per questa prova.' },
    { schermata: 'Nuovo Rapportino strutturato', titolo: 'Conferma la giornata', comando: 'Apri editor',
      dati: [['Cantiere', cantiere], ['Data', giorno]],
      testo: 'Premi «Apri editor». Se trovi un rapportino già registrato, controlla le prestazioni presenti prima di aggiungerne altre.' },
    { schermata: 'Prestazioni', titolo: 'Inserisci una prestazione', comando: 'Aggiungi prestazione',
      dati: [['Cantiere', cantiere], ['Data', giorno]], testo: 'In questo esempio il rapportino è vuoto. Aggiungi una riga per indicare chi ha lavorato e per quante ore.' },
    { schermata: 'Prestazione 1', titolo: 'Indica chi ha lavorato', comando: 'Operaio', ...luca,
      testo: 'Seleziona Luca nell’elenco degli operai per associare la prestazione alla persona corretta.' },
    { schermata: 'Prestazione 1', titolo: 'Inserisci l’inizio', comando: 'Ora da', campo: 'ora', risposta: '08:00',
      dati: [['Operaio', 'Luca']], testo: 'Luca ha iniziato alle 08:00. Inserisci l’ora effettiva di inizio.' },
    { schermata: 'Prestazione 1', titolo: 'Inserisci la fine', comando: 'Ora a', campo: 'ora', risposta: '14:00',
      dati: [['Operaio', 'Luca'], ['Ora da', '08:00']], testo: 'Indica le 14:00 come ora di fine. Inserirai la pausa nel passaggio successivo.' },
    pausa, salva,
  ],
}

function Esempio({ passo, auto, valore, modifica, avanti }: {
  passo: Passaggio; auto: boolean; valore: string; modifica: (v: string) => void; avanti: () => void
}) {
  const durata = valore || '1'
  const minuti = Number(valore)
  const ore = Number.isInteger(minuti) && minuti >= 0 && minuti < 360
    ? ((360 - minuti) / 60).toLocaleString('it-IT', { maximumFractionDigits: 2 }) : '—'
  return <>
    <strong>{passo.schermata}</strong>
    {passo.dati && <dl>{passo.dati.map(([nome, dato]) => <div key={nome}><dt>{nome}</dt><dd>{dato}</dd></div>)}</dl>}
    {passo.campo === 'durata' ? <>
      <dl><div><dt>Inizio</dt><dd>08:00</dd></div><div><dt>Fine</dt><dd>{String(8 + Number(durata)).padStart(2, '0')}:00</dd></div></dl>
      <div className="ges-ore">{['1','2','4','6','8'].map(h =>
        <button key={h} type="button" disabled={auto} data-bersaglio={h === '6' || undefined}
          aria-pressed={durata === h} onClick={() => modifica(h)}>{h} h</button>)}</div>
    </> : passo.campo === 'scelta' ? <label>{passo.comando}
      <select data-bersaglio value={valore} disabled={auto} onChange={e => modifica(e.target.value)}>
        <option value="">Seleziona…</option><option>{passo.alternativa}</option><option>{passo.risposta}</option>
      </select>
    </label> : passo.campo ? <div className="ges-riga">
      <label>{passo.comando}
        <input data-bersaglio type={passo.campo === 'ora' ? 'time' : passo.campo === 'testo' ? 'text' : 'number'}
          autoComplete="off" maxLength={passo.campo === 'testo' ? 65 : undefined} value={valore} readOnly={auto}
          {...(passo.campo === 'prezzo' || passo.campo === 'importo' ? {min: 0, step: '0.01', inputMode: 'decimal' as const} : {})}
          {...(passo.campo === 'percentuale' ? {min: 0, max: 100, step: 'any', inputMode: 'decimal' as const} : {})}
          {...(passo.campo === 'pausa' ? {min: 0, max: 359, inputMode: 'numeric' as const} : {})}
          onChange={e => modifica(e.target.value)} />
      </label>
      {passo.campo === 'prezzo' && <output aria-live="polite">Totale <b>{(Number(valore)*24).toLocaleString('it-IT',{style:'currency',currency:'EUR'})}</b></output>}
      {passo.campo === 'percentuale' && <output aria-live="polite">SAL maturato <b>{maturatoEsempio(Number(valore))}</b></output>}
      {passo.campo === 'pausa' && <output aria-live="polite">Ore <b>{ore}</b></output>}
    </div> : <div className="ges-riga">
      {passo.comando === 'Apri in Attività' && <button type="button" disabled>Modifica</button>}
      {passo.comando === 'Crea rapportino' && <button type="button" disabled>Salva attività</button>}
      <button type="button" data-bersaglio disabled={auto} onClick={avanti}>
        {passo.comando === 'Crea rapportino' && <ClipboardList size={17} aria-hidden="true" />}{passo.comando}
      </button>
    </div>}
  </>
}

const risultati: Record<Area, string> = {
  fattureFornitori: 'Nell’esempio hai assegnato a Villa Aurora i 12 m² di piastrelle della prima riga.',
  agenda: 'Luca ha lavorato 5 ore e 30 minuti, al netto della pausa.',
  attivita: 'Luca ha in programma 6 ore a Villa Aurora, dalle 08:00 alle 14:00.',
  rapportini: 'Luca ha lavorato 5 ore e 30 minuti, al netto della pausa.',
  sopralluoghi: 'La visita di esempio a Villa Aurora è fissata per le 09:30. Nel Quaderno potrai annotare le misure.',
  quaderno: 'Il rilievo di esempio è pronto. Puoi ora provare «Preventivi» per trasformare i 24 m² in una voce.',
  cantieri: 'La scheda di Villa Aurora è pronta nella simulazione. Dalla scheda puoi aprire «Varianti».',
  varianti: 'La variante Battiscopa è in bozza. Il contratto e il SAL restano invariati.',
  sal: 'SAL maturato di esempio · '+maturatoEsempio(avanzamento)+' per 12 m² di pavimento. Gli incassi si verificano a parte.',
  preventivi: 'Il preventivo di esempio per i 24 m² del terrazzo ammonta a 600,00 €.',
  pos: 'Hai provato a descrivere una fase e a ritrovare i controlli aperti. Il POS di esempio resta una bozza da verificare.',
  pimus: 'Hai provato a confrontare i riferimenti del ponteggio e del disegno. Il PiMUS di esempio resta una bozza da verificare.',
}

function Simulazione({ area, automatico, onFine }: Props) {
  const [auto, setAuto] = useState(automatico)
  const [indice, setIndice] = useState(0)
  const [risposta, setRisposta] = useState('')
  const [errore, setErrore] = useState(false)
  const [fermo, setFermo] = useState(false)
  const [eseguito, setEseguito] = useState(false)
  const scheda = useRef<HTMLDivElement>(null)
  const cursore = useRef<HTMLSpanElement>(null)
  const residuo = useRef<number | null>(null)
  const passi = percorsi[area]
  const passo = passi[indice]
  const ultimo = indice === passi.length - 1
  const durata = passo ? Math.max(5500, passo.testo.length * 52) : 0

  function vai(n: number) {
    setIndice(n)
    setEseguito(false)
    setErrore(false)
    setRisposta('')
  }
  function avanti() {
    if (!auto && passo.risposta) {
      const uniforme = (s: string) => s.trim().toLowerCase().replace(/m[²2]/g, 'mq').replace(/\s+/g,' ')
      const valida = ['prezzo', 'percentuale', 'importo'].includes(passo.campo ?? '') ? Number(risposta) === Number(passo.risposta)
        : uniforme(risposta) === uniforme(passo.risposta)
      if (!valida) { setErrore(true); return }
    }
    vai(indice + 1)
  }
  function riparti(demo: boolean) {
    setAuto(demo)
    setFermo(false)
    vai(0)
  }

  useEffect(() => {
    if (!auto || !passo) return
    const nascondi = () => { if (document.hidden) setFermo(true) }
    document.addEventListener('visibilitychange', nascondi)
    return () => document.removeEventListener('visibilitychange', nascondi)
  }, [auto, passo])

  // Un solo temporizzatore per fase. La pausa interrompe sia i passaggi sia il cursore.
  useEffect(() => { residuo.current = null }, [indice, eseguito])
  useEffect(() => {
    if (!auto || fermo || !passo) return
    const attesa = passo.campo ? 1800 : durata - 600
    const tempo = residuo.current ?? (eseguito ? durata - attesa : attesa)
    const inizio = performance.now()
    const timer = window.setTimeout(() => {
      if (eseguito) vai(indice + 1)
      else {
        setRisposta(passo.risposta ?? '')
        setEseguito(true)
      }
    }, tempo)
    return () => {
      window.clearTimeout(timer)
      residuo.current = Math.max(0, tempo - (performance.now() - inizio))
    }
  }, [auto, fermo, passo, durata, indice, eseguito])

  useEffect(() => {
    const box = scheda.current, mouse = cursore.current
    const obiettivo = box?.querySelector<HTMLElement>('[data-bersaglio]')
    if (!box || !obiettivo || !passo) return
    if (!auto) {
      // Su telefono non aprire la tastiera prima che sia stato letto il suggerimento.
      if (!(obiettivo instanceof HTMLInputElement) || window.matchMedia('(pointer: fine)').matches) {
        obiettivo.focus({ preventScroll: true })
      }
      return
    }
    if (!mouse) return
    const posiziona = () => {
      const origine = box.getBoundingClientRect(), campo = obiettivo.getBoundingClientRect()
      const x = campo.left - origine.left + campo.width * (passo.campo && passo.campo !== 'durata' ? .35 : .8)
      const y = campo.bottom - origine.top - 10
      mouse.style.transform = 'translate(' + x + 'px, ' + y + 'px)'
    }
    const observer = new ResizeObserver(posiziona)
    observer.observe(box)
    observer.observe(obiettivo)
    return () => observer.disconnect()
  }, [auto, passo])

  useEffect(() => {
    const mouse = cursore.current
    if (!mouse || !auto) return
    mouse.getAnimations({subtree:true}).forEach(a => {
      if (fermo) a.pause()
      else if (a.playState === 'paused') a.play()
    })
  }, [fermo, auto, indice])

  if (!passo) return <section className="ao-esercizio">
    <div className="ges-fine" role="status">
      <CheckCircle2 size={30} aria-hidden="true" />
      <strong>{auto ? 'Dimostrazione conclusa' : 'Prova completata'}</strong>
      <p>{risultati[area]} Nessun dato aziendale è stato modificato.</p>
    </div>
    <div className="ges-nav">
      <button type="button" onClick={() => riparti(true)}><RotateCcw size={16} aria-hidden="true" />Rivedi</button>
      <button type="button" onClick={() => riparti(false)} className="ges-principale">{auto ? 'Prova tu' : 'Riprova'}</button>
      <button type="button" onClick={onFine}>Fine</button>
    </div>
  </section>

  return <section className="ao-esercizio" aria-label={auto ? 'Mostrami' : 'Guidami'}>
    <div className="ges-stato">
      <span>{auto ? 'Mostrami' : 'Guidami'} · Passaggio {indice + 1} di {passi.length}</span>
      <progress value={indice + 1} max={passi.length} aria-label="Avanzamento guida" />
    </div>
    <div className="ges-indicazione" aria-live="polite" aria-atomic="true">
      <strong>{passo.titolo}</strong>
      <p>{passo.testo}</p>
    </div>
    <div className="ges-scheda" ref={scheda} onKeyDown={e => {
      if (e.key === 'Enter' && e.target instanceof HTMLInputElement) { e.preventDefault(); if (!auto) avanti() }
    }}>
      <Esempio key={indice} passo={passo} auto={auto} valore={risposta}
        modifica={v => { setRisposta(v); setErrore(false) }} avanti={avanti} />
      {auto && <span ref={cursore} aria-hidden="true" className={'ges-cursore' + (eseguito ? ' ges-premuto' : '')}>
        <MousePointer2 size={27} />
      </span>}
    </div>
    {errore && <p className="ges-errore" role="alert">Per questa prova usa «{passo.risposta}»{passo.campo === 'durata' ? ' h' : passo.campo === 'pausa' ? ' minuti' : ''}.</p>}
    <div className="ges-nota">Simulazione con dati di esempio. Nessun salvataggio reale.
      {(area === 'pos' || area === 'pimus') && ' Nessun invio all’AI.'}</div>
    <div className="ges-nav">
      <button type="button" disabled={!indice} onClick={() => vai(indice - 1)}><ChevronLeft size={16} aria-hidden="true" />Indietro</button>
      {auto && <button type="button" onClick={() => setFermo(!fermo)}>{fermo
        ? <><Play size={16} aria-hidden="true" />Riprendi</> : <><Pause size={16} aria-hidden="true" />Pausa</>}</button>}
      <button type="button" className="ges-principale" onClick={avanti}>
        {ultimo ? auto || area === 'cantieri' ? 'Fine' : 'Simula salvataggio' : 'Avanti'}<ChevronRight size={16} aria-hidden="true" />
      </button>
    </div>
  </section>
}

export default function Esercitazione(props: Props) {
  return <Simulazione key={props.area + String(props.automatico)} {...props} />
}
