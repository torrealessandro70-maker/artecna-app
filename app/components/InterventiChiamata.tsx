'use client'

import PromemoriaRegistro from './PromemoriaRegistro'

import { daIndirizzo } from '../schedule/festivita'
import { numeroWhatsApp } from '../engines/interventi/recapiti'

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { IconaApp } from '../design/IconaApp'
import DettaturaNote from './DettaturaNote'
import DocumentiIntervento from './DocumentiIntervento'
import {
  nuovoIntervento, prezzoMateriale, valoriIntervento,
  type Intervento, type Materiale, type StatoIntervento, type BasiIntervento,
} from '../engines/interventi/chiamate'
import css from './InterventiChiamata.module.css'

type Dati = { interventi: readonly Intervento[]; materiali: readonly Materiale[] }
type CampoBase = 'tariffa' | 'diritto'
type Obiettivi = { costoTitolare: number | null; utile: number | null }
export type BaseCliente = {
  personale?: readonly { id: string; nome: string; costo_orario?: unknown; stato?: string | null }[]
  obiettivi?: {
    valore?: Obiettivi
    invio: boolean
    errore: string
    salva: (v: Obiettivi) => Promise<void>
    ricarica: () => void
  }
  valore?: BasiIntervento
  errore: string
  invio: boolean
  inCorso?: CampoBase
  salva: (campo: CampoBase, importo: number | null) => Promise<void>
  ricarica: () => void
}
type Salvataggio = { clienti?: readonly string[]; addetti?: readonly string[]; onSalva: (i: Intervento) => Promise<void>; base?: BaseCliente }
type Props = Dati & Salvataggio & {
  apri?: string
  iniziale?: Intervento
  onApriScheda?: never
  onAnnulla: (m: Materiale, i: Intervento) => Promise<void>
  onAgenda: (i: Intervento) => void
  onFatture: (id: string) => void
}
type FormProps = Salvataggio & { voce: Intervento; materiali: readonly Materiale[]; onChiudi: () => void
  altreSchede?: readonly Intervento[]; onFatture?: (id: string) => void }
type Schermata = { tipo: 'lista' } | { tipo: 'scheda'; id: string } |
  { tipo: 'modifica'; voce: Intervento; materiali: readonly Materiale[] }

const stati = {
  da_eseguire: 'Da eseguire', da_fatturare: 'Da fatturare',
  fatturato: 'Da incassare', incassato: 'Incassato',
} satisfies Record<StatoIntervento, string>
const chiavi = Object.keys(stati) as StatoIntervento[]
const fatturato = (s: StatoIntervento) => s === 'fatturato' || s === 'incassato'
const euro = (n: number) => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
const numero = (n: number) => String(n).replace('.', ',')
const data = (d: string) => d.length === 10 ? d.split('-').reverse().join('/')
  : new Date(d).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit', year: 'numeric' })
const messaggio = (e: unknown) => e instanceof Error ? e.message : 'Operazione non confermata. Riapri la scheda per verificare.'
const crea = (voce = nuovoIntervento()): Schermata => ({ tipo: 'modifica', voce, materiali: [] })
const titolare = (i: Intervento) => i.ruolo === 'tecnico' && i.addetto === 'Titolare'
const nomeAddetto = (i: Intervento) => titolare(i) ? 'Titolare' : (i.ruolo === 'tecnico' ? 'Tecnico' : 'Operaio') + ' · ' + i.addetto
const normalizza = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('it-IT')

function useRiepilogo(interventi: Dati['interventi'], materiali: Dati['materiali']) {
  return useMemo(() => {
    const indice = new Map<string, Materiale[]>()
    for (const m of materiali) {
      const righe = indice.get(m.intervento_id)
      if (righe) righe.push(m)
      else indice.set(m.intervento_id, [m])
    }
    return interventi.map(i => ({ i, v: valoriIntervento(i, indice.get(i.id) || []) }))
  }, [interventi, materiali])
}

function Indicatori({ dati, filtro, filtra }: {
  dati: ReturnType<typeof useRiepilogo>; filtro?: StatoIntervento; filtra?: (s?: StatoIntervento) => void
}) {
  const conteggi = { da_eseguire: 0, da_fatturare: 0, fatturato: 0, incassato: 0 }
  let margine = 0
  for (const { i, v } of dati) {
    conteggi[i.stato]++
    if (i.stato !== 'da_eseguire') margine += Math.round(v.margine * 100)
  }
  return <div className={css.indicatori}>
    {chiavi.map(s => {
      const contenuto = <><span className={css.stato} data-stato={s}>{s === 'incassato' ? 'Incassati' : stati[s]}</span><strong>{conteggi[s]}</strong></>
      return filtra ? <button className={css.indicatore} type="button" key={s} aria-pressed={filtro === s}
        onClick={() => filtra(filtro === s ? undefined : s)}>{contenuto}</button>
        : <div className={css.indicatore} key={s}>{contenuto}</div>
    })}
    <div className={css.indicatore + ' ' + css.margine}>
      <span>Margine stimato sugli eseguiti</span><strong className={margine < 0 ? css.negativo : undefined}>{euro(margine / 100)}</strong>
    </div>
  </div>
}

export function RiepilogoChiamate({ interventi, materiali, onApri }: Dati & { onApri: (id?: string) => void }) {
  return <section className={css.area} aria-label="Interventi su chiamata">
    <div className={css.pannello}>
      <div className={css.testata}>
        <h3><IconaApp nome="Phone" /> Interventi su chiamata</h3>
        <div className={css.azioni}>
          <button type="button" onClick={() => onApri()}>Registro interventi <IconaApp nome="ArrowUpRight" /></button>
          <button type="button" data-visual-action="primary" onClick={() => onApri('nuovo')}><IconaApp nome="Plus" /> Nuovo intervento</button>
        </div>
      </div>
      <Indicatori dati={useRiepilogo(interventi, materiali)} />
      <p className={css.nota}>Tutto il registro · Il margine considera i costi inseriti per materiali e manodopera.</p>
    </div>
  </section>
}

