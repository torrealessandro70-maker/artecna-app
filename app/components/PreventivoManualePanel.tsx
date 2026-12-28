'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import QuadernoPreventivoPanel, { type FonteQuadernoPreventivo } from './QuadernoPreventivoPanel'
import StampaBozzaPreventivo from './StampaBozzaPreventivo'
import { IconaApp } from '../design/IconaApp'
import { leggiFonteQuadernoPreventivo } from '../engines/preventivo-generation/fonte-quaderno'
import { generaDaQuaderno } from '../engines/preventivo-generation/da-quaderno'
import { separaRipetizioni } from '../engines/preventivo-generation/doppioni'
import { miglioraDescrizione, avvisoPrezzo } from '../engines/preventivo-generation/strumenti-revisione'
import { creaConfrontoMemoria } from '../engines/price-resolution/revisione-ai'
import type { SupabaseClient } from '@supabase/supabase-js'
import VariantePreventivoIntegrativoPanel from './VariantePreventivoIntegrativoPanel'
import RevisionePreventivoAiPanel from './RevisionePreventivoAiPanel'
import { leggiMemoriaPrezziPreventivo } from '../engines/preventivo-generation/memoria-prezzi'
import { leggiStoricoPrezzi } from '../engines/price-resolution/storico-prezzi'
import type { PriceKnowledgeItem } from '../engines/price-resolution/types'
import { numeroRevisione, salvaVersione } from '../engines/preventivo/salvataggio'
import type { PreventivoCantiere } from '../types'
import { validaManuale, type VoceManuale } from '../engines/preventivo-generation/manuale'

export type DocumentoManuale = { id: string; cliente_ai?: string; cantiere: string; cantiere_id?: string | null; nome_file: string
  data_preventivo: string; descrizione_ai: string; json_voci_ai: VoceManuale[]; origine_ai: false; natura?: PreventivoCantiere['natura']; approvato?: boolean }
type Cantiere = { id?: string; nome: string; cliente?: string | null }
type Props = { db: SupabaseClient; cantieri: readonly Cantiere[]; iniziale?: DocumentoManuale; cantiereId?: string
  daStrumenti?: boolean; fonteIniziale?: FonteQuadernoPreventivo | null; onOccupata?: (occupata: boolean) => void
  chiudi: () => void; salvato: (documento?: PreventivoCantiere) => void | Promise<void>; excel: (documento: PreventivoCantiere & { id: string }) => unknown | Promise<unknown> }
