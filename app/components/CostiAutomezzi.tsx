'use client'

import { Fragment, useId, useMemo, useState } from 'react'
import { ArrowUpRight, ChevronDown, RefreshCw, Truck } from 'lucide-react'
import DateLabel from '../design/final/DateLabel'
import TitoloSezione from '../design-system/TitoloSezione'
import { euro } from '../design-system/contratti'
import { useAggiornamento } from '../design-system/AggiornamentoEconomia'
import { dataValida, type Periodo } from '../engines/contabilita-ditta/riepilogo'
import type { ClientNoteCredito } from '../engines/fatture/note-credito'
import { calcolaCostiAutomezzi, VOCI_MEZZI, type CostoMezzo, type RiepilogoAutomezzi } from '../engines/fatture/costiAutomezzi'
import { useSpeseFattura } from '../hooks/useSpeseFattura'
import { useCostiFornitori } from './CostiFornitoriRettificati'
import styles from './CostiAutomezzi.module.css'

type Props = {
  client: ClientNoteCredito
  periodo: Periodo
  fatture: readonly unknown[]
  apriFattura?: (id: string) => void
  apriRegistro?: () => void
}

const principali = [
  ['carburante', 'Carburante'], ['olio', 'Olio'], ['manutenzione_mezzi', 'Manutenzione'],
] as const
const altre = VOCI_MEZZI.filter(voce => !principali.some(([id]) => id === voce.id))

function Importi({ dati }: { dati: Pick<CostoMezzo, 'totale' | 'perTipo'> }) {
  const sommaAltre = altre.reduce((n, v) => n + dati.perTipo[v.id], 0)
  return <>
    {principali.map(([id, nome]) => <td data-voce={nome} key={id}>{euro(dati.perTipo[id])}</td>)}
    <td data-voce="Altre spese">{euro(sommaAltre)}</td>
    <td data-voce="Totale"><strong>{euro(dati.totale)}</strong></td>
  </>
}

function RigaMezzo({ dati, apriFattura }: { dati: CostoMezzo; apriFattura: Props['apriFattura'] }) {
  const [aperto, setAperto] = useState(false)
  const id = useId()
  const voci = VOCI_MEZZI.filter(v => dati.dettagli.some(d => v.id === d.tipo))
  return <tbody>
    <tr>
      <th scope="row">
        <button type="button" className={styles.mezzo} aria-expanded={aperto}
          aria-controls={aperto ? id : undefined} onClick={() => setAperto(!aperto)}>
          <ChevronDown size={16} aria-hidden="true"/>{dati.mezzo}
        </button>
      </th>
      <Importi dati={dati} />
    </tr>
    {aperto && <tr><td className={styles.aperto} colSpan={6}>
      <section id={id} aria-label={'Dettaglio spese · ' + dati.mezzo}>
        <dl className={styles.voci}>
          {voci.map(v => <div key={v.id}><dt>{v.nome}</dt><dd>{euro(dati.perTipo[v.id])}</dd></div>)}
        </dl>
        <ul className={styles.documenti}>
          {dati.dettagli.map(d => {
            const documento = d.rettifica ? 'Nota di credito' : 'Fattura'
            return <li key={d.id}>
              <DateLabel value={d.data}/>
              <div><b>{voci.find(v => v.id === d.tipo)?.nome}</b>
                {d.descrizione && <small>{d.descrizione}</small>}
              </div>
              <div>{d.fornitore || 'Fornitore da verificare'}
                <small>{documento} {d.numero}</small>
              </div>
              <strong>{euro(d.importo)}</strong>
              {apriFattura && <button type="button" onClick={() => apriFattura(d.documentoId)}>
                {d.rettifica ? 'Apri nota' : 'Apri fattura'}<ArrowUpRight size={15} aria-hidden="true"/>
              </button>}
            </li>
          })}
        </ul>
      </section>
    </td></tr>}
  </tbody>
}

