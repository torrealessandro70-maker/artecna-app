'use client'

import { useState } from 'react'
import type { VoceAnalizzata } from '../engines/document-intelligence/preventivo-items'
import { controlloRichiesto, origineComputo, quantitaInserita, type CorrezioneScansione } from '../engines/document-parser/controllo-computo'

export type ConfermaVoce = (indice: number, quantita: number, unita: string, correzione?: CorrezioneScansione) => void
const euro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' })
const decimale = (n?: number) => n == null ? '' : String(n).replace('.', ',')

function RigaComputo({ voce, indice, conferma }: {
  voce: VoceAnalizzata
  indice: number
  conferma?: ConfermaVoce
}) {
  const c = voce.contestoTecnicoDocumento
  const dubbia = controlloRichiesto(voce)
  const [modifica, setModifica] = useState(false)
  const [q, setQ] = useState(decimale(voce.quantita))
  const [um, setUm] = useState(voce.unita ?? '')
  const [codice, setCodice] = useState(voce.codice ?? '')
  const [descrizione, setDescrizione] = useState(voce.descrizione)
  const [unitario, setUnitario] = useState(decimale(voce.prezzo))
  const prezzo = c?.daScansione ? quantitaInserita(unitario) : voce.prezzo
  const valore = quantitaInserita(q)
  const importo = c?.totaleDocumento ?? voce.totale
  const calcolato = prezzo != null && valore != null ? prezzo * valore : undefined
  const valido = valore !== undefined && !!um.trim() && (calcolato == null || Number.isFinite(calcolato)) &&
    (!c?.daScansione || (!!descrizione.trim() && (!unitario.trim() || prezzo != null)))
  const differenza = importo != null && calcolato != null && Math.abs(importo - calcolato) > 0.010001
  return <li style={{ padding: 12, borderBottom: '1px solid var(--ao-border)', background: dubbia ? 'var(--ao-soft)' : undefined }}>
    <small>{origineComputo(c) || 'Lavorazione ' + (indice + 1)}{voce.codice && ' · ' + voce.codice}</small>
    {c?.daScansione && (dubbia || modifica) && conferma ? <div style={{ display: 'grid', gap: 6, marginBlock: 8 }}>
      <label data-guida="so-codice">Codice letto <input value={codice} onChange={e => setCodice(e.target.value)} /></label>
      <label>Descrizione della lavorazione
        <textarea data-guida="so-descrizione" rows={4} style={{ display: 'block', width: '100%', resize: 'vertical' }} value={descrizione}
          onChange={e => setDescrizione(e.target.value)} />
      </label>
    </div> : <div style={{ margin: '4px 0' }}>{voce.descrizione}</div>}
    {dubbia && <strong>{c?.avvisoQuantita || (voce.quantita == null ? 'Quantità mancante' :
      !voce.unita?.trim() ? 'Unità di misura mancante' : voce.quantita <= 0 ? 'Verifica la quantità nulla o negativa' : 'Importo da verificare')}</strong>}
    {(dubbia || c?.quantitaConfermata) && c?.quantitaOriginale && <div>Quantità letta nel file: {c.quantitaOriginale}</div>}
    {(dubbia || modifica) && conferma ? <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'end', margin: '8px 0' }}>
        <label>Quantità
          <input data-guida="so-quantita" style={{ display: 'block', width: '9em' }} inputMode="decimal" value={q} onChange={e => setQ(e.target.value)} />
        </label>
        <label>U.M.
          <input data-guida="so-um" style={{ display: 'block', width: '7em' }} value={um} onChange={e => setUm(e.target.value)} />
        </label>
        {c?.daScansione && <label>Prezzo unitario nel PDF (€)
          <input data-guida="so-prezzo" style={{ display: 'block', width: '10em' }} inputMode="decimal" placeholder="Se presente"
            value={unitario} onChange={e => setUnitario(e.target.value)} />
        </label>}
      </div>
      {c?.daScansione && <small>Lascia il prezzo vuoto se manca nel computo. Il motore lo cercherà dopo la verifica.</small>}
      {valore != null && valore <= 0 && <p>La bozza manterrà il segno e il valore inserito. Per collegare la lavorazione al cantiere serve una quantità positiva.</p>}
      {importo != null && <div>Importo nel file: {euro.format(importo)}</div>}
      {prezzo != null && <div>Prezzo unitario {decimale(prezzo)} € · Risultato: {calcolato == null ? '—' : euro.format(calcolato)}</div>}
      {differenza && <p>Il risultato è diverso dall’importo nel file. Controlla la quantità o correggi il file prima di procedere.</p>}
      <button data-guida="so-conferma-riga" type="button" disabled={!valido} onClick={() => {
        if (valore !== undefined && valido) { conferma(indice, valore, um, c?.daScansione ? { codice, descrizione, prezzo } : undefined); setModifica(false) }
      }}>{differenza ? 'Conferma e usa ' + euro.format(calcolato!) : c?.daScansione ? 'Conferma riga letta' : 'Conferma quantità e U.M.'}</button>
      {!dubbia && <button data-guida="so-annulla-riga" type="button" onClick={() => {
        setQ(decimale(voce.quantita)); setUm(voce.unita ?? ''); setModifica(false)
        setCodice(voce.codice ?? ''); setDescrizione(voce.descrizione); setUnitario(decimale(voce.prezzo))
      }}>Annulla</button>}
    </> : <div>
      <strong>{decimale(voce.quantita) || '—'} {voce.unita}</strong>
      {voce.prezzo == null ? ' · Da prezzare' : ' × ' + decimale(voce.prezzo) + ' €'}
      {calcolato != null && ' = ' + euro.format(calcolato)}
      {c?.quantitaConfermata && ' · Confermata'}
      {differenza && ' · Nel file ' + euro.format(importo)}
      {conferma && <button data-guida="so-correggi-riga" type="button" onClick={() => setModifica(true)} style={{ marginLeft: 8 }}>Correggi</button>}
    </div>}
    {(voce.testoOrigine || c?.ubicazioneDimensioni) && <details open={dubbia && voce.quantita == null || undefined}>
      <summary data-guida="so-riga-originale">Riga originale e misure</summary>
      <div style={{ whiteSpace: 'pre-wrap' }}>{[voce.testoOrigine, c?.ubicazioneDimensioni].filter(Boolean).join('\n')}</div>
    </details>}
  </li>
}

