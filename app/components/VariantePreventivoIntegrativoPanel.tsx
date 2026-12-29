'use client'

import { useModulo } from './avvio/ModuliAbbonamento'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import PreventivoManualeFocus from './PreventivoManualeFocus'
import ConfrontoRielaborazione from './ConfrontoRielaborazione'
import { preparaRielaborazione, verificaFontiRielaborazione } from '../engines/preventivo-generation/rielabora-bozza'
import VistaOperativa from './VistaOperativa'
import { apriBozza, leggiBozza, preparaModifiche, type LavorazioneBozza, type DocumentoBozza, type VoceBozza } from '../engines/preventivo-generation/revisione-variante'
import { separaRipetizioni } from '../engines/preventivo-generation/doppioni'
import { appuntiSenzaTariffe } from '../engines/preventivo-generation/righe-appunti'
import { generaDaQuaderno } from '../engines/preventivo-generation/da-quaderno'
import { creaConfrontoMemoria } from '../engines/price-resolution/revisione-ai'
import { totaleVociExcel, inCentesimi } from '../engines/preventivo/excel-layout'
import type { DatiStampaVariante } from '../engines/varianti/stampaSingolaVariante'
import { EsportaAnteprimaVariante } from './EsportaVariante'
import { verificaPreparazione } from '../engines/preventivo-generation/prezzi-variante'
import RevisionePreventivoAiPanel from './RevisionePreventivoAiPanel'
import { leggiSnapshotIntegrativo } from '../engines/preventivo-generation/lettura'
import { contestoVariante, leggiRispostaIntegrativa, validaRevisione, type SnapshotIntegrativo, type VoceIntegrativa } from '../engines/preventivo-generation/contesto'
import { leggiMemoriaPrezziPreventivo } from '../engines/preventivo-generation/memoria-prezzi'
import { leggiStoricoPrezzi } from '../engines/price-resolution/storico-prezzi'
import { leggiCatalogo } from '../engines/price-resolution/catalogo'
import type { PriceKnowledgeItem } from '../engines/price-resolution/types'
import { avvisoPrezzo, miglioraDescrizione } from '../engines/preventivo-generation/strumenti-revisione'

