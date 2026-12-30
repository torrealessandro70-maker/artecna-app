'use client'

import type { Esame } from '../engines/piani-sicurezza/controlli'
import { riferimentoValido } from '../engines/piani-sicurezza/controlli'
import css from './PianiSicurezza.module.css'

export default function ControlliPiani({ tipo, esame, occupato, riferimento, conferma }: {
  tipo: 'pos' | 'pimus',
  esame: Esame, occupato: boolean, riferimento: (k: string, v: string) => void, conferma: (k: string, v: boolean) => void,
}) {
  const risolti = esame.verifiche.filter(v => v.confermato).length
  const guida = tipo === 'pos' ? 'po-' : 'pi-'
  return <section className={css.carta} aria-label="Controlli documentali">
    <h3 data-guida={guida + 'controlli'} id={'controlli-' + tipo} tabIndex={-1} style={{ scrollMarginTop: '6rem' }}>{esame.pronto ? 'Piano pronto per la verifica del tecnico' : 'Prima di presentarlo al tecnico'}</h3>
    <p role="status">{risolti} di {esame.verifiche.length} riscontri confermati · {esame.mancanti.length} punti da completare o correggere</p>
    {esame.verifiche.some(v => v.daDocumento && !v.confermato) && <div className={css.avvisi}>
      <strong>Segnalazioni nei documenti importati</strong>
      <ul>{esame.verifiche.filter(v => v.daDocumento && !v.confermato)
        .map(v => <li key={v.id}>{v.titolo}</li>)}</ul>
      <p>Indica l’esito e il documento aggiornato con data o numero. Conferma solo dopo aver verificato la risoluzione. La conferma non revoca eventuali sospensioni.</p>
    </div>}
    {!!esame.mancanti.length && <details className={css.avvisi}>
      <summary data-guida={guida + 'mancanti'}>Mostra cosa manca</summary>
      <ul>{esame.mancanti.map((m, i) => <li key={i}>{m}</li>)}</ul>
    </details>}
    <details>
      <summary data-guida={guida + 'verifica'}>Verifica i riferimenti e gli allegati</summary>
      <p>Indica per ogni voce il documento, la revisione o il verbale consultato. Risolvi le incongruenze prima di confermare. Per le voci condizionali specifica il motivo dell’eventuale esclusione. Lascia fuori i dati sanitari.</p>
      {esame.verifiche.map(v => <div key={v.id} className={css.voce} data-guida-gruppo>
        <label>{v.titolo}
          <input data-guida={guida + 'riscontro'} value={v.riferimento} disabled={occupato} maxLength={320} placeholder={v.daDocumento ? 'Esito, documento e data o numero' : 'Documento, data o revisione e riscontro'}
            onChange={e => riferimento(v.id, e.target.value)} />
        </label>
        <label className={css.spunta}>
          <input data-guida={guida + 'conferma'} type="checkbox" checked={v.confermato} disabled={occupato || !riferimentoValido(v.id, v.riferimento)}
            onChange={e => conferma(v.id, e.target.checked)} />
          Ho confrontato la voce con il documento indicato
        </label>
      </div>)}
    </details>
    <p className={css.nota}>I controlli riguardano dati e riferimenti documentali. La valutazione tecnica resta distinta. Modificare il piano o riaprire una copia richiede un nuovo controllo.</p>
  </section>
}