function Conti({ voce, materiali, utile, applica }: Pick<FormProps, 'voce' | 'materiali'> & {
  utile?: number | null; applica?: (prezzo: number) => void
}) {
  const v = valoriIntervento(voce, materiali)
  // Il prezzo proposto comprende già la tariffa, il diritto e il ricarico dei materiali.
  const minimo = utile == null ? null : prezzoMateriale({ costo: v.costo, ricarico: utile })
  const scarto = minimo == null ? 0 : (Math.round(minimo * 100) - Math.round(v.ricavo * 100)) / 100
  const senzaCosto = voce.ore > 0 && !voce.costo_ora
  return <section className={css.pannello} aria-label="Riepilogo economico">
    <h3><IconaApp nome="ChartColumn" /> Riepilogo economico</h3>
    <dl className={css.importi}>
      <div><dt>Materiali al costo</dt><dd>{euro(v.costoMateriali)}</dd></div>
      <div><dt>Materiali con ricarico</dt><dd>{euro(v.venditaMateriali)}</dd></div>
      <div><dt>Costo manodopera</dt><dd>{euro(v.costoLavoro)}</dd></div>
      <div><dt>Manodopera al cliente</dt><dd>{euro(v.venditaLavoro)}</dd></div>
      <div><dt>Diritto di chiamata</dt><dd>{euro(voce.diritto)}</dd></div>
      <div><dt>Prezzo calcolato</dt><dd>{euro(v.proposto)}</dd></div>
    </dl>
    <dl className={css.importi + ' ' + css.saldo}>
      <div><dt>Costo complessivo</dt><dd>{euro(v.costo)}</dd></div>
      <div><dt>{voce.prezzo === null ? 'Prezzo al cliente' : 'Prezzo concordato'}</dt><dd>{euro(v.ricavo)}</dd></div>
      <div><dt>Margine stimato</dt><dd className={v.margine < 0 ? css.negativo : undefined}>{euro(v.margine)}</dd></div>
    </dl>
    {senzaCosto && <p className={css.avviso}>Costo orario a zero. Inseriscilo per includere la manodopera nei costi.</p>}
    {utile != null && minimo != null && <div>
      <p>Obiettivo di utile · {numero(utile)}% sui costi complessivi</p>
      {senzaCosto || !v.costo ? <p className={css.nota}>Completa i costi per calcolare il prezzo minimo.</p> : <>
        <p>Prezzo minimo <strong>{euro(minimo)}</strong> · Utile previsto a quel prezzo {euro(minimo - v.costo)}</p>
        {scarto > 0 ? <>
          <p className={css.avviso}>Mancano {euro(scarto)} rispetto al prezzo minimo.</p>
          {applica && minimo <= 999999999.99 && <button type="button" onClick={() => applica(minimo)}>
            Imposta {euro(minimo)} come prezzo concordato</button>}
        </> : <p className={css.conferma}>Il prezzo copre già l’obiettivo.</p>}
      </>}
    </div>}
    <p className={css.nota}>Il margine sottrae dal prezzo al cliente il costo dei materiali e delle ore. Si usano gli importi importati e inseriti, senza calcoli fiscali.</p>
    <p className={css.nota}>«Incassato» è un promemoria. Cerca o registra una sola volta la fattura in Registro → Fatture emesse. In Economia → Quadratura clienti e riconciliazioni verifica il pagamento con la data effettiva.</p>
  </section>
}

const campi = {
  ore: 'Ore di lavoro', costo_ora: 'Costo orario (€)', tariffa: 'Tariffa cliente (€/ora)',
  diritto: 'Diritto di chiamata (€)', prezzo: 'Prezzo concordato (€)',
}
type Campo = keyof typeof campi
const chiaviCampo = Object.keys(campi) as Campo[]
function decimale(testo: string, campo: Campo) {
  if (!testo.trim()) return 0
  const n = Number(testo.trim().replace(',', '.'))
  return /^\d+(?:[.,]\d{1,2})?$/.test(testo.trim()) && n <= (campo === 'ore' ? 9999.99 : 999999999.99) ? n : NaN
}

function ImportoBase({ base, campo }: { base: BaseCliente; campo: CampoBase }) {
  const [modifica, setModifica] = useState<string>()
  const [esito, setEsito] = useState('')
  const oraria = campo === 'tariffa'
  const nome = oraria ? 'tariffa base' : 'diritto di chiamata base'
  const importo = base.valore?.[campo]
  const testo = modifica ?? (importo == null ? '' : numero(importo))
  const valore = decimale(testo, campo)
  const invalida = !Number.isFinite(valore)
  const blocco = base.invio || !base.valore || !!base.errore
  const modificata = modifica !== undefined && (testo.trim() ? valore !== importo : importo != null)
  async function salva(n: number | null) {
    if (blocco) return
    setEsito('')
    try {
      await base.salva(campo, n)
      setModifica(undefined)
      setEsito(oraria
        ? n === null ? 'Tariffa base rimossa.' : 'Tariffa base salvata per le nuove schede.'
        : n === null ? 'Diritto di chiamata base rimosso.' : 'Diritto di chiamata base salvato per le nuove schede.')
    } catch {
      // L’errore e il comando per rileggere il dato sono gestiti insieme dal registro.
    }
  }
  return <div data-modifiche={modificata}>
    <div className={css.contatto}>
      <label>{oraria ? 'Tariffa base cliente (€/ora)' : 'Diritto di chiamata base (€)'}
        <input inputMode="decimal" maxLength={14} disabled={blocco} value={testo} aria-invalid={invalida}
          onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }}
          onChange={e => { e.stopPropagation(); setModifica(e.target.value); setEsito('') }} />
      </label>
      <button type="button" disabled={blocco || !testo.trim() || invalida || !modificata}
        onClick={() => void salva(valore)}>{base.inCorso === campo ? 'Salvataggio…' : 'Salva ' + nome}</button>
      {importo != null && <button type="button" disabled={blocco} onClick={() => void salva(null)}>Rimuovi {nome}</button>}
    </div>
    {invalida && <p role="alert">Inserisci da 0 a 999.999.999,99 € con al massimo due decimali, senza separatori delle migliaia.</p>}
    {esito && <p role="status" className={css.conferma}>{esito}</p>}
  </div>
}

