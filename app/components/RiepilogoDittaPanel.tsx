'use client'
import DateLabel from '../design/final/DateLabel'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import CollegaIncassoPanel, { CollegaIncassoAzione } from './CollegaIncassoPanel'
import { cantiereDocumento, type ClientAttribuzioni } from '../engines/contabilita-ditta/attribuzioni'
import { useAggiornamento } from '../design-system/AggiornamentoEconomia'
import { leggiDitta, letturaEntro, dittaNonDisponibile } from '../design-system/lettureEconomia'
import type { ClientLettura } from '../engines/contabilita-ditta/lettura'
import { costruisciRiepilogo, fontiInCaricamento, periodoPreset, type Fonti, type Periodo } from '../engines/contabilita-ditta/riepilogo'
import { EVENTO_FATTURE_AGGIORNATE } from '../engines/contabilita-ditta/modificaFattura'
import styles from './RiepilogoDittaPanel.module.css'
import ProspettoIvaPanel from './ProspettoIvaPanel'
import PagamentiFornitoriSemplici from './PagamentiFornitoriSemplici'
import ContabilitaGeneralePanel from './ContabilitaGeneralePanel'
import RiepilogoExcelPanel from './RiepilogoExcelPanel'
import ContiDaVerificarePanel from './ContiDaVerificarePanel'
import AccontoCompilazioneVista from './AccontoCompilazioneVista'
import type { LetturaContiIncassi } from '../engines/contabilita-ditta/contiDaVerificare'
import type { ClientIncassi } from '../engines/contabilita-ditta/incassiFatturazione'
import QuadraturaContabilePanel from './QuadraturaContabilePanel'
import type { ClientRiconciliazione } from '../engines/contabilita-ditta/riconciliazioneUnificata'

