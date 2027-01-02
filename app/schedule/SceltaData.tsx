'use client'

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useFestivi } from './Festivi'
import css from './SceltaData.module.css'

const mesi = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
  'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre']
const settimana = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']
const dataEstesa = new Intl.DateTimeFormat('it-IT', { dateStyle: 'full', timeZone: 'UTC' })
const dataRoma = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' })
const doppia = (n: number) => String(n).padStart(2, '0')
const data = (iso: string) => new Date(iso + 'T00:00:00Z')
const valida = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(+data(s))
  && data(s).toISOString().slice(0, 10) === s && !s.startsWith('0000')

// Spostandosi dal 31 gennaio a febbraio ci si ferma all'ultimo giorno disponibile.
function sposta(iso: string, mesi: number, giorni = 0) {
  const d = data(iso)
  const numero = d.getUTCDate()
  d.setUTCMonth(d.getUTCMonth() + mesi + 1, 0)
  d.setUTCDate(Math.min(numero, d.getUTCDate()) + giorni)
  if (d.getUTCFullYear() < 1) return '0001-01-01'
  if (d.getUTCFullYear() > 9999) return '9999-12-31'
  return d.toISOString().slice(0, 10)
}

type Props = { campo: HTMLInputElement; scegli: (iso: string) => void; chiudi: () => void }

