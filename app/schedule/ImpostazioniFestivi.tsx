'use client'

import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, X } from 'lucide-react'
import { Festivi } from './Festivi'
import CampiData from './CampiData'
import { daIndirizzo, descrivi, iniziale, italia, leggiCalendari, patroni, patrono, regioni, stessaZona,
  type Calendari, type Ricorrenza, type Sito, type Zona } from './festivita'

type Props = {
  dati: Calendari
  cantieri: readonly Sito[]
  salva: (dati: Calendari) => Promise<boolean>
  chiudi: () => void
  locale: boolean
}

export function ImpostazioniFestivi({ dati, cantieri, salva, chiudi, locale }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const elenco = useId()
  const [bozza, modifica] = useState(dati)
  const [id, scegli] = useState('')
  const [invio, attendi] = useState(false)
  const [errore, avvisa] = useState('')
  const [aggiunta, aggiungi] = useState(false)
  const [nome, nomina] = useState('')
  const [data, impostaData] = useState('')
  const [annuale, ripeti] = useState(true)
  const [regionale, estendi] = useState(false)
  const siti = cantieri.filter(c => c.id).sort((a,b) => a.nome.localeCompare(b.nome, 'it'))
  const indirizzo = daIndirizzo(siti.find(c => c.id === id)?.indirizzo)
  const auto = !!id && !Object.hasOwn(bozza.cantieri, id)
  const zona = !id ? bozza.sede : auto ? indirizzo ?? bozza.sede : bozza.cantieri[id]
  const santo = patrono(zona)
  const comuni = [...new Set([...patroni, ...bozza.extra, ...Object.values(bozza.cantieri), bozza.sede]
    .filter(r => r.regione === zona.regione && r.comune).map(r => r.comune))].sort((a,b) => a.localeCompare(b,'it'))
  const visibili = bozza.extra.filter(r => r.regione === zona.regione && (!r.comune || stessaZona(r, zona)))

  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])

  function aggiorna(z?: Zona) {
    const mappa = { ...bozza.cantieri }
    if (z) mappa[id] = z
    else delete mappa[id]
    modifica(id ? { ...bozza, cantieri: mappa } : { ...bozza, sede: z ?? italia })
  }

  function annullaAggiunta() {
    aggiungi(false); nomina(''); impostaData(''); ripeti(true); estendi(false); avvisa('')
  }

  function inserisci() {
    const r: Ricorrenza = { ...zona, comune: regionale ? '' : zona.comune.trim(),
      nome: nome.trim(), data: annuale ? data.slice(5) : data }
    if (!r.nome || !data || !r.regione || (!regionale && !r.comune)) return
    if (bozza.extra.some(v => stessaZona(r,v) && v.data === r.data && v.nome === r.nome)) {
      avvisa('Questa ricorrenza è già presente.'); return
    }
    modifica({ ...bozza, extra: [...bozza.extra, r] })
    annullaAggiunta()
  }

  async function conferma() {
    if (invio || aggiunta) return
    avvisa(''); attendi(true)
    try {
      const pulita = (z: Zona) => ({ ...z, comune: z.comune.trim() })
      const aggiornata = { ...bozza, sede: pulita(bozza.sede),
        cantieri: Object.fromEntries(Object.entries(bozza.cantieri).map(([k,z]) => [k, pulita(z)])) }
      if (!leggiCalendari(JSON.stringify(aggiornata)) || !await salva(aggiornata)) throw Error()
      chiudi()
    } catch { avvisa('Salvataggio non riuscito. Ricarica le impostazioni e riprova.') }
    finally { attendi(false) }
  }

  return createPortal(<dialog className="ao-zone" aria-label="Festività dei calendari" ref={ref}
    onKeyDown={e => e.stopPropagation()} onCancel={e => { e.preventDefault(); if (!invio) chiudi() }}>
    <fieldset disabled={invio}>
      <header><CalendarDays size={21}/><h2>Festività dei calendari</h2>
        <button type="button" aria-label="Chiudi senza salvare" onClick={chiudi}><X size={18}/></button>
      </header>
      <p>Le domeniche e le festività nazionali sono sempre in rosso. Puoi scegliere il Comune per ciascun cantiere.</p>
      {!!siti.length && <label>Calendario
        <select value={id} disabled={aggiunta} onChange={e => scegli(e.target.value)}>
          <option value="">Sede · calendario generale</option>
          {siti.map(c => <option key={c.id} value={c.id}>{c.nome} {c.id && bozza.cantieri[c.id] ? '· ' + descrivi(bozza.cantieri[c.id]) : ''}</option>)}
        </select>
      </label>}
      {id && <label className="ao-spunta"><input type="checkbox" checked={auto} disabled={aggiunta}
        onChange={e => aggiorna(e.target.checked ? undefined : zona)}/>
        {indirizzo ? 'Usa il Comune riconosciuto nell’indirizzo' : 'Usa il calendario della sede'}
      </label>}
      <div className="ao-coppia">
        <label>Regione<select value={zona.regione} disabled={auto || aggiunta}
          onChange={e => aggiorna({ regione: e.target.value, comune: '' })}>
          <option value="">Solo nazionali</option>
          {regioni.map(r => <option key={r}>{r}</option>)}
        </select></label>
        <label>Comune<input list={elenco} placeholder="Digita o scegli" maxLength={80}
          disabled={!zona.regione || auto || aggiunta} value={zona.comune}
          onChange={e => aggiorna({ ...zona, comune: e.target.value })} /></label>
        <datalist id={elenco}>{comuni.map(c => <option key={c} value={c}/>)}</datalist>
      </div>
      {santo ? <p className="ao-festivo">{santo.data.split('-').reverse().join('/')} · {santo.nome} · {santo.comune}</p> :
        zona.comune.trim() && !visibili.some(r => r.comune) ? <p>Patrono non in elenco. Puoi aggiungere la data del tuo Comune.</p> : null}
      {visibili.map(r => <div key={bozza.extra.indexOf(r)} className="ao-ricorrenza">
        <span>{r.data.split('-').reverse().join('/')} · {r.nome} · {r.comune || r.regione}</span>
        <button type="button" aria-label={'Rimuovi ' + r.nome}
          onClick={() => modifica({ ...bozza, extra: bozza.extra.filter(v => v !== r) })}>Rimuovi</button>
      </div>)}
      {zona.regione && !aggiunta && <button type="button" onClick={() => { estendi(!zona.comune.trim()); aggiungi(true) }}>+ Aggiungi festività locale</button>}
      {aggiunta && <div className="ao-aggiunta">
        <label>Valida per<select value={regionale ? 'regione' : 'comune'} onChange={e => estendi(e.target.value === 'regione')}>
          {zona.comune.trim() && <option value="comune">Comune di {zona.comune}</option>}
          <option value="regione">Tutta la regione · {zona.regione}</option>
        </select></label>
        <div className="ao-coppia">
          <label>Nome festività<input value={nome} maxLength={70} onChange={e => nomina(e.target.value)}/></label>
          <label>Data<input type="date" data-festivi-cantiere={id} value={data} onChange={e => impostaData(e.target.value)}/></label>
        </div>
        <label className="ao-spunta"><input type="checkbox" checked={annuale} onChange={e => ripeti(e.target.checked)}/>Ripeti ogni anno</label>
        <div className="ao-azioni-zone"><button type="button" onClick={annullaAggiunta}>Annulla</button>
          <button type="button" disabled={!data || !nome.trim()} onClick={inserisci}>Aggiungi</button></div>
      </div>}
      <p>{locale ? 'Le preferenze restano su questo dispositivo.' : 'Le preferenze saranno disponibili alla riapertura dell’app sugli altri dispositivi.'} Nessuna scadenza verrà spostata.</p>
      {errore && <p role="alert">{errore}</p>}
      <div className="ao-azioni-zone"><button type="button" onClick={chiudi}>Chiudi senza salvare</button>
        <button type="button" disabled={aggiunta} onClick={() => void conferma()}>{invio ? 'Salvataggio…' : 'Salva festività'}</button>
      </div>
    </fieldset>
  </dialog>, document.body)
}