const euro = (c: number) => (c / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
function oggiLocale() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const colori = { Disponibile: '#166534', Limitato: '#92400e', 'Non calcolabile': '#9f1239' }

import VistaOperativa from './VistaOperativa'

export type DestinazioneEconomia = 'fatture-emesse' | 'fatture-fornitori' | 'pagamenti-operai'
type NavigazioneEconomia = { aggiornaDitta?: () => void; letturaClient?: ClientLettura; onPeriodo?: (p: Periodo) => void; riconciliazioneClient?: ClientRiconciliazione; importazioneMassiva?: ReactNode; contiIncassi?: LetturaContiIncassi | null; correzioneAperta?: boolean; onVerificaAcconto?: (id: string, autore: string) => void; onApri?: (destinazione: DestinazioneEconomia) => void; onApriScadenziario?: () => void; rigaCostiGenerali?: ReactNode }
const destinazioni: Record<string, { destinazione: DestinazioneEconomia; etichetta: string }> = {
  emesse: { destinazione: 'fatture-emesse', etichetta: 'Apri fatture emesse' },
  ricevute: { destinazione: 'fatture-fornitori', etichetta: 'Apri fatture ricevute' },
  cumulativo: { destinazione: 'fatture-emesse', etichetta: 'Apri fatture emesse' },
  operai: { destinazione: 'pagamenti-operai', etichetta: 'Apri pagamenti operai' },
}
const ambito = (i: { ambito: string }) => i.ambito === 'progressivo' ? 'Progressivo complessivo dichiarato oggi — non filtrato per periodo' : i.ambito === 'riferimento' ? 'Alla data di riferimento — storico richiesto' : 'Documenti / movimenti nel periodo'

/** Vista pura rispetto al DB: periodo e dettagli cambiano soltanto stato React. */
export function RiepilogoDittaVista({ fonti, fotografia, onCollega, onApri, onApriScadenziario, rigaCostiGenerali, contiIncassi, correzioneAperta, onVerificaAcconto, riconciliazioneClient, importazioneMassiva, onPeriodo, letturaClient, aggiornaDitta }: { fonti: Fonti; fotografia: string; onCollega?: (id: string) => void } & NavigazioneEconomia) {
  const [tipo, setTipo] = useState<'mese' | 'trimestre' | 'anno' | 'personalizzato'>('anno')
  const [riferimento, setRiferimento] = useState(oggiLocale)
  const [manuale, setManuale] = useState<Periodo>(() => periodoPreset('trimestre', oggiLocale()))
  const periodo = useMemo(() => tipo === 'personalizzato' ? manuale : periodoPreset(tipo, riferimento), [tipo, manuale, riferimento])
  useEffect(() => { onPeriodo?.(periodo) }, [onPeriodo, periodo])
  const indicatori = useMemo(() => costruisciRiepilogo(fonti, periodo), [fonti, periodo])
  const [dettaglioId, setDettaglioId] = useState<string | null>(null)
  const ritornoFocusRef = useRef<HTMLButtonElement | null>(null)
  const i = indicatori.find(indicatore => indicatore.id === dettaglioId)
  return <section aria-label="Riepilogo ditta" className="ds-economia-shell">
    <ContabilitaGeneralePanel dashboard fonti={fonti} periodo={periodo} onPeriodo={p => { setManuale(p); setTipo('personalizzato') }} client={letturaClient} incassi={contiIncassi} />
    <details><summary>Periodo avanzato e fotografia delle fonti</summary>
    {aggiornaDitta && <button type="button" onClick={aggiornaDitta}>Aggiorna letture ditta</button>}
    <fieldset className={styles.periodo}>
      <legend>Periodo di consultazione</legend>
      <label>Periodo <select value={tipo} onChange={e => setTipo(e.target.value as typeof tipo)}><option value="mese">Mese</option><option value="trimestre">Trimestre</option><option value="anno">Anno</option><option value="personalizzato">Intervallo personalizzato</option></select></label>
      {tipo !== 'personalizzato' ? <label>Data nel periodo <input type="date" value={riferimento} onChange={e => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) setRiferimento(e.target.value) }} /></label> : <>
        <label>Dal <input type="date" value={manuale.da} onChange={e => setManuale(p => ({ ...p, da: e.target.value }))} /></label>
        <label>Al <input type="date" value={manuale.a} onChange={e => setManuale(p => ({ ...p, a: e.target.value }))} /></label>
      </>}
    </fieldset>
    <p className={styles.fotografia} aria-live="polite">Documenti e movimenti: <DateLabel value={periodo.da}/> → <DateLabel value={periodo.a}/>. Residui richiesti al <DateLabel value={periodo.a}/>. Fotografia delle letture: {fotografia || 'in caricamento'}.</p>
    </details>
    <details><summary>Quadratura clienti e riconciliazioni</summary><QuadraturaContabilePanel fonti={fonti} periodo={periodo} incassi={contiIncassi ?? null} client={riconciliazioneClient} /></details>
    <details><summary>Fornitori e pagamenti gestionali</summary><PagamentiFornitoriSemplici fonti={fonti} periodo={periodo} client={riconciliazioneClient} /></details>
    {importazioneMassiva && <details><summary>Importazione e riconciliazione massiva Bluenext</summary>{importazioneMassiva}</details>}
    <details><summary>Confronto separato con export Excel</summary><RiepilogoExcelPanel /></details>
    <details><summary>IVA documentale e scadenziario</summary><ProspettoIvaPanel fonti={fonti} periodo={periodo} onApriScadenziario={onApriScadenziario} onApri={onApri} /></details>
    <details><summary>Controlli da completare e gestione analitica</summary><ContiDaVerificarePanel fonti={fonti} periodo={periodo} incassi={contiIncassi ?? null} correzioneAperta={correzioneAperta} onVerificaAcconto={onVerificaAcconto} /></details>
    <details><summary>Dettagli avanzati: indicatori originari, acconti e pagamenti</summary><div className={styles.scorrimentoFonti} role="region" aria-label="Tabella riepilogo ditta" tabIndex={0}>
      <table className={styles.riepilogo}>
        <caption>Indicatori esistenti — valori e ambiti separati</caption>
        <thead><tr><th scope="col">Area</th><th scope="col">Valore periodo / ambito</th><th scope="col">Stato</th><th scope="col">Azione</th></tr></thead>
        <tbody>{indicatori.map(indicatore => <tr key={indicatore.id} aria-label={indicatore.nome}>
          <th scope="row">{indicatore.nome}</th>
          <td><strong>{indicatore.centesimi === null ? 'Non determinabile' : euro(indicatore.centesimi)}</strong><small>{ambito(indicatore)}</small></td>
          <td style={{ color: colori[indicatore.stato] }}>{indicatore.stato}</td>
          <td><div className={styles.azioniRiga}>
            <button type="button" onClick={event => { ritornoFocusRef.current = event.currentTarget; setDettaglioId(indicatore.id) }}>Mostra dettaglio</button>
            {onApri && destinazioni[indicatore.id] && <button type="button" onClick={() => onApri(destinazioni[indicatore.id].destinazione)}>{destinazioni[indicatore.id].etichetta}</button>}
          </div></td>
        </tr>)}{rigaCostiGenerali}</tbody>
      </table>
    </div></details>

    <details className={styles.qualita}><summary>Fonti, limiti e qualità dei dati</summary>
      <p>Contabilità ordinaria · IVA trimestrale. Il trimestre è un filtro di consultazione, non una liquidazione IVA.</p>
      <p>Disponibile significa calcolabile sulle fonti caricate, non che tutte le fatture esterne siano state importate. Nessun utile definitivo, reddito imponibile, IVA da versare o saldo banca.</p>
      <p>Acconti, incassi non fatturati e cumulativi sulle fatture restano separati: possono rappresentare lo stesso denaro. Nessun consolidamento arbitrario.</p>
      <p>Materiali, assegnazioni, SAL e costi delle presenze non vengono sommati ai documenti o ai pagamenti di questo riepilogo.</p>
      <p>Spese, magazzino e attrezzature: consultazione separata, non utile contabile o fiscale e non sommate ai documenti del riepilogo.</p>
      {indicatori.map(indicatore => <div key={indicatore.id}><strong>{indicatore.nome}</strong><p>{indicatore.significato}</p><p>{indicatore.limite}</p>
        {!!indicatore.avvisi.length && <ul aria-label={'Segnalazioni ' + indicatore.nome}>{indicatore.avvisi.map((a, n) => <li key={n}>{a}</li>)}</ul>}
      </div>)}
    </details>
    {i && <VistaOperativa icona="ChartNoAxesCombined" titolo={i.nome} etichettaRitorno="← Torna a Economia generale" onChiudi={() => setDettaglioId(null)} ritornoFocusRef={ritornoFocusRef}>
      <article className={styles.indicatore} aria-label={i.nome}>
        <strong style={{ color: colori[i.stato] }}>{i.stato}</strong>
        <p className={styles.valore}>{i.centesimi === null ? 'Non determinabile' : euro(i.centesimi)}</p>
        <p>{ambito(i)}</p>
        <details><summary>Significato e limiti</summary><p>{i.significato}</p><p>{i.limite}</p>
          {!!i.avvisi.length && <ul aria-label={'Segnalazioni ' + i.nome}>{i.avvisi.map((a, n) => <li key={n}>{a}</li>)}</ul>}
        </details>
        <details><summary>Contratto indicatore</summary>
          <dl><dt>Fonte autorevole</dt><dd>{i.fonte || 'Collegamenti verificati non disponibili'}</dd><dt>Campo importo</dt><dd>{i.importo}</dd><dt>Campo data</dt><dd><DateLabel value={i.data}/></dd><dt>Formula</dt><dd>{i.formula}</dd><dt>Esclusioni</dt><dd>{i.esclusioni}</dd></dl>
        </details>
        <details className={styles.fonti}><summary>Dettaglio delle fonti ({i.dettagli.length})</summary>
          {!i.dettagli.length ? <p>Nessuna riga disponibile per questo prospetto. Un errore o un caricamento non equivale a un archivio vuoto.</p> : <div className={styles.scorrimentoFonti} role="region" aria-label={`Fonti — ${i.nome}`} tabIndex={0}><table className={styles.tabellaFonti} style={{ borderCollapse: 'collapse', width: '100%' }}>
            <caption>Righe incluse ed escluse — {i.nome}</caption>
            <thead><tr>{['Fonte / ID', 'Documento o movimento', 'Data dichiarata', 'Importo originale', 'Contributo al totale', 'Qualità / scadenza / IVA'].map(t => <th key={t} scope="col" style={{ textAlign: 'left', padding: 6 }}>{t}</th>)}</tr></thead>
            <tbody>{i.dettagli.map((d, n) => <tr key={`${d.id}:${n}`}><td style={{ padding: 6 }}>{d.fonte}<br /><span className={styles.identificativo}>{d.id}</span>{d.fonte === 'fatture_emesse' && onCollega && <div className={styles.azione}><CollegaIncassoAzione cantiereId={cantiereDocumento(fonti.fatture_emesse.righe, d.id)} onClick={() => onCollega(d.id)} /></div>}</td><td>{d.documento}{d.url && <p><a href={d.url} target="_blank" rel="noopener noreferrer">Apri documento originale</a></p>}</td><td>{d.data || 'Data mancante'}</td><td>{d.originale || 'Mancante'}</td><td>{d.incluso && i.centesimi !== null && d.centesimi !== null ? euro(d.centesimi) : 'Escluso / non sommato'}</td><td>{d.motivo || 'Incluso secondo il contratto indicatore'}<br /><DateLabel value={d.scadenza}/><br />{d.iva}</td></tr>)}</tbody>
          </table></div>}
        </details>
      </article>
    </VistaOperativa>}
  </section>
}

