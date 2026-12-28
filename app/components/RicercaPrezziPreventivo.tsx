'use client'
import { IconaApp } from '../design/IconaApp'
import { useMemo, useState } from 'react'
import type { PriceKnowledgeItem } from '../engines/price-resolution/types'
import {
  cercaNellIndice, fontiManuali, indicizzaRiferimenti, prezzoManuale,
  voceDaRiferimento, type FonteManuale,
} from '../engines/preventivo-generation/manuale'

type Props = { prezzi: readonly PriceKnowledgeItem[]; memoria: readonly PriceKnowledgeItem[]; storico: readonly PriceKnowledgeItem[]
  aggiungi: (voce: ReturnType<typeof voceDaRiferimento>) => void }

const euro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 6 })
const quanti = 20

export default function RicercaPrezziPreventivo({ prezzi, memoria, storico, aggiungi }: Props) {
  const [query, setQuery] = useState('')
  const [fonte, setFonte] = useState<FonteManuale | ''>('')
  const [um, setUm] = useState('')
  const [limite, setLimite] = useState(quanti)
  const indice = useMemo(() => indicizzaRiferimenti(prezzi, memoria, storico), [prezzi, memoria, storico])
  const unita = useMemo(() => [...new Set(indice.map(v => v.um))].sort(), [indice])
  const risultati = useMemo(() => cercaNellIndice(query, indice, fonte, um), [query, indice, fonte, um])
  return <section aria-label="Ricerca prezzi manuale" style={{ marginTop: 16, minWidth: 0 }}>
    <h4 style={{ margin: '0 0 10px' }}><IconaApp nome="Search" /> Cerca prezzi</h4>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
      <label style={{ flex: '2 1 270px', minWidth: 0 }}>Codice o lavorazione
        <input data-guida="pr-cerca" style={{ width: '100%' }} type="search" value={query} placeholder="SIC24_… oppure posa pavimento"
          onChange={e => { setQuery(e.target.value); setLimite(quanti) }} />
      </label>
      <label style={{ flex: '1 1 180px', minWidth: 0 }}>Fonte
        <select data-guida="pr-fonte" style={{ width: '100%' }} value={fonte}
          onChange={e => { setFonte(e.target.value as FonteManuale | ''); setLimite(quanti) }}>
          <option value="">Tutte le fonti</option>
          {Object.entries(fontiManuali).map(([v, nome]) => <option key={v} value={v}>{nome}</option>)}
        </select>
      </label>
      <label style={{ flex: '1 1 106px', minWidth: 0 }}>U.M.
        <select data-guida="pr-filtro-um" style={{ width: '100%' }} value={um} onChange={e => { setUm(e.target.value); setLimite(quanti) }}>
          <option value="">Tutte</option>
          {unita.map(v => <option key={v} value={v}>{v === 'a_corpo' ? 'a corpo' : v === 'm2' ? 'm²' : v === 'm3' ? 'm³' : v}</option>)}
        </select>
      </label>
    </div>
    {query.trim() && <>
      <p role="status">{risultati.length
        ? `Risultati mostrati: ${Math.min(risultati.length, limite)} di ${risultati.length}. Aggiungi la voce al prezzo indicato.`
        : 'Nessun prezzo trovato. Prova con un altro termine o modifica i filtri.'}</p>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none', maxHeight: '50vh', overflow: 'auto' }}>
        {risultati.slice(0, limite).map(({ r, fonte: origine }, i) => {
          const { base, prezzo, ricarico } = prezzoManuale(r, origine)
          const provenienza = [fontiManuali[origine], r.fonte, r.anno].filter(Boolean)
          return <li key={origine + '-' + (r.id || r.codice || '') + '-' + i}
            style={{ borderTop: '1px solid var(--ao-border)', padding: '12px 0', display: 'flex',
              flexWrap: 'wrap', alignItems: 'center', gap: 12, overflowWrap: 'anywhere' }}>
            <div style={{ flex: '1 1 280px', minWidth: 0 }}>
              <small style={{ color: 'var(--ao-muted)' }}>{[...new Set(provenienza)].join(' · ')}</small>
              <div>{r.codice && <strong>{r.codice} · </strong>}{r.descrizione}</div>
            </div>
            <div>
              <strong>{euro.format(prezzo)} / {r.unita_misura}</strong>
              {ricarico > 0 && <div>Base {euro.format(base)} + {ricarico}%</div>}
            </div>
            <button data-guida="pr-aggiungi-prezzo" type="button" aria-label={'Aggiungi ' + (r.codice || r.descrizione.slice(0, 60)) + ' a ' + euro.format(prezzo) + ' / ' + r.unita_misura}
              onClick={() => aggiungi(voceDaRiferimento(r, prezzi, memoria, storico))}>
              <IconaApp nome="Plus" /> Aggiungi
            </button>
          </li>
        })}
      </ul>
      {risultati.length > limite && <button data-guida="pr-altri" type="button" onClick={() => setLimite(limite + quanti)}>
        Mostra altri risultati
      </button>}
    </>}
  </section>
}