export default function ControlloComputo({ voci, conferma }: { voci: VoceAnalizzata[]; conferma?: ConfermaVoce }) {
  const [tutte, setTutte] = useState(false)
  if (!voci.length) return null
  const daControllare = voci.filter(controlloRichiesto).length
  const senzaPrezzo = voci.filter(v => v.prezzo == null).length
  return <>
    <p role="status">{daControllare > 0
      ? 'Prima di procedere verifica le righe segnalate (' + daControllare + ').'
      : 'Quantità e unità di misura presenti per tutte le voci.'}
      {senzaPrezzo > 0 && ' Voci senza prezzo: ' + senzaPrezzo + '. Il totale può essere parziale.'}</p>
    <details open={daControllare > 0 || undefined}>
      <summary data-guida="so-controlla-computo" style={{ cursor: 'pointer' }}>Controlla lavorazioni e quantità ({voci.length})</summary>
      {daControllare > 0 && <label data-guida="so-tutte-righe"><input type="checkbox" checked={tutte} onChange={e => setTutte(e.target.checked)} /> Mostra anche le righe senza avvisi</label>}
      <ol style={{ margin: '8px 0', padding: 0, listStyle: 'none', maxHeight: '55vh', overflow: 'auto', overflowWrap: 'anywhere' }}>
        {voci.map((v, i) => (tutte || !daControllare || controlloRichiesto(v)) &&
          <RigaComputo key={i} voce={v} indice={i} conferma={conferma} />)}
      </ol>
    </details>
  </>
}
