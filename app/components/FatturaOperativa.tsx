'use client'

import {useChiamate, type OpzioneRiga} from '../hooks/useChiamate'
import { anteprimaPersonale, salvaSelezionePrivata, suggerimentiPrivati, type AnteprimaPersonale } from '../engines/fatture/selezionePersonale'
import { ripartoAcquisti } from '../engines/fatture/ripartoAcquisti'
import EditorSpesaPersonale from './EditorSpesaPersonale'
import { attiva, leggiPersonali, nomeUso, salvaPersonale, type SceltaPersonale, type SpesaPersonale, type AttesaPersonale } from '../engines/fatture/spesePersonali'
import { CATEGORIE_FATTURA, type CategoriaFattura } from './categorieFattura'
import { opzioniCantieriFattura } from './OpzioniCantieriFattura'
import { IconaApp } from '../design/IconaApp'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { LIMITE_MEZZO, VOCI_SPESE, leggiSpesa, riferimentoSpesa, voceSpesa, type VoceSpesa } from '../engines/fatture/speseMezzi'
import { completaUnita } from '../engines/fatture/aperturaFornitore'
import { supabase } from '../../lib/supabaseClient'
import { coperturaStorico, leggiStoricoCompleto } from '../engines/economia/storicoAssegnazioniFattura'
import type { AssegnazioneMateriale } from '../engines/economia/fattureMateriali'
import type { DocumentoOperativo } from './InviaMaterialiFatturaEconomia'
import { assegnaMaterialiImpresa, assegnaMaterialiCantiere, inviaMaterialiFattura, leggiContestoMateriali, leggiRaccolteMateriali, verificaRigheMateriali, motivoNonSelezionabile, motivoNonTrasferibile, motivoQuantita, unitaEconomiaValida, uuidFattura, statoRigaMateriale, etichettaStatoFattura, valoriEconomiaFattura, messaggioAssegnazione, type ContestoMateriali, type DestinazioneMateriale, type RaccoltaMateriali, type RigaMaterialeFattura, type DisponibilitaMateriale, type StatoFattura } from '../engines/economia/fattureMateriali'

type Config = { destinazione: DestinazioneMateriale; cantiere: string; raccolta: string; categoria: Exclude<CategoriaFattura, 'materiale_cantiere'> | VoceSpesa['id']; mezzo: string; integra: boolean }
const initial: Config = { destinazione: 'economia', cantiere: '', raccolta: '', categoria: 'attrezzo_ditta', mezzo: '', integra: false }
const key = (c: Config) => [c.destinazione, c.destinazione === 'impresa' ? '' : c.cantiere, c.destinazione === 'economia' ? c.raccolta : ''].join('|')
const complete = (c: Config) => c.destinazione === 'impresa' || (uuidFattura(c.cantiere) && (c.destinazione !== 'economia' || uuidFattura(c.raccolta)))
const signature = (d: DocumentoOperativo) => JSON.stringify(d.righe.map(r => [r.id, r.categoria_economica || null, r.cantiere || null]).sort((a,b) => String(a[0]).localeCompare(String(b[0]))))
const savedSelection = (previous: string | null, d: DocumentoOperativo, ids: string[]) => {
  const rows = new Map<string, unknown[]>(JSON.parse(previous || '[]').map((r: unknown[]) => [String(r[0]), r]))
  for (const r of d.righe) if (r.id && ids.includes(r.id)) rows.set(r.id, [r.id, r.categoria_economica || null, r.cantiere || null])
  return JSON.stringify([...rows.values()].sort((a,b)=>String(a[0]).localeCompare(String(b[0]))))
}
function historicalRowIds(error: unknown): string[] {
  if (!error || typeof error !== 'object') return []
  const value = error as Record<string, unknown>
  const rpc = value.diagnosticaRpc && typeof value.diagnosticaRpc === 'object' ? value.diagnosticaRpc as Record<string, unknown> : value
  if (rpc.code !== '23514' || typeof rpc.message !== 'string' || !/cost[oi] storic[oi]/i.test(rpc.message) || typeof rpc.details !== 'string') return []
  return [...new Set(Array.from(rpc.details.matchAll(/\briga_fattura_id\s*=\s*([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?![0-9a-f-])/gi), m=>m[1].toLowerCase()))]
}
const historicalMessage = 'Questa voce risulta già contabilizzata nel vecchio sistema.'
const historicalAction = 'Deseleziona la riga per continuare con le altre oppure riconciliala separatamente.'
const quantitative = (c: string | null | undefined) => ['materiale_cantiere', 'attrezzo_ditta', 'magazzino'].includes(c || '')
const soloDocumento = (categoria?: string | null) => categoria === 'spesa_generale' || categoria === 'storno_escluso'
const num = (v: unknown) => v == null || v === '' ? '—' : String(v).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '').replace('.', ',')
const euro = (v: unknown) => v == null || v === '' ? '—' : Number(v).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
const categoryFor = (c: Config) => c.destinazione !== 'impresa' ? 'materiale_cantiere' : voceSpesa(c.categoria) ? 'spesa_generale' : c.categoria
function OpzioniCategoria({ costoSalvato, bloccaDocumento, bloccaMezzi }: {
  costoSalvato: boolean; bloccaDocumento: boolean; bloccaMezzi: boolean
}) {
  return <>
    {CATEGORIE_FATTURA.map(({ categoria, nome }) =>
      <option key={categoria} value={categoria} disabled={(costoSalvato && categoria !== 'spesa_generale') || (bloccaDocumento && soloDocumento(categoria))}>
        {nome}
      </option>
    )}
    {['Mezzi', 'Manutenzioni'].map(gruppo => <optgroup key={gruppo} label={gruppo} disabled={bloccaMezzi}>
      {VOCI_SPESE.filter(v => v.gruppo === gruppo).map(v => <option key={v.id} value={v.id}>{v.nome}</option>)}
    </optgroup>)}
  </>
}
const cell = { padding: 6, border: '1px solid var(--ao-divider)', verticalAlign: 'top' as const }
const pezzi = 'Pz'
const unitaOperativa = (valore: string) => valore.trim().toUpperCase() === 'PZ' ? pezzi : valore
const standardUnits = [pezzi, 'CAD', 'NR', 'KG', 'ML', 'MT', 'MQ', 'MC']
const unitOptions = (...values: (string | null | undefined)[]) => [...new Set([...standardUnits, ...values.filter((value): value is string => typeof value === 'string' && !!unitaEconomiaValida(value)).map(unitaOperativa)])]
const input = { border: '1px solid var(--ao-border)', color: 'var(--ao-text)', backgroundColor: 'var(--ao-surface)', borderRadius: 4, padding: 5, maxWidth: '100%' }
type StepState = 'attesa' | 'corso' | 'completato' | 'errore'
const stepNames = ['Validazione', 'Salvataggio classificazione', 'Rilettura dati', 'Assegnazione', 'Aggiornamento stato']

// Lo storico è di sola lettura. Non precompila mai la destinazione del residuo.
function useStoricoVisibile(fatturaId: string, accesso: string, base: ContestoMateriali | null) {
  const [lettura, ricevi] = useState<{
    fatturaId: string; accesso: string; base: ContestoMateriali; storico: ContestoMateriali['storico']
  }>()
  const integra = useMemo(() => !!base && Object.entries(base.disponibilita).some(([id, d]) => {
    if (d.quantita_assegnata_impresa !== undefined) {
      return !!accesso && (Number(d.quantita_assegnata_economia) > 0 || Number(d.quantita_assegnata_cantiere) > 0)
    }
    return Number(d.quantita_assegnata) > 0 && coperturaStorico(d, base.storico[id]?.assegnazioni ?? []) !== 'completo'
  }), [base, accesso])
  useEffect(() => {
    if (!base || !integra) return
    const controllo = new AbortController()
    const mostra = (storico: ContestoMateriali['storico']) => {
      if (!controllo.signal.aborted) ricevi({ fatturaId, accesso, base, storico })
    }
    void leggiStoricoCompleto(supabase, fatturaId, accesso, base, controllo.signal)
      .then(mostra, () => mostra(base.storico))
    return () => controllo.abort()
  }, [fatturaId, accesso, base, integra])
  const attuale = lettura?.fatturaId === fatturaId && lettura.accesso === accesso && lettura.base === base
  return { storico: attuale ? lettura.storico : base?.storico, inLettura: integra && !attuale }
}

function nomeDestinatario(a: AssegnazioneMateriale) {
  if (a.destinazione === 'impresa') return a.categoria === 'magazzino' ? 'Magazzino' : 'Attrezzi ditta'
  return a.cantiere?.trim() || 'Nome cantiere non disponibile'
}

function RiferimentiAssegnati({ quote, disponibilita, inLettura }: {
  quote: AssegnazioneMateriale[]; disponibilita: DisponibilitaMateriale | undefined; inLettura: boolean
}) {
  const copertura = coperturaStorico(disponibilita, quote)
  return <div style={{display:'grid',gap:6,overflowWrap:'anywhere',lineHeight:1.4}}>
    {quote.map(a => <div key={a.destinazione + a.id}>
      <strong>{nomeDestinatario(a)}</strong>
      {a.destinazione === 'economia' && <div>Raccolta Economia · {a.raccolta?.trim() || 'Titolo non disponibile'}</div>}
      <div>{num(a.quantita)} {a.unita_misura}</div>
    </div>)}
    {copertura !== 'completo' && <small>{inLettura ? 'Lettura assegnazioni…' :
      copertura === 'parziale' ? 'Storico parziale · Alcune quote non sono visibili' : 'Dettaglio assegnazione non disponibile'}</small>}
  </div>
}

