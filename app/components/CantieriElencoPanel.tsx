'use client'
import { IconaApp } from '../design/IconaApp'
import DateLabel from '../design/final/DateLabel'

import { useMemo, useRef, useState, type ReactNode } from 'react'
import SiteListChrome from '../cantieri/SiteListChrome'
import { SiteStatus } from '../cantieri/SiteSheetChrome'
import { siteGroup } from '../cantieri/presentation'
import VistaOperativa from './VistaOperativa'
import { mappaPreventiviElenco, totalePreventivoElenco, confrontaPreventiviElenco } from '../utils/cantiereElenco'

type Props = {
  renderModificaCantiere?: (cantiere: Props['cantieri'][number]) => ReactNode
  cantieri: any[]
  preventivi: any[]
  ricercaCantiere: string
  setRicercaCantiere: (v: string) => void
  nomeCantiere: string
  setNomeCantiere: (v: string) => void
  preventivoCantiereInput: string
  setPreventivoCantiereInput: (v: string) => void
  aggiungiCantiere: () => Promise<{ nome: string; aggiornato: boolean } | undefined>
  mostraCantieriConclusi: boolean
  setMostraCantieriConclusi: (v: boolean) => void
  ordinaCantieriCampo: string
  ordinaCantieriDirezione: string
  cambiaOrdinamentoCantieri: (
  campo: 'nome' | 'preventivo' | 'inizio' | 'fine' | 'concluso'
) => void
  setCantiereScheda: (v: string) => void
  setCantiereIdScheda: (v: string) => void
  setSottoSezioneCantieri: (v: string) => void
  eliminaCantiere: (nome: string, idCantiereCancellato: string) => void
  formatMoney: (n: number) => string
  cardStyle: any
  excelTable: any
  excelTh: any
  excelTd: any
  buttonPrimary: any
  buttonSecondary: any
}

