import { centesimiVariante, totaleVociExcel } from '../engines/preventivo/excel-layout'
import type { VoceBozza } from '../engines/preventivo-generation/revisione-variante'

const euro = (n: number) => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 6 })
const valida = (v: VoceBozza) => v.quantita > 0 && v.prezzo_unitario > 0 && centesimiVariante(v.quantita, v.prezzo_unitario) > 0
function Dettaglio({ voce }: { voce: VoceBozza }) {
  return <div>
    <div>{voce.descrizione}</div>
    <div>{voce.quantita.toLocaleString('it-IT', { maximumFractionDigits: 6 })} {voce.unita_misura} × {euro(voce.prezzo_unitario)}
      {' · '}<strong>{valida(voce) ? euro(centesimiVariante(voce.quantita, voce.prezzo_unitario) / 100) : 'Da completare'}</strong>
    </div>
  </div>
}

export default function ConfrontoRielaborazione({ salvate, proposte, mantieni }: {
  salvate: readonly VoceBozza[]
  proposte: readonly VoceBozza[]
  mantieni: (voce: VoceBozza) => void
}) {
  const attuali = new Map(proposte.filter(v => v.id_riga_bozza).map(v => [v.id_riga_bozza, v]))
  const aggiunte = proposte.filter(v => !v.id_riga_bozza)
  const escluse = salvate.filter(v => !attuali.has(v.id_riga_bozza))
  const prima = totaleVociExcel(salvate, true)
  const dopo = totaleVociExcel(proposte, true)
  const completo = proposte.length > 0 && proposte.every(valida) && Number.isFinite(dopo)
  return <section aria-label="Confronto lavorazioni" style={{ marginBlock: 12, padding: 14, border: '1px solid var(--ao-divider)', borderRadius: 10 }}>
    <h3 style={{ marginTop: 0 }}>Confronto con la bozza salvata</h3>
    <p role="status"><strong>Salvate · {salvate.length} voci · {euro(prima)}</strong><br />
      Proposta · {proposte.length} voci · {completo ? euro(dopo) : 'Da completare'}
      {completo && <> · Differenza {euro((Math.round(dopo * 100) - Math.round(prima * 100)) / 100)}</>}
    </p>
    <p>Le lavorazioni salvate restano invariate fino alla conferma. Puoi correggere la proposta più sotto o uscire per scartarla.</p>
    {escluse.length > 0 && <p role="alert"><strong>Voci escluse dalla proposta · {escluse.length}</strong><br />
      Le voci escluse verranno rimosse solo alla conferma. Confrontale con le nuove voci prima di mantenerle per evitare doppioni.</p>}
    <details open>
      <summary>Voci a confronto · {aggiunte.length} nuove · {escluse.length} escluse</summary>
      {salvate.map((voce, i) => {
        const nuova = attuali.get(voce.id_riga_bozza)
        const uguale = nuova && voce.descrizione === nuova.descrizione && voce.unita_misura === nuova.unita_misura &&
          voce.quantita === nuova.quantita && voce.prezzo_unitario === nuova.prezzo_unitario
        return <div key={voce.id_riga_bozza} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,255px),1fr))', gap: 12, paddingBlock: 12, borderTop: '1px solid var(--ao-divider)' }}>
          <div><strong>Voce {i + 1} salvata</strong><Dettaglio voce={voce} /></div>
          <div>{!nuova ? <><strong>Esclusa</strong>{' '}<button type="button" onClick={() => mantieni(voce)}>Mantieni voce {i + 1}</button></>
            : uguale ? 'Invariata' : <><strong>Proposta</strong><Dettaglio voce={nuova} /></>}</div>
        </div>
      })}
      {aggiunte.map((v, i) => <div key={i} style={{ paddingBlock: 12, borderTop: '1px solid var(--ao-divider)' }}>
        <strong>Nuova voce</strong><Dettaglio voce={v} />
      </div>)}
    </details>
  </section>
}