type Props = { fatturaId: string; cantieri: { id?: string; nome?: string; destinazione_amministrativa?: 'cantiere_lavori' | 'archivio_acquisti_personali' | null }[]; documento: DocumentoOperativo; onAggiornamentoFattura?: () => void | Promise<void>; onDisponibilita?: (v: { fatturaId: string; righe: Record<string, DisponibilitaMateriale> }) => void }
export default function FatturaOperativa({ fatturaId, cantieri, documento, onAggiornamentoFattura, onDisponibilita }: Props) {
  const opzioniPerId = useMemo(() => opzioniCantieriFattura(cantieri.filter(c => uuidFattura(c.id)), 'id'), [cantieri])
  const opzioniPerNome = useMemo(() => opzioniCantieriFattura(cantieri, 'nome'), [cantieri])
  // La scheda è montata per fattura. Un aggiornamento delle opzioni non deve
  // riaprire il documento né azzerare le scelte già fatte dall’utente.
  const [righeIniziali] = useState(() => documento.righe)
  const [accessiIniziali] = useState(() => cantieri.flatMap(c => c.id && uuidFattura(c.id) ? [c.id] : []))
  const [righe, setRighe] = useState<DocumentoOperativo['righe']>([]), [configs, setConfigs] = useState<Record<string, Config>>({})
  const [defaultConfig, setDefaultConfig] = useState<Config>(initial), [unitaDefault, setUnitaDefault] = useState(pezzi)
  const [unita, setUnita] = useState<Record<string,string>>({}), [quantita, setQuantita] = useState<Record<string,string>>({}), [selected, setSelected] = useState<string[]>([])
  const [globalContext, setGlobalContext] = useState<ContestoMateriali | null>(null), [contexts, setContexts] = useState<Record<string,ContestoMateriali>>({}), [raccolte, setRaccolte] = useState<Record<string,RaccoltaMateriali[]>>({})
  const accessoStorico = cantieri.find(c => uuidFattura(c.id))?.id ?? ''
  const visibile = useStoricoVisibile(fatturaId, accessoStorico, globalContext)
  const [stato, setStato] = useState<StatoFattura | null>(null), [confirmed, setConfirmed] = useState<string | null>(null), [saved, setSaved] = useState<string | null>(null)
  const [busy, setBusy] = useState(false), [loading, setLoading] = useState(true), [error, setError] = useState(''), [message, setMessage] = useState('')
  const [timeline, setTimeline] = useState<StepState[]>([])
  const [serverBlocks, setServerBlocks] = useState<Record<string,{fingerprint:string;message:string;storico?:boolean}>>({})
  const rowElements = useRef<Record<string, HTMLTableRowElement | null>>({})
  function step(index: number, state: StepState) { setTimeline(old => old.map((v,i) => i === index ? state : v)) }
  function clearBlocks(ids: string[]) { setServerBlocks(old=>Object.fromEntries(Object.entries(old).filter(([id,b])=>b.storico||!ids.includes(id)))) }
  function markHistorical(error: unknown) {
    const ids=historicalRowIds(error).filter(id=>righe.some(r=>r.id?.toLowerCase()===id))
    if(ids.length)setServerBlocks(old=>({...old,...Object.fromEntries(ids.map(id=>{const visibleId=righe.find(r=>r.id?.toLowerCase()===id)!.id!;return [visibleId,{fingerprint:'',message:'Costo storico già presente',storico:true}]}))}))
    return ids.length>0
  }
  function showRow(id: string) { rowElements.current[id]?.scrollIntoView({block:'nearest',behavior:'smooth'}) }
  const lock = useRef(false), active = useRef(true), epoch = useRef(0), manualUnits = useRef(new Set<string>()), requests = useRef<Record<string,{signature:string; id:string}>>({})
  const callbacks = useRef({ onAggiornamentoFattura, onDisponibilita }); callbacks.current = { onAggiornamentoFattura, onDisponibilita }
  const elencoMezzi = useId()
  const righeDocumento = new Map(documento.righe.map(r => [r.id, r]))
  const originali = useMemo(() => new Map(righe.map(r => [r.id, r])), [righe])
  const cat = (id: string) => righeDocumento.get(id)?.categoria_economica
  const registrate = new Map<string, [string, string | null, string | null]>(
    JSON.parse(saved || '[]').map((r: [string, string | null, string | null]) => [r[0], r])
  )
  const [indicePersonale, setIndicePersonale] = useState<Map<string,SpesaPersonale>>()
  const [editor,setEditor] = useState<{ attesa: AttesaPersonale; assegnata: string; suggerimento: string; descrizione: string; esistente?: SpesaPersonale }>()
  const chiamate=useChiamate()
  const archivio = indicePersonale ?? documento.personali
  const [modalita, setModalita] = useState<'libera'|'personale'|'assegnazione'>('libera')
  const modoPrivato = modalita === 'personale'
  const [nomePrivato, setNomePrivato] = useState<string>()
  const [anteprima, setAnteprima] = useState<AnteprimaPersonale & {
    singola: boolean; bozze: string[]; firma: string
  }>()
  const [verificaIncompleta, setVerificaIncompleta] = useState(false)
  const elencoPrivati = useId()
  const nomiPrivati = useMemo(() => suggerimentiPrivati(cantieri, archivio), [cantieri, archivio])
  const riferimentoPrivato = nomePrivato ?? nomiPrivati.suggerimento
  const personale = (id:string) => attiva(archivio?.get(id))
  useEffect(()=>{
    const ricarica=()=>{setIndicePersonale(undefined);setConfirmed(null)}
    window.addEventListener('artecna:materiali-intervento',ricarica)
    return ()=>window.removeEventListener('artecna:materiali-intervento',ricarica)
  },[])
  const impieghi=chiamate?.impieghi
  useEffect(()=>{
    if(impieghi?.size)setSelected(prima=>prima.filter(id=>!impieghi.has(id)))
  },[impieghi])
  useEffect(() => {
    if (documento.personali?.size) setIndicePersonale(prev => {
      if (!prev) return prev
      const next = new Map(prev)
      for (const [id,voce] of documento.personali!) {
        if (voce.fattura_id === fatturaId && voce.revisione > (prev.get(id)?.revisione ?? 0)) next.set(id,voce)
      }
      return next
    })
  },[documento.personali,fatturaId])

  // Solo una destinazione preparata da questa scheda può essere sostituita.
  // Categoria e collegamenti già registrati restano nel percorso con storico.
  function destinazioneInBozza(id: string) {
    const salvata = registrate.get(id), r = righeDocumento.get(id), c = configs[id]
    return !!salvata && !salvata[1] && !salvata[2] && !!r && !r.cantiere_id && !!c &&
      r.categoria_economica !== 'storno_escluso' && r.categoria_economica === categoryFor(c)
  }
  async function apriPersonale(r:DocumentoOperativo['righe'][number], dati:string, riferimento:string) {
    if (lock.current || !r.id) return
    const id=r.id, d=globalContext?.disponibilita[id]
    if (!d) return
    if (destinazioneInBozza(id) && Number(d.quantita_assegnata) === 0) return preparaPersonali(id)
    if (registrate.get(id)?.[1] !== (cat(id)||null) || registrate.get(id)?.[2] !== (righeDocumento.get(id)?.cantiere||null)) {
      setError('Salva o annulla le modifiche in corso su questa riga prima di riclassificarla.')
      return
    }
    const versione=epoch.current
    lock.current=true
    setBusy(true);setError('');setConfirmed(null);setMessage('')
    try {
      const elenco=await leggiPersonali(supabase,fatturaId)
      if(!active.current || versione!==epoch.current)return
      const esistente=elenco.get(id)
      setIndicePersonale(elenco); setVerificaIncompleta(false)
      setSelected(old=>old.filter(k=>!attiva(elenco.get(k))))
      // Il controllo di categoria usa null per una riga nata senza categoria
      // anche dopo aver svuotato la select della bozza (valore UI '').
      const categoria = cat(id) === '' && r.categoria_economica == null ? null : cat(id) ?? null
      setEditor({attesa:{id, fattura:fatturaId, revisione:esistente?.revisione??0, totale:Number(r.totale_riga),
        assegnata:Number(d.quantita_assegnata), categoria},
        assegnata:dati, descrizione:r.descrizione||'Riga fattura', suggerimento:riferimento, esistente})
    } catch (e) {
      if(active.current && versione===epoch.current)setError(e instanceof Error ? e.message : 'Storico non disponibile.')
    } finally {lock.current=false;if(active.current && versione===epoch.current)setBusy(false)}
  }
  async function confermaPersonale(s:SceltaPersonale) {
    if(!editor || lock.current) throw Error('Verifica la riga selezionata.')
    const versione=epoch.current
    lock.current=true;setBusy(true)
    try {
      const voce=await salvaPersonale(supabase,editor.attesa,s)
      window.dispatchEvent(new Event('artecna:quote-personali'))
      if (!active.current || versione!==epoch.current) return
      setIndicePersonale(old=>new Map(old).set(voce.riga_id,voce))
      setSelected(old=>old.filter(k=>k!==voce.riga_id))
      setEditor(undefined);setTimeline([]);setError('')
      setMessage(voce.tipo==='ripristina'?'Riga ripristinata. Storico conservato.':'Classificazione salvata · '+nomeUso[voce.tipo]+' · '+voce.riferimento)
      try { await callbacks.current.onAggiornamentoFattura?.() }
      catch { if(active.current && versione===epoch.current)setError('Registrazione salvata. Ricarica l’elenco per aggiornare i totali.') }
    } finally {lock.current=false;if(active.current && versione===epoch.current)setBusy(false)}
  }
  function libere(ids: string[], dati: ReadonlyMap<string,SpesaPersonale>) {
    // L’attesa per il server viene sempre dalla riga originale, anche quando
    // la categoria XML è una stringa vuota (distinta da null).
    return anteprimaPersonale(fatturaId, righe, ids, globalContext?.disponibilita ?? {}, dati, id => {
      if (impieghi?.has(id)) return 'Materiale già collegato a un intervento'
      if (serverBlocks[id]?.storico) return 'Costo storico già presente'
      const r = righeDocumento.get(id), origine = originali.get(id)
      const salvata = registrate.get(id)
      if (!r || !origine || r.fattura_id !== fatturaId || r.totale_riga !== origine.totale_riga ||
          r.quantita !== origine.quantita || r.prezzo_unitario !== origine.prezzo_unitario)
        return 'Dati della riga cambiati. Riapri la fattura'
      if (r.cantiere_id || !salvata || salvata[1] || salvata[2] ||
          ((r.categoria_economica || r.cantiere?.trim()) && !destinazioneInBozza(id)))
        return 'Controlla la classificazione della riga'
      if (Number(quantita[id]) !== Number(r.quantita)) return 'Verifica la quantità. Si possono classificare solo righe intere'
    })
  }
  function firmaPersonali(ids: string[]) {
    return JSON.stringify(ids.map(id => [righeDocumento.get(id), configs[id], unita[id], quantita[id]]))
  }
  async function preparaPersonali(singola?: string) {
    const ids = singola ? [singola] : selected
    if (lock.current || !ids.length || !globalContext) return
    const versione = epoch.current
    lock.current = true
    setBusy(true); setError(''); setMessage(''); setConfirmed(null)
    try {
      const dati = await leggiPersonali(supabase,fatturaId)
      if (!active.current || versione !== epoch.current) return
      setIndicePersonale(dati); setVerificaIncompleta(false)
      setSelected(old => old.filter(id => !attiva(dati.get(id))))
      const scelta = libere(ids, dati)
      if (!scelta.voci.length) throw Error(['Nessuna riga libera. Usa la riclassificazione singola per le righe già assegnate.',
        ...scelta.escluse].join('\n'))
      const incluse = scelta.voci.map(v => v.attesa.id)
      setAnteprima({ ...scelta, singola: !!singola, bozze: incluse.filter(destinazioneInBozza), firma: firmaPersonali(incluse) })
    } catch (e) {
      if (active.current && versione === epoch.current) setError(e instanceof Error ? e.message : 'Archivio non disponibile.')
    } finally {
      lock.current = false
      if (active.current && versione === epoch.current) setBusy(false)
    }
  }
  function eliminaBozzeConfermate(ids: string[]) {
    if (!ids.length) return
    const confermate = new Set(ids)
    clearBlocks(ids)
    setConfigs(old => Object.fromEntries(Object.entries(old).filter(([id]) => !confermate.has(id))))
    const ripristinate: Record<string, string> = {}
    for (const r of righe) {
      if (!confermate.has(r.id)) continue
      manualUnits.current.delete(r.id)
      ripristinate[r.id] = r.unita_misura?.trim() ? unitaOperativa(r.unita_misura) : pezzi
      documento.onCategoria(r.id, '')
      if (righeDocumento.get(r.id)?.cantiere) documento.onRiferimento(r.id, r.cantiere ?? '')
    }
    setUnita(old => ({ ...old, ...ripristinate }))
  }
  async function confermaSelezione(s: SceltaPersonale) {
    if (!anteprima || lock.current || !archivio) throw Error('Riapri l’anteprima.')
    const versione = epoch.current
    const corrente = () => active.current && versione === epoch.current
    const ids = anteprima.voci.map(v => v.attesa.id)
    const controllo = libere(ids, archivio)
    if (firmaPersonali(ids) !== anteprima.firma || JSON.stringify(controllo.voci) !== JSON.stringify(anteprima.voci))
      throw Error('Le righe sono cambiate. Annulla e ricontrolla la selezione.')
    lock.current = true; setBusy(true)
    try {
      const esito = await salvaSelezionePrivata(supabase, anteprima.voci, s, corrente)
      window.dispatchEvent(new Event('artecna:quote-personali'))
      if (!corrente()) return
      let aggiornato = new Map(archivio)
      for (const voce of esito.salvate) aggiornato.set(voce.riga_id, voce)
      setIndicePersonale(aggiornato)
      setAnteprima(undefined); setConfirmed(null); setTimeline([])
      if (!anteprima.singola) { setNomePrivato(s.riferimento); setModalita('libera') }
      setVerificaIncompleta(!!esito.errore)
      setMessage('Righe confermate ' + esito.salvate.length + ' su ' + ids.length + ' · ' + nomeUso[s.tipo] + ' · ' + s.riferimento)
      setError(esito.errore)
      if (esito.errore) {
        try {
          const rilette = await leggiPersonali(supabase,fatturaId)
          if (corrente()) {
            // Una risposta incerta può nascondere una registrazione riuscita.
            // La rilettura non deve perdere i salvataggi già confermati.
            aggiornato = new Map(aggiornato)
            for (const [id,voce] of rilette) {
              if (voce.revisione > (aggiornato.get(id)?.revisione ?? 0)) aggiornato.set(id,voce)
            }
            setIndicePersonale(aggiornato); setVerificaIncompleta(false)
          }
        } catch { if (corrente()) setError(prima => prima + ' Riapri la fattura per verificare lo storico.') }
      }
      if (corrente()) {
        setSelected(old => old.filter(id => !attiva(aggiornato.get(id))))
        eliminaBozzeConfermate(anteprima.bozze.filter(id => !!attiva(aggiornato.get(id))))
        try { await callbacks.current.onAggiornamentoFattura?.() }
        catch { if (corrente()) setError(prima => prima + ' Ricarica l’elenco per aggiornare i totali.') }
      }
    } finally { lock.current = false; if (corrente()) setBusy(false) }
  }
  const spesa = (id: string) => leggiSpesa(righeDocumento.get(id))
  const cfg = (id: string): Config => {
    const costo = spesa(id)
    if (costo) return { ...initial, destinazione: 'impresa', categoria: costo.voce.id, mezzo: costo.mezzo }
    const categoria = cat(id)
    if (categoria === 'spesa_generale' || categoria === 'storno_escluso') {
      return { ...initial, destinazione: 'impresa', categoria }
    }
    return configs[id] || (categoria === 'attrezzo_ditta' || categoria === 'magazzino'
      ? { ...initial, destinazione: 'impresa', categoria } : initial)
  }
  const impedimentoDocumento = (id: string) => {
    const d = globalContext?.disponibilita[id]
    if (!d || !righeDocumento.has(id)) return 'Disponibilità non verificata'
    return Number(d.quantita_assegnata) !== 0 ? 'Riga già assegnata in tutto o in parte' : null
  }
  const impedimentoSpesa = (id: string) => impedimentoDocumento(id) ||
    (righeDocumento.get(id)?.cantiere_id ? 'Riga già collegata a un cantiere' : null)
  const documentoInvariato = (id: string) => !!impieghi?.has(id) || !!personale(id) || soloDocumento(cat(id)) &&
    registrate.get(id)?.[1] === cat(id) && registrate.get(id)?.[2] === (righeDocumento.get(id)?.cantiere || null)
  function opzioniCategoria(id?: string) {
    return <OpzioniCategoria costoSalvato={!!id && registrate.get(id)?.[1] === 'spesa_generale'}
      bloccaDocumento={!!id && !!impedimentoDocumento(id)} bloccaMezzi={!!id && !!impedimentoSpesa(id)} />
  }
  const dirty = saved !== null && saved !== signature(documento)
  const altreRighe = righe.filter(r => !r.id || (!impieghi?.has(r.id) && !personale(r.id) && !soloDocumento(cat(r.id))))
  const residueChiamate = righe.filter(r=>{
    const uso=r.id && impieghi?.get(r.id)
    return uso && uso.origine==='libera' && uso.usata<uso.originale
  }).length
  const conStorni = righe.some(r => r.id && cat(r.id) === 'storno_escluso')
  const conDocumenti = altreRighe.length < righe.length
  const completate = altreRighe.filter(r => r.id && Number(globalContext?.disponibilita[r.id]?.quantita_residua) === 0).length
  const daClassificare = altreRighe.length > 0 && altreRighe.every(r =>
    r.id && !cat(r.id) && Number(globalContext?.disponibilita[r.id]?.quantita_assegnata) === 0)
  const riepilogo = !conDocumenti ? <>Stato fattura: <strong>{etichettaStatoFattura(stato)}</strong></>
    : <strong>{dirty ? 'Classificazione da salvare' : conStorni ? 'Righe classificate' : 'Spese classificate'} · {righe.length - altreRighe.length}
      {residueChiamate>0&&<> · Con quantità da destinare negli interventi {residueChiamate}</>}
      {daClassificare ? <> su {righe.length} · Da classificare: {altreRighe.length}</> : altreRighe.length > 0 && <> · Altre righe assegnate per intero: {completate} su {altreRighe.length}</>}</strong>
  const acceptContext = useCallback((v: ContestoMateriali, rows: DocumentoOperativo['righe']) => {
    verificaRigheMateriali(rows,v); setGlobalContext(v); setStato(v.statoFattura)
    callbacks.current.onDisponibilita?.({fatturaId,righe:v.disponibilita})
    setQuantita(old => Object.fromEntries(rows.filter(r=>r.id).map(r=>[r.id!,old[r.id!] ?? v.disponibilita[r.id!].quantita_residua])))
    setUnita(old => {
      const next = { ...old }
      for (const r of rows) {
        if (!r.id || manualUnits.current.has(r.id)) continue
        const precedente = v.storico[r.id]?.assegnazioni.slice().sort((a,b) => b.data.localeCompare(a.data))[0]
        if (precedente?.unita_misura) next[r.id] = unitaOperativa(precedente.unita_misura)
        else if (!(r.id in next)) {
          // Il valore di lavoro non riscrive la fattura. Proponi Pz solo
          // quando l’unità manca anche nell’XML e la riga è ancora libera.
          const libera = Number(v.disponibilita[r.id].quantita_assegnata) === 0
          next[r.id] = r.unita_misura?.trim() ? unitaOperativa(r.unita_misura) :
            libera && !soloDocumento(r.categoria_economica) && !motivoNonSelezionabile(r) ? pezzi : ''
        }
      }
      return next
    })
  }, [fatturaId])
  useEffect(() => {
    active.current=true; const version=++epoch.current; manualUnits.current.clear(); requests.current={}; setTimeline([]); setServerBlocks({}); setConfigs({}); setContexts({}); setRaccolte({}); setSelected([]); setUnita({}); setQuantita({}); setGlobalContext(null); setConfirmed(null); setSaved(null); setError(''); setMessage(''); setLoading(true)
    void (async()=>{try {
      // Righe già lette dal Registro. Disponibilità, storico e stato
      // restano verificati dal server tramite leggiContestoMateriali.
      const data = await completaUnita(supabase, fatturaId, righeIniziali)
      if (!active.current || epoch.current !== version) return
      let v: ContestoMateriali | null=null, lastError:unknown
      // A reader context only authorizes the read; it never assigns a destination to a row.
      for(const c of [{...initial,destinazione:'impresa' as const},...accessiIniziali.map(cantiere=>({...initial,destinazione:'cantiere' as const,cantiere}))]) {
        try {v=await leggiContestoMateriali(supabase,fatturaId,c.cantiere,c.destinazione,c.raccolta);break}catch(e){lastError=e}
      }
      if(!v)throw lastError || Error('Disponibilità non verificabile')
      if(!active.current||epoch.current!==version)return
      // A residuo zero il riepilogo delle quantità è affidabile anche quando
      // il lettore non restituisce i nomi dei cantieri. Non dedurre mai l'ID dal testo.
      const ripristinate: Record<string, Config> = {}
      for (const r of data) {
        const d = v.disponibilita[r.id]
        if (r.categoria_economica !== 'materiale_cantiere' || statoRigaMateriale(d) !== 'Assegnata') continue
        if (d.quantita_assegnata_cantiere === d.quantita_assegnata) {
          ripristinate[r.id] = { ...initial, destinazione: 'cantiere' }
        } else if (d.quantita_assegnata_economia === d.quantita_assegnata) {
          ripristinate[r.id] = initial
        }
      }
      setConfigs(ripristinate)
      setRighe(data);setSaved(JSON.stringify(data.map(r=>[r.id,r.categoria_economica||null,r.cantiere||null]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])))));acceptContext(v,data)
    }catch(e){if(active.current&&epoch.current===version)setError(messaggioAssegnazione(e))}finally{if(active.current&&epoch.current===version)setLoading(false)}})()
    return () => { active.current = false }
  }, [fatturaId, righeIniziali, accessiIniziali, acceptContext])
  async function prepareReference(c: Config) {
    if (soloDocumento(categoryFor(c))) return
    const version=epoch.current
    try {
      if(c.destinazione==='economia' && uuidFattura(c.cantiere) && !raccolte[c.cantiere]) {const list=await leggiRaccolteMateriali(supabase,c.cantiere);if(active.current&&epoch.current===version)setRaccolte(old=>({...old,[c.cantiere]:list}))}
      if(complete(c)){const v=await leggiContestoMateriali(supabase,fatturaId,c.cantiere,c.destinazione,c.raccolta);if(active.current&&epoch.current===version){verificaRigheMateriali(righe,v);setContexts(old=>({...old,[key(c)]:v}));acceptContext(v,righe)}}
    }catch(e){if(active.current&&epoch.current===version)setError(messaggioAssegnazione(e))}
  }
  function changeDefault(patch: Partial<Config>) {
    if (lock.current) return
    const next = { ...defaultConfig, ...patch, integra: false }
    if (patch.cantiere !== undefined || patch.destinazione !== undefined) next.raccolta = ''
    if (voceSpesa(next.categoria)?.gruppo !== 'Mezzi') next.mezzo = ''
    setDefaultConfig(next)
    setConfirmed(null)
    void prepareReference(next)
  }
  // Prepara l'intera selezione prima di toccare la bozza. Con una riga incompatibile
  // non si applica una destinazione diversa al resto della selezione.
  function configura(ids: string[], next: Config) {
    const voce = next.destinazione === 'impresa' ? voceSpesa(next.categoria) : undefined
    const categoria = categoryFor(next)
    const riferimenti = new Map<string, string>()
    try {
      for (const id of ids) {
        const r = righeDocumento.get(id)
        if (!r) throw Error('Riga non disponibile')
        if (registrate.get(id)?.[1] === 'spesa_generale' && categoria !== 'spesa_generale') {
          throw Error('Questa riga è già registrata come spesa generale. Puoi modificarne la voce o il mezzo.')
        }
        if (soloDocumento(categoria)) {
          const motivo = voce ? impedimentoSpesa(id) : impedimentoDocumento(id)
          if (motivo) throw Error(motivo)
        }
        if (voce) {
          riferimenti.set(id, riferimentoSpesa(r, voce, next.mezzo))
        } else {
          const precedente = spesa(id)
          if (precedente) riferimenti.set(id, precedente.riferimento)
        }
      }
    } catch (e) {
      setError((e instanceof Error ? e.message : 'Classificazione non disponibile') + ' Nessuna modifica applicata.')
      return false
    }
    setError(''); setMessage(''); clearBlocks(ids); setConfirmed(null)
    setConfigs(old => {
      const updated = { ...old }
      for (const id of ids) updated[id] = next
      return updated
    })
    for (const id of ids) {
      if (cat(id) !== categoria) documento.onCategoria(id, categoria)
      const valore = riferimenti.get(id)
      if (valore !== undefined && righeDocumento.get(id)?.cantiere !== valore) documento.onRiferimento(id, valore)
    }
    return true
  }
  function changeRow(id: string, patch: Partial<Config>) {
    if (lock.current) return
    const next = { ...cfg(id), ...patch }
    if (patch.destinazione !== undefined || patch.cantiere !== undefined) {
      next.raccolta = ''; next.integra = false
    }
    if (voceSpesa(next.categoria)?.gruppo !== 'Mezzi') next.mezzo = ''
    if (configura([id], next)) void prepareReference(next)
  }
  function changeCategory(id: string, value: string) {
    if (lock.current) return
    if (value === 'materiale_cantiere') {
      const current = cfg(id)
      changeRow(id, current.destinazione === 'impresa' ? { ...initial, destinazione: 'cantiere' } : {})
      return
    }
    if (value) {
      changeRow(id, { destinazione: 'impresa', categoria: value as Config['categoria'] })
      return
    }
    const precedente = spesa(id)
    if (precedente) documento.onRiferimento(id, precedente.riferimento)
    setConfigs(old => ({ ...old, [id]: initial }))
    clearBlocks([id]); setConfirmed(null); setError(''); setMessage('')
    documento.onCategoria(id, '')
  }
  // Una riga non utilizzabile come materiale può comunque essere classificata
  // a mano sul documento. Usa lo stesso controllo per la spunta e per l’avviso.
  function impedimentoSelezione(r: RigaMaterialeFattura) {
    const id = r.id
    if (!id) return 'Riga priva di identificativo'
    if (chiamate?.impieghi.has(id)) return 'Materiale già collegato agli interventi'
    if (personale(id)) return 'Gestita nell’archivio personale'
    if (soloDocumento(cat(id))) return spesa(id) ? impedimentoSpesa(id) : impedimentoDocumento(id)
    const d = globalContext?.disponibilita[id]
    if (!d) return 'Disponibilità non verificata'
    if (!(Number(d.quantita_residua) > 0)) return 'Quantità non disponibile'
    const motivo = motivoNonSelezionabile(r)
    if (motivo) return Number(r.prezzo_unitario) < 0 ? 'Prezzo negativo' : motivo
    if (cat(id) && !quantitative(cat(id))) return 'Categoria non riconosciuta'
    if (contexts[key(cfg(id))]?.presenti.includes(id)) return 'Riga già presente nella raccolta'
    return null
  }
  const impedimenti = new Map(righe.map(r => [r.id, impedimentoSelezione(r)]))
  const selectable = (r: RigaMaterialeFattura) => !!r.id && !impedimenti.get(r.id)
  const escluse = righe.flatMap((r, i) => {
    const motivo = impedimenti.get(r.id)
    if (!motivo || !r.id || documentoInvariato(r.id) || !globalContext ||
      statoRigaMateriale(globalContext.disponibilita[r.id]) === 'Assegnata') return []
    const importo = r.totale_riga ?? r.prezzo_unitario
    const cifra = importo != null && String(importo).trim() && Number.isFinite(Number(importo)) ? euro(importo) : ''
    return [{ id: r.id, numero: i + 1, descrizione: r.descrizione, testo: [motivo, cifra].filter(Boolean).join(' · '),
      categoria: !impedimentoDocumento(r.id) && !!motivoNonSelezionabile(r) }]
  })
  const avvisi = new Map(escluse.map(r => [r.id, r]))
  const primaEsclusa = escluse[0]
  function vaiAllaCategoria(id: string) {
    const campo = rowElements.current[id]?.querySelector<HTMLSelectElement>('[data-guida="ff-categoria"]')
    campo?.focus({ preventScroll: true })
    campo?.scrollIntoView({ block: 'center', inline: 'center' })
  }
  function applyAll() {
    if (lock.current || !complete(defaultConfig)) return
    configura(selected, { ...defaultConfig, integra: false })
  }
  const interventiIncompleti = chiamate?.abilitato && (!chiamate.disponibile || chiamate.errore)
  const riparto = useMemo(() => !loading && globalContext && archivio && !interventiIncompleti && !verificaIncompleta
    ? ripartoAcquisti(documento.righe, archivio, impieghi) : null,
    [loading, globalContext, archivio, interventiIncompleti, verificaIncompleta, documento.righe, impieghi])
  const righePrivate = new Set(modoPrivato && globalContext
    ? libere(selected.filter(id => righeDocumento.has(id)), archivio ?? new Map()).voci.map(v => v.attesa.id) : [])
  const righeConUnita = selected.filter(id => !soloDocumento(cat(id)))
  function applyUnits() {const value=unitaDefault.trim();if(lock.current||!unitaEconomiaValida(value))return;clearBlocks(righeConUnita);setUnita(old=>{const next={...old};for(const id of righeConUnita){next[id]=value;manualUnits.current.add(id)}return next});setConfirmed(null)}
  const reason=(r:RigaMaterialeFattura)=>{if(r.id && personale(r.id))return 'Riga nell’archivio personale';const id=r.id||'',c=cfg(id),v=contexts[key(c)],d=globalContext?.disponibilita[id];return spesa(id)?impedimentoSpesa(id):!cat(id)?'Categoria mancante':!quantitative(cat(id))?impedimentoDocumento(id):cat(id)!==categoryFor(c)?'Categoria e destinazione non coerenti':!complete(c)?'Completa destinazione e riferimento':!unitaEconomiaValida(unita[id]||'')?'U.M. mancante o non valida':motivoQuantita(d,quantita[id])||motivoNonTrasferibile(r,unita[id]||'')||(v?.presenti.includes(id)?'Già presente nella raccolta':null)||(v?.statoRaccolta==='chiusa'&&!c.integra?'Conferma integrazione raccolta chiusa':null)}
  const fingerprint=(id:string)=>JSON.stringify([cfg(id),cat(id),unita[id],quantita[id]])
  const blockers=selected.flatMap(id=>{const i=righe.findIndex(r=>r.id===id),r=righe[i],motivo=r?reason(r):'Riga non disponibile';return motivo?[{id,numero:i+1,motivo}]:[]})
  const historicalBlocks=Object.entries(serverBlocks).filter(([id,b])=>b.storico&&selected.includes(id)).map(([id,b])=>({id,numero:righe.findIndex(r=>r.id===id)+1,motivo:b.message}))
  const visibleBlocks=modoPrivato ? [] : [...historicalBlocks,...blockers.filter(b=>!historicalBlocks.some(h=>h.id===b.id)),...Object.entries(serverBlocks).filter(([id,b])=>!b.storico&&!blockers.some(x=>x.id===id)).map(([id,b])=>({id,numero:righe.findIndex(r=>r.id===id)+1,motivo:b.message}))].sort((a,b)=>a.numero-b.numero)
  const latestBlockers=useRef(blockers);latestBlockers.current=blockers
  const firstBlock=visibleBlocks[0]?.id
  useEffect(()=>{if(!firstBlock)return;const tag=typeof document==='undefined'?'':document.activeElement?.tagName;if(!['INPUT','SELECT','TEXTAREA'].includes(tag||''))showRow(firstBlock)},[firstBlock])
  const validSelection=!loading&&!busy&&!verificaIncompleta&&selected.length>0&&historicalBlocks.length===0&&selected.every(id=>{const r=righe.find(r=>r.id===id);return r&&!reason(r)})
  const canAssign=validSelection&&!dirty&&selected.some(id=>quantitative(cat(id)))
  const selectionSignature=JSON.stringify(selected.map(id=>[id,cfg(id),unita[id],quantita[id],cat(id)]))
  async function save() {if(lock.current||verificaIncompleta)return;lock.current=true;setBusy(true);setError('');setConfirmed(null);const sig=signature(documento),version=epoch.current;try{
    const ids=righe.flatMap(r=>r.id && !personale(r.id) && !impieghi?.has(r.id) ? [r.id] : [])
    if(!ids.length) { setMessage('Le classificazioni personali sono già salvate.');return }
    await documento.onSalva(ids.length===righe.length ? undefined : ids);if(active.current&&epoch.current===version){setSaved(sig);setMessage('Classificazione salvata.')}}catch(e){if(active.current&&epoch.current===version){if(markHistorical(e))setMessage(historicalMessage+'\n'+historicalAction);setError(messaggioAssegnazione(e))}}finally{lock.current=false;if(active.current&&epoch.current===version)setBusy(false)}}
  async function assign(saveFirst=false) {
    if(lock.current||!(saveFirst?validSelection:canAssign)||(!saveFirst&&confirmed!==selectionSignature))return
    lock.current=true;setBusy(true);setConfirmed(null);setError('');setMessage('');setServerBlocks(old=>Object.fromEntries(Object.entries(old).filter(([,b])=>b.storico)));if(saveFirst)setTimeline(['corso','attesa','attesa','attesa','attesa']);let success=0,originalError:unknown;const version=epoch.current,documentIds=[...selected],ids=selected.filter(id=>quantitative(cat(id)))
    if(saveFirst){
      await Promise.resolve();step(0,'completato');step(1,'corso')
      const documentSignature=savedSelection(saved,documento,documentIds)
      try{
        await documento.onSalva(documentIds)
        if(!active.current||epoch.current!==version){lock.current=false;return}
        setSaved(documentSignature)
        step(1,'completato');step(2,'corso')
        await Promise.resolve()
        if(latestBlockers.current.length){step(2,'completato');step(3,'errore');setMessage('Classificazione salvata.\nCompleta le righe evidenziate in rosso per terminare l’assegnazione.');setBusy(false);lock.current=false;return}
      }catch(e){
        if(active.current&&epoch.current===version){
          const historical=markHistorical(e)
          const documentSaved=e instanceof Error && 'classificazioneSalvata' in e && e.classificazioneSalvata===true
          if(documentSaved)setSaved(documentSignature)
          step(1,documentSaved?'completato':'errore');if(documentSaved)step(2,'errore')
          setError(messaggioAssegnazione(e));setMessage(historical?historicalMessage+'\n'+historicalAction:documentSaved?'Classificazione salvata.\nAssegnazione non completata.':'Salvataggio documentale non completato: nessuna assegnazione avviata.');setBusy(false)
        }
        lock.current=false;return
      }
    }
    let phase=2, currentId=''
    try {for(const id of ids){currentId=id;const c=cfg(id);phase=2;const v=await leggiContestoMateriali(supabase,fatturaId,c.cantiere,c.destinazione,c.raccolta);verificaRigheMateriali(righe,v);if(!active.current||epoch.current!==version)return
      const r=righe.find(r=>r.id===id)!,d=v.disponibilita[id]
      if(v.presenti.includes(id)||motivoQuantita(d,quantita[id])||motivoNonTrasferibile(r,unita[id]||''))throw Error('Disponibilità cambiata: controlla i residui e conferma nuovamente.')
      if(saveFirst){step(2,'completato');step(3,'corso')}phase=3
      if(c.destinazione==='economia') {if(v.revisione===null||v.statoRaccolta===null)throw Error('Revisione raccolta non verificabile');if(v.statoRaccolta==='chiusa'&&!c.integra)throw Error('Conferma integrazione raccolta chiusa');const result=await inviaMaterialiFattura(supabase,c.raccolta,v.revisione,[id],unita,quantita,v.statoRaccolta==='chiusa'&&c.integra);if(result.esiti.some(e=>e.stato==='errore'))throw Error(result.esiti.map(e=>e.motivo).join('; '));}
      else if(c.destinazione==='cantiere')await assegnaMaterialiCantiere(supabase,c.cantiere,[id],unita,quantita)
      else {
        if (c.categoria !== 'magazzino' && c.categoria !== 'attrezzo_ditta') throw Error('Voce non assegnabile ai materiali')
        const sig=JSON.stringify([fatturaId,id,quantita[id],unitaEconomiaValida(unita[id]),c.categoria]);if(requests.current[id]?.signature!==sig)requests.current[id]={signature:sig,id:crypto.randomUUID()};await assegnaMaterialiImpresa(supabase,[id],unita,quantita,{[id]:requests.current[id].id},{[id]:c.categoria});delete requests.current[id]}
      success++
    }if(saveFirst){step(2,'completato');step(3,'completato');step(4,'corso')}}catch(e){originalError=e;if(currentId)setServerBlocks(old=>({...old,[currentId]:{fingerprint:fingerprint(currentId),message:messaggioAssegnazione(e)}}));if(saveFirst)step(phase,'errore')}
    finally {
      if(active.current&&epoch.current===version){setSelected([]);setMessage(saveFirst ? (originalError ? `Classificazione salvata.\nAssegnazione non completata.\n${success} di ${ids.length} righe completate · nessun retry automatico` : 'Classificazione salvata. Aggiornamento stato in corso…') : `${success} di ${ids.length} righe completate${originalError?' · operazione interrotta, nessun retry automatico':''}`)
        try{for(const c of [...new Map(ids.map(id=>[key(cfg(id)),cfg(id)])).values()]){const v=await leggiContestoMateriali(supabase,fatturaId,c.cantiere,c.destinazione,c.raccolta);if(!active.current||epoch.current!==version)return;setContexts(old=>({...old,[key(c)]:v}));acceptContext(v,righe);setQuantita(old=>({...old,...Object.fromEntries(ids.map(id=>[id,v.disponibilita[id].quantita_residua]))}))}
          if (success > 0) window.dispatchEvent(new Event('artecna:quote-personali'))
          await callbacks.current.onAggiornamentoFattura?.()
          if(saveFirst&&!originalError){step(4,'completato');setMessage(ids.length ? 'Classificazione e assegnazione completate.' : documentIds.some(id => cat(id) === 'storno_escluso') ? 'Classificazione salvata.' : 'Spese selezionate classificate e salvate.')}}catch(e){if(saveFirst){step(4,'errore');setMessage('Classificazione salvata.\nAssegnazione '+(originalError?'non completata.':'completata, ma aggiornamento stato non verificato.'))}setError(originalError?`${messaggioAssegnazione(originalError)}\nRilettura server: ${messaggioAssegnazione(e)}`:messaggioAssegnazione(e))}
        if(originalError)setError(old=>old||messaggioAssegnazione(originalError));if(active.current&&epoch.current===version)setBusy(false)
      }lock.current=false
    }
  }
  function references(c: Config, change: (p: Partial<Config>) => void, label: string, id?: string) {
    if (c.destinazione === 'impresa') return <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
      <label>Categoria impresa
        <select data-guida="ff-impresa" aria-label={`Categoria impresa ${label}`} style={{...input,minWidth:'16em'}} value={c.categoria}
          disabled={busy} onChange={e => {
            const categoria = e.target.value
            if (categoria === 'materiale_cantiere') change({ ...initial, destinazione: 'cantiere' })
            else change({ categoria: categoria as Config['categoria'] })
          }}>
          {opzioniCategoria(id)}
        </select>
      </label>
      {voceSpesa(c.categoria)?.gruppo === 'Mezzi' && <label>Targa o nome (facoltativo)
        <input data-guida="ff-mezzo" aria-label={`Targa o nome ${label}`} list={elencoMezzi} style={input} disabled={busy}
          maxLength={LIMITE_MEZZO} value={c.mezzo} onChange={e => change({mezzo:e.target.value})}
          onBlur={() => { if (c.mezzo !== c.mezzo.trim()) change({mezzo:c.mezzo.trim()}) }} />
      </label>}
    </div>
    return <><label>Cantiere <select data-guida={id ? 'ff-sito-riga' : 'ff-cantiere'} aria-label={`Cantiere ${label}`} style={input} value={c.cantiere} disabled={busy} onChange={e=>change({cantiere:e.target.value})}><option value="">Scegli cantiere</option>{opzioniPerId}</select></label>{c.destinazione==='economia'&&<label>Raccolta Economia <select data-guida={id ? 'ff-raccolta-riga' : 'ff-raccolta'} aria-label={`Raccolta ${label}`} style={input} value={c.raccolta} disabled={busy||!c.cantiere} onChange={e=>change({raccolta:e.target.value})}><option value="">Scegli raccolta</option>{(raccolte[c.cantiere]||[]).map(r=><option key={r.id} value={r.id}>{r.titolo} — {r.stato}</option>)}</select></label>}</>
  }
  function opzioniIntervento(id?:string):OpzioneRiga[] {
    if(!chiamate?.disponibile || !globalContext)return []
    return righe.flatMap((r,indice):OpzioneRiga[]=>{
      const k=r.id
      if(!k || (id ? k!==id : selected.length && !selected.includes(k)) || !(Number(r.quantita)>0) ||
        !(Number(r.totale_riga)>0) || Number(r.prezzo_unitario)<0) return []
      const s=personale(k), uso=chiamate.impieghi.get(k)
      if(uso && uso.usata>=uso.originale)return []
      if(s && s.tipo!=='personale' && !uso)return []
      if(!s && !uso && (Number(globalContext?.disponibilita[k]?.quantita_assegnata)!==0 ||
        soloDocumento(cat(k)) || soloDocumento(registrate.get(k)?.[1])))return []
      return [{id:k,posizione:(r as RigaMaterialeFattura & {numero_riga?:number}).numero_riga||indice+1,fattura:fatturaId,revisione:archivio?.get(k)?.revisione??0,descrizione:r.descrizione||'Riga fattura',
        totale:Number(r.totale_riga),origine:uso?.origine??(s?'personale':'libera')}]
    })
  }
  function aIntervento(id?:string) {
    if(!chiamate||lock.current)return
    const opzioni=opzioniIntervento(id)
    setError('');setConfirmed(null)
    if(!opzioni.length){setError('Scegli una riga libera o una spesa personale con quantità disponibile.');return}
    chiamate.trasferisci({righe:opzioni,dopo:k=>{
      if(!active.current)return
      setSelected(old=>old.filter(x=>x!==k));setTimeline([])
      setMessage('Materiale trasferito all’intervento. Lo storico originale è conservato.')
      const precedente=registrate.get(k)
      if(precedente && precedente[1] !== (cat(k)||null)) documento.onCategoria(k,precedente[1]||'')
      if(precedente && precedente[2] !== (righeDocumento.get(k)?.cantiere||null)) documento.onRiferimento(k,precedente[2]||'')
    }})
  }
  function destination(c: Config, change: (p: Partial<Config>) => void, label: string, id?: string) {
    const gruppo = c.destinazione === 'impresa' ? voceSpesa(c.categoria)?.gruppo : null
    const costo = !!id && registrate.get(id)?.[1] === 'spesa_generale'
    const bloccata = !!id && !!impedimentoSpesa(id)
    return <select style={{...input,minWidth:145}} data-guida={id ? 'ff-dest-riga' : 'ff-destinazione'} aria-label={`Destinazione ${label}`} value={!id && modalita !== 'assegnazione' ? modalita : gruppo ?? c.destinazione} disabled={busy}
      onChange={e => {
        const valore = e.target.value
        if (!id) {
          if (lock.current) return
          if (valore !== 'intervento') setModalita(valore === 'personale' || valore === 'libera' ? valore : 'assegnazione')
          setConfirmed(null); setError(''); setMessage(''); setTimeline([])
          if (valore === 'personale' || valore === 'libera') return
        }
        if(valore==='intervento'){aIntervento(id);return}
        if (valore === 'Mezzi' || valore === 'Manutenzioni') {
          change({ destinazione: 'impresa', categoria: valore === 'Mezzi' ? 'carburante' : 'manutenzione_generale' })
        } else change({ destinazione: valore as DestinazioneMateriale, categoria: gruppo ? 'attrezzo_ditta' : c.categoria })
      }}>
      {!id && <option value="libera">Da classificare · Ditta</option>}
      {!id && <option value="personale">Spese personali · IVA e costo 0%</option>}
      <option value="economia" disabled={costo}>Lavori in economia</option>
      <option value="cantiere" disabled={costo}>Cantiere</option>
      {chiamate?.disponibile && <option value="intervento" disabled={!!id && (costo||Number(globalContext?.disponibilita[id]?.quantita_assegnata)>0)}>Interventi su chiamata</option>}
      <option value="impresa" disabled={costo}>Generale impresa</option>
      <option value="Mezzi" disabled={bloccata}>Mezzi</option>
      <option value="Manutenzioni" disabled={bloccata}>Manutenzioni</option>
    </select>
  }
  return <section aria-label="Classificazione e assegnazione fattura" style={{border:'1px solid var(--ao-border)',borderRadius:8,overflow:'hidden'}}>
    {anteprima && <EditorSpesaPersonale anteprima={anteprima} predefinito={riferimentoPrivato} nomi={nomiPrivati.elenco}
      descrizione={anteprima.bozze.length
        ? anteprima.singola ? 'La conferma sostituisce solo la destinazione in bozza di questa riga. Le altre scelte restano invariate.'
          : 'La conferma sostituisce le destinazioni in bozza solo per le righe elencate.'
        : anteprima.voci.length === 1 ? '1 riga' : anteprima.voci.length + ' righe'} totale={anteprima.totale}
      assegnata="" suggerimento="" onAnnulla={() => setAnteprima(undefined)} onSalva={confermaSelezione} />}
    {editor && <EditorSpesaPersonale predefinito={riferimentoPrivato} nomi={nomiPrivati.elenco} descrizione={editor.descrizione} totale={editor.attesa.totale}
      assegnata={editor.assegnata} suggerimento={editor.suggerimento} esistente={editor.esistente}
      onAnnulla={()=>setEditor(undefined)} onSalva={confermaPersonale} />}
    <datalist id={elencoMezzi}>{(documento.mezzi ?? []).map(mezzo => <option key={mezzo} value={mezzo} />)}</datalist>
    <div role="toolbar" aria-label="Compilazione fattura" style={{display:'flex',flexWrap:'wrap',gap:8,padding:10,alignItems:'center',background:'var(--ao-soft)'}}>
      <button data-guida="ff-tutte" disabled={busy||loading} onClick={()=>{if(!lock.current){setSelected(righe.filter(r => selectable(r) && !documentoInvariato(r.id!)).map(r=>r.id!));setConfirmed(null)}}}>Seleziona tutte</button><button data-guida="ff-nessuna" disabled={busy||!selected.length} onClick={()=>{if(!lock.current){setSelected([]);setConfirmed(null)}}}>Deseleziona tutte</button>
      <label>Override U.M. selezionate <select data-guida="ff-um" aria-label="Override U.M. selezionate" style={{...input,minWidth:100}} disabled={busy} value={unitaDefault} onChange={e=>{if(!lock.current)setUnitaDefault(e.target.value)}}><option value="">Scegli U.M.</option>{unitOptions(unitaDefault,...Object.values(unita),...righe.map(r=>r.unita_misura)).map(value=><option key={value} value={value}>{value}</option>)}</select></label><button data-guida="ff-applica-um" disabled={busy||!righeConUnita.length||!unitaEconomiaValida(unitaDefault)} onClick={applyUnits}>Applica U.M.</button>
      <label>Destinazione predefinita {destination(defaultConfig,changeDefault,'predefinita')}</label>
      {modoPrivato ? <>
        <label>Riferimento privato
          <input style={{...input,display:'block',minHeight:40}} list={elencoPrivati} maxLength={100}
            value={riferimentoPrivato} placeholder="Nome della persona" disabled={busy}
            onChange={e => setNomePrivato(e.target.value)} />
        </label>
        <datalist id={elencoPrivati}>{nomiPrivati.elenco.map(n => <option key={n} value={n} />)}</datalist>
        <button type="button" disabled={busy || loading || !selected.length}
          style={{background:'var(--ao-action)',color:'var(--ao-on-action)',borderRadius:6,padding:'10px 12px'}}
          onClick={() => void preparaPersonali()}>Anteprima spese personali ({selected.length})</button>
        <small style={{flexBasis:'100%'}}>Seleziona le righe intere. Nell’anteprima scegli l’uso e verifica IVA e costo prima di salvare.
          Le righe già assegnate si riclassificano singolarmente.</small>
      </> : <>
      {modalita === 'assegnazione' && <>{references(defaultConfig,changeDefault,'predefinito')}<button data-guida="ff-applica" disabled={busy||!selected.length||!complete(defaultConfig)} onClick={applyAll}>Applica a tutte</button></>}
      <button data-guida="ff-salva-assegna" disabled={!validSelection} style={{background:'var(--ao-action)',color:'var(--ao-on-action)',border:0,borderRadius:5,padding:'8px 12px',fontWeight:600}} onClick={()=>assign(true)}>{busy?'Operazione in corso…':'Salva e assegna selezionate'}</button><button data-guida="ff-salva" disabled={busy||loading||verificaIncompleta} onClick={save}>Salva classificazione</button><button data-guida="ff-assegna" disabled={!canAssign} onClick={()=>{if(!lock.current)setConfirmed(selectionSignature)}}>Assegna selezionate</button>
      </>}
    </div>
    {!loading && <section aria-label="Ripartizione acquisti" style={{padding:'10px 12px', borderBottom:'1px solid var(--ao-border)'}}>
      {riparto ? <>
        <strong>{dirty ? 'Anteprima acquisti' : 'Ripartizione acquisti'}</strong>
        <dl style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,165px),1fr))',gap:10,margin:'8px 0',fontVariantNumeric:'tabular-nums'}}>
          <div><dt>Totale righe</dt><dd style={{margin:0}}>{euro(riparto.totale/100)}</dd></div>
          <div><dt>Quota ditta</dt><dd style={{margin:0}}><strong>{euro(riparto.ditta/100)}</strong>
            <small style={{display:'block'}}>di cui da classificare {euro(riparto.nonClassificate/100)}</small></dd></div>
          <div><dt>Spese personali</dt><dd style={{margin:0}}>{euro(riparto.personali/100)}</dd></div>
          {riparto.sospese !== 0 && <div><dt>Da verificare</dt><dd style={{margin:0}}>{euro(riparto.sospese/100)}</dd></div>}
          {riparto.escluse !== 0 && <div><dt>Storni esclusi</dt><dd style={{margin:0}}>{euro(riparto.escluse/100)}</dd></div>}
        </dl>
        <small>Le righe da classificare sono già incluse nella quota ditta. La destinazione non determina la detraibilità IVA né la deducibilità del costo.</small>
      </> : <small>Ripartizione non disponibile. Verifica le spese personali e gli interventi prima di usare i totali.</small>}
    </section>}
    <div style={{padding:8,fontSize:13}}>{selected.length} righe selezionate · {riepilogo}{dirty&&!modoPrivato&&<p>Modifiche da salvare. Per registrare spese e materiali insieme, seleziona le righe e premi «Salva e assegna selezionate».</p>}{visibleBlocks.length>0&&<div role="alert" style={{background:'var(--ao-negative-bg)',border:'1px solid #ef4444',padding:8}}>{historicalBlocks.length>0&&<p><strong>{historicalBlocks.length} {historicalBlocks.length===1?'riga bloccata':'righe bloccate'} da costo storico</strong></p>}<strong>Impossibile completare l’assegnazione: {visibleBlocks.length} righe richiedono attenzione.</strong><ul aria-label="Righe incomplete">{visibleBlocks.map(b=><li key={b.id}><button type="button" data-guida="ff-errore" onClick={()=>showRow(b.id)}>Riga {b.numero} — {righe.find(r=>r.id===b.id)?.descrizione}: {b.motivo}</button></li>)}</ul></div>}{loading&&<p>Caricamento...</p>}</div>
    {primaEsclusa && <div role="status" style={{padding:10,background:'var(--ao-soft)',borderLeft:'4px solid var(--ao-action)',fontSize:14}}>
      <strong>{escluse.length === 1 ? 'Riga esclusa dalla selezione' : escluse.length + ' righe escluse dalla selezione'}</strong>
      <div>Riga {primaEsclusa.numero} · {primaEsclusa.descrizione} · {primaEsclusa.testo}</div>
      {primaEsclusa.categoria
        ? <><div>Per registrarla sul documento scegli la categoria sulla riga, poi spuntala e salva.</div>
            <button type="button" disabled={busy} onClick={() => vaiAllaCategoria(primaEsclusa.id)}>Vai alla categoria della riga {primaEsclusa.numero}</button></>
        : <button type="button" onClick={() => showRow(primaEsclusa.id)}>Controlla riga {primaEsclusa.numero}</button>}
    </div>}
    {timeline.length>0&&<ol aria-label="Avanzamento salvataggio e assegnazione" aria-live="polite" style={{display:'flex',flexWrap:'wrap',gap:16,padding:'10px 28px',margin:0}}>{timeline.map((state,i)=><li key={stepNames[i]} data-state={state} aria-current={state==='corso'?'step':undefined} style={{color:state==='errore'?'var(--ao-negative)':state==='completato'?'var(--ao-positive)':'var(--ao-text)'}}>{state==='completato'?<IconaApp nome="Check" descrizione="Completato" />:state==='errore'?<IconaApp nome="X" descrizione="Errore" />:state==='corso'?'◉':'○'} {stepNames[i]} — {state==='corso'?'In corso…':state==='completato'?'Completato':state==='errore'?'Operazione bloccata':'In attesa'}</li>)}</ol>}
    {(error||message)&&<div role={error?'alert':'status'} style={{padding:8,whiteSpace:'pre-wrap',background:error?'var(--ao-negative-bg)':'var(--ao-soft)'}}>{message}{error&&`\n${error}`}</div>}
    <div role="region" aria-label="Tabella operativa fattura" style={{overflowX:'auto'}} tabIndex={0}><table style={{borderCollapse:'collapse',width:'100%',fontSize:13}}><thead><tr>{['Selezione','Descrizione','Q.tà fattura','Già assegnata','Residuo','U.M.','Categoria','Destinazione','Riferimento','Q.tà da assegnare','Prezzo','Totale','Stato / storico'].map(t=><th scope="col" key={t} style={cell}>{t}</th>)}</tr></thead><tbody>
    {righe.map((r,i)=>{const id=r.id||'',c=cfg(id),v=contexts[key(c)],d=globalContext?.disponibilita[id],h=v?.storico[id]?.assegnazioni||globalContext?.storico[id]?.assegnazioni||[],values=valoriEconomiaFattura(r,quantita[id]),block=visibleBlocks.find(b=>b.id===id)
      const quote = visibile.storico?.[id]?.assegnazioni ?? []
      const privata=personale(id)
      const assegnata=Number(d?.quantita_assegnata)>0
      const puoClassificare=!!id && !!d && Number(r.totale_riga)>0 && Number(r.prezzo_unitario)>=0 && cat(id)!=='storno_escluso'
      const inEconomia=Number(d?.quantita_assegnata_economia)>0
      const riferimenti=Array.from(new Set(h.map(a=>a.cantiere).filter(Boolean)))
      const suggerimento=riferimenti.length===1 ? riferimenti[0] || '' : ''
      const modificaUso=()=>apriPersonale(r,assegnata ? [num(d?.quantita_assegnata)+' '+(unita[id]||''), ...riferimenti].join(' · ') : '',suggerimento)
      const uso=impieghi?.get(id)
      if(uso) {
        const residuo=Number((uso.originale-uso.usata).toFixed(6))
        return <tr key={id} style={{background:'var(--ao-soft)'}}>
          <td style={cell}><input disabled type="checkbox" aria-label={'Materiale intervento '+(i+1)}/></td>
          <td style={cell}><strong>{r.descrizione}</strong>
            {residuo>0&&<div><button type="button" disabled={busy} onClick={()=>aIntervento(id)}>Trasferisci residuo</button></div>}</td>
          <td style={cell}>{num(uso.originale)}</td><td style={cell}>{num(uso.usata)}</td><td style={cell}>{num(residuo)}</td>
          <td style={cell}>{uso.voci[0].unita||unita[id]||'—'}</td>
          <td style={cell}>Materiali</td><td style={cell}>Interventi su chiamata</td>
          <td style={cell}>{uso.voci.map(m=>{
            const voce=chiamate?.diIntervento.get(m.intervento_id)
            return <div key={m.id}><button type="button" disabled={busy} onClick={()=>chiamate?.apri(m.intervento_id)}>{voce?.numero} · {voce?.cliente}</button>
              <small> {num(m.quantita)} · {euro(m.costo)}</small></div>
          })}</td>
          <td style={cell}>{residuo ? (uso.origine==='personale'?'Residuo personale':'Residuo da destinare') : 'Intera riga'}</td>
          <td style={cell}>{euro(r.prezzo_unitario)}</td><td style={cell}>{euro(r.totale_riga)}</td>
          <td style={cell}>Agli interventi {euro(uso.costo)}
            {residuo>0&&<div>Residuo {euro(Number(r.totale_riga)-uso.costo)}</div>}
            {assegnata&&<small>Assegnazione originaria conservata nello storico · {num(d?.quantita_assegnata)}</small>}</td>
        </tr>
      }
      if(privata) return <tr key={id} style={{background:'var(--ao-soft)'}}>
        <td style={cell}><input disabled checked={false} readOnly type="checkbox" aria-label={`Riga personale ${i+1}`}/></td>
        <td style={cell}><strong>{r.descrizione}</strong><br/><button type="button" disabled={busy} onClick={modificaUso}>Modifica o ripristina</button>
          {chiamate?.disponibile&&privata.tipo==='personale'&&<div><button type="button" disabled={busy} onClick={()=>aIntervento(id)}>Trasferisci a intervento</button></div>}</td>
        <td style={cell}>{num(r.quantita)}</td><td style={cell}>{num(d?.quantita_assegnata)}</td><td style={cell}>—</td>
        <td style={cell}>{unita[id]||'—'}</td>
        <td style={cell}><strong>{nomeUso[privata.tipo]}</strong></td>
        <td style={cell}>Archivio personale</td><td style={cell}>{privata.riferimento}</td>
        <td style={cell}>Intera riga</td><td style={cell}>{euro(r.prezzo_unitario)}</td><td style={cell}>{euro(r.totale_riga)}</td>
        <td style={cell}>Rev. {privata.revisione} · {privata.motivo}
          {assegnata && <details>
            <summary>Storico assegnazioni · quantità {num(d?.quantita_assegnata)}</summary>
            {Number(d?.quantita_assegnata_cantiere)>0 && <div>Cantiere · {num(d?.quantita_assegnata_cantiere)}</div>}
            {Number(d?.quantita_assegnata_impresa)>0 && <div>Generale impresa · {num(d?.quantita_assegnata_impresa)}</div>}
            {Number(d?.quantita_assegnata_economia)>0 && <div>Lavori in economia · {num(d?.quantita_assegnata_economia)}</div>}
            {quote.map(a=><div key={a.destinazione + a.id}>{nomeDestinatario(a)}{a.raccolta && ' · ' + a.raccolta} · {num(a.quantita)} {a.unita_misura} · {euro(a.totale)}</div>)}
            <small>Quantità originarie conservate per lo storico.</small>
          </details>}
        </td></tr>
      const costo = spesa(id), registrata = registrate.get(id)?.[1] === 'spesa_generale'
      const documentale = soloDocumento(cat(id))
      const avviso = avvisi.get(id)
      const importiDocumento = documentale || !!avviso
      const invariata = documentoInvariato(id)
      const operativa = !!costo || quantitative(cat(id))
      const conclusa = statoRigaMateriale(d) === 'Assegnata'
      const completata = conclusa && assegnata && !documentale
      const destinazioni = new Set(quote.map(a => a.destinazione))
      if (Number(d?.quantita_assegnata_cantiere) > 0) destinazioni.add('cantiere')
      if (Number(d?.quantita_assegnata_economia) > 0) destinazioni.add('economia')
      if (Number(d?.quantita_assegnata_impresa) > 0) destinazioni.add('impresa')
      return <tr ref={node=>{rowElements.current[id]=node}} key={id||i} aria-label={block?`Riga ${i+1} da completare`:undefined} style={{outline:block?'2px solid #ef4444':undefined,outlineOffset:-2,background:block?'var(--ao-negative-bg)':selected.includes(id)?'color-mix(in srgb,var(--ao-accent) 10%,var(--ao-surface))':i%2?'var(--ao-soft)':'var(--ao-surface)'}}>
      <td style={cell}><input type="checkbox" data-guida="ff-seleziona" aria-label={`Seleziona riga ${i+1}`} checked={selected.includes(id)} disabled={busy||(!selected.includes(id)&&!selectable(r))} onChange={()=>{if(!lock.current){setSelected(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);setConfirmed(null)}}}/></td><td style={{...cell,minWidth:200,overflowWrap:'anywhere'}}>{r.descrizione}
        {puoClassificare && (assegnata || registrata || archivio?.has(id)) && <div style={{marginTop:6}}>
          {inEconomia ? <small>Riga collegata a Lavori in economia. Controlla la raccolta prima di riclassificare.</small>
          : <button type="button" disabled={busy} onClick={modificaUso} style={{fontSize:'inherit'}}>
            {archivio?.has(id) ? 'Spese personali e storico' : 'Riclassifica come spesa personale'}
          </button>}
        </div>}
        {avviso && <div style={{marginTop:6, fontWeight:600}}>
          {avviso.testo}
          {avviso.categoria && <div><button type="button" disabled={busy} onClick={() => vaiAllaCategoria(id)}>Scegli categoria</button></div>}
        </div>}
        {costo && <small style={{display:'block',fontWeight:600}}>
        {[costo.voce.gruppo, costo.voce.nome, costo.mezzo.trim()].filter(Boolean).join(' · ')} · {euro(r.totale_riga)}
      </small>}{block&&<strong style={{display:'block',color:'var(--ao-negative)',whiteSpace:'pre-wrap'}}><IconaApp nome="TriangleAlert" descrizione="Attenzione" /> {block.motivo}</strong>}{block&&serverBlocks[id]?.storico&&<small style={{display:'block',color:'var(--ao-negative)'}}>Questa riga non può essere assegnata automaticamente. Deselezionala oppure esegui una riconciliazione.</small>}</td><td style={cell}>{num(r.quantita)}</td><td style={cell}>{documentale?'—':num(d?.quantita_assegnata)}</td><td style={cell}>{documentale?'—':num(d?.quantita_residua)}</td>
      <td style={cell}><select data-guida="ff-um-riga" aria-label={`U.M. riga ${i+1}`} style={{...input,minWidth:100}} value={unita[id]||''} disabled={busy||documentale||!selectable(r)} onChange={e=>{if(!lock.current){clearBlocks([id]);manualUnits.current.add(id);setUnita(old=>({...old,[id]:e.target.value}));setConfirmed(null)}}}><option value="">Scegli U.M.</option>{unitOptions(unita[id],r.unita_misura).map(value=><option key={value} value={value}>{value}</option>)}</select><small style={{display:'block'}}>Fattura: {r.unita_misura||'—'}</small></td>
      {righePrivate.has(id) ? <>
        <td style={cell}><strong>Spese personali</strong></td>
        <td style={cell}>Archivio personale</td>
        <td style={cell}>{riferimentoPrivato || 'Da indicare in anteprima'}</td>
        <td style={cell}>Intera riga</td>
        <td style={cell}>{euro(r.prezzo_unitario)}</td><td style={cell}>{euro(r.totale_riga)}</td>
        <td style={cell}>Da confermare</td>
      </> : <>
      <td style={cell}>
        <select data-guida="ff-categoria" aria-label={`Categoria riga ${i+1}`} style={{...input,minWidth:costo ? '16em' : '12em'}} value={costo?.voce.id ?? (cat(id)||'')} disabled={busy}
          onChange={e => e.target.value==='intervento' ? aIntervento(id) : e.target.value==='personale' ? void modificaUso() : changeCategory(id, e.target.value)}>
          <option value="" disabled={!!registrata}>Da classificare</option>
          {chiamate?.disponibile&&puoClassificare&&!assegnata&&!registrata&&<option value="intervento">Interventi su chiamata</option>}
          {puoClassificare && <option value="personale" disabled={inEconomia}>Spese personali</option>}
          {opzioniCategoria(id)}
        </select>
      </td>
      <td style={cell}>{completata
        ? Array.from(destinazioni, tipo => tipo === 'impresa' ? 'Generale impresa' :
          tipo === 'economia' ? 'Lavori in economia' : 'Cantiere').join(' · ') || 'Assegnazione completata'
        : operativa ? destination(c,p=>changeRow(id,p),`riga ${i+1}`,id) : cat(id) ? 'Solo documento' : 'Ditta'}</td>
      <td style={{...cell,minWidth:170}}>
        {assegnata && !documentale && <>
          {!conclusa && <small>Già assegnato</small>}
          <RiferimentiAssegnati quote={quote} disponibilita={d} inLettura={visibile.inLettura} />
          {!conclusa && <div style={{marginTop:8}}>Per il residuo</div>}
        </>}
        {!completata && (operativa || documentale) && references(c,p=>changeRow(id,p),`riga ${i+1}`,id)}
        {!completata && !operativa && <select data-guida="ff-riferimento" aria-label={`Riferimento documento riga ${i+1}`} style={input} value={documento.righe.find(r=>r.id===id)?.cantiere||''} disabled={busy} onChange={e=>{if(!lock.current){documento.onRiferimento(id,e.target.value);setConfirmed(null)}}}><option value="">Nessun riferimento</option><option value="Generale impresa">Generale impresa</option>{opzioniPerNome}</select>}{!conclusa&&!documentale&&v?.statoRaccolta==='chiusa'&&c.destinazione==='economia'&&<label><input type="checkbox" aria-label={`Conferma integrazione riga ${i+1}`} disabled={busy} checked={c.integra} onChange={e=>changeRow(id,{integra:e.target.checked})}/>Conferma integrazione raccolta chiusa</label>}</td>
      <td style={cell}>{documentale ? <small>Intera riga</small> : <input data-guida="ff-quantita" aria-label={`Quantità riga ${i+1}`} style={{...input,width:85,textAlign:'right'}} value={quantita[id]||''} disabled={busy||documentale||!selectable(r)} onChange={e=>{if(!lock.current){clearBlocks([id]);setQuantita(old=>({...old,[id]:e.target.value}));setConfirmed(null)}}}/>}</td>
      <td style={cell}>{euro(importiDocumento ? r.prezzo_unitario : values?.prezzo)}</td>
      <td style={cell}>{euro(importiDocumento ? r.totale_riga : values?.totale)}</td>
      <td style={cell}>{documentale && !block ? <strong>{cat(id) === 'storno_escluso'
        ? (invariata ? 'Storno escluso' : 'Storno da salvare')
        : (invariata ? 'Spesa classificata' : 'Spesa da salvare')}</strong> : <><strong>{block&&serverBlocks[id]?.storico?'Costo storico già presente':statoRigaMateriale(d)}</strong>{!conclusa && <small style={{display:'block'}}>{avviso?.testo ?? reason(r)}</small>}
        {quote.length > 0 && <details>
          <summary data-guida="ff-storico">Vedi assegnazioni ({quote.length})</summary>
          {quote.map(a => <div key={a.destinazione + a.id} style={{padding:5}}>
            {a.destinazione === 'impresa' && 'Generale impresa · '}{nomeDestinatario(a)}{a.raccolta && ' · ' + a.raccolta} · {num(a.quantita)} {a.unita_misura} · {euro(a.prezzo_unitario)} · {euro(a.totale)} · {new Date(a.data).toLocaleDateString('it-IT')}
          </div>)}
        </details>}</>}</td>
      </>}
    </tr>})}</tbody></table></div>
    {!modoPrivato&&confirmed===selectionSignature&&<div role="group" aria-label="Conferma assegnazione materiali" style={{padding:10}}>Confermi {selected.length} righe alle rispettive destinazioni? <button data-guida="ff-conferma" disabled={!canAssign} onClick={()=>assign()}>Conferma assegnazione</button><button disabled={busy} onClick={()=>setConfirmed(null)}>Annulla</button></div>}
  </section>
}
