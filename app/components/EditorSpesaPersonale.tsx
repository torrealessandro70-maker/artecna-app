'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { attiva, coerente, nomeUso, ripartizione, type SpesaPersonale, type SceltaPersonale } from '../engines/fatture/spesePersonali'

import type { AnteprimaPersonale } from '../engines/fatture/selezionePersonale'

type Props = {
  anteprima?: AnteprimaPersonale
  nomi?: string[]
  predefinito?: string
  descrizione: string
  totale: number
  assegnata: string
  suggerimento: string
  esistente?: SpesaPersonale
  onAnnulla: () => void
  onSalva: (scelta: SceltaPersonale) => Promise<void>
}
type Tipo = SceltaPersonale['tipo']
const euro = (n: number) => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
const testo = (n?: number | null) => n == null ? '' : String(n).replace('.', ',')
function decimale(s: string) {
  return /^\d+(?:[.,]\d{1,2})?$/.test(s.trim()) ? Number(s.trim().replace(',', '.')) : NaN
}
function Storico({ voce }: { voce: SpesaPersonale }) {
  const quando = new Date(voce.data)
  return <li style={{ padding: '7px 0', borderTop: '1px solid var(--ao-divider)' }}>
    <strong>{nomeUso[voce.tipo]} · {voce.riferimento}</strong> · Rev. {voce.revisione} ·{' '}
    <time dateTime={voce.data}>{Number.isNaN(quando.getTime()) ? voce.data : quando.toLocaleString('it-IT', {
      dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Rome'
    })}</time>
    <div>{voce.motivo}</div>
    <div>Totale riga {euro(voce.totale)}
      {voce.tipo === 'promiscuo' && <> · Impresa {testo(voce.quota)}% · IVA detraibile {testo(voce.iva)}% · Costo deducibile {testo(voce.costo)}%</>}
      {voce.tipo !== 'ripristina' && <> · Uscita aziendale per uso privato {voce.uscita === null ? 'da verificare' : euro(voce.uscita)}</>}
    </div>
  </li>
}