const Apri = createContext<() => void>(() => {})
export function PulsanteFestiviLocale({className}:{className?:string}) {
  const apri = useContext(Apri)
  return <button className={className || 'ao-pulsante-festivi'} type="button" aria-haspopup="dialog" onClick={apri}>Festività dei calendari</button>
}

// L'archivio offline e il portale operai non usano le impostazioni private dell'account aziendale.
export function CalendariDispositivo({ ambito, sede, cantieri, children }: {
  ambito: string; sede: Zona; cantieri: readonly Sito[]; children: ReactNode
}) {
  const chiave = 'artecna.festivi.v1.' + ambito
  const [aperto, apri] = useState(false)
  const [dati, imposta] = useState(() => {
    try { return leggiCalendari(localStorage.getItem(chiave) || '') }
    catch { return null }
  })
  const correnti = dati ?? iniziale(sede)
  return <Festivi dati={correnti} cantieri={cantieri}>
    <CampiData />
    <Apri.Provider value={() => apri(true)}>{children}</Apri.Provider>
    {aperto && <ImpostazioniFestivi locale dati={correnti} cantieri={cantieri} chiudi={() => apri(false)}
      salva={async v => { localStorage.setItem(chiave, JSON.stringify(v)); imposta(v); return true }} />}
  </Festivi>
}