function ObiettiviImpresa({ dati }: { dati: NonNullable<BaseCliente['obiettivi']> }) {
  const [costo, setCosto] = useState<string>()
  const [utile, setUtile] = useState<string>()
  const [esito, setEsito] = useState('')
  if (dati.errore) return <div role="alert" className={css.azioni}>
    {dati.errore} <button type="button" onClick={dati.ricarica}>Ricarica costo titolare e utile</button>
  </div>
  if (!dati.valore) return <p role="status">Lettura costo titolare e utile…</p>
  const costoOra = costo ?? (dati.valore.costoTitolare == null ? '' : numero(dati.valore.costoTitolare))
  const percentuale = utile ?? (dati.valore.utile == null ? '' : numero(dati.valore.utile))
  const valori = {
    costoTitolare: costoOra.trim() ? decimale(costoOra, 'costo_ora') : null,
    utile: percentuale.trim() ? decimale(percentuale, 'prezzo') : null,
  }
  const costoErrato = Number.isNaN(valori.costoTitolare)
  const utileErrato = Number.isNaN(valori.utile) || (valori.utile ?? 0) > 1000
  const modificati = valori.costoTitolare !== dati.valore.costoTitolare || valori.utile !== dati.valore.utile
  async function salva() {
    setEsito('')
    try {
      await dati.salva(valori)
      setCosto(undefined)
      setUtile(undefined)
      setEsito('Preferenze salvate. I prezzi e i costi delle schede già salvate restano invariati.')
    } catch {
      // Il registro fornisce il messaggio di errore e il comando per rileggere i dati.
    }
  }
  return <div data-modifiche={modificati}>
    <div className={css.contatto} onKeyDown={e => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault() }}>
      <label>Costo titolare (€/ora)
        <input inputMode="decimal" maxLength={14} disabled={dati.invio} value={costoOra} aria-invalid={costoErrato}
          onChange={e => { e.stopPropagation(); setCosto(e.target.value); setEsito('') }} />
      </label>
      <label>Utile desiderato sui costi (%)
        <input inputMode="decimal" maxLength={7} disabled={dati.invio} value={percentuale} aria-invalid={utileErrato}
          onChange={e => { e.stopPropagation(); setUtile(e.target.value); setEsito('') }} />
      </label>
      <button type="button" disabled={dati.invio || !modificati || costoErrato || utileErrato}
        onClick={() => void salva()}>{dati.invio ? 'Salvataggio…' : 'Salva costo titolare e utile'}</button>
    </div>
    <p className={css.nota}>Scegli «Titolare» come ruolo per usare il tuo costo. L’utile indica il ricarico desiderato su manodopera e materiali. Il prezzo cambia solo su tua conferma. Per disattivare una preferenza svuota il campo e salva.</p>
    {costoErrato && <p role="alert">Inserisci un costo da 0 a 999.999.999,99 € con al massimo due decimali.</p>}
    {utileErrato && <p role="alert">Inserisci una percentuale da 0 a 1.000 con al massimo due decimali.</p>}
    {esito && <p role="status" className={css.conferma}>{esito}</p>}
  </div>
}

function TariffaBase({ base }: { base: BaseCliente }) {
  if (base.errore) return <div role="alert" className={css.azioni}>
    {base.errore} <button type="button" onClick={base.ricarica}>Ricarica importi base</button>
  </div>
  if (!base.valore) return <p role="status">Lettura tariffa base e diritto di chiamata…</p>
  const { tariffa, diritto } = base.valore
  return <details className={css.tariffa} aria-busy={base.invio || base.obiettivi?.invio}>
    <summary data-guida="ho-tariffa-intervento">
      Tariffa base · {tariffa == null ? 'Da impostare' : euro(tariffa) + '/ora'}
      {' · Diritto di chiamata · '}{diritto == null ? 'Da impostare' : euro(diritto)}
      {base.obiettivi && ' · Costo titolare e utile'}
    </summary>
    <p className={css.nota}>Salva separatamente gli importi per le nuove schede su PC e telefono. Il diritto di chiamata si aggiunge una sola volta per intervento. Per un singolo lavoro modifica i campi della scheda.</p>
    <ImportoBase base={base} campo="tariffa" />
    <ImportoBase base={base} campo="diritto" />
    {base.obiettivi && <ObiettiviImpresa dati={base.obiettivi} />}
  </details>
}

const limiteDescrizione = 1000

function Telefono({ numero, inModifica = false }: { numero: string; inModifica?: boolean }) {
  const destinazione = numero.replace(/[\s()./-]/g, '')
  if (!/^(?:\+|00)?\d{3,15}$/.test(destinazione)) {
    return inModifica ? (numero.trim() ? <small className={css.nota}>Inserisci un solo numero per chiamare.</small> : null) : <span>{numero}</span>
  }
  const chat = numeroWhatsApp(destinazione)
  return <div className={css.azioni}>
    <a className={css.collegamento} href={'tel:' + destinazione} aria-label={'Chiama ' + numero.trim()}>
      <IconaApp nome="Phone" /> <span>{inModifica ? 'Chiama' : numero}</span>
    </a>
    {chat ? <a className={css.collegamento} data-guida="ho-whatsapp-intervento"
      href={'https://wa.me/' + chat} target="_blank" rel="noopener noreferrer"
      aria-label={'WhatsApp al numero +' + chat}>
      <IconaApp nome="MessageCircle" /> WhatsApp
    </a> : inModifica && <small className={css.nota}>Per WhatsApp inserisci il numero completo. Per l’estero aggiungi il prefisso internazionale.</small>}
  </div>
}

function Indicazioni({ indirizzo, inModifica = false }: { indirizzo: string; inModifica?: boolean }) {
  const destination = indirizzo.trim()
  if (!destination) return null
  const parametri = new URLSearchParams({ api: '1', destination })
  return <a className={css.collegamento} data-guida="ho-mappa-intervento"
    href={'https://www.google.com/maps/dir/?' + parametri} target="_blank" rel="noopener noreferrer"
    aria-label={'Apri in Google Maps le indicazioni per ' + destination}>
    <IconaApp nome="MapPin" /> <span>{inModifica ? 'Apri in Google Maps' : destination}</span>
  </a>
}