export default function CantieriElencoPanel({
  cantieri,
  renderModificaCantiere,
  preventivi,
  ricercaCantiere,
  setRicercaCantiere,
  nomeCantiere,
  setNomeCantiere,
  preventivoCantiereInput,
  setPreventivoCantiereInput,
  aggiungiCantiere,
  mostraCantieriConclusi,
  setMostraCantieriConclusi,
  ordinaCantieriCampo,
  ordinaCantieriDirezione,
  cambiaOrdinamentoCantieri,
  setCantiereScheda,
  setCantiereIdScheda,
  setSottoSezioneCantieri,
  eliminaCantiere,
  formatMoney,
  cardStyle,
  excelTable,
  excelTh,
  excelTd,
  buttonPrimary,
  buttonSecondary,
}: Props) {
  const [mostraNuovo, setMostraNuovo] = useState(false)
  const [invio, setInvio] = useState(false)
  const invioRef = useRef(false)
  const [conferma, setConferma] = useState('')
  const crea = async () => {
    if (invioRef.current || !nomeCantiere.trim()) return
    invioRef.current = true
    setInvio(true)
    try {
      const risultato = await aggiungiCantiere()
      if (!risultato) return
      setMostraNuovo(false)
      setConferma(`Cantiere «${risultato.nome}» creato.` + (risultato.aggiornato
        ? ' Se non lo vedi, seleziona Tutti i gruppi.'
        : ' Elenco non aggiornato. Ricarica la pagina senza ripetere la creazione.'))
    } finally {
      invioRef.current = false
      setInvio(false)
    }
  }
  const aperturaRef = useRef<HTMLButtonElement>(null)
  const preventiviPerCantiere = useMemo(() => mappaPreventiviElenco(preventivi), [preventivi])
  return (
    <SiteListChrome sites={cantieri} sort={ordinaCantieriCampo} direction={ordinaCantieriDirezione} onSort={cambiaOrdinamentoCantieri} onIncludeClosed={setMostraCantieriConclusi}>
    <div className="sc-register" style={{ ...cardStyle, minWidth: 0 }}>
      <h2 className="sc-sr-only">Registro operativo cantieri</h2>
      <style>{`@container elenco-cantieri (max-width: 900px) {
        .elenco-cantieri-tabella thead { display: none; }
        .elenco-cantieri-tabella, .elenco-cantieri-tabella tbody, .elenco-cantieri-tabella tr, .elenco-cantieri-tabella td { display: block; width: 100%; min-width: 0 !important; box-sizing: border-box; }
        .elenco-cantieri-tabella td { white-space: normal !important; overflow-wrap: anywhere; }
        .elenco-cantieri-tabella td::before { display: block; font-weight: 700; }
        .elenco-cantieri-tabella td:nth-child(1)::before { content: 'Nome'; }
        .elenco-cantieri-tabella td:nth-child(2)::before { content: 'Preventivo'; }
        .elenco-cantieri-tabella td:nth-child(3)::before { content: 'Inizio'; }
        .elenco-cantieri-tabella td:nth-child(4)::before { content: 'Fine'; }
        .elenco-cantieri-tabella td:nth-child(5)::before { content: 'Concluso'; }
        .elenco-cantieri-tabella td:nth-child(6)::before { content: 'Azioni'; }
        .elenco-cantieri-tabella td > div { flex-wrap: wrap; }
      }`}</style>

      {conferma && <p role="status" style={{ padding: 12, borderLeft: '4px solid #168361' }}>{conferma}</p>}
      <button data-visual-action="primary" type="button" data-guida="ca-nuovo" ref={aperturaRef} onClick={() => { setConferma(''); setMostraNuovo(true) }} style={buttonPrimary}><IconaApp nome="Plus" /> Nuovo cantiere</button>
      <input data-guida="ca-cerca" aria-label="Cerca cantiere" placeholder="Cerca cantiere..." value={ricercaCantiere || ''}
        onChange={(e) => setRicercaCantiere(e.target.value)}
        style={{ display: 'block', padding: 8, margin: '12px 0', width: 220, maxWidth: '100%', boxSizing: 'border-box' }} />
      {mostraNuovo && <VistaOperativa icona="Building2" titolo="Nuovo cantiere" etichettaRitorno="← Torna ai cantieri"
        occupata={invio} onChiudi={() => setMostraNuovo(false)} ritornoFocusRef={aperturaRef}>
      <div data-guida-scope="ca-nuovo" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 15 }}>
        <input
          data-guida="ca-nome" placeholder="Nome cantiere"
          value={nomeCantiere}
          disabled={invio}
          onChange={(e) => setNomeCantiere(e.target.value)}
          style={{ padding: 8, width: 220, maxWidth: '100%', boxSizing: 'border-box' }}
        />

        <input
          data-guida="ca-preventivo" placeholder="Preventivo €"
          disabled={invio}
          value={preventivoCantiereInput || ''}
          onChange={(e) => setPreventivoCantiereInput(e.target.value)}
          style={{ padding: 8, width: 140, maxWidth: '100%', boxSizing: 'border-box' }}
        />

        <button data-visual-action="primary" type="button" data-guida="ca-aggiungi" onClick={crea} disabled={invio || !nomeCantiere.trim()} style={buttonPrimary}>
          {invio ? 'Creazione in corso…' : 'Aggiungi'}
        </button>
      </div>

        {nomeCantiere.trim() && cantieri.some(c => String(c.nome || '').trim().toLowerCase() === nomeCantiere.trim().toLowerCase()) &&
          <p role="status">Esiste già un cantiere con questo nome. Controlla l’elenco prima di aggiungerne un altro.</p>}
      </VistaOperativa>}

      <div style={{ marginBottom: 12 }}>
        <button
          data-guida="ca-conclusi" onClick={() =>
            setMostraCantieriConclusi(!mostraCantieriConclusi)
          }
         style={buttonSecondary}
        >
          {mostraCantieriConclusi
            ? 'Nascondi cantieri conclusi'
            : `Mostra cantieri conclusi (${
                cantieri.filter((c) => c.lavori_conclusi).length
              })`}
        </button>
      </div>

      {cantieri.length === 0 ? (
        <p>Nessun cantiere presente</p>
      ) : (
        <div
          style={{
            border: '1px solid var(--ao-border)',
            borderRadius: 8,
            overflow: 'auto', containerType: 'inline-size', containerName: 'elenco-cantieri', minWidth: 0,
            background: 'var(--ao-surface)',
          }}
        >
          <h3 style={{ padding: 12, margin: 0 }}>
            <IconaApp nome="Building2" /> Registro cantieri
          </h3>

          <table className="elenco-cantieri-tabella"
            style={{
              ...excelTable,
              width: '100%',
              tableLayout: 'auto',
            }}
          >
            <thead>
              <tr>
                <th style={excelTh} aria-sort={ordinaCantieriCampo === 'nome' ? (ordinaCantieriDirezione === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" data-guida="ca-ordina-colonna" onClick={() => cambiaOrdinamentoCantieri('nome')}>Nome <IconaApp nome="ArrowUpDown" /></button></th>
                <th style={excelTh} aria-sort={ordinaCantieriCampo === 'preventivo' ? (ordinaCantieriDirezione === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" data-guida="ca-ordina-colonna" onClick={() => cambiaOrdinamentoCantieri('preventivo')}>Preventivo <IconaApp nome="ArrowUpDown" /></button></th>
                <th style={excelTh} aria-sort={ordinaCantieriCampo === 'inizio' ? (ordinaCantieriDirezione === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" data-guida="ca-ordina-colonna" onClick={() => cambiaOrdinamentoCantieri('inizio')}>Inizio <IconaApp nome="ArrowUpDown" /></button></th>
                <th style={excelTh} aria-sort={ordinaCantieriCampo === 'fine' ? (ordinaCantieriDirezione === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" data-guida="ca-ordina-colonna" onClick={() => cambiaOrdinamentoCantieri('fine')}>Fine <IconaApp nome="ArrowUpDown" /></button></th>
                <th style={excelTh} aria-sort={ordinaCantieriCampo === 'concluso' ? (ordinaCantieriDirezione === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" data-guida="ca-ordina-colonna" onClick={() => cambiaOrdinamentoCantieri('concluso')}>Concluso <IconaApp nome="ArrowUpDown" /></button></th>
                <th style={excelTh}>Azioni</th>
              </tr>
            </thead>

            <tbody>
              {[
                ...cantieri.filter(
                  (c) =>
                    !c.lavori_conclusi &&
                    String(c.nome || '')
                      .toLowerCase()
                      .includes(ricercaCantiere.toLowerCase())
                ),
                ...(mostraCantieriConclusi
                  ? cantieri.filter(
                      (c) =>
                        c.lavori_conclusi &&
                        String(c.nome || '')
                          .toLowerCase()
                          .includes(ricercaCantiere.toLowerCase())
                    )
                  : []),
              ]
                .sort((a, b) => {
                  let valoreA: any = ''
                  let valoreB: any = ''

                  if (ordinaCantieriCampo === 'nome') {
                    valoreA = a.nome || ''
                    valoreB = b.nome || ''
                  }

                  if (ordinaCantieriCampo === 'preventivo') {
                    return confrontaPreventiviElenco(a, b, preventiviPerCantiere, ordinaCantieriDirezione)
                  }

                  if (ordinaCantieriCampo === 'inizio') {
                    valoreA = a.data_inizio_lavori || ''
                    valoreB = b.data_inizio_lavori || ''
                  }

                  if (ordinaCantieriCampo === 'fine') {
                    valoreA = a.data_fine_lavori || ''
                    valoreB = b.data_fine_lavori || ''
                  }

                  if (ordinaCantieriCampo === 'concluso') {
                    valoreA = a.lavori_conclusi ? 1 : 0
                    valoreB = b.lavori_conclusi ? 1 : 0
                  }

                  if (typeof valoreA === 'number') {
                    return ordinaCantieriDirezione === 'asc'
                      ? valoreA - valoreB
                      : valoreB - valoreA
                  }

                  return ordinaCantieriDirezione === 'asc'
                    ? String(valoreA).localeCompare(String(valoreB))
                    : String(valoreB).localeCompare(String(valoreA))
                })
                .map((c, i) => (
                  <tr key={c.id || i} data-site-group={siteGroup(c)}>
                    <td style={excelTd}>
                      {ricercaCantiere &&
                      c.nome
                        ?.toLowerCase()
                        .includes(ricercaCantiere.toLowerCase()) ? (
                        <>
                          {c.nome
                            .split(new RegExp(`(${ricercaCantiere})`, 'gi'))
                            .map((parte: string, idx: number) =>
                              parte.toLowerCase() ===
                              ricercaCantiere.toLowerCase() ? (
                                <mark
                                  key={idx}
                                  style={{
                                    background: '#fde047',
                                    padding: '0 2px',
                                    borderRadius: 3,
                                  }}
                                >
                                  {parte}
                                </mark>
                              ) : (
                                parte
                              )
                            )}
                        </>
                      ) : (
                        c.nome
                      )}
                      <SiteStatus site={c} />
                    </td>

                    <td style={excelTd}>
                      {totalePreventivoElenco(c, preventiviPerCantiere) === undefined
                        ? 'Contrattuale da verificare'
                        : totalePreventivoElenco(c, preventiviPerCantiere) === null
                        ? 'Da selezionare'
                        : formatMoney(totalePreventivoElenco(c, preventiviPerCantiere)!)}
                    </td>

                    <td style={excelTd}><DateLabel value={c.data_inizio_lavori}/></td>

                    <td style={excelTd}><DateLabel value={c.data_fine_lavori}/></td>

                    <td style={excelTd}>
                      {c.lavori_conclusi ? 'Sì' : 'No'}
                    </td>

                    <td style={excelTd}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {renderModificaCantiere?.(c)}
                       <button
         data-guida="ca-apri" aria-label={'Apri scheda ' + String(c.nome || '')}
         onClick={() => {
             setCantiereIdScheda(String(c.id || ''))
             setCantiereScheda(String(c.nome || ''))
             setSottoSezioneCantieri('scheda')
        }}
         style={buttonSecondary}
          >
        Apri scheda
		       </button>

                        <button data-visual-action="destructive" data-ao-compact=""
                          data-guida="ca-elimina" aria-label={'Elimina cantiere ' + String(c.nome || '')}
                          onClick={() => eliminaCantiere(
                            String(c.nome || ''),
                            String(c.id || '')
                          )}
                          style={{
                            background: 'var(--ao-negative-bg)',
                            color: 'var(--ao-negative)',
                            border: 'none',
                            borderRadius: 6,
                            padding: '8px 10px',
                            cursor: 'pointer',
                          }}
                        >
                          <IconaApp nome="Trash2" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
    </SiteListChrome>
  )
}