export default function EditorSpesaPersonale({ descrizione, totale, assegnata, suggerimento, esistente, onAnnulla, onSalva, anteprima, nomi, predefinito }: Props) {
  const corrente = attiva(esistente)
  const dialogo = useRef<HTMLDialogElement>(null), blocco = useRef(false), id = useId()
  const [tipo, setTipo] = useState<Tipo>(corrente?.tipo ?? (anteprima ? 'personale' : 'da_verificare'))
  const [nome, setNome] = useState(corrente?.riferimento ?? predefinito ?? '')
  const motivi = { personale: 'Acquisto per uso personale', promiscuo: 'Acquisto per uso privato e aziendale',
    da_verificare: 'Destinazione da verificare', ripristina: '' }
  const notaCasa = 'Materiali per casa · Verificare agevolazione personale'
  const [motivo, setMotivo] = useState(corrente ? '' : motivi[tipo])
  const multipla = !!anteprima && anteprima.voci.length > 1
  const [quota, setQuota] = useState(corrente?.tipo === 'promiscuo' ? testo(corrente.quota) : '')
  const [iva, setIva] = useState(corrente?.tipo === 'promiscuo' ? testo(corrente.iva) : '')
  const [costo, setCosto] = useState(corrente?.tipo === 'promiscuo' ? testo(corrente.costo) : '')
  const [uscita, setUscita] = useState(testo(corrente?.uscita))
  const [invio, setInvio] = useState(false), [errore, setErrore] = useState('')
  useEffect(() => {
    const d = dialogo.current, prima = document.activeElement
    if (d && !d.open) d.showModal()
    return () => {
      d?.close()
      if (prima instanceof HTMLElement && prima.isConnected) prima.focus({ preventScroll: true })
    }
  }, [])

  const misto = tipo === 'promiscuo', ripristino = tipo === 'ripristina'
  const q = misto ? decimale(quota) : 0
  const i = decimale(iva), c = decimale(costo)
  const pagamento = ripristino || !uscita.trim() ? null : decimale(uscita)
  const quotaValida = !misto || (q > 0 && q < 100)
  const ivaErrata = !!iva.trim() && !(i >= 0 && i <= 100)
  const costoErrato = !!costo.trim() && !(c >= 0 && c <= 100)
  const uscitaValida = pagamento === null || (pagamento >= 0 && pagamento <= 999999999.99)
  const scelta: SceltaPersonale = {
    tipo, riferimento: nome.trim(), motivo: motivo.trim(),
    quota: ripristino ? null : q, uscita: pagamento,
    iva: misto ? i : tipo === 'personale' ? 0 : null,
    costo: misto ? c : tipo === 'personale' ? 0 : null,
  }
  const valido = coerente(scelta) && (!ripristino || !!corrente) && Number.isFinite(totale) && totale > 0
  // La quota della ditta va arrotondata per singola riga come nel registro.
  const importi = anteprima ? anteprima.voci.map(v => v.attesa.totale) : [totale]
  const impresa = quotaValida ? importi.reduce((somma, valore) =>
    somma + ripartizione({ totale: valore, tipo, quota: scelta.quota }).impresa, 0) : 0
  const quote = quotaValida ? { impresa, restante: Math.round(totale * 100) - impresa } : null
  const storico = esistente ? [esistente, ...(esistente.storico ?? []).filter(v => v.revisione !== esistente.revisione)] : []
  const annulla = () => { if (!blocco.current) onAnnulla() }
  async function salva() {
    if (blocco.current || !valido) return
    blocco.current = true
    setInvio(true)
    setErrore('')
    try {
      await onSalva(scelta)
    } catch (e) {
      setErrore(e instanceof Error ? e.message : 'Salvataggio non confermato. Controlla la riga.')
      blocco.current = false
      setInvio(false)
    }
  }

  return <dialog ref={dialogo} aria-labelledby={id} className="ao-spesa-personale"
    onCancel={e => { e.preventDefault(); e.stopPropagation(); annulla() }}
    onKeyDown={e => { if (e.key === 'Escape') e.stopPropagation() }}>
    <style>{`
      .ao-spesa-personale{width:min(660px,calc(100vw - 24px));max-height:calc(100dvh - 28px);padding:0;box-sizing:border-box;overflow:auto;overscroll-behavior:contain;color:var(--ao-text);background:var(--ao-surface);overflow-wrap:anywhere;white-space:normal;text-align:left;font-size:1rem;font-weight:400}
      .ao-spesa-personale::backdrop{background:rgb(10 25 46 / 55%)}
      .ao-spesa-personale .sp-corpo{display:grid;gap:12px;padding:clamp(12px,3vw,20px)}
      .ao-spesa-personale .sp-griglia{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(158px,100%),1fr));gap:10px}
      .ao-spesa-personale label{display:grid;gap:4px;min-width:0;font-size:.92em;font-weight:600;align-content:end}
      .ao-spesa-personale :is(input,select,textarea){box-sizing:border-box;min-width:0;width:100%;margin:0;min-height:44px;font-size:16px;font-weight:400;border:1px solid var(--ao-border);padding:8px}
      .ao-spesa-personale textarea{resize:vertical}
      .ao-spesa-personale small{display:block;color:var(--ao-muted);font-size:.875em}
      .ao-spesa-personale label + small{margin-top:5px}
      .ao-spesa-personale button{min-height:44px;max-width:100%;border:1px solid var(--ao-border);border-radius:var(--ao-radius-small);padding:8px 12px;color:var(--ao-text);background:var(--ao-surface);font-weight:600;white-space:normal}
      .ao-spesa-personale summary{cursor:pointer;padding:7px 0;font-weight:600}
      .ao-spesa-personale .sp-azioni{display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:8px;padding:12px;background:var(--ao-surface);border-top:1px solid var(--ao-divider)}
      @media(min-height:600px) and (min-width:370px){.ao-spesa-personale .sp-azioni{position:sticky;bottom:0}.ao-spesa-personale{scroll-padding-bottom:84px}}
    `}</style>
    <div className="sp-corpo" onChange={() => setErrore('')}>
      <div>
        <h3 id={id} style={{ margin: '0 0 6px' }}>{anteprima ? 'Anteprima spese personali' : 'Spesa personale'}</h3>
        <strong>{descrizione}</strong> · Totale {euro(totale)}
        {anteprima && <>
          <ul style={{maxHeight:'24vh', overflow:'auto', paddingLeft:20}}>
            {anteprima.voci.map(v => <li key={v.attesa.id}>Riga {v.numero} · {v.descrizione} · {euro(v.attesa.totale)}</li>)}
          </ul>
          {!!anteprima.escluse.length && <div role="status"><strong>Righe escluse</strong>
            {anteprima.escluse.map(m => <div key={m}>{m}</div>)}</div>}
          <small>La scelta riguarda solo le righe elencate, per intero. Nessun costo verrà addebitato a un cantiere.</small>
        </>}
      </div>
      {assegnata && <div><small>Assegnazioni precedenti · sola lettura</small><div style={{ whiteSpace: 'pre-line' }}>{assegnata}</div></div>}
      {esistente && <details>
        <summary>Storico ({storico.length}) · {nomeUso[esistente.tipo]} · {esistente.riferimento}</summary>
        <ul style={{ padding: 0, margin: 0, listStyle: 'none' }}>{storico.map(v => <Storico key={v.revisione} voce={v} />)}</ul>
      </details>}
      <div className="sp-griglia">
        <label>Classificazione
          <select aria-label="Classificazione" value={tipo} disabled={invio} onChange={e => {
            const prossimo = e.target.value as Tipo
            if (motivo === motivi[tipo] || motivo === notaCasa) setMotivo(motivi[prossimo])
            setTipo(prossimo)
          }}>
            <option value="da_verificare">Da verificare</option>
            <option value="personale">Solo personale · IVA e costo 0%</option>
            <option value="promiscuo">Uso promiscuo · casa e ditta</option>
            {corrente && <option value="ripristina">Ripristina assegnazione originale</option>}
          </select>
        </label>
        <label>Nome di riferimento
          <input required list={id + '-nomi'} value={nome} disabled={invio} maxLength={100} onChange={e => setNome(e.target.value)} />
        </label>
      </div>
      <datalist id={id + '-nomi'}>{nomi?.map(n => <option key={n} value={n} />)}</datalist>
      {!nome.trim() && suggerimento.trim() && suggerimento.trim().length <= 100 && <div>
        <button type="button" disabled={invio} onClick={() => setNome(suggerimento.trim())}>Usa «{suggerimento.trim()}»</button>
      </div>}
      {tipo === 'da_verificare' && <div>
        <small>IVA e deducibilità restano da valutare. Per lavori in casa puoi segnalare la verifica di un’eventuale detrazione personale.</small>
        <button type="button" disabled={invio || motivo.includes(notaCasa)}
          onClick={() => setMotivo(motivo && motivo !== motivi.da_verificare ? motivo + ' · ' + notaCasa : notaCasa)}>
          Segnala materiali per casa
        </button>
      </div>}
      {misto && <>
        <div className="sp-griglia">
          <label>Uso impresa (%)
            <input required inputMode="decimal" aria-invalid={!!quota.trim() && !quotaValida} value={quota} disabled={invio} onChange={e => setQuota(e.target.value)} />
          </label>
          <label>IVA detraibile (%)
            <input required inputMode="decimal" aria-invalid={ivaErrata} value={iva} disabled={invio} onChange={e => setIva(e.target.value)} />
          </label>
          <label>Costo deducibile (%)
            <input required inputMode="decimal" aria-invalid={costoErrato} value={costo} disabled={invio} onChange={e => setCosto(e.target.value)} />
          </label>
        </div>
        <small>Uso impresa maggiore di 0 e minore di 100. Indica le percentuali fiscali sul totale della riga, da 0 a 100, con al massimo due decimali.</small>
        {quotaValida && (i > q || c > q) && <small role="status">Una percentuale supera la quota di uso aziendale. Verifica gli importi prima di confermare.</small>}
        {(ivaErrata || costoErrato) && <div role="alert">Controlla {ivaErrata ? 'la percentuale IVA' : 'la percentuale di costo deducibile'}.</div>}
      </>}
      <div aria-live="polite" style={{ background: 'var(--ao-soft)', padding: 12, borderRadius: 'var(--ao-radius-small)' }}>
        {ripristino ? 'La riga tornerà alla classificazione originaria. Il ripristino e il motivo resteranno nello storico.'
          : !quote ? 'Inserisci la percentuale di uso impresa per vedere la ripartizione.'
          : <><small>Quota sul totale riga</small><strong>Impresa {euro(quote.impresa / 100)} · {tipo === 'da_verificare' ? 'Da verificare' : 'Personale'} {euro(quote.restante / 100)}</strong></>}
        {!ripristino && <small>{tipo === 'personale' ? 'IVA detraibile 0% · Costo deducibile 0%. ' : ''}La classificazione lascia invariati i registri fiscali.</small>}
      </div>
      {multipla && <small>L’eventuale pagamento dal conto aziendale resta da verificare per ogni riga. Puoi indicarlo in «Modifica o ripristina».</small>}
      {!ripristino && !multipla && <div>
        <label>Quota privata pagata dal conto aziendale (€)
          <input inputMode="decimal" value={uscita} disabled={invio} onChange={e => setUscita(e.target.value)}
            aria-invalid={!uscitaValida} aria-describedby={id + '-uscita'} />
        </label>
        <small id={id + '-uscita'}>Lascia vuoto se l’importo è ignoto. Scrivi 0 se l’impresa non ha pagato la quota privata.</small>
        {!uscitaValida && <div role="alert">Inserisci un importo da 0 a 999.999.999,99 €, con al massimo due decimali.</div>}
      </div>}
      <label>{ripristino ? 'Motivo del ripristino' : 'Motivo della classificazione'}
        <textarea required value={motivo} disabled={invio} rows={2} maxLength={250} onChange={e => setMotivo(e.target.value)} />
      </label>
    </div>
    <div className="sp-azioni">
      {errore && <div role="alert" style={{ color: 'var(--ao-negative)', width: '100%' }}>{errore}</div>}
      {invio && <span role="status">Salvataggio in corso…</span>}
      <button type="button" disabled={invio} onClick={annulla}>Annulla</button>
      <button type="button" disabled={invio || !valido} onClick={() => void salva()} style={{ background: 'var(--ao-action)', color: 'var(--ao-on-action)' }}>
        {ripristino ? 'Conferma ripristino' : 'Conferma e salva'}
      </button>
    </div>
  </dialog>
}