function costoAddetto(i: Intervento, personale: NonNullable<BaseCliente['personale']>, base?: BaseCliente) {
  if (titolare(i)) {
    const dati = base?.obiettivi
    if (dati?.errore) return { avviso: 'Costo titolare non disponibile. Ricarica le preferenze o indica il costo a mano.' }
    if (dati && !dati.valore) return { avviso: 'Lettura del costo titolare…' }
    const costo = dati?.valore?.costoTitolare
    return costo == null ? { avviso: 'Imposta il tuo costo in «Tariffa base» o scrivilo qui per questo intervento.' }
      : { costo, fonte: 'titolare' }
  }
  const nome = normalizza(i.addetto)
  if (!nome) return {}
  const corrispondenze = personale.filter(p => normalizza(p.nome) === nome)
  if (corrispondenze.length > 1) return { avviso: 'Più addetti attivi hanno questo nome. Verifica e indica il costo a mano.' }
  if (!corrispondenze.length) return { avviso: 'Nome assente tra gli addetti attivi. Verifica il costo orario della scheda.' }
  const valore = corrispondenze[0].costo_orario
  const testo = typeof valore === 'number' || typeof valore === 'string' ? String(valore).trim() : ''
  const costo = decimale(testo, 'costo_ora')
  return testo && Number.isFinite(costo) ? { costo, fonte: 'da anagrafica' }
    : { avviso: 'Costo orario assente o non valido in anagrafica. Indicalo a mano.' }
}

