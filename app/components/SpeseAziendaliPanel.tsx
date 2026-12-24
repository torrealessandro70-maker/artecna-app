'use client'

import DateLabel from '../design/final/DateLabel';
import { useRef, useState } from 'react'
import type { ClientLettura } from '../engines/contabilita-ditta/lettura'
import type { Periodo } from '../engines/contabilita-ditta/riepilogo'
import { archivioSpese } from '../engines/contabilita-ditta/speseAziendaliPersistenza'
import { CATEGORIE_SPESE, STATI_SPESA, importoSpesa, nuovaSpesa, quadroSpese, type ArchivioSpese, type SpesaAziendale, type CategoriaSpesa } from '../engines/contabilita-ditta/speseAziendali'
import styles from './ContabilitaGeneralePanel.module.css'
import layout from './SpeseDocumentali.module.css'
import { creaArchivioDocumentiFiscali, type ClientDocumentiFiscali, type DocumentoFiscale } from '../engines/contabilita-ditta/documentiFiscali'
import type { SupabaseClient } from '@supabase/supabase-js'
import AcquisizioneSpesa, { type PreparazioneSpesa } from './AcquisizioneSpesa'
import { applicaPropostaSpesa, type AnalisiSpesa } from '../engines/document-intelligence/spese'
import SegnalazioneDuplicato from '../design-system/SegnalazioneDuplicato'
import VistaOperativa from './VistaOperativa'

