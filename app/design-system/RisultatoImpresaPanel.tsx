'use client'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, Calculator, ChevronDown, Landmark, TrendingUp, Wallet } from 'lucide-react'
import type { ExtraM1 } from '../engines/contabilita-ditta/contabilitaGenerale'
import DateLabel from '../design/final/DateLabel'
import type { ClientLettura } from '../engines/contabilita-ditta/lettura'
import { datiProfessionista, leggiProfessionisti } from './lettureEconomia'
import { testo } from '../engines/contabilita-ditta/riepilogo'
import type { ArchivioIva } from '../engines/contabilita-ditta/prospettoIva'
import type { Periodo } from '../engines/contabilita-ditta/riepilogo'
import type { saldoCassa } from './saldoCassa'
import { baseRisultato, calcolaScenario, leggiEuro, utileRettificato, type Esclusioni } from './risultatoImpresa'
import { euro, type Modello } from './contratti'
import type { QuotaGestione } from './totaliGestionali'

const vuoto = { iva: '', altre: '', misti: '', detrazioni: '', dichiarato: '', irpef: '' }
type Valori = typeof vuoto
const valore = (n: number | null) => n === null ? '—' : euro(n)
const decimale = (n: number) => (n / 100).toFixed(2).replace('.', ',')
function confronto(stima: number | null, definitivo: number | null) {
  if (stima === null || definitivo === null) return '—'
  return (definitivo > stima ? '+' : '') + euro(definitivo - stima)
}

function CostiSenzaIva({ modello, iva, client, esclusi }: { modello: Modello; iva: ArchivioIva; client?: ClientLettura; esclusi?: ReadonlyMap<string, number> }) {
  const [attivo, setAttivo] = useState(false)
  const [esito, setEsito] = useState<{ client: ClientLettura; iva: ArchivioIva; dati: Awaited<ReturnType<typeof leggiProfessionisti>> } | null>(null)
  const righe = useMemo(() => {
    const documenti = new Map(iva.documenti.filter(d => d.fonte === 'fatture_fornitori' && d.iva === 0).map(d => [d.id, d]))
    return modello.fornitori.righe.flatMap(r => {
      const id = testo(r.fattura.id), documento = documenti.get(id)
      if (!documento || r.totale === null || r.totale <= 0) return []
      const originale = testo(r.fattura.xml_testo)
      const dati = originale.trim() ? datiProfessionista(originale) : null
      const estratto = r.fattura.estratto_iva as { gruppi?: { Natura?: string[] }[] } | null
      const codici = estratto?.gruppi?.flatMap(g => g.Natura?.map(c => c.trim()) ?? []) ?? []
      return [{ id, documento, dati, nome: testo(r.fattura.fornitore), natura: dati?.natura ?? [...new Set(codici)].join(', '),
        numero: testo(r.fattura.numero_fattura), data: testo(r.fattura.data_fattura), totale: r.totale,
        pagato: r.pagato === null ? null : r.pagato - (esclusi?.get(id) ?? 0) }]
    })
  }, [modello.fornitori, iva, esclusi])
  const anagrafiche = esito && esito.iva === iva && esito.client === client ? esito.dati : null
  const richieste = useMemo(() => righe.filter(r => !r.dati).map(r => r.documento), [righe])
  useEffect(() => {
    if (!attivo || !client || !richieste.length || anagrafiche) return
    const controller = new AbortController()
    void leggiProfessionisti(client, richieste, controller.signal).then(dati => {
      if (!controller.signal.aborted) setEsito({ client, iva, dati })
    })
    return () => controller.abort()
  }, [attivo, client, iva, richieste, anagrafiche])
  if (!righe.length) return null
  const incluso = righe.reduce((n, r) => n + (r.pagato ?? 0), 0)
  return <details className="ds-costi-senza-iva" onToggle={e => { if (e.currentTarget.open) setAttivo(true) }}>
    <summary>Fatture senza IVA esposta · {righe.length}</summary>
    <p>Di cui già inclusi nei fornitori pagati <strong>{euro(incluso)}</strong>. La destinazione al cantiere o alle spese generali non aggiunge un secondo costo.</p>
    {attivo && richieste.length > 0 && (!anagrafiche && client
      ? <p role="status">Lettura delle anagrafiche in corso…</p>
      : anagrafiche?.size !== richieste.length && <p role="status">Alcune anagrafiche XML non sono disponibili. Per queste fatture è mostrato il nome del registro.</p>)}
    <ul>{righe.map(r => <li key={r.id}>
      <strong>{r.dati?.nome || anagrafiche?.get(r.id)?.nome || r.nome}</strong>
      <span>N. {r.numero} · <DateLabel value={r.data}/> · IVA 0,00 €{r.natura && ' · Natura ' + r.natura}</span>
      <span>Totale {euro(r.totale)} · {r.pagato === null ? 'Pagamento da verificare' : 'Già incluso ' + euro(r.pagato)}</span>
    </li>)}</ul>
    <p>Verifica la quota deducibile e l’anno di competenza con il commercialista.</p>
  </details>
}