export function ModuloIntervento({ voce, materiali, clienti, addetti, altreSchede, onFatture, onSalva, onChiudi, base }: FormProps) {
  const id = useId()
  const [bozza, setBozza] = useState(voce)
  const personale = (base?.personale ?? []).filter(p => !p.stato || normalizza(p.stato) === 'attivo')
  const nomi = Array.from(new Set([...(addetti ?? []), ...personale.map(p => p.nome)]))
  const suggerimento = costoAddetto(bozza, personale, base)
  const proprio = titolare(bozza)
  const [inseriti, setTesti] = useState(() => Object.fromEntries(chiaviCampo
    .filter(k => (k !== 'tariffa' && k !== 'diritto' && k !== 'costo_ora') || voce.revisione > 0 || voce[k] !== 0)
    .map(k => [k, voce[k] === null || (!voce.revisione && voce[k] === 0 && k !== 'prezzo') ? '' : numero(voce[k])])))
  // Anche una cancellazione manuale del campo ha precedenza su una lettura tardiva.
  const tariffa = base?.valore?.tariffa
  const diritto = base?.valore?.diritto
  const testi: Record<string,string> = {
    costo_ora: suggerimento.costo == null ? '' : numero(suggerimento.costo),
    tariffa: tariffa == null ? '' : numero(tariffa),
    diritto: diritto == null ? '' : numero(diritto),
    ...inseriti,
  }
  const blocco = useRef(false)
  const [invio, setInvio] = useState(false)
  const [errore, setErrore] = useState('')
  const [modificato, setModificato] = useState(false)
  const [dettatura, setDettatura] = useState(false)
  const [anteprima, setAnteprima] = useState(false)
  const troppoLunga = bozza.descrizione.length > limiteDescrizione
  function aggiungiFrase(frase: string) {
    setBozza(prev => {
      const testo = prev.descrizione
      return { ...prev, descrizione: testo + (testo && !/\s$/.test(testo) ? ' ' : '') + frase }
    })
    setModificato(true)
    setErrore('')
  }
  const nuova = !voce.revisione
  const aggiornato = { ...bozza }
  for (const k of chiaviCampo) aggiornato[k] = decimale(testi[k], k)
  if (!testi.prezzo.trim()) aggiornato.prezzo = null
  const invalidi = chiaviCampo.filter(k => Number.isNaN(aggiornato[k]))
  const riapre = fatturato(voce.stato) && !fatturato(bozza.stato)
  const chiude = !fatturato(voce.stato) && fatturato(bozza.stato)
  const attesaBase = nuova && base && (!base.valore || !!base.errore) &&
    (inseriti.tariffa === undefined || inseriti.diritto === undefined)
  const attesaCosto = proprio && inseriti.costo_ora === undefined && base?.obiettivi && (!base.obiettivi.valore || !!base.obiettivi.errore)
  const bloccato = invio || base?.invio || base?.obiettivi?.invio || attesaBase || attesaCosto || dettatura || anteprima || troppoLunga || !!invalidi.length
  const campo = (k: Campo) => <label key={k}>{campi[k]}
    <input inputMode="decimal" value={testi[k]} maxLength={14} placeholder={k === 'prezzo' ? 'Automatico' : '0'}
      aria-invalid={invalidi.includes(k)} onChange={e => setTesti({ ...inseriti, [k]: e.target.value })} />
  </label>
  async function salva(e: FormEvent) {
    e.preventDefault()
    e.stopPropagation()
    if (blocco.current || bloccato) return
    const apriFatture = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'fatture'
    if (!bozza.cliente.trim() || !bozza.descrizione.trim() || !bozza.giorno) {
      setErrore('Indica cliente, data e descrizione del lavoro.')
      return
    }
    if (!!bozza.addetto.trim() !== !!bozza.ruolo) {
      setErrore('Indica sia il ruolo sia il nome dell’addetto, oppure lascia entrambi vuoti.')
      return
    }
    const duplicato = altreSchede?.find(a => a.id !== voce.id && a.documenti.some(d =>
      bozza.documenti.some(r => r.impronta === d.impronta && r.riga === d.riga)))
    if (duplicato) {
      setErrore('Una riga del documento è già presente in ' + duplicato.numero + '. Rimuovi la riga duplicata prima di salvare.')
      return
    }
    blocco.current = true
    setInvio(true)
    setErrore('')
    try {
      await onSalva(aggiornato)
      if (apriFatture && !fatturato(aggiornato.stato)) onFatture?.(aggiornato.id)
    } catch (e) {
      setErrore(messaggio(e))
    } finally {
      blocco.current = false
      setInvio(false)
    }
  }
  return <form className={css.area} aria-label={nuova ? 'Nuovo intervento' : 'Modifica intervento'}
    data-modifiche={modificato || anteprima || dettatura} aria-busy={invio} onSubmit={salva} onChange={() => { setModificato(true); setErrore('') }}>
    <div className={css.testata}>
      <h2><IconaApp nome="Wrench" /> {nuova ? 'Nuovo intervento' : 'Modifica ' + voce.numero}</h2>
      <button type="button" disabled={invio || base?.invio || base?.obiettivi?.invio} onClick={onChiudi}>{modificato ? 'Scarta modifiche' : 'Annulla'}</button>
    </div>
    <fieldset disabled={invio} className={css.pannello} aria-label="Dati dell’intervento">
      <div className={css.campi}>
        <label>Cliente<input required maxLength={160} value={bozza.cliente} list={clienti?.length ? id : undefined}
          onChange={e => setBozza({ ...bozza, cliente: e.target.value })} /></label>
        {!!clienti?.length && <datalist id={id}>{Array.from(new Set(clienti)).map(c => <option key={c} value={c} />)}</datalist>}
        <label>Data<input type="date" min="1900-01-01" data-festivi-comune={daIndirizzo(bozza.indirizzo)?.comune} max="9999-12-31" required value={bozza.giorno} onChange={e => setBozza({ ...bozza, giorno: e.target.value })} /></label>
        <label>Stato<select value={bozza.stato} onChange={e => setBozza({ ...bozza, stato: e.target.value as StatoIntervento })}>
          <option value="da_eseguire">Da eseguire</option><option value="da_fatturare">Eseguito · da fatturare</option>
          <option value="fatturato">Fatturato · da incassare</option><option value="incassato">Incassato</option>
        </select></label>
        {bozza.stato === 'da_eseguire' && <p className={css.largo+' '+css.nota}>Dopo il salvataggio, nella scheda puoi scegliere «Avviso da · Ripeti».</p>}
        <div className={css.largo}>
          <label>Descrizione del lavoro<textarea required maxLength={limiteDescrizione} rows={3} value={bozza.descrizione}
            aria-invalid={troppoLunga} aria-describedby={troppoLunga ? id + '-limite' : undefined}
            onChange={e => setBozza({ ...bozza, descrizione: e.target.value })} /></label>
          <DettaturaNote key={voce.id} campo="descrizione" className={css.dettatura}
            disabled={invio || bozza.descrizione.length >= limiteDescrizione}
            onActiveChange={setDettatura} onText={aggiungiFrase} />
          {troppoLunga && <p role="alert" id={id + '-limite'}>Il testo dettato è completo. Prima di salvare, riduci la descrizione da {bozza.descrizione.length} a {limiteDescrizione} caratteri.</p>}
        </div>
        <div className={css.largo + ' ' + css.campi}>
          <label>Ruolo dell’addetto<select value={proprio ? 'titolare' : bozza.ruolo} required={!!bozza.addetto.trim()}
            onChange={e => {
              const ruolo = e.target.value
              setBozza(ruolo === 'titolare' ? { ...bozza, ruolo: 'tecnico', addetto: 'Titolare' }
                : { ...bozza, ruolo: ruolo as Intervento['ruolo'], addetto: proprio ? '' : bozza.addetto })
            }}>
            <option value="">Da indicare</option><option value="tecnico">Tecnico</option><option value="operaio">Operaio</option>
            <option value="titolare">Titolare</option>
          </select></label>
          {!proprio && <label>Tecnico o operaio<input value={bozza.addetto} maxLength={160} placeholder="Scegli o scrivi il nome"
            list={nomi.length ? id + '-addetti' : undefined} required={!!bozza.ruolo}
            onChange={e => {
              const addetto = e.target.value
              const presente = personale.some(p => normalizza(p.nome) === normalizza(addetto))
              setBozza({ ...bozza, addetto, ruolo: bozza.ruolo || (presente ? 'operaio' : '') })
            }} /></label>}
          {!!nomi.length && <datalist id={id + '-addetti'}>{nomi.map(nome => <option key={nome} value={nome} />)}</datalist>}
        </div>
        <div className={css.largo + ' ' + css.campi}>
          <div className={css.contatto}>
            <label>Telefono<input type="tel" maxLength={60} value={bozza.telefono} onChange={e => setBozza({ ...bozza, telefono: e.target.value })} /></label>
            {!invio && <Telefono numero={bozza.telefono} inModifica />}
          </div>
          <label>Riferimento fattura emessa<input maxLength={100} value={bozza.fattura} onChange={e => setBozza({ ...bozza, fattura: e.target.value })} /></label>
        </div>
        <div className={css.largo + ' ' + css.contatto}>
          <label>Indirizzo<input maxLength={250} placeholder="Via, numero civico e comune" value={bozza.indirizzo}
            onChange={e => setBozza({ ...bozza, indirizzo: e.target.value })} /></label>
          {!invio && <Indicazioni indirizzo={bozza.indirizzo} inModifica />}
        </div>
      </div>
      <p className={css.nota}>Stato e riferimento fattura sono promemoria. Il salvataggio non emette fatture e non registra incassi.</p>
      {chiude && <p className={css.avviso}>Con questo stato i materiali saranno bloccati. Verifica prima di avere inserito tutti i materiali della chiamata.</p>}
      {riapre && <p className={css.avviso}>Riaprendo l’intervento potrai di nuovo aggiungere o rimuovere materiali. Controlla prima i documenti del cliente.</p>}
      <label>Note<textarea rows={2} maxLength={2000} value={bozza.note} onChange={e => setBozza({ ...bozza, note: e.target.value })} /></label>
    </fieldset>
    {!fatturato(voce.stato)
      ? <DocumentiIntervento righe={bozza.documenti} disabled={invio} onBozza={setAnteprima}
          onRighe={documenti => {
            setBozza(prev => ({ ...prev, documenti }))
            setModificato(true)
            setErrore('')
          }} />
      : <p className={css.nota}>I materiali sono bloccati. Per modificarli riapri e salva l’intervento, poi entra di nuovo in modifica.</p>}
    {onFatture && !fatturato(bozza.stato) && !riapre &&
      <p className={css.nota}>Fattura già registrata? Usa «Salva e apri Registro fatture» in fondo alla scheda. Puoi collegarla anche in seguito con «Aggiungi da fattura».</p>}
    <fieldset disabled={invio} className={css.pannello} aria-label="Ore e prezzi">
      <h3><IconaApp nome="Clock3" /> Ore e prezzi</h3>
      {base && <TariffaBase base={base} />}
      <div className={css.importi}>{chiaviCampo.map(campo)}</div>
      {suggerimento.avviso && <p className={css.avviso}>{suggerimento.avviso}</p>}
      {suggerimento.costo != null && <div className={css.azioni}>
        <p className={suggerimento.costo === 0 ? css.avviso : css.nota}>
          Costo {suggerimento.fonte} · {euro(suggerimento.costo)}/ora.
          {suggerimento.costo === 0 && ' Verifica il valore a zero.'}
          {inseriti.costo_ora !== undefined ? ' Resta il costo della scheda.' : ' Modificabile per questo intervento.'}
        </p>
        {inseriti.costo_ora !== undefined && <button type="button" onClick={() => {
          const campi = { ...inseriti }
          delete campi.costo_ora
          setTesti(campi)
          setModificato(true)
        }}>Usa costo {suggerimento.fonte}</button>}
      </div>}
      <p className={css.nota}>Per un’ora e mezza scrivi 1,5. Lascia vuoto il prezzo concordato per sommare materiali con ricarico, manodopera a tariffa cliente e diritto di chiamata.</p>
      {invalidi.length > 0 && <p role="alert">Controlla {invalidi.map(k => campi[k]).join(', ')}. Usa importi positivi o zero, con al massimo due decimali. Il limite è 9.999,99 ore o 999.999.999,99 €.</p>}
    </fieldset>
    {!invalidi.length && <Conti voce={aggiornato} materiali={materiali} utile={base?.obiettivi?.errore ? null : base?.obiettivi?.valore?.utile}
      applica={bloccato || fatturato(voce.stato) || fatturato(bozza.stato) ? undefined : prezzo => {
        setTesti({ ...inseriti, prezzo: numero(prezzo) })
        setModificato(true)
      }} />}
    {anteprima && <p className={css.avviso}>Conferma o scarta l’anteprima del documento prima di salvare.</p>}
    {errore && <p role="alert">{errore}</p>}
    <div className={css.azioni}>
      <button type="submit" disabled={bloccato} data-visual-action="primary"><IconaApp nome="Save" />
        {invio ? 'Salvataggio…' : riapre ? 'Conferma riapertura' : chiude ? 'Conferma stato e salva' : 'Salva intervento'}
      </button>
      {onFatture && !fatturato(bozza.stato) && !riapre &&
        <button type="submit" value="fatture" disabled={bloccato}><IconaApp nome="ReceiptText" /> Salva e apri Registro fatture</button>}
    </div>
  </form>
}