export default function PreventivoManualePanel({ db, cantieri, iniziale, cantiereId, chiudi, salvato, excel, daStrumenti, fonteIniziale, onOccupata }: Props) {
  const [fonte, setFonte] = useState(fonteIniziale)
  const progettoId = fonte?.id || iniziale?.json_voci_ai[0]?.quaderno_preventivo_id
  const assistito = !!(daStrumenti || progettoId)
  const [apriQuaderno, setApriQuaderno] = useState(false)
  const revisione = useRef<HTMLDivElement>(null)
  const [suggerimenti, setSuggerimenti] = useState<VoceManuale[] | null>(null)
  const [avvisi, setAvvisi] = useState<string[]>([])
  const [originali, setOriginali] = useState<VoceManuale[]>(iniziale?.json_voci_ai || [])
  const controller = useRef<AbortController | null>(null)
  const [tipo, setTipo] = useState<'contrattuale' | 'integrativo'>('contrattuale')
  const [varianti, setVarianti] = useState<{ id: string; titolo: string }[]>([])
  const [variante, setVariante] = useState('')
  const [memoriaRiservata, setMemoriaRiservata] = useState(false)
  const [id] = useState(() => iniziale?.id || crypto.randomUUID())
  const [cliente, setCliente] = useState(iniziale?.cliente_ai || cantieri.find(c => c.id === cantiereId)?.cliente || '')
  const [cantiere, setCantiere] = useState(iniziale?.cantiere_id || cantiereId || '')
  const [titolo, setTitolo] = useState(iniziale?.nome_file || fonteIniziale?.titolo || 'Preventivo manuale')
  const [data, setData] = useState(iniziale?.data_preventivo || new Date().toLocaleDateString('sv-SE'))
  const [descrizione, setDescrizione] = useState(iniziale?.descrizione_ai || '')
  const [voci, setVoci] = useState<VoceManuale[]>(iniziale?.json_voci_ai || [])
  const [prezzi, setPrezzi] = useState<PriceKnowledgeItem[]>([]), [memoria, setMemoria] = useState<PriceKnowledgeItem[]>([]), [storico, setStorico] = useState<PriceKnowledgeItem[]>([])
  const [errore, setErrore] = useState(''), [pronto, setPronto] = useState(false), [busy, setBusy] = useState(false)
  const persistito = useRef<(PreventivoCantiere & { id: string }) | null>(iniziale || null)
  const [incerto, setIncerto] = useState(false)
  const inCorso = useRef(false)
  const confronto = useMemo(() => creaConfrontoMemoria(memoria), [memoria])
  useEffect(() => () => controller.current?.abort(), [])
  useEffect(() => { onOccupata?.(busy) }, [busy, onOccupata])
  useEffect(() => {
    let attivo = true
    const pagine = async (tabella: string) => {
      if (tabella === 'memoria_prezzi') {
        const memoria = await leggiMemoriaPrezziPreventivo(db)
        if (attivo) setMemoriaRiservata(!memoria.autorizzata)
        return memoria.righe
      }
      const righe: PriceKnowledgeItem[] = []
      for (let from = 0; ; from += 500) {
        const r = await db.from(tabella).select('*').order(tabella === 'prezzi_lavorazioni' ? 'codice' : 'creato_il').range(from, from + 499)
        if (r.error) throw Error('Riferimenti prezzi non disponibili')
        righe.push(...r.data); if (r.data.length < 500) return righe
      }
    }
    void Promise.all([pagine('prezzi_lavorazioni'), pagine('memoria_prezzi'), leggiStoricoPrezzi(db)]).then(([p, m, s]) => {
      if (attivo) { setPrezzi(p); setMemoria(m); setStorico(s); setPronto(true) }
    }).catch(() => { if (attivo) setErrore('Riferimenti prezzi non disponibili; chiudi e riprova prima di compilare.') })
    return () => { attivo = false }
  }, [db])
  useEffect(() => {
    const proteggi = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', proteggi); return () => window.removeEventListener('beforeunload', proteggi)
  }, [])
  useEffect(() => {
    let attivo = true
    if (tipo !== 'integrativo' || !cantiere) return
    void db.from('varianti_cantiere').select('id,titolo').eq('cantiere_id', cantiere).eq('stato', 'bozza').order('id').then(r => {
      if (attivo) { if (r.error) setErrore('Varianti non disponibili'); else setVarianti(r.data || []) }
    })
    return () => { attivo = false }
  }, [db, cantiere, tipo])
  async function assistenza(azione: (signal: AbortSignal) => Promise<void>) {
    if (inCorso.current || incerto) return
    const richiesta = new AbortController()
    controller.current = richiesta
    inCorso.current = true
    setBusy(true)
    setErrore('')
    try {
      await azione(richiesta.signal)
    } catch (e) {
      if (!richiesta.signal.aborted) setErrore(e instanceof Error ? e.message : 'Operazione non riuscita. Riprova.')
    } finally {
      inCorso.current = false
      controller.current = null
      if (!richiesta.signal.aborted) setBusy(false)
    }
  }

  function genera() {
    if (!fonte?.testo.trim()) return
    void assistenza(async signal => {
      setSuggerimenti(null)
      setAvvisi([])
      const verifica = () => leggiFonteQuadernoPreventivo(db, fonte.id, fonte.updated_at, () => !signal.aborted)
      const appunti = await verifica()
      const proposta = await generaDaQuaderno(appunti, prezzi, memoria, storico, signal)
      await verifica()
      if (signal.aborted) return
      setAvvisi(proposta.avvisi)
      // Non sostituire mai le voci già compilate, neppure dopo aver riaperto il Quaderno.
      if (voci.length || persistito.current || originali.length) {
        setSuggerimenti(proposta.voci)
      } else {
        const { distinte, daConfrontare } = separaRipetizioni(proposta.voci)
        setOriginali(distinte)
        setVoci(distinte)
        setSuggerimenti(daConfrontare.length ? daConfrontare : null)
      }
      requestAnimationFrame(() => revisione.current?.scrollIntoView({ block: 'start' }))
    })
  }

  function migliora(indice: number, applica?: (testo: string) => void) {
    return assistenza(async signal => {
      const testo = await miglioraDescrizione(voci[indice].descrizione, signal)
        .catch(() => { throw Error('Nessuna riscrittura affidabile. Testo originale mantenuto.') })
      if (!signal.aborted && window.confirm('Usare questa descrizione?\n\n' + testo)) applica?.(testo)
    })
  }

  function documento(): DocumentoManuale {
    return { id, cliente_ai: cliente.trim(), cantiere_id: cantiere || null,
      cantiere: cantieri.find(c => c.id === cantiere)?.nome || cliente.trim(), nome_file: titolo.trim(),
      data_preventivo: data, descrizione_ai: descrizione, json_voci_ai: voci, origine_ai: false }
  }
  async function salva(esporta = false) {
    if (inCorso.current || incerto) return
    try { validaManuale(voci); if (!cliente.trim() || !titolo.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(data)) throw Error('Completa Cliente, Titolo e Data') }
    catch (e) { setErrore(e instanceof Error ? e.message : 'Dati incompleti'); return }
    inCorso.current = true; setBusy(true); setErrore('')
    try {
      const { cliente_ai, cantiere, cantiere_id, nome_file, data_preventivo, descrizione_ai, json_voci_ai } = documento()
      // Riferimento per la riapertura dal Registro. Nessuna copia degli appunti o degli allegati.
      const righe = progettoId ? json_voci_ai.map((voce, i) => {
        const riga = { ...voce }
        if (i === 0) riga.quaderno_preventivo_id = progettoId
        else delete riga.quaderno_preventivo_id
        return riga
      }) : json_voci_ai
      const confermato = await salvaVersione(db, persistito.current, {
        cliente_ai, cantiere, cantiere_id, nome_file, data_preventivo, descrizione_ai, json_voci_ai: righe, note: descrizione,
      }, id)
      persistito.current = confermato
      const messaggio = 'Revisione ' + numeroRevisione(confermato) + ' salvata nel Registro.'
      setErrore(messaggio)
      try {
        if (esporta && !await excel(confermato)) setErrore(messaggio + ' Excel non generato.')
        await salvato(confermato)
      } catch {
        setErrore(messaggio + ' Verifica il file e aggiorna il Registro.')
      }
    } catch (e) { setIncerto(true); setErrore(e instanceof Error ? e.message : 'Salvataggio non confermato') }
    finally { inCorso.current = false; setBusy(false) }
  }
  return <section data-guida-scope="pr-manuale" className="qw-surface" aria-label={progettoId ? 'Revisione da Quaderno' : 'Nuovo preventivo manuale'}>
    {!daStrumenti && <h3>{progettoId ? 'Preventivo da Quaderno' : iniziale ? 'Modifica preventivo manuale' : 'Nuovo preventivo manuale'}</h3>}
    {apriQuaderno && progettoId && <QuadernoPreventivoPanel progettoId={progettoId} onChiudi={() => setApriQuaderno(false)}
      onSviluppa={aggiornata => {
        setFonte(aggiornata)
        setSuggerimenti(null)
        setAvvisi([])
        setErrore('')
        setApriQuaderno(false)
      }} />}
    <fieldset disabled={busy || incerto || apriQuaderno} style={assistito ? { border: 'none', padding: 0, margin: 0 } : undefined}>
      {progettoId && <div style={{ display: 'grid', justifyItems: 'start', gap: 8, marginBottom: 16, overflowWrap: 'anywhere' }}>
        <button data-guida="pr-apri-quaderno" type="button" onClick={() => setApriQuaderno(true)}><IconaApp nome="NotebookPen" /> Apri Quaderno</button>
        {fonte ? <>
          <details><summary data-guida="pr-appunti">Appunti · {fonte.titolo}</summary><p style={{ whiteSpace: 'pre-wrap' }}>{fonte.testo || 'Nessun appunto scritto.'}</p></details>
          {fonte.testo.trim() && <button data-guida="pr-genera" type="button" data-visual-action="primary" onClick={genera}>
            <IconaApp nome="Sparkles" /> {voci.length || originali.length ? 'Suggerisci altre voci dal Quaderno' : 'Genera preventivo con AI'}
          </button>}
          {busy && <p role="status">Operazione in corso…</p>}
          <p>{fonte.testo.trim()
            ? 'L’AI usa gli appunti scritti e le tariffe pertinenti. Controlla quantità e prezzi prima di salvare nel Registro.'
            : 'Per usare l’AI, apri il Quaderno e scrivi lavori e misure. Puoi anche inserire le voci manualmente.'}</p>
        </> : <p>Per nuovi suggerimenti apri il Quaderno e scegli «Salva e vai al preventivo». Le tue voci restano in bozza.</p>}
      </div>}
      <label>Cliente <input data-guida="pr-cliente" value={cliente} onChange={e => setCliente(e.target.value)} /></label>
      <label>Cantiere <select data-guida="pr-cantiere" value={cantiere} onChange={e => { if (variante && !window.confirm("Cambiare Cantiere e chiudere la revisione Integrativo non salvata?")) return; setCantiere(e.target.value); setVariante(''); setVarianti([]); const c = cantieri.find(c => c.id === e.target.value); if (c?.cliente) setCliente(c.cliente) }}><option value="">Non ancora assegnato</option>{cantieri.filter(c => c.id).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
      <label>Titolo <input data-guida="pr-titolo" value={titolo} onChange={e => setTitolo(e.target.value)} /></label>
      <label>Data <input data-guida="pr-data" type="date" value={data} onChange={e => setData(e.target.value)} /></label>
      {!assistito && <label>Tipo <select data-guida="pr-tipo" disabled={!!iniziale || voci.length > 0} value={tipo} onChange={e => setTipo(e.target.value as 'contrattuale' | 'integrativo')}><option value="contrattuale">Contrattuale</option><option value="integrativo">Integrativo</option></select></label>}
      {tipo === 'integrativo' && <div><p>Seleziona la Variante bozza: contratto, genealogia e residui vengono riletti dal percorso Step 5. Cliente, titolo e data sono confermati nella revisione Integrativo.</p>
        <label>Variante <select data-guida="pr-scelta-variante" value={variante} onChange={e => { if (!variante || window.confirm("Cambiare Variante e scartare la revisione non salvata?")) setVariante(e.target.value) }}><option value="">Seleziona una Variante bozza</option>{varianti.map(v => <option key={v.id} value={v.id}>{v.titolo}</option>)}</select></label>
        {variante && <VariantePreventivoIntegrativoPanel key={variante} supabase={db} soloManuale metadatiManuali={{ cliente, titolo, data }} varianteId={variante} onSalvato={() => { void salvato() }} />}
        <button data-guida="pr-chiudi" type="button" onClick={() => { if (window.confirm('Chiudere il preventivo?')) chiudi() }}>Chiudi</button>
      </div>}
      {progettoId && <div ref={revisione} style={{ scrollMarginTop: 16 }} />}
      {avvisi.map(a => <p role="status" key={a}>{a}</p>)}
      {memoriaRiservata && <p role="status">Memoria prezzi riservata al titolare autorizzato. Restano disponibili prezzario e voci libere.</p>}
      {errore && <p role="status">{errore}</p>}
      {!pronto && !errore && <p>Caricamento riferimenti prezzi…</p>}
      {pronto && tipo === 'contrattuale' && <RevisionePreventivoAiPanel manuale assistenzaManuale={assistito}
        strumentiBozza={suggerimenti ? { voci: suggerimenti } : undefined}
        confermaInCorso={busy || incerto || apriQuaderno} messaggioAi={assistito ? '' : 'Preventivo compilato manualmente'} descrizionePreventivoAi={descrizione} setDescrizionePreventivoAi={setDescrizione}
        vociPreventivoAi={voci} setVociPreventivoAi={setVoci} vociPreventivoAiOriginali={originali}
        prezziRiferimento={prezzi} memoriaRiferimento={memoria} storicoRiferimento={storico} calcolaMediaPrezziSimili={assistito ? confronto : () => null} verificaPrezzoAnomalo={avvisoPrezzo}
        formatMoney={v => Number(v).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })} miglioraVocePreventivoAi={migliora} salvaInMemoriaPrezzi={() => {}}
        salvaRevisionePreventivoAi={() => salva()} generaExcelDefinitivoPreventivoAi={() => salva(true)}
        preventivoRegistroCantiere={documento().cantiere} setMostraRevisionePreventivoAi={v => { if (!v && window.confirm('Chiudere il preventivo? Le modifiche non salvate saranno perse.')) chiudi() }}
        excelTable={{ borderCollapse: 'collapse' }} excelTh={{ padding: 8 }} excelTd={{ padding: 8 }} buttonPrimary={{ padding: 8 }} buttonSecondary={{ padding: 8 }} />}
      {assistito && errore && voci.length > 0 && <p>{errore}</p>}
    </fieldset>
    {assistito && pronto && <StampaBozzaPreventivo nome={cliente} titolo={titolo} data={data} voci={voci} />}
    {!pronto && !daStrumenti && <button data-guida="pr-chiudi" type="button" onClick={chiudi}>Chiudi</button>}
  </section>
}