function Tabella({ dati, apriFattura }: { dati: RiepilogoAutomezzi; apriFattura: Props['apriFattura'] }) {
  const extra = altre.filter(v => dati.mezzi.some(m => m.dettagli.some(d => d.tipo === v.id)))
  return <>
    <div className={styles.totale}>
      <span>Totale automezzi</span><strong>{euro(dati.totale)}</strong>
    </div>
    <p>Seleziona un mezzo per vedere le singole voci e aprire i documenti.</p>
    <div className={styles.scorrimento}>
      <table className={styles.tabella} aria-label="Costi per automezzo e tipo di spesa">
        <thead><tr>
          {['Mezzo', ...principali.map(([, nome]) => nome), 'Altre spese', 'Totale'].map(t => <th key={t} scope="col">{t}</th>)}
        </tr></thead>
        {dati.mezzi.map(m => <RigaMezzo key={m.chiave} dati={m} apriFattura={apriFattura} />)}
        <tfoot><tr><th scope="row">Tutti i mezzi</th><Importi dati={dati} /></tr></tfoot>
      </table>
    </div>
    {!!extra.length && <p><b>Altre spese</b>{extra.map(v => <Fragment key={v.id}> · {v.nome} {euro(dati.perTipo[v.id])}</Fragment>)}</p>}
    {dati.mezzi.some(m => !m.chiave) && <p>Il totale comprende anche le spese senza targa o nome, raccolte in “Mezzo da identificare”.</p>}
  </>
}

function NessunaSpesa({ apriRegistro }: Pick<Props, 'apriRegistro'>) {
  return <div role="status">
    <strong>Nessuna spesa assegnata agli automezzi nel periodo.</strong>
    <p>In Fatture fornitori apri la fattura e scegli in “Categoria impresa” una voce del gruppo “Mezzi”.
      Inserisci la targa o il nome per distinguere il mezzo, poi salva la classificazione.</p>
    {apriRegistro && <button type="button" onClick={apriRegistro}>Apri Fatture fornitori <ArrowUpRight size={16} aria-hidden="true"/></button>}
  </div>
}

type Classificazioni = ReturnType<typeof useSpeseFattura>['perRiga']

function Riepilogo({ client, periodo, fatture, apriFattura, apriRegistro, perRiga }: Props & { perRiga: Classificazioni }) {
  const { dati, errore } = useCostiFornitori(client, undefined, periodo.da, periodo.a)
  const calcolo = useMemo(() => {
    if (!dati) return null
    try { return calcolaCostiAutomezzi(dati, perRiga, fatture) }
    catch { return null }
  }, [dati, perRiga, fatture])
  if (errore || (dati && !calcolo)) return <p role="alert">{errore.includes('TD04')
    ? 'Ci sono note di credito da riconciliare. Controlla le assegnazioni in Fatture fornitori.'
    : 'Impossibile verificare tutti i costi e le rettifiche. Riprova con “Aggiorna costi”.'}</p>
  if (!calcolo) return <p role="status">Calcolo dei costi per mezzo…</p>
  return calcolo.mezzi.length ? <Tabella dati={calcolo} apriFattura={apriFattura} /> : <NessunaSpesa apriRegistro={apriRegistro} />
}

function ClassificazioniMezzi(props: Props) {
  // Una nota nel periodo può rettificare una fattura di un anno precedente.
  // Carichiamo tutte le classificazioni solo a sezione aperta.
  const fonte = useMemo(() => [props.client], [props.client])
  const { perRiga, errore, caricamento } = useSpeseFattura(fonte, 'costi')
  if (caricamento) return <p role="status">Lettura delle spese dei mezzi…</p>
  if (errore) return <p role="alert">Lettura delle categorie incompleta. Premi “Aggiorna costi” per riprovare.</p>
  if (![...perRiga.values()].some(r => r.voce.gruppo === 'Mezzi')) return <NessunaSpesa apriRegistro={props.apriRegistro} />
  return <Riepilogo {...props} perRiga={perRiga} />
}

export default function CostiAutomezzi(props: Props) {
  const [aperto, setAperto] = useState(false)
  const [richiesta, setRichiesta] = useState(0)
  const { da, a } = props.periodo
  const valido = dataValida(da) && dataValida(a) && da <= a
  const comando = useAggiornamento()
  return <details className="ds-panel" onToggle={e => setAperto(e.currentTarget.open)}>
    <summary><TitoloSezione icona={Truck} titolo="Costi automezzi" sottotitolo="Carburante, olio, manutenzione e altre spese per mezzo"/></summary>
    {aperto && (valido ? <div className={styles.corpo}>
      <div className={styles.intestazione}>
        <span>Dal <DateLabel value={da}/> al <DateLabel value={a}/></span>
        <button type="button" onClick={() => setRichiesta(r => r + 1)}><RefreshCw size={15} aria-hidden="true"/>Aggiorna costi</button>
      </div>
      <ClassificazioniMezzi key={[richiesta, comando?.revisione, da, a].join(':')} {...props} />
      <p className={styles.nota}>I costi seguono la data della fattura e includono le rettifiche alla data della nota di credito.
        I pagamenti restano nel saldo di cassa.</p>
    </div> : <p role="alert">Scegli un intervallo di date valido in Economia generale.</p>)}
  </details>
}
