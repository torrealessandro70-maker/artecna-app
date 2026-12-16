'use client'
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { creaArchivioDocumentiFiscali, type DocumentoFiscale } from '../engines/contabilita-ditta/documentiFiscali'
import { analizzaDocumentoSpesa, improntaSemanticaSpesa, type AnalisiSpesa, type DocumentaleSpesa } from '../engines/document-intelligence/spese'
import { leggiPdfSpesa } from '../engines/document-intelligence/spesePdf'
import SegnalazioneDuplicato from '../design-system/SegnalazioneDuplicato'
import styles from './SpeseDocumentali.module.css'
import { intervalloMensile } from '../engines/document-intelligence/causaliInps'
export type PreparazioneSpesa = { finalizza: () => Promise<{ documento: DocumentoFiscale; documentale: DocumentaleSpesa } | null> }
type Client = Pick<SupabaseClient, 'rpc' | 'storage' | 'auth'>
type Fonte = { id: string; descrizione?: string; numero?: string; certa?: boolean }
type Fonti = { legacyVerificabile: boolean; spese: Fonte[]; fatture: Fonte[]; pagamentiOperai: Fonte[]; scadenze: Fonte[] }
type Props = { spesaId?: string; client: Client; impresa: string; onProposta: (a: AnalisiSpesa, usaIncerti?: boolean) => void; onErrore: (e: string) => void; occupata: boolean; onAnalisi: (inCorso: boolean) => void; onFonte: (tipo: string, id: string) => void; onDocumento: (d: DocumentoFiscale | null) => void }
const AcquisizioneSpesa = forwardRef<PreparazioneSpesa, Props>(function AcquisizioneSpesa({ spesaId, client, impresa, onProposta, onErrore, occupata, onAnalisi, onFonte, onDocumento }, ref) {
 const [file, setFile] = useState<File | null>(null), [documento, setDocumento] = useState<DocumentoFiscale | null>(null), [documenti, setDocumenti] = useState<DocumentoFiscale[]>([]), [analisi, setAnalisi] = useState<AnalisiSpesa | null>(null), [busy, setBusy] = useState(false)
 const sequenza = useRef(0), controller = useRef<AbortController | null>(null), prenotazione = useRef<string | null>(null), occupataRef = useRef(false)
 const [fonti, setFonti] = useState<Fonti | null>(null), [verificati, setVerificati] = useState(false)
 const archivio = useMemo(() => creaArchivioDocumentiFiscali(client), [client])
 useEffect(() => () => { controller.current?.abort(); sequenza.current++; onAnalisi(false) }, [onAnalisi])
 async function analizza(f: File, d: DocumentoFiscale | null) {
  if (occupata || occupataRef.current) return
  const seq = ++sequenza.current; controller.current?.abort(); controller.current = new AbortController(); occupataRef.current = true; setBusy(true); onAnalisi(true); setFile(f); setDocumento(d); onDocumento(null); setAnalisi(null); setFonti(null); setVerificati(false); prenotazione.current = null; onErrore('')
  try {
   const bytes = await leggiPdfSpesa(f, controller.current.signal), a = analizzaDocumentoSpesa(bytes.pagine, bytes.sha256)
   a.documentale.identita = await improntaSemanticaSpesa(a.documentale)
   const r = await client.rpc('controlla_fonti_spesa_documentale', { p_importo: a.documentale.f24?.saldo ?? a.documentale.campi.importo.valore ?? 0, p_identita: a.documentale.identita, p_sha: a.documentale.sha256 })
   if (r.error || !r.data || !['spese', 'fatture', 'pagamentiOperai', 'scadenze'].every(k => Array.isArray(r.data[k])) || typeof r.data.legacyVerificabile !== 'boolean') throw Error('Controllo fonti non disponibile')
   if (seq !== sequenza.current) return
   setFonti(r.data as Fonti); setAnalisi(a); onDocumento(d); onProposta(a)
  } catch { if (seq === sequenza.current) onErrore('Documento non analizzabile. Riprova esplicitamente o compila a mano; nessun dato è stato salvato.') }
  finally { if (seq === sequenza.current) { setBusy(false); onAnalisi(false); occupataRef.current = false } }
 }
 async function elenco() { try { setDocumenti(await archivio.elenco()) } catch { onErrore('Archivio protetto non disponibile: nessuna lettura alternativa.') } }
 async function scegli(d: DocumentoFiscale) { try { await analizza(await archivio.leggiPdf(d), d) } catch { onErrore('Documento non disponibile per questa impresa.') } }
 useImperativeHandle(ref, () => ({ async finalizza() {
  if (!file) return null
  if (!analisi || !fonti) throw Error('Analisi e controllo fonti non disponibili. Rimuovi il documento per compilare manualmente.')
  if (fonti.spese.some(f => f.certa && f.id !== spesaId)) throw Error('DUPLICATO RILEVATO: aprire la spesa esistente; nuova registrazione bloccata.')
  if (busy) throw Error('Attendi il completamento dell’analisi.')
  if (analisi.errori.length) throw Error('Verifica le componenti F24: la quadratura documentale non è determinabile.')
  if ((!fonti.legacyVerificabile || [...fonti.spese, ...fonti.fatture, ...fonti.pagamentiOperai, ...fonti.scadenze].length) && !verificati) throw Error('Verifica i possibili collegamenti prima di confermare. Nessuna fonte ambigua attribuita automaticamente.')
  let d = documento
  if (!d) {
   const esistenti = await archivio.elenco(), trovato = esistenti.find(x => !x.archiviata_at && ((x.sha256 === analisi.documentale.sha256 && x.caricato_at) || (x.nome_file === file.name && x.byte_size === file.size)))
   if (trovato) d = trovato
   else {
    if (!prenotazione.current) { const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(impresa + ':' + analisi.documentale.sha256))); const hex = Array.from(digest.subarray(0, 16), x => x.toString(16).padStart(2, '0')).join(''); prenotazione.current = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20)}` }
    const creato = await archivio.crea({ tipo: analisi.tipo === 'F24' ? 'F24' : 'Altro', nome: file.name, data: analisi.documentale.dataDocumento || '' }, file, prenotazione.current)
    d = creato
   }
  }
  if (!d.caricato_at) {
   try { d = await archivio.conferma(d.id) }
   catch (e) { if (!e || typeof e !== 'object' || !('code' in e) || e.code !== '22023') throw e; await archivio.carica(d, file); d = await archivio.conferma(d.id) }
  }
  setDocumento(d)
  const sessione = await client.auth.getSession(), token = sessione.data.session?.access_token
  if (!token) throw Error('Sessione titolare non disponibile.')
  const response = await fetch('/api/spese/documento/verifica', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ documento: d.id }), cache: 'no-store', signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw Error('Verifica server dei byte non confermata. Rileggi il documento senza reinviare.')
  const result = await response.json() as { documento: DocumentoFiscale; sha256: string }
  if (result.sha256 !== analisi.documentale.sha256 || result.documento.sha256 !== result.sha256 || !result.documento.sha256_verificato_at || !result.documento.impresa_id) throw Error('Impronta server diversa: operazione interrotta.')
  setDocumento(result.documento)
  if (result.documento.impresa_id !== impresa) throw Error('Impresa del documento non coerente.')
  const documentale = structuredClone(analisi.documentale)
  if (verificati) documentale.campi.controlloDuplicati = { valore: 'confermato_titolare', evidenze: [], affidabilita: 'alta' }
  return { documento: result.documento, documentale }
 } }), [file, analisi, documento, busy, client, archivio, impresa, fonti, verificati, spesaId])
 return <section className={styles.acquisizione} aria-label="Documento di spesa">
  <div className={styles.drop} onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy' }} onDrop={e => { e.preventDefault(); const files = Array.from(e.dataTransfer.files); if (files.length !== 1) { onErrore('Seleziona un PDF per questa spesa; nessun documento è stato analizzato.'); return } void analizza(files[0], null) }}>
   <strong>Trascina un PDF per compilare la spesa</strong><span>Analisi locale automatica. Puoi sempre compilare a mano.</span>
   <label className={styles.scegli}>Scegli PDF<input type="file" accept="application/pdf,.pdf" disabled={busy || occupata} onChange={e => { const f = e.target.files?.[0]; if (f) void analizza(f, null); e.target.value = '' }} /></label>
   <button type="button" disabled={busy || occupata} onClick={() => void elenco()}>Seleziona documento già archiviato</button>
  </div>
  {!!documenti.length && <div className={styles.documenti}>{documenti.filter(d => d.caricato_at && !d.archiviata_at).map(d => <div className={styles.allegato} key={d.id}><span>{d.nome_file}</span><button type="button" disabled={busy || occupata} onClick={() => void scegli(d)}>Analizza questo documento</button></div>)}</div>}
  {busy && <p role="status">Analisi PDF/OCR sul dispositivo… Nessun movimento contabile generato.</p>}
  {file && <div className={styles.allegato}><span>PDF della proposta: {file.name}{documento ? ' · documento già archiviato, da collegare alla conferma' : ' · da archiviare soltanto alla conferma'}</span><button type="button" disabled={busy || occupata} onClick={() => void analizza(file, documento)}>Analizza documento e compila</button><button type="button" disabled={busy || occupata} onClick={() => { controller.current?.abort(); sequenza.current++; setFile(null); setDocumento(null); setAnalisi(null); onDocumento(null); prenotazione.current = null }}>Rimuovi dalla proposta</button></div>}
  {file && <AnteprimaPdf file={file} key={file.name + file.size + file.lastModified} />}
  {analisi && <>
   <p role="status">{analisi.tipo} · {analisi.affidabilita === 'strutturata' ? 'Componenti riconosciute e quadrate' : 'Riconoscimento parziale'} · proposta da confermare.</p>
   {analisi.errori.map(e => <p role="alert" key={e}>{e}</p>)}
   {!!analisi.errori.length && <button type="button" disabled={busy || occupata} onClick={() => { const a = structuredClone(analisi); a.documentale.f24 = null; a.documentale.identita = ''; a.affidabilita = 'parziale'; a.errori = []; a.avvisi.push('Compilazione manuale scelta dal titolare: componenti F24 non certificate. Consulta il PDF.'); for (const k of ['importo', 'dataPagamento']) a.documentale.campi[k] = { valore: null, evidenze: [], affidabilita: 'assente' }; a.documentale.campi.stato = { valore: 'Da verificare', evidenze: [], affidabilita: 'alta' }; setAnalisi(a); onProposta(a) }}>Usa come allegato e compila manualmente</button>}
   {fonti && (!fonti.legacyVerificabile || [...fonti.spese, ...fonti.fatture, ...fonti.pagamentiOperai, ...fonti.scadenze].length > 0) && <details open><summary>Possibili collegamenti da verificare</summary>{!fonti.legacyVerificabile && <p>Fonti storiche prive di appartenenza aziendale certa: nessuna attribuzione automatica. Verifica che la spesa sia autonoma.</p>}{(['spese', 'fatture', 'pagamentiOperai', 'scadenze'] as const).map(tipo => fonti[tipo].filter(f => tipo !== 'spese' || f.id !== spesaId).map(f => <SegnalazioneDuplicato certo={tipo === 'spese' && f.certa === true} key={`${tipo}:${f.id}`}><span>{tipo}: {f.descrizione || f.numero || 'Movimento con importo compatibile'} {f.certa ? '· stessa fonte/obbligazione' : '· corrispondenza da verificare'}</span> <button type="button" disabled={occupata} onClick={() => onFonte(tipo, f.id)}>{tipo === 'spese' ? 'Apri e integra la spesa esistente' : 'Collega senza nuovo conteggio'}</button></SegnalazioneDuplicato>))}<label className={styles.checkbox}><input type="checkbox" checked={verificati} onChange={e => setVerificati(e.target.checked)} /><span>Ho verificato le fonti proposte: questa conferma non duplica pagamenti o obbligazioni.</span></label></details>}
   {analisi.documentale.f24 && <p>Debiti {(analisi.documentale.f24.debiti / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })} · Crediti {(analisi.documentale.f24.crediti / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })} · Saldo {(analisi.documentale.f24.saldo / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })}. Le componenti non vengono sommate di nuovo. Nessuna deducibilità presunta.</p>}
   {analisi.documentale.f24 && <details><summary>Componenti estratte dal PDF</summary>{analisi.documentale.f24.componenti.map((c, n) => <p key={n}>{c.sezione} · {c.sede ? `Sede/codice ${c.sede} · ` : ''}{c.causale ? `Causale ${c.causale} · ` : `Codice ${c.codice} · `}{c.identificativo ? `Estremi ${c.identificativo} · ` : ''}Periodo {c.periodoDal && c.periodoAl ? `${c.periodoDal.split('-').reverse().join('/')} – ${c.periodoAl.split('-').reverse().join('/')} (precisione mensile)` : c.anno || 'non determinato'} · Debito {(c.debito / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })} · Credito {(c.credito / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })}</p>)}</details>}
   {analisi.documentale.campi.periodoDalMese?.valore && analisi.documentale.campi.periodoAlMese?.valore && <div><p>Periodo contributivo estratto (mese/anno): {String(analisi.documentale.campi.periodoDalMese.valore).split('-').reverse().join('/')} – {String(analisi.documentale.campi.periodoAlMese.valore).split('-').reverse().join('/')}. Nessun giorno specifico documentato.</p><button type="button" disabled={busy || occupata} onClick={() => {
    const intervallo = intervalloMensile(String(analisi.documentale.campi.periodoDalMese.valore), String(analisi.documentale.campi.periodoAlMese.valore))
    if (!intervallo) return
    const a = structuredClone(analisi)
    for (const k of ['dal', 'al'] as const) a.documentale.campi[k] = { valore: intervallo[k], origine: 'calcolato', affidabilita: 'alta', evidenze: a.documentale.campi[k === 'dal' ? 'periodoDalMese' : 'periodoAlMese'].evidenze }
    a.documentale.campi.periodoGestionaleConfermato = { valore: 'mesi_confermati_titolare', origine: 'confermato', affidabilita: 'alta', evidenze: [] }; setAnalisi(a); onProposta(a)
   }}>Conferma i mesi come periodo gestionale completo</button></div>}
   <details><summary>Campi da verificare e provenienza</summary>{Object.entries(analisi.documentale.campi).map(([nome, c]) => <p key={nome}><strong>{nome}</strong>: {c.valore === null ? 'Non determinabile' : typeof c.valore === 'number' && ['importo', 'debiti', 'crediti'].includes(nome) ? (c.valore / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' }) : String(c.valore)} · {nome === 'categoria' || nome === 'descrizione' ? 'Proposta interpretativa' : nome === 'periodoGestionaleConfermato' ? 'Confermato dal titolare' : c.origine === 'calcolato' ? 'Calcolato dalle componenti o dai mesi confermati' : c.evidenze.length ? 'Estratto dal documento' : 'Valore derivato o da verificare'} · {c.affidabilita}. {c.evidenze.map(e => `${e.pagina ? `Pagina ${e.pagina}, ` : ''}${e.provenienza}: ${e.testo}`).join(' / ')}</p>)}{analisi.avvisi.map(a => <p key={a}>{a}</p>)}<button type="button" disabled={busy || occupata} onClick={() => onProposta(analisi, true)}>Usa anche i valori incerti dopo verifica</button></details>
  </>}
 </section>
})
export default AcquisizioneSpesa

function AnteprimaPdf({ file }: { file: File }) {
 const canvas = useRef<HTMLCanvasElement>(null), [pagina, setPagina] = useState(1), [totale, setTotale] = useState(0), [aperta, setAperta] = useState(false), [errore, setErrore] = useState('')
 useEffect(() => {
  if (!aperta) return
  let annullata = false, distruggi: (() => Promise<void>) | undefined
  void (async () => {
   const pdfjs = await import('pdfjs-dist/build/pdf.min.mjs')
   pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'
   const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, verbosity: 0 }); distruggi = () => task.destroy()
   if (annullata) { await task.destroy(); return }
   const pdf = await task.promise; if (annullata) return
   setTotale(pdf.numPages)
   const page = await pdf.getPage(pagina), viewport = page.getViewport({ scale: Math.min(1.5, 1200 / page.getViewport({ scale: 1 }).width) }), element = canvas.current, context = element?.getContext('2d')
   if (!element || !context || annullata) return
   element.width = Math.ceil(viewport.width); element.height = Math.ceil(viewport.height)
   await page.render({ canvas: element, canvasContext: context, viewport }).promise
  })().catch(() => { if (!annullata) setErrore('Anteprima non disponibile: verifica il PDF originale prima di confermare.') })
  return () => { annullata = true; void distruggi?.() }
 }, [file, pagina, aperta])
 return <details onToggle={e => setAperta(e.currentTarget.open)}><summary>Anteprima PDF</summary>{errore ? <p role="alert">{errore}</p> : <canvas ref={canvas} aria-label={'Anteprima pagina ' + pagina} style={{ maxWidth: '100%', height: 'auto', display: 'block' }} />}<div><button type="button" disabled={pagina <= 1} onClick={() => setPagina(n => n - 1)}>Pagina precedente</button> <span>Pagina {pagina} di {totale || '…'}</span> <button type="button" disabled={pagina >= totale} onClick={() => setPagina(n => n + 1)}>Pagina successiva</button></div></details>
}