export default function SceltaData({ campo, scegli, chiudi }: Props) {
  const { festa, luogo } = useFestivi(campo.closest<HTMLElement>('[data-festivi-cantiere]')?.dataset.festiviCantiere,
    undefined, campo.closest<HTMLElement>('[data-festivi-comune]')?.dataset.festiviComune)
  const oggi = dataRoma.format(new Date())
  const conOra = campo.type === 'datetime-local'
  const [ora, impostaOra] = useState(campo.value.slice(11))
  const [scelta, seleziona] = useState(campo.value.slice(0, 10))
  const min = valida(campo.min.slice(0, 10)) ? campo.min.slice(0, 10) : '0001-01-01'
  const max = valida(campo.max.slice(0, 10)) ? campo.max.slice(0, 10) : '9999-12-31'
  const limita = (s: string) => s < min ? min : s > max ? max : s
  const [attivo, vai] = useState(() => limita(valida(scelta) ? scelta : oggi))
  const [annoDigitato, digita] = useState<string>()
  const pulsante = useRef<HTMLButtonElement>(null)
  const daTastiera = useRef(false)
  useLayoutEffect(() => {
    if (daTastiera.current) pulsante.current?.focus()
    daTastiera.current = false
  }, [attivo])

  const anno = Number(attivo.slice(0, 4))
  const mese = Number(attivo.slice(5, 7)) - 1
  const prefisso = attivo.slice(0, 8)
  const inizio = data(prefisso + '01')
  const offset = (inizio.getUTCDay() + 6) % 7
  inizio.setUTCMonth(mese + 1, 0)
  // Il browser applica anche la base di step del campo senza toccare il modulo.
  const prova = campo.cloneNode(false) as HTMLInputElement
  function impostaGiorno(iso: string) {
    if (!conOra) return scegli(iso)
    seleziona(iso)
    vai(iso)
  }
  function ammessa(iso: string) {
    if (conOra && !iso.includes('T')) return iso >= min && iso <= max
    prova.value = iso
    return !!prova.value && prova.validity.valid
  }
  const giorni = Array.from({ length: inizio.getUTCDate() }, (_, i) => {
    const iso = prefisso + doppia(i + 1)
    return { iso, numero: i + 1, nome: festa(iso), valida: ammessa(iso) }
  })

  function spostaFocus(e: KeyboardEvent<HTMLButtonElement>, iso: string) {
    const colonna = (data(iso).getUTCDay() + 6) % 7
    const passi: Record<string, number> = {
      ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -colonna, End: 6 - colonna,
    }
    const pagina = e.key === 'PageDown' ? 1 : e.key === 'PageUp' ? -1 : 0
    if (!pagina && !Object.hasOwn(passi, e.key)) return
    e.preventDefault()
    const prossimo = limita(sposta(iso, pagina * (e.shiftKey ? 12 : 1), passi[e.key]))
    daTastiera.current = prossimo !== attivo
    vai(prossimo)
  }

  function cambiaAnno(n: number) {
    if (Number.isInteger(n) && n > 0 && n <= 9999) vai(limita(sposta(attivo, (n - anno) * 12)))
  }

  return <div className={css.pannello}>
    <div className={css.testata}>
      <button type="button" aria-label="Mese precedente" disabled={prefisso <= min.slice(0, 8)}
        onClick={() => vai(limita(sposta(attivo, -1)))}>‹</button>
      <select aria-label="Mese" value={mese} onChange={e => vai(limita(sposta(attivo, +e.target.value - mese)))}>
        {mesi.map((m, i) => {
          const periodo = prefisso.slice(0, 5) + doppia(i + 1)
          return <option key={m} value={i} disabled={periodo < min.slice(0, 7) || periodo > max.slice(0, 7)}>{m}</option>
        })}
      </select>
      <input type="number" aria-label="Anno" min={+min.slice(0, 4)} max={+max.slice(0, 4)} inputMode="numeric"
        value={annoDigitato ?? anno} onChange={e => {
          if (e.target.value.length === 4) {
            cambiaAnno(+e.target.value)
            digita(undefined)
          } else digita(e.target.value)
        }} onBlur={e => { cambiaAnno(+e.target.value); digita(undefined) }}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); pulsante.current?.focus() } }} />
      <button type="button" aria-label="Mese successivo" disabled={prefisso >= max.slice(0, 8)}
        onClick={() => vai(limita(sposta(attivo, 1)))}>›</button>
    </div>
    <div className={css.griglia} role="group" aria-label={mesi[mese] + ' ' + anno}>
      {settimana.map(d => <span key={d} aria-hidden="true" className={d === 'Dom' ? 'ao-festivo' : undefined}>{d}</span>)}
      {giorni.map(({ iso, numero, nome, valida }) =>
        <button type="button" key={iso} style={numero === 1 ? { gridColumnStart: offset + 1 } : undefined}
          aria-pressed={scelta === iso} aria-current={oggi === iso ? 'date' : undefined}
          aria-label={dataEstesa.format(data(iso)) + (nome && nome !== 'Domenica' ? ', ' + nome : '')}
          title={nome || undefined} aria-disabled={!valida} data-festivo={nome || undefined}
          tabIndex={attivo === iso ? 0 : -1} ref={attivo === iso ? pulsante : undefined}
          onKeyDown={e => spostaFocus(e, iso)} onClick={() => { if (valida) impostaGiorno(iso) }}>
          <span className={nome ? 'ao-festivo' : undefined}>{numero}</span>
        </button>)}
    </div>
    <div className={css.legenda} aria-live="polite">
      <div>{luogo && luogo + ' · '}Festivi in rosso</div>
      {giorni.filter(d => d.nome && d.nome !== 'Domenica').map(d =>
        <div className="ao-festivo" key={d.iso}>{d.numero} {mesi[mese].toLowerCase()} · {d.nome}</div>)}
    </div>
    {conOra && <div className={css.orario}>
      <label>{scelta ? scelta.split('-').reverse().join('/') : 'Scegli il giorno'}
        <input aria-label="Ora" type="time" value={ora} onChange={e => impostaOra(e.target.value)}/>
      </label>
      <button type="button" disabled={!scelta || !ora || !ammessa(scelta+'T'+ora)}
        onClick={() => scegli(scelta+'T'+ora)}>Usa data e ora</button>
    </div>}
    <div className={css.azioni}>
      <button type="button" disabled={!campo.value} onClick={() => scegli('')}>Svuota</button>
      <button type="button" onClick={chiudi}>Annulla</button>
      <button type="button" disabled={!ammessa(oggi)} onClick={() => impostaGiorno(oggi)}>Oggi</button>
    </div>
  </div>
}