const euro = (v: number) => Number(v).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
type Props = { appuntiSalvati?: string; stampa?: DatiStampaVariante; preventivoId?: string | null; righeSalvate?: readonly LavorazioneBozza[]; soloManuale?: boolean; metadatiManuali?: { cliente: string; titolo: string; data: string }; supabase: SupabaseClient; varianteId: string; onSalvato: () => void }
export default function VariantePreventivoIntegrativoPanel({ appuntiSalvati, stampa, supabase, varianteId, onSalvato, metadatiManuali, soloManuale = false, righeSalvate, preventivoId }: Props) {
  const incluso = useModulo()
  const modifica = !!righeSalvate?.length
  const [rielaborata, setRielaborata] = useState(false)
  const [documento, setDocumento] = useState<DocumentoBozza | null>(null)
  const [avviso, setAvviso] = useState('')
  const precedenti = useRef<ReturnType<typeof leggiBozza>>([])
  const [suggerimenti, setSuggerimenti] = useState<VoceIntegrativa[] | null>(null)
  const [preparazioneAperta, setPreparazioneAperta] = useState(false)
  const [clienteManuale, setClienteManuale] = useState(metadatiManuali?.cliente || '')
  const [titoloManuale, setTitoloManuale] = useState(metadatiManuali?.titolo || 'Preventivo Integrativo manuale')
  const [dataManuale, setDataManuale] = useState(metadatiManuali?.data || new Date().toLocaleDateString('sv-SE'))
  const [memoriaRiservata, setMemoriaRiservata] = useState(false)
  const [manuale, setManuale] = useState(false)
  const [storico, setStorico] = useState<PriceKnowledgeItem[]>([])
  const [snapshot, setSnapshot] = useState<SnapshotIntegrativo | null>(null)
  const [soloListini, setSoloListini] = useState<VoceBozza[] | null>(null)
  const senzaTariffe = useMemo(() => modifica && snapshot && !snapshot.lettura.fonti.quaderni.length &&
    !snapshot.lettura.fonti.foto.length && !snapshot.lettura.analisi
    ? appuntiSenzaTariffe(snapshot.lettura.fonti.variante.descrizione ?? '') : undefined, [modifica, snapshot])
  const [preview, setPreview] = useState(false), [busy, setBusy] = useState(false), [errore, setErrore] = useState('')
  const [arrestoVisibile, setArrestoVisibile] = useState(false)
  const [voci, setVoci] = useState<VoceBozza[]>([]), [originali, setOriginali] = useState<VoceBozza[]>([])
  const [descrizione, setDescrizione] = useState(''), [revisione, setRevisione] = useState(false), [salvato, setSalvato] = useState('')
  const [prezzi, setPrezzi] = useState<PriceKnowledgeItem[]>([]), [memoria, setMemoria] = useState<PriceKnowledgeItem[]>([])
  const confronto = useMemo(() => creaConfrontoMemoria(memoria), [memoria])
  const inCorso = useRef(false), mounted = useRef(false), richiesta = useRef(''), arrestato = useRef(false)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  useEffect(() => {
    if (!revisione || salvato) return
    const protect = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', protect); return () => window.removeEventListener('beforeunload', protect)
  }, [revisione, salvato])
  async function leggi() {
    const r = await supabase.rpc('leggi_contesto_preventivo_integrativo', { p_variante_id: varianteId })
    if (r.error) throw Error('Fonti o contratto non disponibili. Verifica che la migrazione Step 5 sia installata.')
    return leggiSnapshotIntegrativo(r.data, varianteId)
  }
  async function riferimenti(tabella: 'prezzi_lavorazioni' | 'memoria_prezzi', percorsoManuale = false) {
    if (tabella === 'prezzi_lavorazioni') return leggiCatalogo(supabase, 'codice')
    if (percorsoManuale) {
      const memoria = await leggiMemoriaPrezziPreventivo(supabase)
      if (mounted.current) setMemoriaRiservata(!memoria.autorizzata)
      return memoria.righe
    }
    const righe: PriceKnowledgeItem[] = []
    for (let da = 0; ; da += 500) {
      const r = await supabase.from(tabella).select('*').order('creato_il').range(da, da + 499)
      if (r.error) throw Error('Price Resolution non disponibile')
      righe.push(...r.data); if (r.data.length < 500) return righe
    }
  }
  async function anteprima() {
    if (inCorso.current || arrestato.current) return
    inCorso.current = true; setBusy(true); setErrore('')
    try { const s = await leggi(); if (mounted.current) { setSnapshot(s); if (s.documento_confermato) setSalvato(s.documento_confermato); else setPreview(true) } }
    catch (e) { if (mounted.current) setErrore(e instanceof Error ? e.message : 'Contesto non disponibile') }
    finally { inCorso.current = false; if (mounted.current) setBusy(false) }
  }
  async function leggiDocumento(): Promise<DocumentoBozza> {
    const { data, error } = await supabase.from('preventivi_cantiere')
      .select('id,descrizione_ai,json_voci_ai,provenienza_generazione')
      .eq('variante_id', varianteId).eq('natura', 'integrativo').maybeSingle()
    if (error) throw Error()
    return data ?? { id: null, descrizione_ai: null }
  }
  async function compilaManuale(rielabora = false) {
    if (inCorso.current || arrestato.current || salvato) return
    inCorso.current = true; setBusy(true); setErrore('')
    try {
      const s = modifica ? await leggi().catch(() => null) : await leggi()
      if (modifica && righeSalvate) {
        if (s && s.lavorazioni_presenti !== righeSalvate.length) throw Error('Bozza cambiata. Ricarica le lavorazioni.')
        precedenti.current = leggiBozza(varianteId, righeSalvate)
      } else if (s) contestoVariante(s)
      const mancanti: string[] = []
      const opzionale = async (label: string, fonte: Promise<PriceKnowledgeItem[]>) => {
        try { return await fonte } catch { mancanti.push(label); return [] }
      }
      const [p, m, h, doc] = await Promise.all([
        opzionale('listino', riferimenti('prezzi_lavorazioni')),
        opzionale('memoria', riferimenti('memoria_prezzi', true)),
        opzionale('storico', leggiStoricoPrezzi(supabase)),
        modifica ? leggiDocumento().catch(() => null) : null,
      ])
      if (!mounted.current) return
      const intestazione = s && s.documento_confermato && doc?.id !== s.documento_confermato ? null : doc
      if (modifica && !s) mancanti.push('fonti AI')
      if (modifica && !intestazione) mancanti.push('descrizione del Registro')
      setAvviso(mancanti.length ? 'Dati non disponibili · ' + mancanti.join(', ') + '. Puoi comunque modificare le lavorazioni.' : '')
      setDocumento(intestazione)
      const base = modifica ? apriBozza(precedenti.current, intestazione) : []
      let candidate = base
      if (rielabora) {
        if (!s || !modifica || !righeSalvate) throw Error('Fonti non disponibili. Riapri la variante per rielaborare.')
        verificaFontiRielaborazione(s, intestazione, righeSalvate.length, appuntiSalvati, preventivoId)
        const json = await richiestaAI(s, true)
        if (!mounted.current) return
        const proposte = leggiRispostaIntegrativa(json, s.contratto, p, m, h, s.lettura.fonti)
        candidate = preparaRielaborazione(base, proposte)
      }
      setRielaborata(rielabora); setSoloListini(null)
      setSnapshot(s); setPrezzi(p); setMemoria(m); setStorico(h); setVoci(candidate); setOriginali(base); setSuggerimenti(null)
      setDescrizione(modifica ? intestazione?.descrizione_ai ?? '' : s?.lettura.fonti.variante.descrizione || 'Preventivo Integrativo manuale')
      richiesta.current = crypto.randomUUID(); setManuale(true); setRevisione(true); setPreview(false)
    } catch (e) { if (mounted.current) setErrore(e instanceof Error ? e.message : 'Contesto non disponibile') }
    finally { inCorso.current = false; if (mounted.current) setBusy(false) }
  }
  async function confrontaListini() {
    if (!snapshot || !senzaTariffe || inCorso.current || arrestato.current) return
    inCorso.current = true; setBusy(true); setErrore(''); setSoloListini(null)
    try {
      const s = await leggi()
      contestoVariante(s, 'suggerimenti_integrativo')
      if (s.firma !== snapshot.firma) throw Error('Appunti cambiati. Riapri la variante.')
      // Solo i listini. Escludi anche storico e memoria che potrebbero già contenere la bozza.
      const prova = await generaDaQuaderno({ titolo: '', testo: senzaTariffe }, prezzi, [], [])
      if ((await leggi()).firma !== s.firma) throw Error('Appunti cambiati durante il confronto. Riapri la variante.')
      if (mounted.current) setSoloListini(prova.voci)
    } catch (e) { if (mounted.current) setErrore(e instanceof Error ? e.message : 'Confronto non disponibile') }
    finally { inCorso.current = false; if (mounted.current) setBusy(false) }
  }
  async function richiestaAI(s: SnapshotIntegrativo, rielabora = false) {
    const tipo = modifica ? 'suggerimenti_integrativo' : 'integrativo'
    contestoVariante(s, tipo)
    const { data, error } = await supabase.auth.getSession()
    if (error || !data.session) throw Error('Accesso richiesto')
    const response = await fetch('/api/genera-preventivo-ai', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` },
      body: JSON.stringify({ tipo, variante_id: varianteId, ...(rielabora ? { rielabora: true, firma: s.firma } : {}) }),
    })
    const json = await response.json()
    if (!response.ok) throw Error(typeof json.error === 'string' ? json.error : 'Generazione non confermata')
    if (json.integrativo?.firma !== s.firma) throw Error('Fonti cambiate durante la generazione. Riapri l’anteprima.')
    if ((modifica && json.integrativo?.solo_suggerimenti !== true) || (rielabora && json.integrativo?.rielabora !== true)) {
      throw Error('Risposta AI non valida.')
    }
    return json
  }
  async function genera() {
    if (!snapshot || inCorso.current || arrestato.current) return
    inCorso.current = true; setBusy(true); setErrore('')
    try {
      const s = await leggi()
      if (s.firma !== snapshot.firma) throw Error('Le fonti sono cambiate. Riapri la preparazione prima di continuare.')
      const json = await richiestaAI(s)
      if (modifica) {
        const proposte = leggiRispostaIntegrativa(json, s.contratto, prezzi, memoria, storico, s.lettura.fonti)
        if (mounted.current) setSuggerimenti(proposte.filter(v => v.operazione === 'nuova'))
        return
      }
      const [pp, m, archivio] = await Promise.all([riferimenti('prezzi_lavorazioni'), riferimenti('memoria_prezzi', true), leggiStoricoPrezzi(supabase)])
      const mm = m.filter(r => typeof r.prezzo_unitario === 'number' && Number.isFinite(r.prezzo_unitario))
      const righe = leggiRispostaIntegrativa(json, s.contratto, pp, mm, archivio, s.lettura.fonti)
      if (!mounted.current) return
      // Solo le nuove lavorazioni possono finire tra i suggerimenti. Mantieni ordine e riferimenti delle modifiche al contratto.
      const { daConfrontare } = separaRipetizioni(righe.filter(v => v.operazione === 'nuova'))
      const sospese = new Set(daConfrontare)
      const distinte: VoceBozza[] = righe.filter(v => !sospese.has(v))
      const descrizioneLavori = distinte.every(v => v.descrizioneFonte?.trim())
        ? distinte.map(v => v.descrizione).join('\n')
        : json.descrizione_intervento
      setAvviso(''); setManuale(false); setStorico(archivio); setPrezzi(pp); setMemoria(mm); setSnapshot(s)
      setVoci(distinte); setOriginali(distinte); setSuggerimenti(daConfrontare.length ? daConfrontare : null)
      setDescrizione(descrizioneLavori && descrizioneLavori.length <= 100000 ? descrizioneLavori : 'Preventivo Integrativo')
      richiesta.current = crypto.randomUUID(); setRevisione(true); setPreview(false)
    } catch (e) { if (mounted.current) setErrore(e instanceof Error ? e.message : 'Generazione non confermata') }
    finally { inCorso.current = false; if (mounted.current) setBusy(false) }
  }
  async function salvaModifiche(s: SnapshotIntegrativo | null) {
    let proposta
    try {
      if (rielaborata) {
        if (!s) throw Error('Riapri la variante per verificare le fonti.')
        verificaFontiRielaborazione(s, documento, precedenti.current.length, appuntiSalvati, preventivoId)
      }
      if (documento?.id && !descrizione.trim()) throw Error('Completa la descrizione dell’intervento.')
      proposta = preparaModifiche(s?.contratto ?? { id: preventivoId || '', voci: [] }, precedenti.current, voci)
    } catch (e) {
      setErrore(e instanceof Error ? e.message : 'Controlla le voci')
      return
    }
    const totale = totaleVociExcel(voci, true)
    if (!Number.isFinite(totale)) { setErrore('Controlla i valori prima di salvare.'); return }
    const avviso = proposta.eliminate ? ` Righe da eliminare: ${proposta.eliminate}.` : ''
    const destinazione = 'Il documento collegato nel Registro, se presente, sarà aggiornato insieme alla bozza.'
    const domanda = rielaborata
      ? `Sostituire le ${originali.length} voci salvate (${euro(totaleVociExcel(originali, true))}) con le ${voci.length} voci della proposta (${euro(totale)})?`
      : `Confermi quantità e prezzi di ${voci.length} voci per ${euro(totale)}?`
    if (!window.confirm(`${domanda}${avviso} ${destinazione} La variante resterà in bozza.`)) return
    inCorso.current = true; setBusy(true); setErrore('')
    try {
      const r = await supabase.rpc('revisiona_bozza_variante', {
        p_variante_id: varianteId, p_precedenti: precedenti.current, p_righe: proposta.righe,
        p_documento: documento && { id: documento.id, descrizione_precedente: documento.descrizione_ai, descrizione: descrizione.trim(),
          ...(s && (rielaborata || voci.some(v => v.daQuadernoAi)) ? { firma: s.firma } : {}) },
      })
      if (!mounted.current) return
      if (r.error?.code === '40001' || r.error?.code === '22023' || r.error?.code === '42501') {
        setErrore(r.error.code === '40001' ? 'Un’altra modifica è stata salvata. Esporta la tua bozza prima di chiudere e ricaricare.' :
          'Modifiche respinte. Controlla i valori, i permessi e lo stato della variante.')
        return
      }
      if (r.error || r.data?.variante_id !== varianteId || r.data?.numero_righe !== voci.length ||
          (documento && r.data?.preventivo_id !== documento.id) || inCentesimi(Number(r.data?.totale)) !== inCentesimi(totale)) {
        throw Error('Salvataggio non confermato')
      }
      setRevisione(false); setPreparazioneAperta(false)
      onSalvato()
    } catch {
      arrestato.current = true
      if (mounted.current) {
        setArrestoVisibile(true)
        setErrore('Esito incerto. Puoi esportare la bozza. Chiudi e ricarica le lavorazioni prima di riprovare.')
      }
    } finally { inCorso.current = false; if (mounted.current) setBusy(false) }
  }
  async function conferma() {
    if (inCorso.current || arrestato.current || salvato) return
    if (modifica) return salvaModifiche(snapshot)
    if (!snapshot) return
    try { validaRevisione(voci, snapshot.contratto); if (manuale && (!clienteManuale.trim() || !titoloManuale.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(dataManuale))) throw Error('Completa Cliente, Titolo e Data') } catch (e) { setErrore(e instanceof Error ? e.message : 'Revisione incompleta'); return }
    inCorso.current = true; setBusy(true); setErrore('')
    // One request identity, retained on an uncertain response. No automatic retry.
    try {
      const r = await supabase.rpc(manuale ? 'salva_preventivo_integrativo_manuale' : 'salva_preventivo_integrativo_generato', { p_variante_id: varianteId, p_richiesta_id: richiesta.current,
        p_firma: snapshot.firma, p_descrizione: descrizione, p_voci: voci, ...(manuale ? { p_metadati: { cliente: clienteManuale.trim(), titolo: titoloManuale.trim(), data: dataManuale } } : {}) })
      if (r.error || r.data?.preventivo_id !== richiesta.current || r.data?.variante_id !== varianteId) throw Error('Salvataggio non confermato: verifica il Registro e la bozza prima di altre azioni. Nessun retry automatico.')
      if (mounted.current) { setSalvato(r.data.preventivo_id); setRevisione(false); onSalvato() }
    } catch (e) { arrestato.current = true; if (mounted.current) { setArrestoVisibile(true); setErrore(e instanceof Error ? e.message : 'Salvataggio non confermato') } }
    finally { inCorso.current = false; if (mounted.current) setBusy(false) }
  }
  async function migliora(indice: number, applica?: (testo: string) => void) {
    const voce = voci[indice]; if (!voce || inCorso.current) return
    inCorso.current = true; setBusy(true); setErrore('')
    try {
      const testo = await miglioraDescrizione(voce.descrizione)
      if (mounted.current && window.confirm('Usare questa descrizione?\n\n' + testo)) applica?.(testo)
    } catch { if (mounted.current) setErrore('Nessuna riscrittura affidabile. Testo originale mantenuto.') }
    finally { inCorso.current = false; if (mounted.current) setBusy(false) }
  }
  const chiudiRevisione = (v: boolean) => {
    if (v || busy || !window.confirm('Chiudere e scartare la revisione non salvata?')) return
    setSoloListini(null)
    setRevisione(false)
    if (modifica) setPreparazioneAperta(false)
  }
  if (!modifica && !preparazioneAperta && !revisione && !incluso('creaPreventivo'))
    return <p role="status">La creazione di preventivi non è inclusa nell’abbonamento.</p>
  let stato = ''
  let numeroNarrative = snapshot ? snapshot.lettura.fonti.quaderni.length + 1 : 0
  if (snapshot && !modifica) { try { numeroNarrative = contestoVariante(snapshot).narrativa.fonti.length } catch (e) { stato = e instanceof Error ? e.message : 'Fonti non valide' } }
  return <VistaOperativa attiva={preparazioneAperta} visibile={!revisione} titolo="Preparazione preventivo integrativo"
    contesto={metadatiManuali?.titolo || 'Variante del cantiere'} etichettaRitorno={soloManuale ? '← Torna al preventivo manuale' : '← Torna alle varianti'}
    occupata={busy} onChiudi={() => setPreparazioneAperta(false)}>
  <section data-guida-scope={preparazioneAperta ? 'va-prepara' : undefined} aria-label="Generazione Preventivo Integrativo" className="preparazione-integrativo qw-surface" style={{ width: '100%', minWidth: 0, overflowWrap: 'anywhere' }}>
    {!preparazioneAperta && <h4>Preventivo Integrativo</h4>}
    {!soloManuale && !modifica && <button data-guida="va-integrativo" id={`sviluppa-${varianteId}`} type="button" disabled={busy || !!salvato || arrestoVisibile || revisione} onClick={() => { setPreparazioneAperta(true); void anteprima() }}>Genera Preventivo Integrativo</button>}
    <button data-guida={modifica ? 'va-modifica' : 'va-manuale'} id={modifica ? `sviluppa-${varianteId}` : undefined} type="button" disabled={busy || !!salvato || arrestoVisibile || revisione} onClick={() => { setPreparazioneAperta(true); void compilaManuale() }}>{modifica ? 'Modifica bozza' : 'Compila manualmente'}</button>
    {!soloManuale && modifica && !preparazioneAperta && <>
      {' '}<button data-guida="va-rielabora" type="button" disabled={busy || !!salvato || arrestoVisibile || revisione} onClick={() => { setPreparazioneAperta(true); void compilaManuale(true) }}>Rielabora con AI</button>
      <p>L’AI usa gli appunti salvati e le fonti collegate. Puoi confrontare la proposta con le lavorazioni prima di confermare.</p>
    </>}
    {busy && <p role="status">Preparazione o generazione in corso…</p>}
    {manuale && memoriaRiservata && <p role="status">Memoria prezzi riservata al titolare autorizzato. Restano disponibili prezzario e voci libere.</p>}
    {!revisione && errore && <p role="alert">{errore}</p>}
    {preparazioneAperta && preview && snapshot && <div aria-label="Anteprima generazione integrativa">
      <p>{numeroNarrative} fonti narrative · {snapshot.lettura.fonti.quaderni.length} Quaderni · {snapshot.lettura.fonti.foto.length} foto</p>
      <p>AI Osservatore: {!snapshot.lettura.analisi ? 'Non presente' : snapshot.lettura.analisi.allineata ? 'Allineata' : 'Non allineata'}</p>
      <p>Confronto con il preventivo base · {snapshot.contratto.voci.length} voci</p>
      {stato && <p role="alert">{stato}</p>}
      <p>Nel Quaderno o nella variante scrivi una lavorazione per riga, ad esempio «Pittura lavabile pareti, 40 m² a 10,50 €/m²». Controlla l’origine del prezzo in revisione.</p>
      <button data-guida="va-genera" type="button" disabled={busy || !!stato} onClick={() => void genera()}>Genera</button>
      <button data-guida="va-aggiorna-anteprima" type="button" disabled={busy} onClick={() => void anteprima()}>Aggiorna anteprima</button>
      <button data-guida="va-annulla-anteprima" type="button" onClick={() => setPreview(false)}>Annulla</button>
    </div>}
    {!modifica && preparazioneAperta && snapshot && !preview && !revisione && !salvato && <div aria-label="Contesto preparazione integrativa">
      <p>{numeroNarrative} fonti narrative · {snapshot.lettura.fonti.quaderni.length} Quaderni · {snapshot.lettura.fonti.foto.length} foto</p>
      <p>AI Osservatore: {!snapshot.lettura.analisi ? 'Non presente' : snapshot.lettura.analisi.allineata ? 'Allineata' : 'Non allineata'}</p>
      <p>Confronto con il preventivo base · {snapshot.contratto.voci.length} voci</p>
      {stato && <p role="alert">{stato}</p>}
    </div>}
    {revisione && (snapshot || modifica) && <PreventivoManualeFocus titolo={rielaborata ? 'Rielaborazione AI della bozza' : 'Revisione preventivo integrativo'} contesto={metadatiManuali?.titolo || 'Variante del cantiere'} etichettaRitorno={rielaborata ? 'Scarta proposta e torna alla variante' : modifica ? '← Torna alla variante' : '← Torna alla preparazione'} occupata={busy} onChiudi={() => chiudiRevisione(false)}>
    <div data-guida-scope="va-revisione">
    <fieldset disabled={busy || arrestoVisibile} style={{ border: 0, margin: 0, padding: 0 }} aria-label="Revisione Integrativo">
      {manuale && memoriaRiservata && <p role="status">Memoria prezzi riservata al titolare autorizzato. Restano disponibili prezzario e voci libere.</p>}
      {manuale && !modifica && <div>
        <label>Cliente <input data-guida="pr-cliente" value={clienteManuale} onChange={e => setClienteManuale(e.target.value)} /></label>
        <label>Titolo <input data-guida="pr-titolo" value={titoloManuale} onChange={e => setTitoloManuale(e.target.value)} /></label>
        <label>Data <input data-guida="pr-data" type="date" value={dataManuale} onChange={e => setDataManuale(e.target.value)} /></label>
      </div>}
      {avviso && <p role="status">{avviso}</p>}
      {rielaborata && <>
        <ConfrontoRielaborazione salvate={originali} proposte={voci} mantieni={voce => setVoci(attuali =>
          attuali.some(v => v.id_riga_bozza === voce.id_riga_bozza) ? attuali : [...attuali, { ...voce }])} />
        {documento?.id && <p>La descrizione del Registro conserva il testo precedente. Controlla se contiene misure da aggiornare.</p>}
      </>}
      {snapshot && <details>
        <summary data-guida="va-misure">Appunti e misure · {snapshot.lettura.fonti.quaderni.length} Quaderni collegati</summary>
        <p style={{whiteSpace: 'pre-wrap'}}>{snapshot.lettura.fonti.variante.descrizione}</p>
        {snapshot.lettura.fonti.quaderni.map(q => <div key={q.id}>
          <strong>{q.titolo}</strong><p style={{whiteSpace: 'pre-wrap'}}>{q.testo}</p>
        </div>)}
      </details>}
      {senzaTariffe && documento && !!prezzi.length && <details style={{marginBlock:12}}>
        <summary data-guida="va-listini">Confronto con i listini senza prezzi indicati</summary>
        <p>La prova usa il motore del Quaderno con le sole lavorazioni, misure e codici indicati.
          Esclude prezzi scritti, storico e memoria. Non salva né modifica la bozza.</p>
        <button data-guida="va-confronta" type="button" onClick={() => void confrontaListini()}>Confronta con AI senza prezzi</button>
        {soloListini && <section aria-label="Risultato confronto listini" aria-live="polite">
          <p>{soloListini.length} voci · {soloListini.filter(v => v.prezzo_unitario > 0).length} con prezzo da listino</p>
          <ol>{soloListini.map((v,i) => <li key={i} style={{marginBlock:10}}>
            <strong>{v.descrizione}</strong> · {v.quantita} {v.unita_misura} · {v.prezzo_unitario ? euro(v.prezzo_unitario) : 'Da prezzare'} · {v.fonte_prezzo} {v.priceResolution?.codiceRisolto}
            {!!v.priceResolution?.alternative?.length && <details><summary data-guida="va-riferimenti">Riferimenti da verificare</summary>
              {v.priceResolution.alternative.map((a,j) => <p key={j}>{a.fonte} {a.codice} · {euro(a.prezzo)}/{a.unita} · {a.descrizione}</p>)}
            </details>}
          </li>)}</ol>
        </section>}
      </details>}
      {verificaPreparazione(voci) && <aside role="note" className="qw-surface" style={{margin: '14px 0', padding: 12, borderLeft: '3px solid var(--ao-action)'}}>
        <strong>Preparazione delle superfici</strong>
        <p>Verifica separatamente per pareti e soffitto se servono rasatura con stucco dolce e fissativo. Controlla se il fondo è già incluso nella pittura o in un’altra voce prima di aggiungerlo.</p>
      </aside>}
      <RevisionePreventivoAiPanel modificaBozza={modifica} descrizioneSalvata={!!documento?.id} manuale={manuale} storicoRiferimento={storico} integrativo={snapshot?.contratto ?? { id: preventivoId || '', voci: [] }} confermaInCorso={busy || arrestoVisibile}
      strumentiBozza={modifica && !rielaborata && snapshot && documento
        ? { voci: suggerimenti, genera: () => { setSuggerimenti(null); void genera() } }
        : suggerimenti ? { voci: suggerimenti } : undefined}
      messaggioAi={errore} descrizionePreventivoAi={descrizione} setDescrizionePreventivoAi={setDescrizione}
      vociPreventivoAi={voci} setVociPreventivoAi={setVoci} vociPreventivoAiOriginali={originali}
      prezziRiferimento={prezzi} memoriaRiferimento={memoria} calcolaMediaPrezziSimili={confronto} verificaPrezzoAnomalo={avvisoPrezzo}
      formatMoney={euro} miglioraVocePreventivoAi={migliora}
      salvaInMemoriaPrezzi={() => {}} generaExcelDefinitivoPreventivoAi={() => {}} salvaRevisionePreventivoAi={conferma}
      preventivoRegistroCantiere="Preventivo Integrativo" setMostraRevisionePreventivoAi={chiudiRevisione}
      excelTable={{ borderCollapse: 'collapse' }} excelTh={{ padding: 8, border: '1px solid #ccc' }} excelTd={{ padding: 8, border: '1px solid #ccc' }} buttonPrimary={{ padding: 8 }} buttonSecondary={{ padding: 8 }} />
    </fieldset>
    <EsportaAnteprimaVariante varianteId={varianteId} nome={clienteManuale || metadatiManuali?.cliente || ''} titolo={titoloManuale} voci={voci}
      data={dataManuale} stampa={{ ...stampa, cliente: modifica ? stampa?.cliente : clienteManuale,
        intervento: modifica && documento?.id ? descrizione : undefined }} />
    </div>
    </PreventivoManualeFocus>}
    {salvato && <p role="status">Preventivo integrativo salvato nel Registro. La variante resta in bozza.</p>}
    <style>{`
      .preparazione-integrativo { min-width: 0; }
      .preparazione-integrativo button, .preparazione-integrativo input, .preparazione-integrativo select { min-width: 0; max-width: 100%; box-sizing: border-box; white-space: normal; overflow-wrap: anywhere; }
    `}</style>
  </section>
  </VistaOperativa>
}
