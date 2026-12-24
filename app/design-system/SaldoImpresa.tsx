import { useMemo } from 'react'
import { ArrowUpRight, Calculator, ChevronDown } from 'lucide-react'
import type { ExtraM1 } from '../engines/contabilita-ditta/contabilitaGenerale'
import type { Fonti, Periodo } from '../engines/contabilita-ditta/riepilogo'
import { euro, type Modello } from './contratti'
import { saldoCassa } from './saldoCassa'

type Props = {
  modello: Modello; fonti: Fonti; extra: ExtraM1; periodo: Periodo; autore?: string
  apriFornitori: () => void; apriSpese: () => void; apriPersonale: () => void
}

const valore = (n: number | null) => n === null ? '—' : euro(n)
export default function SaldoImpresa({ modello, fonti, extra, periodo, autore, apriFornitori, apriSpese, apriPersonale }: Props) {
  const c = useMemo(() => saldoCassa(modello, fonti, extra, periodo, autore), [modello, fonti, extra, periodo, autore])
  const f = modello.fornitori
  const dichiarati = modello.quadratura.dichiaratoNonSovrapposto
  const esclusi = c && (c.speseDaControllare + c.operaiSenzaData + c.storiciEsclusi + (c.accontiEsclusi ?? 0))
  const parziale = c && (c.fornitori !== 0 || f.daVerificare || f.orfani.length || esclusi || dichiarati || c.scadenzePagate)
  return <section className="ds-incassi-clienti ds-cassa" aria-label="Saldo di cassa del periodo">
    <h3><Calculator size={18} aria-hidden="true"/> Saldo di cassa del periodo</h3>
    {!c ? <p role="status">Verifica i collegamenti delle spese prima di calcolare il saldo.</p> : <>
      <dl className="ds-cassa-valori">
        <div><dt>Incassi datati</dt><dd>{valore(c.entrate)}</dd></div>
        <div><dt>Uscite datate</dt><dd>{valore(c.uscite)}</dd></div>
        <div><dt>{parziale ? 'Saldo parziale' : 'Saldo dei movimenti datati'}</dt>
          <dd className={c.saldo === null ? '' : c.saldo < 0 ? 'ds-cassa-meno' : 'ds-cassa-piu'}>{valore(c.saldo)}</dd>
        </div>
      </dl>
      {c.saldo === null && <p className="ds-incassi-verifica" role="status">
        Saldo non disponibile. Voci da verificare ·{' '}
        {[c.entrate === null && 'Incassi', c.personale === null && 'Personale',
          c.spesePagate === null && (c.duplicati ? 'Possibili spese duplicate' : 'Spese aziendali'),
          c.rimborsi === null && 'Rimborsi clienti'].filter(Boolean).join(' · ')}
      </p>}
      {c.f24 !== null && <p>Le spese comprendono <strong>{euro(c.f24)}</strong> di F24 ({c.numeroF24} {c.numeroF24 === 1 ? 'quietanza' : 'quietanze'}) e <strong>{euro(c.altriTributi)}</strong> di altri tributi e contributi.</p>}
      {c.fornitori === null ? <p className="ds-incassi-verifica">Pagamenti fornitori non disponibili. Il saldo li esclude.</p> :
        !!(c.fornitori || f.daVerificare || f.orfani.length) && <div className="ds-cassa-fornitori">
          <div>
            <button type="button" className="ds-link" onClick={apriFornitori}>Fornitori esclusi dal saldo · {euro(c.fornitori)} <ArrowUpRight size={14} aria-hidden="true"/></button>
            <p>Il totale segue la data delle fatture. Le date dei singoli versamenti sono da verificare.
              {!!f.daVerificare && <> Posizioni da verificare <strong>{f.daVerificare}</strong>.</>}
              {!!f.orfani.length && <> Debiti senza fattura associata <strong>{f.orfani.length}</strong>.</>}
            </p>
          </div>
          {c.stima !== null && c.fornitori > 0 && <p>Stima con i fornitori inclusi <strong>{euro(c.stima)}</strong></p>}
        </div>}
      {!!dichiarati && <p className="ds-incassi-verifica">Restano fuori dal saldo {euro(dichiarati)} dichiarati sulle fatture del periodo senza un incasso collegato.</p>}
      {!!esclusi && <p className="ds-incassi-verifica">Apri il dettaglio per controllare i movimenti esclusi.</p>}
      <details>
        <summary><ChevronDown size={16} aria-hidden="true"/> Dettaglio delle uscite</summary>
        <dl className="ds-cassa-righe">
          <div><dt><button type="button" className="ds-link" onClick={apriPersonale}>Personale <ArrowUpRight size={14} aria-hidden="true"/></button></dt><dd>{valore(c.personale)}</dd></div>
          <div><dt>F24 versati dopo le compensazioni</dt><dd>{valore(c.f24)}</dd></div>
          <div><dt>Altri tributi e contributi</dt><dd>{valore(c.altriTributi)}</dd></div>
          <div><dt>Altre spese aziendali</dt><dd>{valore(c.altreSpese)}</dd></div>
          <div><dt>Rimborsi ai clienti</dt><dd>{valore(c.rimborsi)}</dd></div>
          <div><dt>Totale uscite datate</dt><dd>{valore(c.uscite)}</dd></div>
        </dl>
        <button type="button" className="ds-link" onClick={apriSpese}>Vedi spese e quietanze di tutte le categorie <ArrowUpRight size={14} aria-hidden="true"/></button>
        <p>Il saldo usa le date dei pagamenti registrati. Ogni F24 entra una volta per il saldo versato. Le scadenze e le relative annotazioni restano separate per evitare doppioni.</p>
        {!!c.scadenzePagate && <p>Annotazioni di pagamento nello scadenziario da confrontare con le spese registrate · {c.scadenzePagate}</p>}
        {!!c.speseDaControllare && <p>Spese da verificare per importo, data o prova del pagamento · {c.speseDaControllare}</p>}
        {!!c.operaiSenzaData && <p>Pagamenti al personale senza data · {c.operaiSenzaData}</p>}
        {!!c.storiciEsclusi && <p>Incassi storici da riconciliare · {c.storiciEsclusi}</p>}
        {!!c.accontiEsclusi && <p>Acconti in contanti senza un incasso lordo collegato nel periodo · {c.accontiEsclusi}</p>}
        {!!c.resi?.length && <ul>{c.resi.map(r => <li key={r.id}>Rimborso del {r.data.split('-').reverse().join('/')} · {euro(r.centesimi)}</li>)}</ul>}
      </details>
    </>}
  </section>
}
