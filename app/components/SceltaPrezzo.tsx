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
  const costoValido = /^\d+(?:[.,]\d+)?$/.test(costo.trim()) ? Number(costo.replace(',', '.')) : NaN
  const scarto = prezzo - costoValido
  const scegli = (a: AlternativaPrezzo, stima = false) => aggiorna(scegliPrezzo(voce, a, stima))
  return <section aria-label="Origine e scelta del prezzo" style={{ display: 'grid', gap: 7, marginBlock: 8, maxWidth: '80ch', overflowWrap: 'anywhere' }}>
    <div><strong>{voce.priceResolutionInvalidated && voce.fonte_prezzo !== 'Prezzo manuale' && voce.fonte_prezzo !== 'Media memoria scelta in revisione'
        ? 'Voce modificata, ricontrolla il prezzo' : voce.fonte_prezzo || (prezzo > 0 ? 'Prezzo in bozza' : 'Da prezzare')}</strong>
      {r?.codiceRisolto && ' · ' + r.codiceRisolto}
      {manuale && ' · Scelta manuale'}
      {prezzo !== 0 && ' · ' + euro.format(prezzo) + ' / ' + um}
    </div>
    {ripetizione && <span style={{ color: 'var(--ao-warning)' }}>Stessa descrizione, U.M. e quantità della voce {ripetizione}. Verifica che siano lavorazioni distinte.</span>}
    {ricarico && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
      <span>Base SIC24 {euro.format(ricarico.base)} / {um}{ricarico.attivo && ' · Ricarico applicato +25%'}</span>
      <button type="button" onClick={() => aggiorna(impostaRicarico(voce, !ricarico.attivo))}>
        {ricarico.attivo ? 'Ripristina prezzo base' : 'Applica +25% · ' + euro.format(ricarico.conRicarico)}
      </button>
    </div>}
    {delFile && confronti.length > 0 && prezzo !== confronti[0].prezzo && <span>
      Prezzo del documento conservato. Per confronto, {confronti[0].fonte} indica {euro.format(confronti[0].prezzo)} / {um}.
    </span>}
    {!prezzo && !voce.priceResolutionInvalidated && !!r && (r.status === 'suggested' || r.valutazioneAi) && <div>
      <strong>Prezzo da scegliere · escluso dal totale</strong>
      <p>{r.reasons?.join(' ')}</p>
      {confronti.map((a, i) => <details key={i} style={{ marginBlock: 6 }}>
        <summary style={{ cursor: 'pointer' }}>{euro.format(a.prezzo)} / {a.unita} · {a.fonte} {a.codice}</summary>
        <p>{a.descrizione}</p>
        <button type="button" onClick={() => scegli(a)}>Usa {euro.format(a.prezzo)} / {a.unita}</button>
      </details>)}
      {!!r.valutazioneAi && !confronti.length && <button type="button" onClick={() => scegli({
        prezzo: r.valutazioneAi!, unita: um, fonte: 'Stima AI scelta in revisione · da verificare', descrizione: voce.descrizione ?? '', sic24Completo: false,
      }, true)}>Usa stima AI da verificare · {euro.format(r.valutazioneAi)} / {um}</button>}
    </div>}
    {prezzo > 0 && Number(voce.quantita) > 0 && <details>
      <summary style={{ cursor: 'pointer' }}>Verifica margine sul costo</summary>
      <label>Costo per {um} (€) <input inputMode="decimal" value={costo} style={{ width: 110 }}
        onChange={e => setCosto(e.target.value)} /></label>
      <small style={{ display: 'block' }}>Simulazione interna. Il costo inserito qui non viene salvato.</small>
      {costo && <div role="status">{Number.isFinite(costoValido) && costoValido > 0
        ? <><strong>{scarto < 0 ? 'Sotto costo' : scarto === 0 ? 'Nessun margine' : 'Margine sul prezzo'}</strong>
          {' · ' + percento.format(scarto / prezzo) + ' · ' + euro.format(scarto) + ' / ' + um + ' · ' + euro.format(scarto * Number(voce.quantita)) + ' sulla voce'}</>
        : 'Inserisci un costo positivo.'}</div>}
    </details>}
  </section>
}
