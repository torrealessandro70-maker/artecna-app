'use client'

import { useId, useState } from 'react'
import { euro, seleziona, type Modello } from '../design-system/contratti'
import { pagamentiPersonale, usciteAziendali } from '../design-system/indicatoriDirezionali'
import { dataValida, periodoPreset } from '../engines/contabilita-ditta/riepilogo'
import type { HomeViewProps } from './data'
import { flussiDatati, incassiPeriodo } from './incassiHome'
import styles from './HomeIncassi.module.css'

type Props = Pick<HomeViewProps, 'snapshot' | 'periodo' | 'onPeriodo'> & { model: Modello }
const voci = [
  ['totale', 'Totale incassato'], ['fatturato', 'Con fattura'],
  ['senzaFattura', 'Senza fattura'], ['riconciliare', 'Da riconciliare'],
] as const
type Voce = typeof voci[number][0]

function Intervallo({periodo, onPeriodo}: Pick<Props, 'periodo' | 'onPeriodo'>) {
  const oggi = new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Rome'}).format(new Date())
  const [date, setDate] = useState(periodo)
  const valido = dataValida(date.da) && dataValida(date.a) && date.da <= date.a &&
    Number(date.a.slice(0,4)) - Number(date.da.slice(0,4)) <= 20
  const preset = [
    ['Oggi', {da:oggi, a:oggi}], ['Mese', periodoPreset('mese', oggi)],
    ['Anno', periodoPreset('anno', oggi)],
    ['Storico · 20 anni', {da:String(Number(oggi.slice(0,4))-19)+'-01-01', a:oggi}],
  ] as const
  return <div className={styles.filters} role="group" aria-label="Periodo economia Home">
    {preset.map(([nome, p]) => <button type="button" key={nome}
      aria-pressed={p.da===periodo.da && p.a===periodo.a} onClick={()=>onPeriodo(p)}>{nome}</button>)}
    <details>
      <summary>Personalizza periodo</summary>
      <div className={styles.filters}>
        <label>Dal <input type="date" value={date.da} onChange={e=>setDate({...date,da:e.target.value})}/></label>
        <label>Al <input type="date" value={date.a} onChange={e=>setDate({...date,a:e.target.value})}/></label>
        <button type="button" disabled={!valido} onClick={()=>onPeriodo(date)}>Applica</button>
        {!valido && <span role="alert">Controlla le date. Massimo 20 anni di differenza.</span>}
      </div>
    </details>
  </div>
}

export default function HomeIncassi({snapshot, periodo, onPeriodo, model}: Props) {
  const id = useId()
  const [scelta, scegli] = useState<Voce | null>(null)
  const dati = incassiPeriodo(snapshot.incassi, periodo)
  const righe = scelta && dati ? dati.righe.filter(r=>r[scelta]>0).sort((a,b)=>b.data.localeCompare(a.data)) : []
  const {uscite, differenza} = flussiDatati(dati?.totale ?? null,
    seleziona(model, pagamentiPersonale).centesimi, seleziona(model, usciteAziendali).centesimi)
  const fornitori = model.fornitori
  const debiti = model.fornitoriCompleti && !fornitori.daVerificare && !fornitori.orfani.length
    ? fornitori.residuo : null
  const storici = snapshot.incassi?.storici
  return <section className={styles.panel} aria-label="Incassi clienti">
    <Intervallo key={periodo.da+periodo.a} periodo={periodo} onPeriodo={onPeriodo}/>
    <h3>Incassi clienti</h3>
    <p>Importi lordi per data di incasso. Seleziona un importo per vedere i movimenti.</p>
    {!dati ? <p role="status">Incassi non disponibili per il periodo. Nessun importo stimato.</p> :
      <>
        <div className={styles.cards}>
          {voci.map(([key,nome])=><button type="button" key={key} aria-expanded={scelta===key}
            aria-controls={id} onClick={()=>scegli(scelta===key?null:key)}>
            <span>{nome}</span><strong>{euro(dati[key])}</strong>
          </button>)}
        </div>
        <p>Il totale include le quote da riconciliare. Ogni acconto è contato una sola volta.</p>
        <details><summary>Come leggere gli importi</summary>
          <p>Con fattura indica le quote coperte da fatture valide. Senza fattura indica le somme per cui è stata verificata l’assenza di collegamenti. Le altre quote restano da riconciliare.</p>
          <p>Qui conta la data del pagamento. L’incassato gestionale riportato più sotto segue le fatture del periodo e può includere dichiarazioni senza data.</p>
        </details>
        {!!storici && <p role="status">Movimenti storici esclusi per evitare doppioni: {storici}.</p>}
        <div id={id} hidden={!scelta}>
          {scelta && <>
            <h4>{voci.find(([k])=>k===scelta)?.[1]} · {righe.length} movimenti</h4>
            {righe.map(r=><div key={r.id} className={styles.row}>
              <span>{r.data.split('-').reverse().join('/')} · {r.metodo || 'Metodo da verificare'}</span>
              <span>{r.cliente} · {r.cantiere || 'Cantiere non indicato'}</span>
              <strong>{euro(r[scelta])}</strong>
            </div>)}
            <button type="button" onClick={()=>scegli(null)}>Chiudi dettaglio</button>
          </>}
        </div>
      </>}
    <dl className={styles.cards}>
      <div><dt>Uscite datate</dt><dd>{euro(uscite)}</dd></div>
      <div><dt>Differenza parziale</dt><dd>{euro(differenza)}</dd></div>
      <div><dt>Crediti su fatture clienti</dt><dd>{euro(model.quadratura.residuoGestionale)}</dd></div>
      <div><dt>Debiti su fatture fornitori</dt><dd>{euro(debiti)}</dd></div>
    </dl>
    <p>Uscite e differenza includono solo personale e spese autonome con pagamento datato.
      I pagamenti cumulativi ai fornitori restano separati. Crediti e debiti riguardano le fatture del periodo.</p>
  </section>
}
