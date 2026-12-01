'use client'

import { useRef, useState } from 'react'
import type { ClientLettura } from '../engines/contabilita-ditta/lettura'
import type { Periodo } from '../engines/contabilita-ditta/riepilogo'
import { archivioSpese } from '../engines/contabilita-ditta/speseAziendaliPersistenza'
import { CATEGORIE_SPESE, STATI_SPESA, importoSpesa, nuovaSpesa, quadroSpese, type ArchivioSpese, type SpesaAziendale, type CategoriaSpesa } from '../engines/contabilita-ditta/speseAziendali'
import styles from './ContabilitaGeneralePanel.module.css'
import { creaArchivioDocumentiFiscali, type ClientDocumentiFiscali, type DocumentoFiscale } from '../engines/contabilita-ditta/documentiFiscali'

const euro = (n: number | null) => n === null ? 'Da verificare' : (n / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
const dec = (n: number) => (n / 100).toFixed(2)
type Props = { client: ClientLettura & Partial<Pick<ClientDocumentiFiscali, 'storage'>>; periodo: Periodo; archivio: ArchivioSpese | null; errore: string; onArchivio: (a: ArchivioSpese) => void; onErrore: (e: string) => void }
export default function SpeseAziendaliPanel({ client, periodo, archivio, errore, onArchivio, onErrore }: Props) {
  const [bozza, setBozza] = useState<SpesaAziendale | null>(null), [importo, setImporto] = useState(''), [pagato, setPagato] = useState(''), [busy, setBusy] = useState(false), [incerto, setIncerto] = useState(false)
  const [categoria, setCategoria] = useState<CategoriaSpesa | null>(null), [ricerca, setRicerca] = useState('')
  const [documenti, setDocumenti] = useState<DocumentoFiscale[]>([]), [file, setFile] = useState<File | null>(null)
  const occupata = useRef(false), documentoRichiesta = useRef<string | null>(null)
  const servizio = archivioSpese(client), quadro = archivio && !errore ? quadroSpese(archivio.spese, periodo) : null
  const campo = <K extends keyof SpesaAziendale>(k: K, v: SpesaAziendale[K]) => setBozza(b => b ? { ...b, [k]: v } : b)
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
  function apri(s: SpesaAziendale) { setBozza({ ...s }); setImporto(dec(s.importo)); setPagato(s.pagato === null ? '' : dec(s.pagato)); setIncerto(false) }
  async function salva() {
    if (!bozza) return
    try {
      const valore = importoSpesa(importo), cumulativo = bozza.stato === 'Interamente pagata' ? valore : bozza.stato === 'Non pagata' ? 0 : bozza.stato === 'Da verificare' ? null : importoSpesa(pagato)
      const s = { ...bozza, importo: valore, pagato: cumulativo }
      await opera(() => servizio.salva(s))
    } catch (e) { onErrore(e instanceof Error ? e.message : 'Verifica i dati.') }
  }
  async function caricaAllegato() {
    if (!file || !bozza || occupata.current) return
    occupata.current = true; setBusy(true); onErrore('')
    try {
      const archivio = documentale()
      if (!documentoRichiesta.current) documentoRichiesta.current = crypto.randomUUID()
      const d = await archivio.crea({ tipo: bozza.categoria === 'F24' ? 'F24' : 'Altro', nome: file.name, data: '' }, file, documentoRichiesta.current)
      await archivio.carica(d, file)
      const confermato = await archivio.conferma(d.id)
      setDocumenti(ds => [...ds.filter(x => x.id !== d.id), confermato]); campo('documenti', [...new Set([...bozza.documenti, d.id])]); setFile(null); documentoRichiesta.current = null
    } catch (e) { onErrore(e instanceof Error ? e.message : 'Allegato non confermato. Verifica il registro documenti prima di riprovare.'); setIncerto(true) }
    finally { setBusy(false); occupata.current = false }
  }
  async function elencoAllegati() {
    if (occupata.current) return
    occupata.current = true; setBusy(true)
    try { setDocumenti(await documentale().elenco()) }
    catch { onErrore('Registro allegati protetto non disponibile: nessun accesso alternativo.') }
    finally { occupata.current = false; setBusy(false) }
  }
  return <section aria-label="Spese aziendali autonome">
    <div className={styles.barra}><h3>Spese aziendali</h3><button type="button" disabled={!archivio || busy} onClick={() => apri(nuovaSpesa(crypto.randomUUID(), new Date().toLocaleDateString('sv-SE')))}>Nuova spesa aziendale</button><button type="button" disabled={busy} onClick={() => void opera(() => servizio.elenco())}>Aggiorna registro spese</button></div>
    {errore && <p role="alert">{errore}</p>}
    {!quadro ? <p role="status">Registro spese non disponibile: nessun importo sostitutivo zero.</p> : <>
      <dl className={styles.indicatori}>{[['Impegni autonomi del periodo', quadro.impegni], ['Pagato dichiarato spese autonome', quadro.pagato], ['Residuo noto spese autonome', quadro.residuo], ['Pagato senza data finanziaria', quadro.senzaData]].map(([k, v]) => <div key={String(k)}><dt>{k}</dt><dd>{euro(v as number)}</dd></div>)}</dl>
      <p>{quadro.daVerificare} situazioni pagamento da verificare. {quadro.collegamenti} collegamenti consultabili, esclusi dai nuovi totali. I totali includono i periodi di riferimento interamente nel filtro: quelli a cavallo rimangono consultabili senza ripartizione arbitraria. I tributi non sono automaticamente costi deducibili.</p>
      <label>Cerca spese <input value={ricerca} onChange={e => setRicerca(e.target.value)} /></label>
      <div className={styles.scroll}><table className={styles.tabella}><thead><tr>{['Categoria', 'Descrizione', 'Periodo', 'Importo', 'Pagato', 'Residuo', 'Scadenza', 'Stato', 'Azioni'].map(s => <th key={s}>{s}</th>)}</tr></thead><tbody>{quadro.righe.filter(s => `${s.categoria} ${s.descrizione} ${s.beneficiario}`.toLocaleLowerCase('it-IT').includes(ricerca.toLocaleLowerCase('it-IT'))).map(s => <tr key={s.id}><td>{s.categoria}</td><td>{s.descrizione}{s.fonte !== 'autonoma' && ' · fonte collegata, non sommata'}</td><td>{s.dal} → {s.al}</td><td>{euro(s.importo)}</td><td>{euro(s.pagato)}</td><td>{euro(s.pagato === null ? null : s.importo - s.pagato)}</td><td>{s.scadenza || 'Non indicata'}</td><td>{s.stato}</td><td><button type="button" disabled={busy} onClick={() => apri(s)}>Apri spesa</button></td></tr>)}</tbody></table></div>
    </>}
    {bozza && <form aria-label="Nuova o modifica spesa" onSubmit={e => { e.preventDefault(); void salva() }}>
      <h4>{bozza.revisione ? 'Modifica spesa' : 'Registrazione spesa'}</h4>
      <div className={styles.barra}>
        <label>Categoria <select value={bozza.categoria} onChange={e => campo('categoria', e.target.value)}>{[...new Set([...CATEGORIE_SPESE, ...(archivio?.categorie.filter(c => !c.archiviata).map(c => c.nome) || []), bozza.categoria])].map(c => <option key={c}>{c}</option>)}</select></label>
        <label>Descrizione <input required maxLength={500} value={bozza.descrizione} onChange={e => campo('descrizione', e.target.value)} /></label>
        <label>Importo in euro <input required inputMode="decimal" value={importo} onChange={e => setImporto(e.target.value)} /></label>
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
        {documenti.filter(d => d.caricato_at && !d.archiviata_at).map(d => <label key={d.id}><input type="checkbox" checked={bozza.documenti.includes(d.id)} onChange={e => campo('documenti', e.target.checked ? [...bozza.documenti, d.id] : bozza.documenti.filter(id => id !== d.id))} />{d.nome_file}</label>)}
        <label>Nuovo allegato PDF (massimo 10 MiB) <input type="file" accept="application/pdf,.pdf" disabled={busy || incerto} onChange={e => setFile(e.target.files?.[0] || null)} /></label><button type="button" disabled={!file || busy || incerto || !('storage' in client)} onClick={() => void caricaAllegato()}>Archivia PDF nel percorso protetto</button>
        <p>Il caricamento archivia il documento privato; il collegamento alla spesa viene salvato con Conferma spesa aziendale. Nessuna data documento o pagamento presunta. {bozza.documenti.length} allegati selezionati.</p>
        <details><summary>Storico della spesa</summary>{archivio?.storico.filter(h => h.oggetto === bozza.id).map((h, n) => <pre className={styles.identita} key={n}>{JSON.stringify(h, null, 2)}</pre>)}</details>
      </details>
      <p>La conferma registra una spesa dichiarata; non genera bonifici, ricorrenze o evidenze fiscali.</p>
      <button type="submit" disabled={busy || incerto}>Conferma spesa aziendale</button> <button type="button" disabled={busy} onClick={() => setBozza(null)}>Annulla</button>
      {archivio?.spese.some(s => s.id === bozza.id) && <button type="button" disabled={busy || incerto} onClick={() => void opera(() => servizio.archivia(bozza))}>Archivia preservando lo storico</button>}
      {incerto && <p>Prima di proseguire usa Aggiorna registro spese e riapri la voce. Nessun reinvio automatico.</p>}
    </form>}
    <details><summary>Categorie personalizzate</summary><button type="button" disabled={!archivio || busy} onClick={() => setCategoria({ id: crypto.randomUUID(), nome: '', archiviata: false, revisione: 0, personalizzata: true })}>Nuova categoria</button>{archivio?.categorie.map(c => <p key={c.id}>{c.nome} {c.archiviata && '(archiviata)'} <button type="button" disabled={busy} onClick={() => { setCategoria({ ...c }); setIncerto(false) }}>Modifica categoria</button></p>)}{categoria && <form onSubmit={e => { e.preventDefault(); void opera(() => servizio.categoria(categoria)) }}><label>Nome categoria <input required maxLength={100} value={categoria.nome} onChange={e => setCategoria({ ...categoria, nome: e.target.value })} /></label><label><input type="checkbox" checked={categoria.archiviata} onChange={e => setCategoria({ ...categoria, archiviata: e.target.checked })} /> Archiviata per nuovi inserimenti</label><p>Le spese già registrate conservano la denominazione storica.</p><button disabled={busy || incerto}>Salva categoria</button><button type="button" onClick={() => setCategoria(null)}>Annulla categoria</button></form>}</details>
  </section>
}
