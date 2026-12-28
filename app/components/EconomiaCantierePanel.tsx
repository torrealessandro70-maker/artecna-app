'use client'

import { calcolaGestione, contrattoAggiornato as calcolaContratto, type ContrattoBase, type StatoVarianti } from '../engines/economia/contrattiAggiornati'
import { CostiFornitoriVista, useCostiFornitori } from './CostiFornitoriRettificati'
import { deltaRettifiche, rettificheCompatibiliConBase } from '../engines/fatture/note-credito'
import { useEffect, useState, type ComponentProps } from 'react'
import RiepilogoIncassiCantiere from './RiepilogoIncassiCantiere'
import EconomiaGraficiPanel from './EconomiaGraficiPanel'
import FiltroPeriodoEconomia from './FiltroPeriodoEconomia'
import RiepilogoCostiEconomiaPanel from './RiepilogoCostiEconomiaPanel'
import SalDettagliatoPanel from './SalDettagliatoPanel'
import AccontiEconomiaPanel from './AccontiEconomiaPanel'
import { accontiCaricati, selezionaAcconti, messaggioAcconti } from '../engines/economia/accontiCantiere'
import VariantiCantierePanel from './VariantiCantierePanel'
import ScomposizioneContrattuale from './ScomposizioneContrattuale'
import ManodoperaEconomiaDettaglio from './ManodoperaEconomiaDettaglio'
import { ErroreLetturaVarianti, ErroreMaterialiOperativi, leggiScomposizioneVarianti, leggiCostoQuoteFattura, leggiMaterialiDaContabilizzare, aggiungiCostoQuote, type ScomposizioneVarianti, type StatoMaterialiOperativi } from '../engines/economia/riepilogoEconomico'

type EconomiaSezione = 'riepilogo' | 'costi' | 'sal' | 'rapportini'
type Riepilogo = {
  preventivoCantiere: number
  totaleManodoperaCantiere: number
  totaleMaterialiEconomia: number
  totaleAttrezziEconomia: number
  totaleCostiCantiere: number
  totaleAccontiCantiere: number
  residuoDaIncassare: number
  utileCantiere: number
  margineCantiere: string
  formatMoney: (n: number) => string
}
export type EconomiaPanelProps = {
  contrattoBase: ContrattoBase | null
  letturaCondivisa?: { stato: StatoVarianti | undefined; invalida: () => void }
  costiAttribuibili?: boolean
  materialiBaseIds?: (string | undefined)[]
  riepilogo: Riepilogo
  periodo: ComponentProps<typeof FiltroPeriodoEconomia>
  costi: Omit<ComponentProps<typeof RiepilogoCostiEconomiaPanel>, 'cantiereScheda'>
  sal: Omit<ComponentProps<typeof SalDettagliatoPanel>, 'contestuale' | 'cantiereContestuale' | 'cantiereScheda'>
  acconti: Omit<ComponentProps<typeof AccontiEconomiaPanel>, 'cantiereScheda'>
}
type Props = {
  cantiere: { id: string; nome: string }
  panelProps: EconomiaPanelProps
}