type Props = {
  client?: ClientLettura
  esclusioni: Esclusioni | null
  erroreQuote?: boolean
  riprovaQuote?: () => void
  modello: Modello; periodo: Periodo; extra: ExtraM1; cassa: ReturnType<typeof saldoCassa>
  iva: ArchivioIva | null; messaggio: string; autore?: string; apri: (quota: QuotaGestione) => void
  apriFornitori: () => void
}

export default function RisultatoImpresaPanel({ client, modello, periodo, extra, cassa, iva, autore, messaggio, apri, apriFornitori, esclusioni, erroreQuote, riprovaQuote }: Props) {
  const g = modello.gestione
  const base = useMemo(() => baseRisultato(modello, extra, cassa, iva, esclusioni), [modello, extra, cassa, iva, esclusioni])
  const annuale = periodo.da === '2026-01-01' && periodo.a === '2026-12-31'
  const impresa = extra.spese?.archivio?.impresa
  const chiave = annuale && impresa && autore ? 'artecna.simulazione.v1.' + autore + '.' + impresa + '.2026' : null
  const [bozza, setV] = useState<Valori>(() => {
    if (!chiave) return vuoto
    try {
      const dati = JSON.parse(window.localStorage.getItem(chiave) ?? 'null')
      if (dati && Object.keys(vuoto).every(k => typeof dati[k] === 'string' && dati[k].length <= 18))
        return Object.fromEntries(Object.keys(vuoto).map(k => [k, dati[k]])) as Valori
    } catch { /* Il salvataggio locale è facoltativo. */ }
    return vuoto
  })
  const v = autore && impresa ? bozza : vuoto
  const [esito, setEsito] = useState('')
  const [aperto, setAperto] = useState(false)
  const pannello = useRef<HTMLDetailsElement>(null)
  const misti = base?.incerto ? leggiEuro(v.misti) : 0
  const mistiValidi = misti !== null && misti <= (base?.incerto ?? 0)
  const ivaStimata = v.iva ? leggiEuro(v.iva, true) : base?.ivaDocumento ?? null
  const altre = leggiEuro(v.altre || '0', true)
  const lordo = utileRettificato(base, misti, ivaStimata, altre)
  const detrazioni = leggiEuro(v.detrazioni || '0')
  const stima = calcolaScenario(annuale ? lordo : null, detrazioni)
  const { imponibile } = stima
  const dichiarato = leggiEuro(v.dichiarato)
  const imposta = leggiEuro(v.irpef)
  const f = modello.fornitori
  const problemi = (cassa?.speseDaControllare ?? 0) + (cassa?.operaiSenzaData ?? 0)
  const modifica = (k: keyof Valori, s: string) => {
    setV(prima => ({ ...prima, [k]: s }))
    setEsito('')
  }
  function salva() {
    if (!chiave) return
    try {
      window.localStorage.setItem(chiave, JSON.stringify(v))
      setEsito('Salvato su questo dispositivo per il 2026.')
    } catch { setEsito('Salvataggio locale non disponibile. I valori sono temporanei.') }
  }
  function azzera() {
    try {
      if (chiave) window.localStorage.removeItem(chiave)
      setV(vuoto)
      setEsito('Simulazione azzerata. Registri aziendali invariati.')
    } catch { setEsito('Impossibile rimuovere i dati locali.') }
  }
  function campo(k: keyof Valori, titolo: string, esempio = '0,00') {
    const errato = !!v[k] && (leggiEuro(v[k], k === 'iva' || k === 'altre') === null || (k === 'misti' && !mistiValidi))
    return <label>{titolo}
      <input type="text" inputMode="decimal" autoComplete="off" maxLength={18} placeholder={esempio} value={v[k]}
        aria-invalid={errato} onChange={e => modifica(k, e.currentTarget.value)}/>
      {errato && <small role="alert">{k === 'misti' ? 'Verifica il limite della quota.' : 'Inserisci un importo valido, ad esempio 1250,50.'}</small>}
    </label>
  }
  function espandi() {
    setAperto(true)
    requestAnimationFrame(() => {
      pannello.current?.scrollIntoView({ block: 'start' })
      pannello.current?.querySelector('summary')?.focus({ preventScroll: true })
    })
  }
  function scheda(titolo: string, n: number | null, nota: string, icona: ReactNode, totale = false) {
    return <button type="button" onClick={totale && g ? () => apri('totale') : espandi} aria-label={titolo + ' · ' + valore(n)}>
      <span>{icona}{titolo}<ArrowUpRight size={14} aria-hidden="true"/></span>
      <strong>{valore(n)}</strong><small>{nota}</small>
    </button>
  }
  const notaLordo = !base ? 'In attesa delle fonti' : !mistiValidi ? 'Ripartisci le spese miste' :
    ivaStimata === null ? 'Indica la quota IVA' : lordo === null ? 'Controlla le rettifiche' :
      v.iva ? 'IVA inserita a mano' : base.ivaLimitata ? 'IVA stimata da verificare' : 'Al netto dell’IVA stimata'
  const inputErrato = (Object.keys(v) as (keyof Valori)[]).some(k => v[k] && leggiEuro(v[k], k === 'iva' || k === 'altre') === null)
  return <section className="ds-risultato" aria-label="Risultato gestionale">
    <div className="ds-sintesi">
      {scheda('Totale incassi', g?.totale ?? null, g ? g.numeroFatture + ' fatture · ' + g.numeroAcconti + ' acconti extra' : 'Fatture e acconti', <Wallet size={17}/>, true)}
      {scheda('Utile lordo fatturato', lordo, notaLordo, <TrendingUp size={17}/>)}
      {scheda('IRPEF simulata', stima.netta, !annuale ? 'Seleziona tutto il 2026' : imponibile === null ? 'Completa il calcolo' : 'Solo su ' + euro(imponibile), <Landmark size={17}/>)}
      {scheda('Utile netto presunto', stima.utile, 'Sulle fatture dopo l’IRPEF', <Calculator size={17}/>)}
    </div>
    {messaggio && <p role="status">{messaggio}</p>}
    {g && <div className="ds-composizione">
      <button type="button" onClick={() => apri('fatture')}>Incassato con fattura <b>{euro(g.incassato)}</b></button>
      <span aria-hidden="true">+</span>
      <button type="button" onClick={() => apri('extra')}>Altri incassi <b>{euro(g.contante + g.bonifici)}</b></button>
    </div>}
    {g && !base && <p role="status">{extra.spese?.errore
      ? 'Utile sospeso. Il registro spese non è disponibile. Premi «Aggiorna dati» per riprovare.'
      : erroreQuote
      ? <>Utile sospeso. Non è stato possibile verificare le quote private e gli interventi. <button type="button" onClick={riprovaQuote}>Riprova verifica</button></>
      : esclusioni === null ? 'Verifica delle quote private sui pagamenti in corso…'
      : 'Utile sospeso. Verifica le fonti di fornitori, personale e spese nel dettaglio dei pagamenti.'}</p>}
    {base && <p className="ds-note-risultato">Stima provvisoria sui pagamenti noti.
      {base.riparto.escluso > 0 && <> Esclusi dai costi {euro(base.riparto.escluso - base.riparto.sospeso)} di spese personali.
        {base.riparto.sospeso > 0 && <> Altri {euro(base.riparto.sospeso)} da verificare.</>}</>}
      {!!(f.daVerificare || f.orfani.length) && <> <button type="button" onClick={apriFornitori}>Fornitori da verificare · {f.daVerificare + f.orfani.length}</button></>}
      {cassa?.rimborsi !== modello.quadratura.rimborsiConsolidati && <> Rimborsi clienti da riconciliare.</>}
      {!!problemi && <> Altre posizioni da controllare · {problemi}.</>}
      {!!base.incerto && !mistiValidi && <> Quota di spese da classificare · {euro(base.incerto)}.</>}
    </p>}
    <details ref={pannello} open={aperto} onToggle={e => setAperto(e.currentTarget.open)}>
      <summary><ChevronDown size={17} aria-hidden="true"/> Calcolo dell’utile e simulazione IRPEF</summary>
      <div className="ds-due-colonne">
        <div>
          <h3>Utile sulle fatture incassate</h3>
          {base && g ? <>
            <dl className="ds-righe-utile">
              <div><dt>Incassi sulle fatture</dt><dd>{euro(g.incassato)}</dd></div>
              <div><dt>Fornitori pagati · quota ditta</dt><dd>− {euro(base.fornitori)}</dd></div>
              <div><dt>Personale pagato</dt><dd>− {euro(base.personale)}</dd></div>
              <div><dt>Spese e contributi classificati</dt><dd>− {euro(base.speseNette)}</dd></div>
              {!!base.incerto && <div><dt>Quota di costo confermata</dt><dd>{misti === null ? '—' : euro(-misti)}</dd></div>}
              <div><dt>Rettifica IVA</dt><dd>{ivaStimata === null ? '—' : euro(ivaStimata ? -ivaStimata : 0)}</dd></div>
              {!!v.altre && <div><dt>Altre rettifiche</dt><dd>{valore(altre)}</dd></div>}
              <div><dt>Utile lordo fatturato</dt><dd>{valore(lordo)}</dd></div>
            </dl>
            {base.riparto.perFattura.size > 0 && <details>
              <summary>Quote escluse dal pagato · {euro(base.riparto.escluso)}</summary>
              <p>Pagamenti ai fornitori {euro(base.fornitori + base.riparto.escluso)}. La quota ditta esclude le spese personali e le somme da verificare.
                {base.ivaEsclusa !== null && <> IVA esclusa dalla stima automatica {euro(base.ivaEsclusa)}.</>}
                {base.riparto.parziali > 0 && <> Sulle fatture pagate in parte le quote sono proporzionali al pagamento.</>}</p>
              <ul>{f.righe.map(r => {
                const id = testo(r.fattura.id)
                const importo = base.riparto.perFattura.get(id)
                return importo === undefined ? null : <li key={id}>N. {testo(r.fattura.numero_fattura)} · {testo(r.fattura.data_fattura)} · esclusi {euro(importo)}</li>
              })}</ul>
              <p>I pagamenti e l’IVA esposta in fattura restano integrali nei registri documentali.</p>
            </details>}
            {iva && <CostiSenzaIva client={client} modello={modello} iva={iva} esclusi={base.riparto.perFattura}/>}
            <p>Altri incassi esclusi dalla simulazione · {euro(g.contante)} in contanti e {euro(g.bonifici)} con bonifico. I versamenti IVA e IRPEF identificati ({euro(base.imposte)}) restano fuori dai costi.</p>
            {!!base.incerto && campo('misti', 'Spese da classificare · quota da sottrarre, massimo ' + euro(base.incerto), 'Indica anche lo zero')}
            {campo('iva', 'IVA sugli incassi meno IVA sui costi (€)', base.ivaDocumento === null ? 'Indica anche lo zero' : decimale(base.ivaDocumento))}
            <p>{base.ivaDocumento === null ? 'IVA da completare. Inserisci il valore netto da sottrarre.' :
              <>Stima automatica · {euro(base.ivaDocumento)}. Considera l’IVA leggibile in proporzione alle fatture incassate e pagate.{base.ivaLimitata && ' Copertura parziale o da verificare.'} Per sostituirla, inserisci l’importo netto.</>}</p>
            {campo('altre', 'Altre rettifiche dell’utile (+/− €)')}
            <p>Le quote personali sono già escluse dal calcolo automatico. Controlla eventuali rettifiche manuali già inserite per evitare di escluderle due volte.</p>
          </> : <p>In attesa di dati completi sulle entrate e sulle spese.</p>}
        </div>
        <div>
          <h3>IRPEF ordinaria 2026</h3>
          {annuale && (!autore || !impresa) ? <p>Attendi la lettura delle fonti per modificare la simulazione.</p> : !annuale ? <p>Per simulare l’imposta annua seleziona il periodo dal 1° gennaio al 31 dicembre 2026.</p> : <>
            <p>La simulazione usa solo l’utile positivo sulle fatture incassate. Con una perdita, l’imposta simulata è zero.</p>
            <dl className="ds-righe-utile">
              <div><dt>Base IRPEF simulata</dt><dd>{valore(imponibile)}</dd></div>
            </dl>
            {campo('detrazioni', 'Detrazioni IRPEF stimate (€)')}
            <dl className="ds-righe-utile">
              <div><dt>IRPEF lorda</dt><dd>{valore(stima.lorda)}</dd></div>
              <div><dt>IRPEF dopo le detrazioni</dt><dd>{valore(stima.netta)}</dd></div>
              <div><dt>Utile lordo meno IRPEF simulata</dt><dd>{valore(stima.utile)}</dd></div>
            </dl>
            <p>23% fino a 28.000 €, 33% sulla parte fino a 50.000 € e 43% oltre. Sono esclusi addizionali, altri redditi, crediti e conguagli. L’imponibile effettivo e il trattamento degli altri incassi vanno verificati con il commercialista.</p>
          </>}
        </div>
      </div>
      {annuale && autore && impresa && <section className="ds-dichiarazione" aria-label="Confronto con la dichiarazione">
        <h3>Confronto con la dichiarazione · redditi 2026</h3>
        <p>Quando ricevi il prospetto del commercialista, riporta i due importi. Le differenze si aggiornano senza cambiare la simulazione. La dichiarazione può includere altri redditi e deduzioni. Per l’IRPEF usa l’imposta netta annua, prima di ritenute e acconti.</p>
        <div className="ds-due-colonne">
          <div>{campo('dichiarato', 'Imponibile dichiarato (€)', 'Dal commercialista')}<p>Scostamento imponibile <strong>{confronto(imponibile, dichiarato)}</strong></p></div>
          <div>{campo('irpef', 'IRPEF netta dichiarata (€)', 'Dal commercialista')}<p>Scostamento IRPEF <strong>{confronto(stima.netta, imposta)}</strong></p></div>
        </div>
        {chiave && <>
          <p>Il salvataggio è facoltativo e vale solo per questo account su questo browser. I registri rimangono invariati.</p>
          <div className="ds-salva-scenario">
            <button type="button" disabled={inputErrato || (!!v.misti && !mistiValidi)} onClick={salva}>Salva su questo dispositivo</button>
            <button type="button" onClick={azzera}>Azzera simulazione</button>
          </div>
          {esito && <p role="status">{esito}</p>}
        </>}
      </section>}
    </details>
  </section>
}
