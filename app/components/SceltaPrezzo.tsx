'use client'

import { useState } from 'react'
import { impostaRicarico, ricaricoSic24, scegliPrezzo, type VocePrezzo } from '../engines/price-resolution/scelta-prezzo'
import type { AlternativaPrezzo } from '../engines/price-resolution/motore-prezzi'

const euro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 6 })
const percento = new Intl.NumberFormat('it-IT', { style: 'percent', maximumFractionDigits: 1 })

export default function SceltaPrezzo({ voce, aggiorna, ripetizione }: {
  voce: VocePrezzo; aggiorna: (voce: VocePrezzo) => void; ripetizione?: number
}) {
  const [costo, setCosto] = useState('')
  const prezzo = Number(voce.prezzo_unitario || 0)
  const um = voce.unita_misura || ''
  const r = voce.priceResolution
  const ricarico = ricaricoSic24(voce)
  const delFile = r?.status === 'documento'
  const manuale = r?.strategy === 'selezione_manuale'
  const confronti = Array.isArray(r?.alternative) ? r.alternative : []
  const affiancati = confronti.length > 1 && !delFile && !voce.priceResolutionInvalidated &&
    (r?.confrontoFonti || (!prezzo && confronti.some(a => a.fonte.startsWith('SIC24')) &&
      confronti.some(a => /^(?:Storico|Listino) ARTECNA/.test(a.fonte))))
  const costoValido = /^\d+(?:[.,]\d+)?$/.test(costo.trim()) ? Number(costo.replace(',', '.')) : NaN
  const scarto = prezzo - costoValido
  const scegli = (a: AlternativaPrezzo, stima = false) => aggiorna(scegliPrezzo(voce, a, stima))
  return <section aria-label="Origine e scelta del prezzo" style={{ display: 'grid', gap: 7, marginBlock: 8, maxWidth: 'min(80ch, calc(100vw - 54px))', overflowWrap: 'anywhere' }}>
    <div data-guida="pr-origine-prezzo"><strong>{voce.priceResolutionInvalidated && voce.fonte_prezzo !== 'Prezzo manuale' && voce.fonte_prezzo !== 'Media memoria scelta in revisione'
        ? 'Voce modificata, ricontrolla il prezzo' : voce.fonte_prezzo || (prezzo > 0 ? 'Prezzo in bozza' : 'Da prezzare')}</strong>
      {!voce.priceResolutionInvalidated && r?.codiceRisolto && !r.codiceRisolto.startsWith('ART_') && ' · ' + r.codiceRisolto}
      {!voce.priceResolutionInvalidated && manuale && ' · Scelta manuale'}
      {prezzo !== 0 && ' · ' + euro.format(prezzo) + ' / ' + um}
    </div>
    {ripetizione && <span style={{ color: 'var(--ao-warning)' }}>Stessa descrizione, U.M. e quantità della voce {ripetizione}. Verifica che siano lavorazioni distinte.</span>}
    {ricarico && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
      <span>Base SIC24 {euro.format(ricarico.base)} / {um}{ricarico.attivo && ' · Ricarico applicato +25%'}</span>
      <button data-guida="pr-ricarico" type="button" onClick={() => aggiorna(impostaRicarico(voce, !ricarico.attivo))}>
        {ricarico.attivo ? 'Ripristina prezzo base' : 'Applica +25% · ' + euro.format(ricarico.conRicarico)}
      </button>
    </div>}
    {affiancati && <div role="group" aria-label="Confronto tariffe">
      <strong>{prezzo ? 'Confronta i prezzi' : 'Prezzo da scegliere · escluso dal totale'}</strong>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 215px), 1fr))', gap: 8, marginTop: 6 }}>
        {confronti.map((a, i) => {
          const attuale = r?.codiceRisolto === a.codice && voce.fonte_prezzo === a.fonte && r?.prezzoBase === a.prezzo &&
            (!r.descrizioneRisolta || r.descrizioneRisolta === a.descrizione) &&
            (!r.unitaMisuraRisolta || r.unitaMisuraRisolta === a.unita)
          const differenza = (a.prezzo - prezzo) * Number(voce.quantita)
          const codice = a.codice?.startsWith('ART_') ? '' : a.codice
          return <div key={i} style={{ display: 'grid', alignContent: 'start', gap: 6, minWidth: 0, padding: 10,
            border: '1px solid ' + (attuale ? 'var(--ao-positive)' : 'var(--ao-border)'),
            background: attuale ? 'var(--ao-soft)' : 'var(--ao-surface)', borderRadius: 'var(--ao-radius)' }}>
            <strong>{a.fonte.replace('Listino ARTECNA · ARTECNA', 'Listino ARTECNA')}</strong>
            <span>{euro.format(a.prezzo)} / {um}{attuale && ricarico?.attivo && ' · base prima del +25%'}</span>
            {codice && <small>{codice}</small>}
            {prezzo !== 0 && !attuale && Number.isFinite(differenza) && differenza !== 0 &&
              <span>{differenza > 0 ? '+' : ''}{euro.format(Math.round(differenza * 100) / 100)} sulla voce</span>}
            {a.motivo && <small>{a.motivo}</small>}
            <details><summary data-guida="pr-tariffa" style={{ cursor: 'pointer' }}>Descrizione della tariffa</summary>{a.descrizione}</details>
            <button data-guida="pr-usa-tariffa" type="button" disabled={attuale} onClick={() => scegli(a)}>
              {attuale ? 'In uso' : 'Usa ' + euro.format(a.prezzo) + ' / ' + um}
            </button>
          </div>
        })}
      </div>
    </div>}
    {delFile && confronti.length > 0 && prezzo !== confronti[0].prezzo && <span>
      Prezzo del documento conservato. Per confronto, {confronti[0].fonte} indica {euro.format(confronti[0].prezzo)} / {um}.
    </span>}
    {!affiancati && !prezzo && !voce.priceResolutionInvalidated && !!r && (r.status === 'suggested' || r.valutazioneAi) && <div>
      <strong>Prezzo da scegliere · escluso dal totale</strong>
      <p>{r.reasons?.join(' ')}</p>
      {confronti.map((a, i) => <details key={i} style={{ marginBlock: 6 }}>
        <summary data-guida="pr-confronto" style={{ cursor: 'pointer' }}>{euro.format(a.prezzo)} / {a.unita} · {a.fonte} {a.codice}</summary>
        {a.motivo && <p>{a.motivo}</p>}
        <p>{a.descrizione}</p>
        <button data-guida="pr-usa-tariffa" type="button" onClick={() => scegli(a)}>Usa {euro.format(a.prezzo)} / {a.unita}</button>
      </details>)}
      {!!r.valutazioneAi && !confronti.length && <button data-guida="pr-usa-stima" type="button" onClick={() => scegli({
        prezzo: r.valutazioneAi!, unita: um, fonte: 'Stima AI scelta in revisione · da verificare', descrizione: voce.descrizione ?? '', sic24Completo: false,
      }, true)}>Usa stima AI da verificare · {euro.format(r.valutazioneAi)} / {um}</button>}
    </div>}
    {prezzo > 0 && Number(voce.quantita) > 0 && <details>
      <summary data-guida="pr-margine" style={{ cursor: 'pointer' }}>Verifica margine sul costo</summary>
      <label>Costo per {um} (€) <input data-guida="pr-costo" inputMode="decimal" value={costo} style={{ width: 110 }}
        onChange={e => setCosto(e.target.value)} /></label>
      <small style={{ display: 'block' }}>Simulazione interna. Il costo inserito qui non viene salvato.</small>
      {costo && <div role="status">{Number.isFinite(costoValido) && costoValido > 0
        ? <><strong>{scarto < 0 ? 'Sotto costo' : scarto === 0 ? 'Nessun margine' : 'Margine sul prezzo'}</strong>
          {' · ' + percento.format(scarto / prezzo) + ' · ' + euro.format(scarto) + ' / ' + um + ' · ' + euro.format(scarto * Number(voce.quantita)) + ' sulla voce'}</>
        : 'Inserisci un costo positivo.'}</div>}
    </details>}
  </section>
}