export default function EconomiaCantierePanel({ cantiere, panelProps: p }: Props) {
  const [economiaSezione, setEconomiaSezione] = useState<EconomiaSezione>('riepilogo')
  const [aggiornamentoKpi, setAggiornamentoKpi] = useState(0)
  const [manodoperaAperta, setManodoperaAperta] = useState(false)
  const condivisa = p.letturaCondivisa !== undefined
  const preventivoId = p.contrattoBase?.preventivoId
  const importoBase = p.contrattoBase?.importo
  const supabase = p.sal.supabase
  const [locale, setLocale] = useState<{
    cantiereId: string; preventivoId: string; revisione: number; client: typeof supabase; lettura: StatoVarianti
  } | null>(null)
  const [operativi, setOperativi] = useState<{
    snapshot: ScomposizioneVarianti; client: typeof supabase; cantiereId: string; esito: StatoMaterialiOperativi
  } | null>(null)
  const da = p.periodo.economiaDataDa, a = p.periodo.economiaDataA
  const rettifiche = useCostiFornitori(supabase, cantiere.id, da, a)
  const [quoteFattura, setQuoteFattura] = useState<{ cantiereId: string; da: string; a: string; client: typeof supabase; costo: number | null } | null>(null)

  useEffect(() => {
    let obsoleta = false
    setQuoteFattura(null)
    void leggiCostoQuoteFattura(supabase, cantiere.id, da, a).then(
      costo => { if (!obsoleta) setQuoteFattura({ cantiereId: cantiere.id, da, a, client: supabase, costo }) },
      () => { if (!obsoleta) setQuoteFattura({ cantiereId: cantiere.id, da, a, client: supabase, costo: null }) },
    )
    return () => { obsoleta = true }
  }, [supabase, cantiere.id, da, a, aggiornamentoKpi, economiaSezione])

  useEffect(() => {
    if (condivisa || !preventivoId) return
    let obsoleta = false
    const ricevi = (lettura: StatoVarianti) => {
      if (!obsoleta) setLocale({ cantiereId: cantiere.id, preventivoId, revisione: aggiornamentoKpi, client: supabase, lettura })
    }
    void leggiScomposizioneVarianti(supabase, cantiere.id, preventivoId).then(
      scomposizione => ricevi({ stato: 'verificato', scomposizione }),
      causa => ricevi({ stato: 'errore', motivo: causa instanceof ErroreLetturaVarianti
        ? causa.message : 'Elaborazione del riepilogo non riuscita' }),
    )
    return () => { obsoleta = true }
  }, [condivisa, cantiere.id, preventivoId, supabase, aggiornamentoKpi])

  const lettura = condivisa ? p.letturaCondivisa?.stato :
    locale?.cantiereId === cantiere.id && locale.preventivoId === preventivoId &&
    locale.revisione === aggiornamentoKpi && locale.client === supabase ? locale.lettura : undefined
  const contratto = calcolaContratto(p.contrattoBase, lettura)
  const deltaVariantiApprovate = contratto.delta
  const contrattoAggiornato = contratto.aggiornato
  const erroreContratto = contratto.stato === 'errore' || contratto.stato === 'non_determinabile'
  const statoContratto = contratto.messaggio
  const snapshot = contratto.stato === 'verificato' && lettura?.stato === 'verificato' ? lettura.scomposizione : null
  const scomposizione = snapshot ? { ...snapshot, cantiereNome: cantiere.nome } : null
  const materialiOperativi: StatoMaterialiOperativi = operativi?.snapshot === snapshot &&
    operativi.cantiereId === cantiere.id && operativi.client === supabase ? operativi.esito : { stato: 'caricamento' }
  useEffect(() => {
    if (!snapshot) return
    let obsoleta = false
    const ricevi = (esito: StatoMaterialiOperativi) => {
      if (!obsoleta) setOperativi({ snapshot, client: supabase, cantiereId: cantiere.id, esito })
    }
    void leggiMaterialiDaContabilizzare(supabase, cantiere.id, snapshot).then(
      dati => ricevi({ stato: 'verificato', dati }),
      causa => ricevi({ stato: 'errore', motivo: causa instanceof ErroreMaterialiOperativi
        ? causa.message : 'elaborazione non riuscita' }),
    )
    return () => { obsoleta = true }
  }, [snapshot, supabase, cantiere.id])
  const costoFattura = quoteFattura?.cantiereId === cantiere.id && quoteFattura.da === da && quoteFattura.a === a && quoteFattura.client === supabase ? quoteFattura.costo : null
  const baseCoerente = rettifiche.dati ? rettificheCompatibiliConBase(rettifiche.dati, (p.materialiBaseIds ?? p.costi.materialiCantiere.filter(m => m.cantiere === cantiere.nome).map(m => m.id))) : false
  const deltaCredito = rettifiche.dati && baseCoerente ? deltaRettifiche(rettifiche.dati) : null
  const costiIntegrati = p.costiAttribuibili === false || costoFattura === null || deltaCredito === null ? null : aggiungiCostoQuote(p.riepilogo.totaleMaterialiEconomia, p.riepilogo.totaleCostiCantiere, costoFattura + deltaCredito)
  const costoMateriali = costiIntegrati?.materiali ?? null
  const costiTotali = costiIntegrati?.costi ?? null
  const { utile: utileAggiornato, margine: margineAggiornato } = calcolaGestione(contrattoAggiornato, costiTotali)
  const accontiCumulativi = accontiCaricati(p.acconti.statoAcconti)
    ? selezionaAcconti(p.acconti.accontiCantiere, cantiere.nome, cantiere.id)
      .reduce((tot, a) => tot + Number(a.importo || 0), 0) : null
  const salMaturato = p.sal.salLavorazioni
    .filter(s => s.cantiere === cantiere.nome)
    .reduce((tot, s) => tot + Number(s.importo_maturato || 0), 0)
  const daRichiedere = accontiCumulativi !== null ? salMaturato - accontiCumulativi : null
  const residuoContrattuale = contrattoAggiornato !== null && accontiCumulativi !== null
    ? contrattoAggiornato - accontiCumulativi : null
  const kpiContrattuali: [string, number | null][] = [
    ['Contratto base', contratto.base],
    ['Varianti ordinarie approvate', scomposizione?.ordinarie ?? null],
    ['Manodopera Economia approvata', scomposizione?.manodopera ?? null],
    ['Materiali Economia approvati', scomposizione?.materiali ?? null],
    ['Voci generiche Economia approvate', scomposizione?.generiche ?? null],
    ['Contratto aggiornato', contrattoAggiornato],
    ['SAL maturato', salMaturato],
    ['Acconti registrati', accontiCumulativi],
    ['Da richiedere', daRichiedere],
    ['Residuo storico sugli acconti registrati', residuoContrattuale],
  ]
  const apriCosto = (setter: (v: boolean) => void) => (visibile: boolean) => {
    setter(visibile)
    if (visibile) setEconomiaSezione('costi')
  }
  const kpi: [string, number | null][] = [
    ['Costi totali', costiTotali],
    ['Manodopera', p.riepilogo.totaleManodoperaCantiere],
    ['Materiali', costoMateriali],
    ['Attrezzature', p.riepilogo.totaleAttrezziEconomia],
  ]
  return (
    <section aria-label="Economia del cantiere" className="economia-dashboard" style={{ padding: 16, border: '1px solid var(--ao-divider)', borderRadius: 'var(--ao-radius)', background: 'var(--ao-surface)', minWidth: 0, overflowWrap: 'anywhere' }}>
      <h3 style={{ margin: '0 0 16px', fontSize: 22 }}>Economia</h3>
      <div aria-label="Indicatori Economia" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 12, marginBottom: 16 }}>
        <CostiFornitoriVista dati={rettifiche.dati} errore={rettifiche.errore} compatta soloKpi />
        <article data-guida="ca-incassi" style={{ minWidth: 0, padding: 12, border: '1px solid var(--ao-border)', borderRadius: 8 }}>
          <h4 style={{ margin: '0 0 8px', fontSize: 14, color: 'var(--ao-muted)' }}>Acconti registrati</h4>
          {accontiCumulativi === null ? <span role={p.acconti.statoAcconti === 'errore' ? 'alert' : 'status'}>{messaggioAcconti(p.acconti.statoAcconti)}</span> : <strong style={{ fontSize: 22 }}>{p.riepilogo.formatMoney(accontiCumulativi)}</strong>}
        </article>
        {scomposizione && <article data-guida="ca-approvato" style={{ minWidth: 0, padding: 12, border: '1px solid var(--ao-border)', borderRadius: 8 }}>
          <h4 style={{ margin: '0 0 8px', fontSize: 14, color: 'var(--ao-muted)' }}>Lavori in economia approvati</h4>
          <p style={{ margin: '4px 0', fontSize: 14 }}>Manodopera: <strong>{p.riepilogo.formatMoney(scomposizione.manodopera)}</strong></p>
          <p style={{ margin: '4px 0', fontSize: 14 }}>Materiali: <strong>{p.riepilogo.formatMoney(scomposizione.materiali)}</strong></p>
          {scomposizione.generiche > 0 && <p style={{ margin: '4px 0', fontSize: 14 }}>Voci generiche: <strong>{p.riepilogo.formatMoney(scomposizione.generiche)}</strong></p>}
        </article>}
      </div>
      <nav aria-label="Sezioni economia" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingBottom: 12, marginBottom: 16, borderBottom: '1px solid #e2e8f0' }}>
        {([['riepilogo', 'Riepilogo'], ['costi', 'Costi'], ['sal', 'SAL e acconti'], ['rapportini', 'Rapportini']] as const).map(([sezione, label]) => (
          <button key={sezione} data-guida={{
            riepilogo: 'ca-riepilogo', costi: 'ca-costi', sal: 'ca-sal-acconti', rapportini: 'ca-lavori-economia',
          }[sezione]} type="button" aria-pressed={economiaSezione === sezione} onClick={() => {
            setManodoperaAperta(false)
            setEconomiaSezione(sezione)
            // L'approvazione può aver materializzato nuove righe dopo il caricamento iniziale.
            if (sezione === 'sal') void p.sal.caricaSalLavorazioni()
          }}
            style={{ minHeight: 44, minWidth: 0, maxWidth: '100%', boxSizing: 'border-box', padding: '8px 12px', borderRadius: 8, whiteSpace: 'normal', cursor: 'pointer', border: '1px solid #cbd5e1', background: economiaSezione === sezione ? '#0f172a' : '#fff', color: economiaSezione === sezione ? '#fff' : '#334155' }}>
            {label}
          </button>
        ))}
      </nav>
      {economiaSezione === 'rapportini' && <VariantiCantierePanel
        key={cantiere.id} cantiereId={cantiere.id} economiaRapportini
        onCambioStato={() => { setAggiornamentoKpi(v => v + 1); p.letturaCondivisa?.invalida() }}
        stampaContesto={{ nome: cantiere.nome, contrattoBase: importoBase ?? null, preventivoId: preventivoId ?? null }} />}
      {economiaSezione === 'riepilogo' && <section aria-label="Riepilogo economico">
        <RiepilogoIncassiCantiere key={cantiere.id} cantiere={cantiere.id} contratto={contrattoAggiornato}
          sal={salMaturato} varianti={deltaVariantiApprovate} formatMoney={p.riepilogo.formatMoney} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: 10, marginBottom: 16 }}>
          <h4 style={{ gridColumn: '1 / -1', margin: '0' }}>Contratto</h4>
          {kpiContrattuali.map(([label, value]) => <article key={label}
            data-guida={label === 'Contratto base' ? 'ca-base'
              : label === 'Contratto aggiornato' ? 'ca-aggiornato'
              : label === 'SAL maturato' ? 'ca-maturato'
              : label === 'Acconti registrati' ? 'ca-incassi'
              : label === 'Da richiedere' ? 'ca-richiedere'
              : label === 'Residuo storico sugli acconti registrati' ? 'ca-residuo'
              : 'ca-approvato'}
            style={{ padding: 14, border: '1px solid var(--ao-divider)', borderRadius: 10 }}>
            <div style={{ fontSize: 13, color: 'var(--ao-muted)' }}>{label}</div>
            {value === null
              ? ['Acconti registrati', 'Da richiedere'].includes(label)
                ? <span role={p.acconti.statoAcconti === 'errore' ? 'alert' : 'status'}>{messaggioAcconti(p.acconti.statoAcconti)}</span>
                : <span role={erroreContratto ? 'alert' : 'status'}>{statoContratto}</span>
              : <strong style={{ fontSize: 20 }}>{label === 'Varianti approvate' && value > 0 ? '+' : ''}{p.riepilogo.formatMoney(value)}</strong>}
          </article>)}
          <h4 style={{ gridColumn: '1 / -1', margin: '0' }}>Costi aziendali</h4>
          {kpi.map(([label, value]) => <article key={label} style={{ padding: 14, border: '1px solid var(--ao-divider)', borderRadius: 10 }}>
            <div style={{ fontSize: 13, color: 'var(--ao-muted)' }}>{label}</div>
            {value === null ? <span role="status">Costi fattura non disponibili</span> : <strong style={{ fontSize: 20 }}>{p.riepilogo.formatMoney(value)}</strong>}
          </article>)}
          <h4 style={{ gridColumn: '1 / -1', margin: '0' }}>Redditività</h4>
          <article data-guida="ca-utile" style={{ padding: 14, border: '1px solid var(--ao-divider)', borderRadius: 10 }}>
            <div style={{ fontSize: 13, color: 'var(--ao-muted)' }}>Utile gestionale</div>
            {utileAggiornato === null
              ? <span role={erroreContratto ? 'alert' : 'status'}>{costiTotali === null ? 'Costi fattura non disponibili' : statoContratto}</span>
              : <strong style={{ fontSize: 20 }}>{p.riepilogo.formatMoney(utileAggiornato)}</strong>}
          </article>
          <article data-guida="ca-margine" style={{ padding: 14, border: '1px solid var(--ao-divider)', borderRadius: 10 }}>
            <div style={{ fontSize: 13, color: 'var(--ao-muted)' }}>Margine gestionale</div>
            {margineAggiornato === null
              ? <span role={erroreContratto ? 'alert' : 'status'}>{costiTotali === null ? 'Costi fattura non disponibili' : statoContratto}</span>
              : <strong style={{ fontSize: 20 }}>{margineAggiornato.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%</strong>}
          </article>
        </div>
        <details aria-label="Aggiornamenti contrattuali" style={{ marginBottom: 12 }}><summary data-guida="ca-approvazioni">Aggiornamenti contrattuali approvati</summary>
          {scomposizione
            ? <ScomposizioneContrattuale valori={scomposizione} statoOperativi={materialiOperativi} formatMoney={p.riepilogo.formatMoney} />
            : <p role={erroreContratto ? 'alert' : 'status'}>{statoContratto}</p>}
          <p>La scomposizione è già compresa nelle Varianti approvate e non si somma nuovamente al contratto.</p>
        </details>
        {preventivoId && <div>
          <button type="button" data-guida="ca-manodopera" aria-expanded={manodoperaAperta} onClick={() => setManodoperaAperta(aperta => !aperta)}>
            {manodoperaAperta ? 'Chiudi Manodopera Economia' : 'Apri Manodopera Economia'}
          </button>
          {manodoperaAperta && <ManodoperaEconomiaDettaglio key={`${cantiere.id}:${preventivoId}:${aggiornamentoKpi}`} client={supabase} cantiereId={cantiere.id} contrattoId={preventivoId} cantiereNome={cantiere.nome} />}
        </div>}
        <div className="economia-cantiere-grafici">
          {costoMateriali !== null && costoMateriali < 0 && <p>Nel periodo il costo materiali è negativo per le rettifiche: consultare il dettaglio firmato anziché il grafico di ripartizione.</p>}
          {contrattoAggiornato !== null && utileAggiornato !== null && margineAggiornato !== null && accontiCumulativi !== null && costoMateriali !== null && costoMateriali >= 0 && <EconomiaGraficiPanel {...p.riepilogo} cantiereScheda={cantiere.nome}
            preventivoCantiere={contrattoAggiornato}
            totaleMaterialiEconomia={costoMateriali}
            totaleCostiCantiere={costiTotali}
            totaleAccontiCantiere={accontiCumulativi}
            residuoDaIncassare={residuoContrattuale}
            utileCantiere={utileAggiornato}
            margineCantiere={margineAggiornato.toFixed(1)}
            setMostraDettaglioManodopera={apriCosto(p.costi.setMostraDettaglioManodopera)}
            setMostraDettaglioMateriali={apriCosto(p.costi.setMostraDettaglioMateriali)}
            setMostraDettaglioAttrezzi={apriCosto(p.costi.setMostraAttrezziCantiere)} />}
        </div>
      </section>}
      {economiaSezione === 'costi' && <section aria-label="Costi del cantiere" style={{ minWidth: 0, overflowX: 'auto' }}>
        <CostiFornitoriVista dati={rettifiche.dati} errore={rettifiche.errore} compatta />
        {rettifiche.dati && !baseCoerente && <p role="alert">Fonte originaria non compresa nella base legacy del Cantiere: totale generale non disponibile. Il riepilogo documentale mostra le quote verificate e le rettifiche.</p>}
        <FiltroPeriodoEconomia {...p.periodo} />
        <RiepilogoCostiEconomiaPanel {...p.costi} cantiereScheda={cantiere.nome} />
      </section>}
      {economiaSezione === 'sal' && <section aria-label="SAL e acconti" style={{ display: 'grid', gap: 20, minWidth: 0, overflowX: 'auto' }}>
        <div className="economia-cantiere-acconti" style={{ minWidth: 0 }}>
          <AccontiEconomiaPanel {...p.acconti} cantiereScheda={cantiere.nome} cantiereId={cantiere.id}
            totaleAccontiCantiere={accontiCumulativi} residuoDaIncassare={residuoContrattuale} />
        </div>
        {contrattoAggiornato === null && <p role={erroreContratto ? 'alert' : 'status'}>{statoContratto}</p>}
        <details>
          <summary data-guida="ca-sal-dettagliato">SAL dettagliato</summary>
          <SalDettagliatoPanel {...p.sal} scomposizioneEconomiaApprovata={scomposizione ?? null} contestuale cantiereContestuale={cantiere} cantiereScheda={cantiere.nome} />
        </details>
      </section>}
      <style>{`
        .economia-cantiere-acconti button { min-height: 44px; }
        .economia-dashboard summary { cursor: pointer; padding-block: 8px; }
        .economia-dashboard article { min-width: 0; }
        .economia-dashboard input, .economia-dashboard select { min-width: 0; max-width: 100%; box-sizing: border-box; }
        .economia-dashboard button { max-width: 100%; white-space: normal; overflow-wrap: anywhere; }
        #area-lavoro-principale:has(.economia-dashboard) > details { padding: 10px !important; margin-top: 10px !important; border-radius: 10px !important; }
        .economia-cantiere-grafici > div > div { min-width: 0; }
        @media (max-width: 760px) {
          .economia-cantiere-grafici > div { grid-template-columns: minmax(0, 1fr) !important; }
        }
      `}</style>
    </section>
  )
}