function DatiMateriale({ voce }: { voce: Materiale }) {
  return <>
    <div><strong>{numero(voce.quantita)} {voce.unita}</strong><div className={css.nota}>{voce.origine === 'personale' ? 'Da spese personali' : 'Da fattura fornitore'}</div></div>
    <div>{voce.descrizione}<div className={css.nota}>{voce.annullato ? 'Annullato' : 'Trasferito'} il {data(voce.data)}</div></div>
    <div><strong>{euro(prezzoMateriale(voce))}</strong> al cliente<div className={css.nota}>Costo {euro(voce.costo)} · Ricarico {numero(voce.ricarico)}%</div></div>
  </>
}

function Scheda({ i, materiali, onAgenda, onFatture, onAnnulla, indietro, modifica }: Pick<Props, 'onAgenda' | 'onFatture' | 'onAnnulla' | 'materiali'> & {
  i: Intervento; indietro: () => void; modifica: () => void
}) {
  const [conferma, setConferma] = useState<{ materiale: Materiale; revisione: number }>()
  const [invio, setInvio] = useState(false)
  const [errore, setErrore] = useState('')
  const [esito, setEsito] = useState('')
  const blocco = useRef(false)
  const attivi = materiali.filter(m => !m.annullato)
  const storici = materiali.filter(m => m.annullato)
  const bloccati = fatturato(i.stato)
  async function annulla(m: Materiale) {
    if (blocco.current || bloccati || conferma?.materiale.id !== m.id || conferma.revisione !== i.revisione) return
    blocco.current = true
    setInvio(true)
    setErrore('')
    try {
      await onAnnulla(m, i)
      setConferma(undefined)
      setEsito('Trasferimento annullato. Quantità ripristinata e storico conservato.')
    } catch (e) {
      setErrore(messaggio(e))
    } finally {
      blocco.current = false
      setInvio(false)
    }
  }
  return <section className={css.area} aria-busy={invio} aria-label={'Scheda ' + i.numero} data-festivi-comune={daIndirizzo(i.indirizzo)?.comune}>
    <div className={css.testata}>
      <button type="button" disabled={invio} onClick={indietro}><IconaApp nome="ArrowLeft" /> Tutti gli interventi</button>
      <div className={css.azioni}>
        <button type="button" disabled={invio} onClick={() => onAgenda(i)}><IconaApp nome="CalendarDays" /> Apri in Agenda</button>
        <button type="button" disabled={invio} data-visual-action="primary" onClick={modifica}><IconaApp nome="Pencil" /> Modifica intervento</button>
      </div>
    </div>
    <section className={css.pannello}>
      <div className={css.testata}>
        <div><p className={css.nota}>{i.numero} · {data(i.giorno)} · Rev. {i.revisione}</p><h2>{i.cliente}</h2></div>
        <strong className={css.stato} data-stato={i.stato}>{i.stato === 'fatturato' ? 'Fatturato · da incassare' : stati[i.stato]}</strong>
      </div>
      {(i.indirizzo || i.telefono) && <div className={css.azioni}>
        {i.telefono && <Telefono numero={i.telefono} />}
        <Indicazioni indirizzo={i.indirizzo} />
      </div>}
      <p className={css.testo}>{i.descrizione}</p>
      {i.addetto && <p><b>{nomeAddetto(i)}</b></p>}
      {i.note && <p className={css.testo}><b>Note</b> · {i.note}</p>}
      <dl className={css.importi}>
        <div><dt>Ore di lavoro</dt><dd>{numero(i.ore)}</dd></div>
        <div><dt>Costo orario</dt><dd>{euro(i.costo_ora)}</dd></div>
        <div><dt>Tariffa cliente all’ora</dt><dd>{euro(i.tariffa)}</dd></div>
        {(i.fattura || bloccati) && <div><dt>Riferimento fattura</dt><dd>{i.fattura || 'Da indicare'}</dd></div>}
      </dl>
      {bloccati && <p className={css.nota}>Stato indicato manualmente. Eventuali fatture e incassi si registrano separatamente.</p>}
    </section>
    {i.stato === 'da_eseguire' && <PromemoriaRegistro tipo="interventi" id={i.id} />}
    <Conti voce={i} materiali={materiali} />
    <section className={css.pannello} aria-label="Materiali dell’intervento">
      <div className={css.testata}>
        <h3><IconaApp nome="Package" /> Materiali ({attivi.length + i.documenti.length})</h3>
        {!bloccati && <div className={css.azioni}>
          <button type="button" disabled={invio} onClick={modifica}>Importa scontrino o fattura</button>
          <button type="button" disabled={invio} onClick={() => onFatture(i.id)}><IconaApp nome="ReceiptText" /> Aggiungi da fattura</button>
        </div>}
      </div>
      {bloccati ? <p className={css.nota}>Materiali bloccati perché l’intervento è già fatturato o incassato.</p>
        : <p className={css.nota}>Nella fattura del fornitore scegli la riga, anche da «Spese personali», e seleziona l’intervento {i.numero}. Puoi trasferire anche una parte della quantità.</p>}
      {esito && <p role="status" className={css.conferma}>{esito}</p>}
      {!!i.documenti.length && <ul className={css.elenco} aria-label="Materiali da documenti">{i.documenti.map(d =>
        <li key={d.id} className={css.riga}>
          <div><strong>{numero(d.quantita)} {d.unita}</strong><div className={css.nota}>{d.tipo === 'scontrino' ? 'Scontrino' : 'Fattura importata'}</div></div>
          <div>{d.descrizione}<div className={css.nota}>{d.riferimento} · Riga {d.riga}</div></div>
          <div><strong>{euro(prezzoMateriale(d))}</strong> al cliente<div className={css.nota}>Costo {euro(d.costo)} · Ricarico {numero(d.ricarico)}%</div></div>
        </li>)}</ul>}
      {!!attivi.length && <ul className={css.elenco}>{attivi.map(m =>
        <li key={m.id} className={css.riga}>
          <DatiMateriale voce={m} />
          {!bloccati && <button type="button" disabled={invio} aria-expanded={conferma?.materiale.id === m.id}
            onClick={() => {
              setErrore('')
              setEsito('')
              setConferma(conferma?.materiale.id === m.id ? undefined : { materiale: m, revisione: i.revisione })
            }}><IconaApp nome="Undo2" /> Annulla trasferimento</button>}
          {!bloccati && conferma?.materiale.id === m.id && <div className={css.pannello + ' ' + css.largo} role="group" aria-label="Conferma annullamento">
            <p>Rimuovere {numero(m.quantita)} {m.unita} di {m.descrizione} da {i.numero}?</p>
            <p>{m.origine === 'personale' ? 'La quota tornerà nelle spese personali.' : 'La quantità tornerà disponibile sulla riga della fattura.'}
              {i.prezzo !== null && ' Il prezzo concordato resterà invariato.'}</p>
            {conferma.revisione !== i.revisione ? <p role="alert">La scheda è cambiata. Controllala prima di riprovare.</p> : errore && <p role="alert">{errore}</p>}
            <div className={css.azioni}>
              <button type="button" disabled={invio} onClick={() => setConferma(undefined)}>Mantieni materiale</button>
              <button type="button" data-visual-action="destructive" disabled={invio || conferma.revisione !== i.revisione}
                onClick={() => void annulla(m)}>{invio ? 'Annullamento…' : 'Conferma annullamento'}</button>
            </div>
          </div>}
        </li>)}</ul>}
      {!!storici.length && <details><summary>Trasferimenti annullati ({storici.length})</summary>
        <ul className={css.elenco}>{storici.map(m => <li className={css.riga} key={m.id}><DatiMateriale voce={m} /></li>)}</ul>
      </details>}
    </section>
  </section>
}

