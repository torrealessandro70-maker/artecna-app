'use client'

import DateLabel from '../design/final/DateLabel';
import { useMemo, useState } from 'react'
import { costruisciQuadratura } from '../engines/contabilita-ditta/quadratura'
import type { Fonti, Periodo } from '../engines/contabilita-ditta/riepilogo'
import type { LetturaContiIncassi } from '../engines/contabilita-ditta/contiDaVerificare'
import type { ClientRiconciliazione } from '../engines/contabilita-ditta/riconciliazioneUnificata'
import { RiconciliazioneAzione } from './RiconciliazioneUnificata'
import IncassiImpresaOperativa from './IncassiImpresaOperativa'

const euro = (n: number | null | undefined) => n == null ? 'Non determinabile' : (n / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
export default function QuadraturaContabilePanel({ fonti, periodo, incassi, client }: { fonti: Fonti; periodo: Periodo; incassi: LetturaContiIncassi | null; client?: ClientRiconciliazione }) {
  const risultato = useMemo(() => { try { return { dati: costruisciQuadratura(fonti, periodo, incassi), errore: '' } } catch (e) { return { dati: null, errore: (e as Error).message } } }, [fonti, periodo, incassi])
  const [cerca, setCerca] = useState(''), [pagina, setPagina] = useState(0)
  const d = risultato.dati
  if (!d) return <p role="alert">{risultato.errore}</p>
  const righe = d.righe.filter(r => `${r.numero} ${r.cliente}`.toLocaleLowerCase('it').includes(cerca.toLocaleLowerCase('it')))
  const pagine = Math.max(1, Math.ceil(righe.length / 20)), corrente = Math.min(pagina, pagine - 1)
  return <section aria-label="Quadratura contabile" style={{ border: '1px solid var(--ao-border)', borderRadius: 8, padding: 12, marginBlock: 12 }}>
    <h3>Fatture e incassi — situazione del periodo</h3>
    <p>{periodo.da} → {periodo.a}. Documenti e pagamenti hanno date e significati distinti.</p>
    <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12 }}>
      {([['Fatturato lordo', d.lordo], ['Incassato gestionale consolidato', d.consolidato], ['Da incassare secondo dichiarazioni', d.residuoGestionale], ['Acquisti documentati', d.ricevuteConSegno], ['Incassi verificati attribuiti alle fatture del periodo', d.quoteDocumentali], ['Incassi dichiarati non sovrapposti', d.dichiaratoNonSovrapposto]] as const).map(([label, valore]) => <div key={label}><dt>{label}</dt><dd style={{ margin: 0, fontWeight: 700 }}>{euro(valore)}</dd></div>)}
      <div><dt>Controlli da completare</dt><dd style={{ margin: 0, fontWeight: 700 }}>{d.informazioniDaCompletare} documenti</dd></div>
    </dl>
    <p role="status">Situazione corrente delle fatture emesse nel periodo, distinta dai movimenti di cassa datati. Il residuo secondo dichiarazioni non certifica il credito documentale.</p>
    {d.consolidato === null && <p role="status">Per completare il consolidato aggiorna le letture autorizzate e verifica i documenti con dichiarazioni o quote mancanti. Nessuno zero sostitutivo.</p>}
    {client && <IncassiImpresaOperativa client={client} periodo={periodo} />}
    <details><summary>Fonti, calcoli e alternative</summary>
      <dl>{([['Incassato storico originale', d.storico], ['Dichiarazioni disponibili prima della deduplicazione', d.titolare], ['Sovrapposizione dichiarato / verificato', d.sovrapposto], ['Dichiarati senza data finanziaria', d.dichiaratiSenzaData], ['Incassi verificati datati nel periodo', d.finanziario?.verificato], ['Quote dei movimenti datati nel periodo', d.finanziario?.attribuito], ['Disponibilità movimenti del periodo', d.finanziario?.disponibile], ['Rimborsi consolidati (già sottratti dal consolidato)', d.rimborsiConsolidati], ['Rimborsi dichiarati', d.rimborsiDichiarati], ['Credito complessivo documentalmente verificabile', d.credito]] as const).map(([nome, valore]) => <div key={nome}><dt>{nome}</dt><dd>{euro(valore)}</dd></div>)}</dl>
      <p>{d.avviso} Gli storici originali restano invariati. Per ogni fattura il dichiarato non sovrapposto è il maggiore tra zero e dichiarato meno quote attive; il consolidato usa la copertura maggiore, una sola volta.</p>
      <p>Fatturato: documenti del periodo, indipendentemente da incasso e SdI. Lo storico dichiarato non ha una data di pagamento verificata e non è denaro aggiuntivo.</p>
      <p>Incassi verificati: registro dei pagamenti. Riconciliato finanziariamente: quote attive, anche senza evidenza SdI. Disponibilità: pagamento meno quote attive. Il residuo di una fattura resta non determinabile finché la copertura storica non è completa.</p>
      <p>Ricevute — saldo documentale con segno: <strong>{euro(d.ricevuteConSegno)}</strong>. Include gli importi negativi registrati una sola volta; non certifica il costo di competenza, la detraibilità o il pagamento. Le rettifiche gestionali restano nel percorso dedicato.</p>
      <p>Per recuperare gli storici usa Analizza archivio Bluenext qui sotto: le associazioni univoche e documentate hanno una conferma complessiva. Un acconto storico o un numero SdI non prova un nuovo pagamento.</p>
    </details>
    <details><summary>Fatture, abbinamenti e gestione manuale ({d.righe.length})</summary>
      <label>Cerca fattura o cliente <input type="search" value={cerca} onChange={e => { setCerca(e.target.value); setPagina(0) }} /></label>
      <p>Pagina {corrente + 1} di {pagine}</p>
      <button type="button" disabled={!corrente} onClick={() => setPagina(corrente - 1)}>Precedente</button>{' '}
      <button type="button" disabled={corrente + 1 >= pagine} onClick={() => setPagina(corrente + 1)}>Successiva</button>
      {righe.slice(corrente * 20, corrente * 20 + 20).map((r, n) => <article key={`${r.id}:${n}`} style={{ borderTop: '1px solid var(--ao-border)', paddingBlock: 12, overflowWrap: 'anywhere' }}>
        <strong>{r.numero} · <DateLabel value={r.data}/> · {r.cliente}</strong>
        <p>Lordo {euro(r.totale)} · Storico dichiarato {euro(r.dichiarato)} · Dichiarato dal titolare {euro(r.dichiaratoTitolare)} · Dichiarato non sovrapposto {euro(r.dichiaratoNonSovrapposto)} · Residuo secondo dichiarazione {euro(r.residuoDichiarato)} · Quote finanziarie {euro(r.utilizzato)} · Residuo verificabile {euro(r.residuo)}</p>
        {r.problemi.map(p => <p key={p}>{p}</p>)}
        {client && r.id && r.cantiereId && <RiconciliazioneAzione client={client} fatturaId={r.id} etichetta={r.residuo === 0 ? 'Verifica completamento fiscale e storico' : 'Verifica e riconcilia'} />}
        <details><summary>Identità e provenienza</summary><p>Fattura {r.id} · Cantiere {r.cantiereId || 'Attribuzione gestionale facoltativa'}</p><p>Fonti: fatture_emesse, incassi_lordi_clienti, quote_lorde_clienti. Nessuna deduzione di incasso da SdI.</p></details>
      </article>)}
    </details>
  </section>
}
