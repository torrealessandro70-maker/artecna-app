'use client'

import DateLabel from '../design/final/DateLabel';
import { useState, type FormEvent } from 'react'
import { preparaStorico, type StoricoCandidato } from '../engines/fatture/recuperoStorici'
import type { DocumentoIntegrato, OperazionePreparata } from '../engines/fatture/bluenextIntegrato'

export default function RecuperoStoriciBluenext({ documento, fattura, candidati, occupato, onPrepara }: { documento: DocumentoIntegrato; fattura: string; candidati: StoricoCandidato[]; occupato: boolean; onPrepara: (op: OperazionePreparata) => void }) {
  const [errore, setErrore] = useState('')
  if (candidati.length !== 1) return <p>{candidati.length ? 'Più acconti storici compatibili: scegli l’associazione nella gestione avanzata.' : 'Nessun acconto storico univoco senza pagamenti registrati. Non verranno creati incassi automaticamente.'}</p>
  const a = candidati[0]
  function prepara(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErrore('')
    const f = new FormData(e.currentTarget), campo = (n: string) => String(f.get(n) ?? '')
    try { onPrepara(preparaStorico(documento, fattura, a, candidati, { importo: campo('importo'), data: campo('data'), metodo: campo('metodo'), riferimento: campo('riferimento'), fonte: campo('fonte'), fonteBase: campo('fonteBase'), verificato: f.get('verificato') === 'on' }, crypto.randomUUID())) }
    catch (e) { setErrore((e as Error).message) }
  }
  return <details><summary>Recupera pagamento storico documentato — fattura {documento.documento.numero}</summary>
    <p>Acconto proposto: {a.descrizione} · <DateLabel value={a.data}/> · {a.importo.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })}. La corrispondenza degli importi non prova l’incasso. Compila solo dopo aver consultato il documento effettivo.</p>
    <form onSubmit={prepara}><fieldset disabled={occupato} style={{ display: 'grid', gap: 10, minWidth: 0 }}>
      <label>Importo lordo verificato <input name="importo" inputMode="decimal" required /></label>
      <label>Data effettiva del pagamento <input name="data" type="date" required /></label>
      <label>Metodo <select name="metodo" required><option value="">Seleziona</option><option value="bonifico">Bonifico</option><option value="contanti">Contanti</option><option value="altro">Altro</option></select></label>
      <label>Riferimento univoco del pagamento <input name="riferimento" required maxLength={200} /></label>
      <label>Fonte del pagamento <input name="fonte" required minLength={8} maxLength={200} /></label>
      <label>Fonte della base contrattuale <input name="fonteBase" required minLength={8} maxLength={500} /></label>
      <label><input name="verificato" type="checkbox" required />Ho verificato l’incasso effettivo, la base imponibile e l’assenza di un pagamento già registrato. Il numero SdI non è prova dell’incasso.</label>
      {errore && <p role="alert">{errore}</p>}
      <button type="submit">Aggiungi storico documentato al lotto</button>
      <p>Nessuna scrittura ora. La proposta verrà salvata con le altre operazioni nella sola conferma complessiva; non chiuderà pendenze fiscali senza evidenze sufficienti.</p>
    </fieldset></form>
  </details>
}