type SoloElenco = Dati & { onApriScheda: (id: string) => void; apri?: never; iniziale?: never; base?: never }

export function InterventiChiamata(props: Props | SoloElenco) {
  const { interventi, materiali, apri, iniziale, onApriScheda, base } = props
  const [vista, setVista] = useState<Schermata>(() => apri === 'nuovo' ? crea(iniziale) : apri ? { tipo: 'scheda', id: apri } : { tipo: 'lista' })
  const [filtro, setFiltro] = useState<StatoIntervento>()
  const [cerca, setCerca] = useState('')
  const [addetto, setAddetto] = useState('')
  const [dal, setDal] = useState('')
  const [al, setAl] = useState('')
  const [limite, setLimite] = useState(20)
  const [salvato, setSalvato] = useState(false)
  const inizio = useRef<HTMLDivElement>(null)
  useEffect(() => { inizio.current?.focus() }, [vista])
  const lista = () => { setVista({ tipo: 'lista' }); setSalvato(false) }
  const filtra = (s?: StatoIntervento) => { setFiltro(s); setLimite(20) }
  const attivo = vista.tipo === 'scheda' ? interventi.find(i => i.id === vista.id) : undefined
  const dati = useRiepilogo(interventi, materiali)
  function registro() {
    const testo = cerca.trim().toLowerCase()
    const nomi = Array.from(new Set(interventi.map(i => i.addetto).filter(Boolean))).sort((a,b) => a.localeCompare(b,'it'))
    const periodoErrato = !!dal && !!al && dal > al
    const filtrati = dati.filter(({ i }) => (!dal || i.giorno >= dal) && (!al || i.giorno <= al)
      && (!addetto || (addetto === '-' ? !i.addetto : i.addetto === addetto)) && (!testo ||
      [i.numero, i.cliente, i.indirizzo, i.telefono, i.descrizione, i.note, i.fattura, i.addetto, titolare(i) ? '' : i.ruolo, data(i.giorno),
        ...i.documenti.map(d => d.riferimento + ' ' + d.descrizione)].join(' ').toLowerCase().includes(testo)
    ))
    const righe = filtrati.filter(({ i }) => !filtro || i.stato === filtro)
      .sort(({ i: a }, { i: b }) => b.giorno.localeCompare(a.giorno) || b.numero.localeCompare(a.numero, 'it', { numeric: true }))
    const ore = righe.reduce((s, { i }) => s + Math.round(i.ore * 100), 0) / 100
    return <>
      <div className={css.testata}>
        <h2><IconaApp nome="Phone" /> Registro interventi su chiamata</h2>
        <button type="button" disabled={base?.invio || base?.obiettivi?.invio} data-visual-action="primary"
          onClick={() => onApriScheda ? onApriScheda('nuovo') : setVista(crea())}><IconaApp nome="Plus" /> Nuovo intervento</button>
      </div>
      {base && <TariffaBase base={base} />}
      <Indicatori dati={filtrati} filtro={filtro} filtra={filtra} />
      {interventi.length === 0 ? <section className={css.pannello}>
        <h3>Registra un piccolo lavoro senza aprire un cantiere</h3>
        <p>Inserisci cliente, data e descrizione. Puoi indicare il tecnico o l’operaio e importare uno scontrino o una fattura. La fattura può essere collegata anche più tardi dal Registro.</p>
      </section> : <section className={css.pannello}>
        <div className={css.importi}>
          <label>Cerca nell’elenco<input type="search" value={cerca} placeholder="Cliente, lavoro o documento"
            onChange={e => { setCerca(e.target.value); setLimite(20) }} /></label>
          <label>Tecnico o operaio<select value={addetto} onChange={e => { setAddetto(e.target.value); setLimite(20) }}>
            <option value="">Tutti gli addetti</option><option value="-">Senza addetto</option>
            {nomi.map(n => <option value={n} key={n}>{n}</option>)}
          </select></label>
          <label>Dal<input type="date" value={dal} onChange={e => { setDal(e.target.value); setLimite(20) }} /></label>
          <label>Al<input type="date" value={al} onChange={e => { setAl(e.target.value); setLimite(20) }} /></label>
        </div>
        <div className={css.testata}>
          <p role="status">{righe.length} su {interventi.length} · {filtro ? stati[filtro] : 'Tutti gli stati'} · {numero(ore)} {ore === 1 ? 'ora' : 'ore'}</p>
          {(cerca || filtro || addetto || dal || al) && <button type="button" onClick={() => { filtra(); setCerca(''); setAddetto(''); setDal(''); setAl('') }}>Azzera filtri</button>}
        </div>
        <p className={css.nota}>I totali in alto seguono ricerca, addetto e periodo. Tocca uno stato per filtrare l’elenco e le ore.</p>
        {periodoErrato ? <p role="alert">La data iniziale deve precedere o coincidere con quella finale.</p> :
          righe.length === 0 && <p>Nessun intervento corrisponde alla ricerca.</p>}
        <ul className={css.elenco}>{righe.slice(0, limite).map(({ i, v }) =>
          <li className={css.riga} key={i.id}>
            <div><strong>{i.numero}</strong><div className={css.nota}>{data(i.giorno)} · {numero(i.ore)} h</div></div>
            <div><strong>{i.cliente}</strong><p className={css.sintesi}>{i.descrizione}</p>
              {i.addetto && <p className={css.nota}>{nomeAddetto(i)}</p>}
              <span className={css.stato} data-stato={i.stato}>{stati[i.stato]}</span></div>
            <div><strong>{euro(v.ricavo)}</strong><div className={css.nota}>Margine {euro(v.margine)}</div></div>
            <button type="button" aria-label={'Apri ' + i.numero + ' · ' + i.cliente}
              onClick={() => onApriScheda ? onApriScheda(i.id) : setVista({ tipo: 'scheda', id: i.id })}>
              Apri <IconaApp nome="ChevronRight" /></button>
          </li>
        )}</ul>
        {righe.length > limite && <button type="button" onClick={() => setLimite(limite + 20)}>Mostra altri interventi</button>}
      </section>}
    </>
  }
  if (props.onApriScheda) return <div className={css.area}>{registro()}</div>
  const { clienti, addetti, onSalva, onAnnulla, onAgenda, onFatture } = props
  return <div ref={inizio} className={css.area} tabIndex={-1}>
    {vista.tipo === 'lista' ? registro() : vista.tipo === 'modifica'
      ? <ModuloIntervento voce={vista.voce} materiali={vista.materiali} clienti={clienti} addetti={addetti}
          altreSchede={interventi} onFatture={onFatture} base={base}
          onChiudi={() => vista.voce.revisione ? setVista({ tipo: 'scheda', id: vista.voce.id }) : lista()}
          onSalva={async i => {
            await onSalva(i)
            setSalvato(true)
            setVista({ tipo: 'scheda', id: i.id })
          }} />
      : attivo ? <>
          {salvato && <p role="status" className={css.conferma}>Intervento salvato · {attivo.numero}</p>}
          <Scheda i={attivo} materiali={materiali.filter(m => m.intervento_id === attivo.id)}
            onAnnulla={onAnnulla} onAgenda={onAgenda} onFatture={onFatture} indietro={lista}
            modifica={() => {
              setSalvato(false)
              setVista({ tipo: 'modifica', voce: attivo, materiali: materiali.filter(m => m.intervento_id === attivo.id) })
            }} />
        </>
      : <><p role="status">Scheda non disponibile. Ricarica l’elenco per verificarla.</p>
        <button type="button" onClick={lista}>Torna all’elenco</button></>}
  </div>
}