const euro = (n: number | null) => n === null ? 'Da verificare' : (n / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
const dec = (n: number) => (n / 100).toFixed(2)
type Props = { riepilogoGrafico?: import('react').ReactNode; client: ClientLettura & Partial<Pick<ClientDocumentiFiscali, 'storage'>> & Partial<Pick<SupabaseClient, 'auth'>>; periodo: Periodo; archivio: ArchivioSpese | null; errore: string; onArchivio: (a: ArchivioSpese) => void; onErrore: (e: string) => void; categoriaConsultazione?: string }
export default function SpeseAziendaliPanel({ client, periodo, archivio, errore, onArchivio, onErrore, categoriaConsultazione, riepilogoGrafico }: Props) {
  const [bozza, setBozza] = useState<SpesaAziendale | null>(null), [importo, setImporto] = useState(''), [pagato, setPagato] = useState(''), [busy, setBusy] = useState(false), [incerto, setIncerto] = useState(false)
  const [categoria, setCategoria] = useState<CategoriaSpesa | null>(null), [ricerca, setRicerca] = useState('')
  const [documenti, setDocumenti] = useState<DocumentoFiscale[]>([])
  const [documentoProposta, setDocumentoProposta] = useState<DocumentoFiscale | null>(null)
  const occupata = useRef(false)
  const acquisizione = useRef<PreparazioneSpesa>(null), modificati = useRef(new Set<string>()), corrente = useRef(bozza), proposta = useRef<AnalisiSpesa | null>(null)
  const [analisiInCorso, setAnalisiInCorso] = useState(false)
  const [conflitti, setConflitti] = useState<string[]>([]), [propostaVisibile, setPropostaVisibile] = useState<AnalisiSpesa | null>(null)
  const servizio = archivioSpese(client), quadro = archivio && !errore ? quadroSpese(archivio.spese.filter(s => !categoriaConsultazione || s.categoria === categoriaConsultazione), periodo) : null
  const campo = <K extends keyof SpesaAziendale>(k: K, v: SpesaAziendale[K]) => { modificati.current.add(k); const b = corrente.current; if (b) { corrente.current = { ...b, [k]: v }; setBozza(corrente.current) } }
  function compila(a: AnalisiSpesa, usaIncerti: boolean | string = false) {
    proposta.current = a; setPropostaVisibile(a); const b = corrente.current; if (!b) return
    const propostaSicura = structuredClone(a)
    for (const [k, c] of Object.entries(propostaSicura.documentale.campi)) if ((usaIncerti === true || usaIncerti === k) && c.affidabilita === 'media') c.affidabilita = 'alta'
    if (a.errori.length) for (const k of ['importo', 'stato', 'dataPagamento']) propostaSicura.documentale.campi[k].affidabilita = 'assente'
    const protetti = new Set(modificati.current)
    if (archivio?.spese.some(s => s.id === b.id)) protetti.add('categoria')
    const r = applicaPropostaSpesa({ ...b }, propostaSicura, protetti, new Set(typeof usaIncerti === 'string' ? [usaIncerti] : []))
    if (!protetti.has('categoria') && a.documentale.campi.categoria.valore === null) r.bozza.categoria = ''
    if (!modificati.current.has('dal') && !a.documentale.campi.dal.valore) r.bozza.dal = ''
    if (!modificati.current.has('al') && !a.documentale.campi.al.valore) r.bozza.al = ''
    if (!r.bozza.importo || r.bozza.stato === 'Da verificare') r.bozza.dataPagamento = null
    const match = archivio?.spese.filter(s => !s.archiviata && s.id !== b.id && s.documentale && (s.documentale.sha256 === a.documentale.sha256 || (!!a.documentale.identita && s.documentale.identita === a.documentale.identita))) || []
    if (match.length) { onErrore('Documento o obbligazione già presente: apri la spesa esistente per integrare la quietanza, senza duplicare.'); setConflitti([...r.conflitti, 'Duplicato: ' + match.map(s => s.id).join(', ')]) }
    else setConflitti(r.conflitti)
    corrente.current = r.bozza; setBozza(r.bozza)
    if (!modificati.current.has('importo')) setImporto(dec(r.bozza.importo))
  }
  function documentale() {
    if (!client.rpc || !client.storage) throw Error('Percorso documentale protetto non disponibile.')
    return creaArchivioDocumentiFiscali({ rpc: client.rpc.bind(client), storage: client.storage })
  }
  async function opera(azione: () => Promise<ArchivioSpese>) {
    if (occupata.current) return
    occupata.current = true
    setBusy(true); onErrore('')
    try { const a = await azione(); onArchivio(a); setBozza(null); setCategoria(null); setIncerto(false) }
    catch (e) { onErrore(e instanceof Error ? e.message : 'Operazione non determinabile. Aggiorna senza reinviare.'); setIncerto(true) }
    finally { setBusy(false); occupata.current = false }
  }
  function apri(s: SpesaAziendale) { corrente.current = { ...s }; modificati.current.clear(); proposta.current = null; setPropostaVisibile(null); setDocumentoProposta(null); setConflitti([]); setBozza(corrente.current); setImporto(dec(s.importo)); setPagato(s.pagato === null ? '' : dec(s.pagato)); setIncerto(false) }
  async function salva() {
    if (!bozza || occupata.current) return
    occupata.current = true; setBusy(true); onErrore('')
    try {
      const valore = importoSpesa(importo), cumulativo = bozza.stato === 'Interamente pagata' ? valore : bozza.stato === 'Non pagata' ? 0 : bozza.stato === 'Da verificare' ? null : importoSpesa(pagato)
      const preparato = await acquisizione.current?.finalizza()
      if (preparato?.documentale.f24 && preparato.documentale.f24.tipo !== 'quietanza' && modificati.current.has('stato') && cumulativo !== null && cumulativo > 0) preparato.documentale.campi.dichiarazionePagamento = { valore: 'titolare', evidenze: [], affidabilita: 'alta' }
      const s = { ...bozza, importo: valore, pagato: cumulativo, ...(preparato ? { documentale: preparato.documentale, documenti: [...new Set([...bozza.documenti, preparato.documento.id])] } : {}) }
      const a = await servizio.salva(s); onArchivio(a); setBozza(null); setIncerto(false)
    } catch (e) { onErrore(e instanceof Error ? e.message : 'Verifica i dati.'); setIncerto(true) }
    finally { occupata.current = false; setBusy(false) }
  }
  async function elencoAllegati() {
    if (occupata.current) return
    occupata.current = true; setBusy(true)
    try { setDocumenti(await documentale().elenco()) }
    catch { onErrore('Registro allegati protetto non disponibile: nessun accesso alternativo.') }
    finally { occupata.current = false; setBusy(false) }
  }
  return <section aria-label="Spese aziendali autonome">
    <div className={styles.barra}><h3>Spese aziendali</h3>{categoriaConsultazione && <p>Categoria condivisa: {categoriaConsultazione}</p>}<button type="button" disabled={!archivio || busy} onClick={() => apri(nuovaSpesa(crypto.randomUUID(), new Date().toLocaleDateString('sv-SE')))}>Nuova spesa aziendale</button><button type="button" disabled={!archivio || busy} onClick={() => setCategoria({ id: crypto.randomUUID(), nome: '', archiviata: false, revisione: 0, personalizzata: true })}>Nuova categoria</button><button type="button" disabled={busy} onClick={() => void opera(() => servizio.elenco())}>Aggiorna registro spese</button></div>
    {errore && <p role="alert">{errore}</p>}
    {riepilogoGrafico}
    {!quadro ? <p role="status">Registro spese non disponibile: nessun importo sostitutivo zero.</p> : <>
      <dl className={styles.indicatori}>{[['Impegni autonomi del periodo', quadro.impegni], ['Pagato dichiarato spese autonome', quadro.pagato], ['Residuo noto spese autonome', quadro.residuo], ['Pagato senza data finanziaria', quadro.senzaData]].map(([k, v]) => <div key={String(k)}><dt>{k}</dt><dd>{euro(v as number)}</dd></div>)}</dl>
      <p>{quadro.daVerificare} situazioni pagamento da verificare. {quadro.collegamenti} collegamenti consultabili, esclusi dai nuovi totali. I totali includono i periodi di riferimento interamente nel filtro: quelli a cavallo rimangono consultabili senza ripartizione arbitraria. I tributi non sono automaticamente costi deducibili.</p>
      <label>Cerca spese <input value={ricerca} onChange={e => setRicerca(e.target.value)} /></label>
      <div className={styles.scroll}><table className={styles.tabella}><thead><tr>{['Categoria', 'Descrizione', 'Periodo', 'Importo', 'Pagato', 'Residuo', 'Scadenza', 'Stato', 'Azioni'].map(s => <th key={s}>{s}</th>)}</tr></thead><tbody>{quadro.righe.filter(s => `${s.categoria} ${s.descrizione} ${s.beneficiario}`.toLocaleLowerCase('it-IT').includes(ricerca.toLocaleLowerCase('it-IT'))).map(s => <tr key={s.id}><td>{s.categoria}</td><td>{s.descrizione}{s.documentale?.f24 && <details><summary>Componenti F24 e provenienza</summary><p>Debiti {euro(s.documentale.f24.debiti)} · Compensazioni {euro(s.documentale.f24.crediti)} · Saldo {euro(s.documentale.f24.saldo)} · Versato documentato {euro(s.documentale.f24.versato)}. Componenti non sommate nuovamente.</p>{s.documentale.f24.componenti.map((c, n) => <p key={n}>{c.sezione} · {c.codice} · {c.anno || 'Anno non determinato'} · Debito {euro(c.debito)} · Credito {euro(c.credito)}</p>)}</details>}{s.fonte !== 'autonoma' && ' · fonte collegata, non sommata'}</td><td><DateLabel value={s.dal}/> → <DateLabel value={s.al}/></td><td>{euro(s.importo)}</td><td>{euro(s.pagato)}</td><td>{euro(s.pagato === null ? null : s.importo - s.pagato)}</td><td><DateLabel value={s.scadenza || 'Non indicata'}/></td><td>{s.stato}</td><td><button type="button" disabled={busy} onClick={() => apri(s)}>Apri spesa</button></td></tr>)}</tbody></table></div>
    </>}
    {quadro && !quadro.righe.length && <p role="status">Nessuna spesa aziendale nel periodo. Usa Nuova spesa aziendale oppure modifica il filtro.</p>}
    {bozza && <VistaOperativa icona="CreditCard" titolo="Registrazione spesa aziendale" etichettaRitorno="← Torna al registro spese" occupata={busy} onChiudi={() => setBozza(null)}><form className={layout.modulo} aria-label="Nuova o modifica spesa" onSubmit={e => { e.preventDefault(); void salva() }}>
      <h4>{bozza.revisione ? 'Modifica spesa' : 'Registrazione spesa'}</h4>
      {client.storage && client.auth && client.rpc && <AcquisizioneSpesa spesaId={bozza.id} ref={acquisizione} client={client as SupabaseClient} impresa={archivio?.impresa || ''} onProposta={compila} onDocumento={setDocumentoProposta} onErrore={onErrore} onAnalisi={setAnalisiInCorso} occupata={busy} onFonte={(tipo, id) => { if (tipo === 'spese') { const s = archivio?.spese.find(s => s.id === id), a = proposta.current; if (s) { apri(s); if (a) compila(a) } } else { campo('fonte', tipo === 'fatture' ? 'fattura_fornitore' : tipo === 'pagamentiOperai' ? 'pagamento_operaio' : 'scadenza'); campo('fonteId', id) } }} />}
      {errore && <p role="alert">{errore}</p>}
      {propostaVisibile && archivio?.spese.filter(s => !s.archiviata && s.id !== bozza.id && s.documentale && (s.documentale.sha256 === propostaVisibile.documentale.sha256 || (!!propostaVisibile.documentale.identita && s.documentale.identita === propostaVisibile.documentale.identita))).map(s => <SegnalazioneDuplicato certo key={s.id}><button type="button" disabled={busy} onClick={() => { const a = proposta.current; apri(s); if (a) compila(a) }}>Integra il documento nella spesa esistente: {s.descrizione}</button></SegnalazioneDuplicato>)}
      {!!conflitti.length && <p role="status">L’analisi ha preservato i campi modificati o rilevato collegamenti da verificare: {conflitti.join(', ')}.</p>}
      {conflitti.filter(k => propostaVisibile?.documentale.campi[k]?.valore !== null && propostaVisibile?.documentale.campi[k]?.valore !== undefined).map(k => <button key={k} type="button" disabled={busy} onClick={() => { const p = proposta.current; if (!p) return; modificati.current.delete(k); compila(p, k) }}>Sostituisci {k} con il valore proposto dopo verifica</button>)}
      {(!bozza.dal || !bozza.al) && <p role="status">{propostaVisibile?.documentale.campi.periodoDalMese?.valore ? 'Il periodo mensile è riconosciuto: conferma i mesi come periodo gestionale oppure compila un intervallo verificato manualmente.' : 'Il periodo non è determinabile dal documento: indica il riferimento dal/al, senza usare una data pagamento presunta.'}</p>}
      <button type="button" disabled={busy} onClick={() => setCategoria({ id: crypto.randomUUID(), nome: '', archiviata: false, revisione: 0, personalizzata: true })}>Nuova categoria per questa spesa</button>
      {categoria && <fieldset><legend>Categoria personalizzata</legend><label>Nome nuova categoria <input maxLength={100} value={categoria.nome} onChange={e => setCategoria({ ...categoria, nome: e.target.value })} /></label><button type="button" disabled={busy || !categoria.nome.trim()} onClick={async () => { if (occupata.current) return; occupata.current = true; setBusy(true); try { const a = await servizio.categoria(categoria); onArchivio(a); campo('categoria', categoria.nome.trim()); setCategoria(null) } catch { onErrore('Categoria non salvata. Verifica il registro prima di riprovare.') } finally { occupata.current = false; setBusy(false) } }}>Salva nuova categoria</button><button type="button" onClick={() => setCategoria(null)}>Chiudi categoria</button></fieldset>}
      <div className={styles.barra}>
        <label>Categoria <select required value={bozza.categoria} onChange={e => campo('categoria', e.target.value)}><option value="">Scegli categoria gestionale…</option>{[...new Set([...CATEGORIE_SPESE, ...(archivio?.categorie.filter(c => !c.archiviata).map(c => c.nome) || []), bozza.categoria])].filter(Boolean).map(c => <option key={c}>{c}</option>)}</select></label>
        <label>Descrizione <input required maxLength={500} value={bozza.descrizione} onChange={e => campo('descrizione', e.target.value)} /></label>
        <label>Importo in euro <input required inputMode="decimal" value={importo} onChange={e => { modificati.current.add('importo'); setImporto(e.target.value) }} /></label>
        <label>Beneficiario (facoltativo) <input maxLength={200} value={bozza.beneficiario} onChange={e => campo('beneficiario', e.target.value)} /></label>
        <label>Riferimento dal <input type="date" required value={bozza.dal} onChange={e => campo('dal', e.target.value)} /></label>
        <label>Riferimento al <input type="date" required value={bozza.al} onChange={e => campo('al', e.target.value)} /></label>
        <label>Stato pagamento <select value={bozza.stato} onChange={e => { campo('stato', e.target.value as SpesaAziendale['stato']); if (e.target.value === 'Da verificare' || e.target.value === 'Non pagata') campo('dataPagamento', null) }}>{STATI_SPESA.map(s => <option key={s}>{s}</option>)}</select></label>
        {bozza.stato === 'Parzialmente pagata' && <label>Pagato cumulativo in euro <input required inputMode="decimal" value={pagato} onChange={e => setPagato(e.target.value)} /></label>}
        <label>Scadenza (facoltativa) <input type="date" value={bozza.scadenza || ''} onChange={e => campo('scadenza', e.target.value || null)} /></label>
        <label>Data pagamento se conosciuta <input type="date" value={bozza.dataPagamento || ''} onChange={e => campo('dataPagamento', e.target.value || null)} /></label>
        <label>Trattamento gestionale <select value={bozza.trattamento} onChange={e => campo('trattamento', e.target.value as SpesaAziendale['trattamento'])}><option value="da_classificare">Da classificare</option><option value="costo_gestionale">Costo gestionale (deducibilità da verificare)</option><option value="tributo">Tributo / contributo, nessuna deducibilità presunta</option></select></label>
      </div>
      <details><summary>Dettagli avanzati e collegamenti</summary><div className={styles.barra}>
        <label>Metodo <input maxLength={80} value={bozza.metodo} onChange={e => campo('metodo', e.target.value)} /></label>
        <label>Riferimenti bancari/documentali <input maxLength={300} value={bozza.riferimento} onChange={e => campo('riferimento', e.target.value)} /></label>
        <label>Note <textarea maxLength={2000} value={bozza.note} onChange={e => campo('note', e.target.value)} /></label>
        <label>Attribuzione <select value={bozza.cantiere ? 'cantiere' : 'ditta'} onChange={e => campo('cantiere', e.target.value === 'ditta' ? null : '')}><option value="ditta">Ditta</option><option value="cantiere">Cantiere autorizzato</option></select></label>
        {bozza.cantiere !== null && <label>UUID cantiere <input required value={bozza.cantiere} onChange={e => campo('cantiere', e.target.value)} /></label>}
        <label>Collegamento (escluso dai nuovi totali) <select value={bozza.fonte} onChange={e => { campo('fonte', e.target.value as SpesaAziendale['fonte']); campo('fonteId', null) }}><option value="autonoma">Spesa autonoma, non presente altrove</option><option value="fattura_fornitore">Fattura fornitore già conteggiata</option><option value="pagamento_operaio">Pagamento operaio già conteggiato</option><option value="scadenza">Scadenza già presente</option><option value="spesa">Componente di altra spesa / F24</option></select></label>
        {bozza.fonte !== 'autonoma' && <label>UUID fonte originale <input required value={bozza.fonteId || ''} onChange={e => campo('fonteId', e.target.value)} /></label>}
      </div><p>I collegamenti non modificano le fonti originali. La dichiarazione non è una verifica bancaria.</p>
        <h5>Allegati privati (facoltativi)</h5><button type="button" disabled={busy} onClick={() => void elencoAllegati()}>Scegli documento già archiviato</button>
        {documenti.filter(d => d.caricato_at && !d.archiviata_at).map(d => <label className={layout.checkbox} key={d.id}><input type="checkbox" checked={bozza.documenti.includes(d.id)} onChange={e => campo('documenti', e.target.checked ? [...bozza.documenti, d.id] : bozza.documenti.filter(id => id !== d.id))} /><span>{d.nome_file}</span></label>)}
        <p>Il collegamento alla spesa viene salvato soltanto con Conferma spesa aziendale. Nessuna data documento o pagamento presunta. {new Set([...bozza.documenti, ...(documentoProposta ? [documentoProposta.id] : [])]).size} allegati selezionati{documentoProposta && !bozza.documenti.includes(documentoProposta.id) ? ' (incluso il PDF archiviato della proposta, non ancora salvato sulla spesa)' : ''}.</p>
        <details><summary>Storico della spesa</summary>{archivio?.storico.filter(h => h.oggetto === bozza.id).map((h, n) => <pre className={styles.identita} key={n}>{JSON.stringify(h, null, 2)}</pre>)}</details>
      </details>
      <p>La conferma registra una spesa dichiarata; non genera bonifici, ricorrenze o evidenze fiscali.</p>
      <button type="submit" disabled={busy || incerto || analisiInCorso || !!(propostaVisibile && archivio?.spese.some(s => !s.archiviata && s.id !== bozza.id && s.documentale && (s.documentale.sha256 === propostaVisibile.documentale.sha256 || (!!propostaVisibile.documentale.identita && s.documentale.identita === propostaVisibile.documentale.identita))))}>Conferma spesa aziendale</button> <button type="button" disabled={busy} onClick={() => setBozza(null)}>Annulla</button>
      {archivio?.spese.some(s => s.id === bozza.id) && <button type="button" disabled={busy || incerto} onClick={() => void opera(() => servizio.archivia(bozza))}>Archivia preservando lo storico</button>}
      {incerto && <p>Prima di proseguire usa Aggiorna registro spese e riapri la voce. Nessun reinvio automatico.</p>}
    </form></VistaOperativa>}
    <details><summary>Categorie personalizzate</summary><button type="button" disabled={!archivio || busy} onClick={() => setCategoria({ id: crypto.randomUUID(), nome: '', archiviata: false, revisione: 0, personalizzata: true })}>Nuova categoria</button>{archivio?.categorie.map(c => <p key={c.id}>{c.nome} {c.archiviata && '(archiviata)'} <button type="button" disabled={busy} onClick={() => { setCategoria({ ...c }); setIncerto(false) }}>Modifica categoria</button></p>)}{categoria && <form onSubmit={e => { e.preventDefault(); void opera(() => servizio.categoria(categoria)) }}><label>Nome categoria <input required maxLength={100} value={categoria.nome} onChange={e => setCategoria({ ...categoria, nome: e.target.value })} /></label><label><input type="checkbox" checked={categoria.archiviata} onChange={e => setCategoria({ ...categoria, archiviata: e.target.checked })} /> Archiviata per nuovi inserimenti</label><p>Le spese già registrate conservano la denominazione storica.</p><button disabled={busy || incerto}>Salva categoria</button><button type="button" onClick={() => setCategoria(null)}>Annulla categoria</button></form>}</details>
  </section>
}
