'use client'

import { useId, useState } from 'react'
import { ChevronDown, HandCoins } from 'lucide-react'
import { euro, seleziona, type Modello } from '../design-system/contratti'
import { pagamentiPersonale, usciteAziendali } from '../design-system/indicatoriDirezionali'
import { dataValida, periodoPreset } from '../engines/contabilita-ditta/riepilogo'
import type { HomeViewProps } from './data'
import { flussiDatati, incassiPeriodo } from './incassiHome'
import { finanziario, contanti } from './prospettoIncassi'
import RegistroExcel from './RegistroExcel'
import styles from './HomeIncassi.module.css'

type Props = Pick<HomeViewProps, 'snapshot' | 'periodo' | 'onPeriodo'> & { model: Modello; contesto?: HomeViewProps }
const voci = [
  ['totale', 'Incassi con data verificata'], ['collegato', 'Con fattura collegata'],
  ['senzaFattura', 'Senza fattura'], ['residuo', 'Da riconciliare'],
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
    {preset.map(([nome, p]) => <button data-guida="ho-periodo" type="button" key={nome}
      aria-pressed={p.da===periodo.da && p.a===periodo.a} onClick={()=>onPeriodo(p)}>{nome}</button>)}
    <details>
      <summary data-guida="ho-personalizza-periodo">Personalizza periodo</summary>
      <div className={styles.filters}>
        <label>Dal <input data-guida="ho-dal" type="date" value={date.da} onChange={e=>setDate({...date,da:e.target.value})}/></label>
        <label>Al <input data-guida="ho-al" type="date" value={date.a} onChange={e=>setDate({...date,a:e.target.value})}/></label>
        <button data-guida="ho-applica" type="button" disabled={!valido} onClick={()=>onPeriodo(date)}>Applica</button>
        {!valido && <span role="alert">Controlla le date. Massimo 20 anni di differenza.</span>}
      </div>
    </details>
  </div>
}

export default function HomeIncassi({snapshot, periodo, onPeriodo, model, contesto}: Props) {
  const id = useId()
  const [scelta, scegli] = useState<Voce | null>(null)
  const dati = finanziario(incassiPeriodo(snapshot.incassi, periodo))
  const contante = contanti(snapshot.fonti.acconti_cantiere, periodo, dati)
  const cantieri = [...(contesto?.classificaCantieri ?? []), ...(contesto?.cantieriConclusi ?? []),
    ...(contesto?.gruppi ?? []).flatMap(g => g.cantieri)]
  const righe = scelta && dati ? dati.righe.filter(r=>r[scelta]>0).sort((a,b)=>b.data.localeCompare(a.data)) : []
  const {uscite, differenza} = flussiDatati(dati?.totale ?? null,
    seleziona(model, pagamentiPersonale).centesimi, seleziona(model, usciteAziendali).centesimi)
  const fornitori = model.fornitori
  const debiti = model.fornitoriCompleti && !fornitori.daVerificare && !fornitori.orfani.length
    ? fornitori.residuo : null
  const storici = snapshot.incassi?.storici
  return <section className={styles.panel} aria-label="Incassi clienti">
    <Intervallo key={periodo.da+periodo.a} periodo={periodo} onPeriodo={onPeriodo}/>
    {contesto?.client && snapshot.incassi?.autore && dati && <RegistroExcel
      key={snapshot.incassi.autore} client={contesto.client} autore={snapshot.incassi.autore}
      snapshot={snapshot} periodo={periodo} quadratura={model.quadratura} cantieri={cantieri}/>}
    <details className={styles.incassiDatati}>
      <summary data-guida="ho-datati">
        <h3>
          <HandCoins aria-hidden="true" size={20} />
          <span>Incassi clienti · pagamenti datati</span>
          <ChevronDown aria-hidden="true" size={18} />
        </h3>
      </summary>
      <div className={styles.dettaglioDatati}>
        <p>Importi lordi per data di incasso. Seleziona un importo per vedere i movimenti.</p>
        {!dati ? <p role="status">Incassi non disponibili per il periodo. Nessun importo stimato.</p> :
          <>
            <div className={styles.cards}>
              {voci.map(([key,nome])=><button type="button" key={key} aria-expanded={scelta===key} data-guida={{
   totale: 'ho-totale',
   collegato: 'ho-collegato',
   senzaFattura: 'ho-senza',
   residuo: 'ho-riconciliare'
 }[key]}
                aria-controls={id} onClick={()=>scegli(scelta===key?null:key)}>
                <span>{nome}</span><strong>{euro(dati[key])}</strong>
              </button>)}
            </div>
            <p>Pagamenti già compresi nella gestione delle fatture se collegati. Non sommare i due prospetti.</p>
            {dati.verifica > 0 && <p>Di cui {euro(dati.verifica)} con collegamento finanziario e verifica fiscale da completare.</p>}
            {contante?.map(a => <div className={styles.row} key={a.id}>
              <span>{cantieri.find(c=>c.id===a.cantiere)?.nome || 'Cantiere'} · {a.descrizione} · {a.data.split('-').reverse().join('/')}</span>
              <strong>{euro(a.importo)} in contanti</strong>
              <p>Acconto senza pagamento lordo collegato nel periodo. Escluso dai pagamenti datati. Verifica in SAL e acconti → Gestisci acconti → Incassi lordi verificati.</p>
              {contesto?.apriCantiere && <button data-guida="ho-apri-cantiere" type="button" onClick={()=>contesto.apriCantiere?.(a.cantiere)}>Apri cantiere</button>}
            </div>)}
            <details><summary data-guida="ho-lettura">Come leggere gli importi</summary>
              <p>Con fattura indica le quote attive collegate, indipendentemente dallo stato fiscale. Senza fattura indica le somme per cui è stata verificata l’assenza di collegamenti. Le altre quote restano da riconciliare.</p>
              <p>Qui conta la data del pagamento. L’incassato gestionale riportato più sotto segue le fatture del periodo e può includere dichiarazioni senza data.</p>
            </details>
            {!!storici && <p role="status">Movimenti storici esclusi per evitare doppioni: {storici}.</p>}
            <div id={id} hidden={!scelta}>
              {scelta && <>
                <h4>{voci.find(([k])=>k===scelta)?.[1]} · {righe.length} movimenti</h4>
                {righe.map(r=><div key={r.id} className={styles.row}>
                  <span>{r.data.split('-').reverse().join('/')} · {r.metodo || 'Metodo da verificare'}</span>
                  <span>{r.cliente}{r.numeri && ' · Fatture '+r.numeri} · {r.cantiere || 'Cantiere non indicato'}</span>
                  <strong>{euro(r[scelta])}</strong>
                </div>)}
                <button data-guida="ho-chiudi" type="button" onClick={()=>scegli(null)}>Chiudi dettaglio</button>
              </>}
            </div>
          </>}
        <dl className={styles.cards}>
          <div data-guida="ho-uscite"><dt>Uscite datate</dt><dd>{euro(uscite)}</dd></div>
          <div data-guida="ho-differenza"><dt>Differenza parziale</dt><dd>{euro(differenza)}</dd></div>
          <div data-guida="ho-crediti"><dt>Crediti su fatture clienti</dt><dd>{euro(model.quadratura.residuoGestionale)}</dd></div>
          <div data-guida="ho-debiti"><dt>Debiti su fatture fornitori</dt><dd>{euro(debiti)}</dd></div>
        </dl>
        <p>Uscite e differenza includono solo personale e spese autonome con pagamento datato.
          I pagamenti cumulativi ai fornitori restano separati. Crediti e debiti riguardano le fatture del periodo.</p>
      </div>
    </details>
  </section>
}