export default function RiepilogoDittaPanel({ client, onApri, onApriScadenziario, rigaCostiGenerali, contiIncassi, importazioneMassiva, onPeriodo }: { client: ClientLettura & ClientAttribuzioni & Pick<ClientIncassi, 'auth'> } & NavigazioneEconomia) {
  const [verificaAcconto, setVerificaAcconto] = useState<{ id: string; autore: string } | null>(null)
  const [collegaId, setCollegaId] = useState<string | null>(null)
  const comando = useAggiornamento()
  const [locale, setRichiesta] = useState(0)
  const richiesta = locale + (comando?.revisione ?? 0)
  const [risultato, setRisultato] = useState<{ client: ClientLettura; richiesta: number; fonti: Fonti; fotografia: string } | null>(null)
  useEffect(() => {
    let obsoleto = false
    void letturaEntro(leggiDitta(client, () => !obsoleto)).catch(dittaNonDisponibile).then(fonti => {
      if (!obsoleto) setRisultato({ client, richiesta, fonti, fotografia: new Date().toLocaleString('it-IT') })
      obsoleto = true
    })
    return () => { obsoleto = true }
  }, [client, richiesta])
  const condiviso = !!comando
  useEffect(() => {
    if (condiviso) return
    const aggiorna = () => setRichiesta(r => r + 1)
    const eventi = ['artecna-fornitori-pagamenti-aggiornati', 'artecna-clienti-incassi-aggiornati', EVENTO_FATTURE_AGGIORNATE]
    eventi.forEach(e => window.addEventListener(e, aggiorna))
    return () => eventi.forEach(e => window.removeEventListener(e, aggiorna))
  }, [condiviso])
  useEffect(() => {
    const auth = client.auth?.onAuthStateChange(event => { if (event === 'INITIAL_SESSION') return; setRichiesta(r => r + 1); setCollegaId(null); setVerificaAcconto(null) })
    return () => auth?.data.subscription.unsubscribe()
  }, [client])
  const valido = risultato?.client === client && risultato.richiesta === richiesta
  return <>
    <RiepilogoDittaVista aggiornaDitta={comando?.aggiorna ?? (() => setRichiesta(r => r + 1))} letturaClient={client} onPeriodo={onPeriodo} riconciliazioneClient={client} importazioneMassiva={importazioneMassiva} contiIncassi={contiIncassi} correzioneAperta={!!verificaAcconto} onVerificaAcconto={(id, autore) => setVerificaAcconto({ id, autore })} onApri={onApri} onApriScadenziario={onApriScadenziario} rigaCostiGenerali={rigaCostiGenerali} onCollega={setCollegaId} fonti={valido ? risultato.fonti : fontiInCaricamento()} fotografia={valido ? risultato.fotografia : ''} />
    {verificaAcconto && <AccontoCompilazioneVista key={verificaAcconto.id} id={verificaAcconto.id} utenteId={verificaAcconto.autore} onChiudi={() => { setVerificaAcconto(null); setRichiesta(r => r + 1); window.dispatchEvent(new Event('artecna-incassi-lordi-aggiornati')) }} onPersistito={async () => { setRichiesta(r => r + 1); window.dispatchEvent(new Event('artecna-incassi-lordi-aggiornati')) }} />}
    {collegaId && <CollegaIncassoPanel key={collegaId} client={client} fatturaId={collegaId} cantiereId={valido ? cantiereDocumento(risultato.fonti.fatture_emesse.righe, collegaId) : undefined} onChiudi={() => setCollegaId(null)} />}
  </>
}

