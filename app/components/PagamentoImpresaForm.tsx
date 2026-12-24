'use client'

import DateLabel from '../design/final/DateLabel';
import { propostaDichiarazione, scegliSituazione } from '../engines/contabilita-ditta/dichiarazioniIncassi'
import { spuntaImpresa, campoImpresa, etichettaImpresa } from './incassiImpresaStili'

import { problemiOperazione, residuoImpresa, statiIncasso, type FatturaImpresa, type OperazioneIncasso, type PagamentoImpresa } from '../engines/contabilita-ditta/incassiImpresa'
const euro = (n: number) => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
export function operazioneIniziale(f: FatturaImpresa, pagamenti: PagamentoImpresa[]): OperazioneIncasso {
  const c = f.cliente_documentato ?? { identificativo: '', fonte: '' }
  const candidati = pagamenti.filter(p => p.cliente_verificato && (c.verificato || c.documentato) && p.cliente_identita === c.identificativo && p.direzione === ((f.totale ?? 0) < 0 ? 'rimborso' : 'incasso') && Math.round(p.disponibile * 100) >= (residuoImpresa(f) ?? Infinity))
  return propostaDichiarazione(f, { fattura: f.id, stato: f.dichiarazione?.stato ?? 'da_verificare', documentata: false, quota: ((residuoImpresa(f) ?? 0) / 100).toFixed(2), quota_id: crypto.randomUUID(), cliente: { ...c, verificato: false }, pagamento: candidati.length === 1 ? candidati[0].id : undefined,
    nuovo: { id: crypto.randomUUID(), importo: ((residuoImpresa(f) ?? 0) / 100).toFixed(2), data: '', metodo: 'bonifico', riferimento: '', fonte: '', verificato: false } })
}
export default function PagamentoImpresaForm({ fattura: f, pagamenti, value: op, onChange, disabled = false }: { fattura: FatturaImpresa; pagamenti: PagamentoImpresa[]; value: OperazioneIncasso; onChange: (v: OperazioneIncasso) => void; disabled?: boolean }) {
  const cambia = (v: Partial<OperazioneIncasso>) => onChange({ ...op, ...v })
  const nuovo = op.nuovo ?? operazioneIniziale(f, []).nuovo!
  const residuo = residuoImpresa(f), credito = (f.totale ?? 0) < 0
  return <fieldset disabled={disabled} style={{ border: '1px solid var(--ao-border)', padding: 12, minWidth: 0 }}>
    <legend>Fattura {f.numero} · {f.cliente}</legend>
    <p>{f.data || 'Data da verificare'} · Lordo documentale {f.totale === null ? 'Non determinabile' : euro(f.totale)} · Quote attive {f.totale === null ? 'Da verificare' : euro((Math.abs(Math.round(f.totale * 100)) - (residuo ?? 0)) / 100)} · Residuo {residuo === null ? 'Da verificare' : euro(residuo / 100)}</p>
    {(!f.data || residuo === null) && <p role="alert">Verifica data e totale sul documento originale e correggi la fattura nel Registro prima di attribuire un pagamento. UUID: {f.id}. Le altre fatture restano gestibili.</p>}
    {!f.cantiere_id && <p>Documento d’impresa: cantiere e acconto sono facoltativi.</p>}
    {credito && <p>Storno documentale. Nessun rimborso è presunto: conferma solo un’uscita effettivamente documentata.</p>}
    {residuo === 0 ? <p role="status">Copertura finanziaria completata. La verifica fiscale e SdI rimane separata.</p> : <>
      <label style={etichettaImpresa}>Situazione {credito ? 'del rimborso' : 'dell’incasso'} <select style={campoImpresa} value={op.stato} onChange={e => onChange(scegliSituazione(op, f, e.target.value as OperazioneIncasso['stato']))}>{statiIncasso.map(([v, label]) => <option key={v} value={v}>{credito ? label.replace('incassata', 'rimborsata') : label}</option>)}</select></label>
      {['interamente_incassata', 'parzialmente_incassata'].includes(op.stato) && <>
        <label style={etichettaImpresa}>Quota effettiva (€) <input style={campoImpresa} inputMode="decimal" value={op.quota} onChange={e => cambia({ quota: e.target.value, documentata: false })} /></label>
        <details><summary>Documentazione facoltativa del pagamento e identità cliente</summary>
        <label style={etichettaImpresa}><input style={spuntaImpresa} type="checkbox" checked={op.documentata === true} onChange={e => cambia({ documentata: e.target.checked })} />Pagamento verificato sul documento originale; la sola dichiarazione non basta</label>
        {!op.documentata && <p>La conferma conserva soltanto la dichiarazione, senza creare un movimento verificato.</p>}
        {op.documentata && <>
          <label style={etichettaImpresa}>Pagamento <select style={campoImpresa} aria-label="Pagamento esistente o nuovo" value={op.pagamento ?? ''} onChange={e => cambia({ pagamento: e.target.value || undefined })}><option value="">Registra pagamento documentato</option>{pagamenti.filter(p => p.direzione === (credito ? 'rimborso' : 'incasso')).map(p => <option key={p.id} value={p.id}><DateLabel value={p.data}/> · {euro(p.importo)} · disponibile {euro(p.disponibile)} · {p.riferimento}{p.cliente_verificato ? '' : ' · identità storica da verificare'}</option>)}</select></label>
          {op.pagamento && !pagamenti.find(p => p.id === op.pagamento)?.cliente_verificato && <label style={etichettaImpresa}><input style={spuntaImpresa} type="checkbox" checked={op.verifica_identita_storica === true} onChange={e => cambia({ verifica_identita_storica: e.target.checked })} />Ho riscontrato l’identità cliente sul documento originale di questo pagamento storico; importo e data non cambiano</label>}
          {!op.pagamento && <>
            <label style={etichettaImpresa}>Importo totale del pagamento (€) <input style={campoImpresa} inputMode="decimal" value={nuovo.importo} onChange={e => cambia({ nuovo: { ...nuovo, importo: e.target.value, verificato: false } })} /></label>
            <label style={etichettaImpresa}>Data effettiva <input style={campoImpresa} type="date" value={nuovo.data} onChange={e => cambia({ nuovo: { ...nuovo, data: e.target.value, verificato: false } })} /></label>
            <label style={etichettaImpresa}>Modalità <select style={campoImpresa} value={nuovo.metodo} onChange={e => cambia({ nuovo: { ...nuovo, metodo: e.target.value, verificato: false } })}><option value="bonifico">Bonifico</option><option value="contanti">Contanti</option><option value="altro">Altro</option></select></label>
            <label style={etichettaImpresa}>Riferimento del pagamento <input style={campoImpresa} value={nuovo.riferimento} onChange={e => cambia({ nuovo: { ...nuovo, riferimento: e.target.value, verificato: false } })} /></label>
            <label style={etichettaImpresa}>Documento che prova il pagamento <input style={campoImpresa} value={nuovo.fonte} onChange={e => cambia({ nuovo: { ...nuovo, fonte: e.target.value, verificato: false } })} /></label>
            <label style={etichettaImpresa}><input style={spuntaImpresa} type="checkbox" checked={nuovo.verificato === true} onChange={e => cambia({ nuovo: { ...nuovo, verificato: e.target.checked } })} />Ho verificato importo, data e riferimento sul documento</label>
          </>}
          <label style={etichettaImpresa}>Identificativo cliente documentato (CF/P.IVA o riferimento documentale univoco) <input style={campoImpresa} value={op.cliente.identificativo} onChange={e => cambia({ cliente: { ...op.cliente, identificativo: e.target.value.toUpperCase(), verificato: false } })} /></label>
          <label style={etichettaImpresa}>Fonte dell’identità cliente <input style={campoImpresa} value={op.cliente.fonte} onChange={e => cambia({ cliente: { ...op.cliente, fonte: e.target.value, verificato: false } })} /></label>
          <label style={etichettaImpresa}><input style={spuntaImpresa} type="checkbox" checked={op.cliente.verificato === true} onChange={e => cambia({ cliente: { ...op.cliente, verificato: e.target.checked } })} />Identità riscontrata sul documento originale</label>
        </>}
        </details>
      </>}
      {problemiOperazione(op, f, pagamenti).map(p => <p role="alert" key={p}>{p}</p>)}
    </>}
    <details><summary>Dettagli avanzati, fonti e conseguenze</summary>
      {!op.documentata && <label>Data effettiva facoltativa del pagamento<input type="date" value={op.data_effettiva ?? ''} onChange={e => cambia({ data_effettiva: e.target.value })} /></label>}
      <p>UUID {f.id} · Cantiere {f.cantiere_id || 'Facoltativo'} · Storico dichiarato {f.storico_dichiarato == null ? 'Non disponibile' : euro(f.storico_dichiarato)}. Lo storico non crea denaro verificato.</p>
      <p>IVA: {f.iva_documentale?.valida && f.iva_documentale.iva_importo != null ? euro(f.iva_documentale.iva_importo) : 'Fonte da verificare'}. {f.iva_documentale?.motivo}</p>
      <p>La conferma riutilizza o registra un pagamento e attribuisce la quota. Non modifica contratto, SAL o acconti. SdI e pendenze fiscali restano nel percorso fiscale esistente.</p>
      {f.quote.map(q => <p key={q.id}>Quota {q.id} · {euro(q.importo)} · {q.revocata ? 'Revocata' : 'Attiva'} · pagamento {q.incasso_id}</p>)}
    </details>
  </fieldset>
}
