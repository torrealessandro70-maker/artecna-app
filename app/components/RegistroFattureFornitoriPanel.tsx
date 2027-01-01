'use client'
import SelettoreAnnoFatture, { usePeriodoFatture } from './SelettoreAnnoFatture'
import { acquistiArretrati, nelPeriodo, type PeriodoFatture } from '../engines/fatture/anniFatture'
import {useChiamate} from '../hooks/useChiamate'
import {aperto} from '../engines/interventi/chiamate'
import PulsanteGuida from '../guida/PulsanteGuida'
import RiepilogoSpesePersonali from './RiepilogoSpesePersonali'
import ScontoFatturaAperta from './ScontoFatturaAperta'
import { attiva, ripartizione } from '../engines/fatture/spesePersonali'
import { CATEGORIE_FATTURA } from './categorieFattura'
import { opzioniCantieriFattura } from './OpzioniCantieriFattura'
import { IconaApp } from '../design/IconaApp'
import { colonneFatture, type CampoFatture, type OrdineFatture } from '../engines/fatture/ordineFattureFornitori'
import DateLabel from '../design/final/DateLabel'
import PagamentiFornitoriPanel from './PagamentiFornitoriPanel'


import { useEffect, useMemo, useState, type CSSProperties, type Dispatch, type SetStateAction } from 'react'
import type { StatoRegistroFornitori, useRegistroFornitori } from '../hooks/useRegistroFornitori'
import { tipoFiscaleDocumento } from '../engines/fatture/documento-fiscale'
import JSZip from 'jszip'
import ImportaFattureDocumenti from './ImportaFattureDocumenti'
import InviaMaterialiFatturaEconomia from './InviaMaterialiFatturaEconomia'
import AddebitoClienteFattura from './AddebitoClienteFattura'
import { etichettaStatoFattura } from '../engines/economia/fattureMateriali'
import { leggiFattureTabellari } from '../engines/fatture/tabellare'
import { importaArchivioBluenext } from '../engines/fatture/import-zip'
import type { AnteprimaFattura, RigaAnteprimaFattura } from '../engines/fatture/import-documenti'
import type { ClassificazioneCantiere } from '../engines/economia/classificazioneCantieri'
import type { RigaApertura } from '../engines/fatture/aperturaFornitore'
import { dettaglioClassificazione, statoClassificazione } from '../engines/fatture/statoRigheFattura'
import { useSpeseFattura } from '../hooks/useSpeseFattura'
import { supabase } from '../../lib/supabaseClient'

function DebitoFattura({ fatturaId }: { fatturaId: string }) {
  // Mantieni la bozza se si richiude lo stesso dettaglio.
  const [attivo, setAttivo] = useState(false)
  return <details onToggle={e => { if (e.currentTarget.open) setAttivo(true) }}>
    <summary data-guida="ff-debito">Debito fornitore</summary>
    {attivo && <PagamentiFornitoriPanel cardStyle={{}} fatturaId={fatturaId} />}
  </details>
}

type TestataAcquisto = {
  id: string
  fornitore?: string
  numero_fattura?: string
  data_fattura?: string
  tipo_documento?: string
  tipo_xml?: string | null
  importo_totale?: number
  nome_file?: string
  stato?: string
  created_at?: string
}
type RigaImportazione = RigaAnteprimaFattura & { categoria_economica?: string }
type DatiImportazione = Omit<AnteprimaFattura, 'totale'> & { totale: number }

type Props = {
  cardStyle: CSSProperties
  buttonPrimary: CSSProperties
  buttonSecondary: CSSProperties
  excelTable: CSSProperties
  excelTh: CSSProperties
  excelTd: CSSProperties
  excelBox: CSSProperties

  cantieri: (ClassificazioneCantiere & { id?: string; nome?: string })[]
  fattureFornitori: TestataAcquisto[]
  fattureOrdinate: TestataAcquisto[]
  righeFatturaDaAssegnare: RigaImportazione[]
  righeFatturaAperta: RigaApertura[]

  fatturaXmlOriginale?: string
  fatturaNomeFile: string
  fatturaFornitore: string
  fatturaPartitaIva: string
  fatturaNumero: string
  fatturaData: string

  cantiereMassivoFattura: string
  categoriaMassivaFattura: string
  statoRegistroFornitori: StatoRegistroFornitori
  aggiornaRegistroFornitori: ReturnType<typeof useRegistroFornitori>['aggiornaRegistroFornitori']
  azzeraFiltriFornitori: () => void
  azzeraDateFornitori: () => void
  fornitoriDa: string
  fornitoriA: string
  filtroFattureFornitore: string
  filtroFattureStato: string
  fatturaApertaId: string | null
  nascondiCantieriConclusiFatture: boolean
  larghezzaDescrizioneFattura: number

  setFatturaFornitore: Dispatch<SetStateAction<string>>
  setFatturaPartitaIva: Dispatch<SetStateAction<string>>
  setFatturaNumero: Dispatch<SetStateAction<string>>
  setFatturaData: Dispatch<SetStateAction<string>>
  setFatturaTotale: Dispatch<SetStateAction<string>>
  setFatturaNomeFile: Dispatch<SetStateAction<string>>
  setFatturaTipoFile: Dispatch<SetStateAction<string>>
  setFatturaTestoOriginale: Dispatch<SetStateAction<string>>

  setRigheFatturaDaAssegnare: Dispatch<SetStateAction<RigaImportazione[]>>
  setRigheFatturaAperta: Dispatch<SetStateAction<RigaApertura[]>>
  setCantiereMassivoFattura: Dispatch<SetStateAction<string>>
  setCategoriaMassivaFattura: Dispatch<SetStateAction<string>>
  setFatturaApertaId: Dispatch<SetStateAction<string | null>>
  setNascondiCantieriConclusiFatture: Dispatch<SetStateAction<boolean>>
  setLarghezzaDescrizioneFattura: Dispatch<SetStateAction<number>>

  caricaFatturaXml: (file: File, soloAnteprima?: boolean) => Promise<AnteprimaFattura | undefined>
  caricaFatturaPdf: (file: File, soloAnteprima?: boolean) => Promise<AnteprimaFattura | undefined>
  aggiornaEconomia?: () => void | Promise<void>
  caricaFattureFornitori: () => Promise<void> | void
  importaFatturaSilenziosa: (dati: DatiImportazione, righe: RigaImportazione[]) => Promise<{ stato: string }>
  numeroXml: (valore: string) => number
  formatMoney: (valore: number) => string
  salvaFatturaFornitore: () => Promise<void> | void
  ordineFatture: OrdineFatture
  ordinaFatture: (campo: CampoFatture) => void
  apriFatturaFornitore: (id: string) => Promise<void> | void
  eliminaFatturaFornitore: (fattura: TestataAcquisto) => Promise<void> | void
  salvaModificheFatturaAperta: (righeIds?: string[]) => Promise<void> | void
}

function notaCredito(documento: Parameters<typeof tipoFiscaleDocumento>[0]) {
  try {
    return tipoFiscaleDocumento(documento) === 'TD04'
  } catch {
    return false
  }
}

export default function RegistroFattureFornitoriPanel({
  buttonPrimary,
  buttonSecondary,
  excelTable,
  excelTh,
  excelTd,

  cantieri,
  fattureFornitori,
  fattureOrdinate,
  righeFatturaDaAssegnare,
  righeFatturaAperta,

  fatturaXmlOriginale,
  fatturaNomeFile,
  fatturaFornitore,
  fatturaPartitaIva,
  fatturaNumero,
  fatturaData,

  cantiereMassivoFattura,
  statoRegistroFornitori,
  aggiornaRegistroFornitori,
  azzeraFiltriFornitori,
  azzeraDateFornitori,
  fornitoriDa,
  fornitoriA,
  filtroFattureFornitore,
  filtroFattureStato,
  fatturaApertaId,

  setFatturaFornitore,
  setFatturaPartitaIva,
  setFatturaNumero,
  setFatturaData,
  setFatturaTotale,
  setFatturaNomeFile,
  setFatturaTipoFile,
  setFatturaTestoOriginale,
  setRigheFatturaDaAssegnare,
  setRigheFatturaAperta,
  setCantiereMassivoFattura,
  setFatturaApertaId,

  caricaFatturaXml,
  caricaFatturaPdf,
  aggiornaEconomia,
  caricaFattureFornitori,
  importaFatturaSilenziosa,
  numeroXml,
  formatMoney,
  salvaFatturaFornitore,
  ordineFatture,
  ordinaFatture,
  apriFatturaFornitore,
  eliminaFatturaFornitore,
  salvaModificheFatturaAperta,
}: Props) {
 const opzioniPerNome = useMemo(() => opzioniCantieriFattura(cantieri, 'nome'), [cantieri])
 useEffect(() => {
   void aggiornaRegistroFornitori('ingresso')
   const alRitornoOnline = () => { void aggiornaRegistroFornitori('ingresso') }
   window.addEventListener('online', alRitornoOnline)
   return () => window.removeEventListener('online', alRitornoOnline)
 }, [aggiornaRegistroFornitori])

 const noteCredito = useMemo(() => new Set(fattureFornitori
   .filter(notaCredito).map(f => f.id)), [fattureFornitori])
 const chiamate=useChiamate()
 const suggerito=chiamate?.diIntervento.get(chiamate.preferito)
 const spese = useSpeseFattura(fattureFornitori, true, noteCredito)
 const [vistaPersonale, setVistaPersonale] = useState(false)
 const notaInAnteprima = notaCredito({ xml_testo: fatturaXmlOriginale })
 const testataAperta = fattureFornitori.find(f => f.id === fatturaApertaId)
 const notaAperta = fatturaApertaId !== null && noteCredito.has(fatturaApertaId)
 const cerca = filtroFattureFornitore.trim().toLowerCase()
 const { corrente, periodo, seleziona } = usePeriodoFatture(!!(fornitoriDa || fornitoriA))
 const arretrati = useMemo(() => spese.caricamento || spese.errore || statoRegistroFornitori !== 'pronto'
   ? null : acquistiArretrati(fattureFornitori, corrente, spese.perFattura),
   [spese.caricamento, spese.errore, statoRegistroFornitori, fattureFornitori, corrente, spese.perFattura])
 const filtrato = !!(cerca || filtroFattureStato || periodo !== 'tutti')
 const scegliPeriodo = (scelta: PeriodoFatture) => {
   if (scelta === 'arretrati' || scelta === 'verifica') azzeraFiltriFornitori()
   else azzeraDateFornitori()
   seleziona(scelta)
 }
 function statoVisibile(f: { id: string; stato?: string }) {
   if (noteCredito.has(f.id)) return { titolo: 'Nota di credito — vedi riconciliazione' }
   if (spese.caricamento) return { titolo: 'Verifica in corso…' }
   if (spese.errore) return { titolo: 'Apri per verificare' }
   const dettaglio = spese.perFattura.get(f.id)
   if (!dettaglio) return { titolo: f.stato === 'assegnata' ? 'Completata' : etichettaStatoFattura(f.stato) }
   return { ...statoClassificazione(dettaglio), voci: dettaglioClassificazione(dettaglio), verifica: dettaglio.assegnate === 'verifica' }
 }
 const selezionate = fattureOrdinate.filter(f => nelPeriodo(f, periodo, fornitoriDa, fornitoriA, arretrati))
 const visibili = selezionate.filter(f => {
   if (filtroFattureStato && f.stato !== filtroFattureStato) return false
   if (!cerca) return true
   const voci = spese.perFattura.get(f.id)?.voci ?? []
   return [f.fornitore, f.numero_fattura, f.nome_file, ...voci]
     .some(voce => String(voce ?? '').toLowerCase().includes(cerca))
 })
 if (ordineFatture.campo === 'stato') {
   const verso = ordineFatture.direzione === 'asc' ? 1 : -1
   const confronto = new Intl.Collator('it', { numeric: true })
   visibili.sort((a, b) => verso * confronto.compare(statoVisibile(a).titolo, statoVisibile(b).titolo))
 }
 const inCaricamento = statoRegistroFornitori === 'caricamento'
 const erroreElenco = statoRegistroFornitori === 'errore'
 const statoPersonali = erroreElenco || spese.errore ? 'errore'
   : inCaricamento || spese.caricamento ? 'caricamento' : 'pronto'
 const vistaPrecedenti = periodo === 'arretrati' || periodo === 'verifica'
 const messaggioPeriodo = erroreElenco && !fattureFornitori.length ? 'Elenco non disponibile.'
   : inCaricamento && !fattureFornitori.length ? 'Caricamento fatture…'
   : vistaPrecedenti && (spese.errore || erroreElenco) ? 'Assegnazioni non disponibili.'
   : vistaPrecedenti && (!arretrati || arretrati.inVerifica) ? 'Verifica delle assegnazioni…' : undefined
 return (
  <>

    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
      <ImportaFattureDocumenti buttonStyle={buttonPrimary} anteprimaAttiva={!!fatturaNomeFile}
        flussi={{
          xml: async file => { const dati = await caricaFatturaXml(file, true); if (!dati?.righe.length) throw Error('Nessuna riga fattura XML riconosciuta.'); return dati },
          pdf: async file => { const dati = await caricaFatturaPdf(file, true); if (!dati?.righe.length) throw Error('Nessuna riga fattura PDF riconosciuta.'); return dati },
          tabellare: leggiFattureTabellari,
          zip: async file => {
            const esiti = await importaArchivioBluenext(file, numeroXml, importaFatturaSilenziosa, async pdf => {
              const dati = await caricaFatturaPdf(pdf, true)
              if (!dati?.righe.length) throw Error('Nessuna riga fattura PDF riconosciuta.')
              return dati
            })
            await caricaFattureFornitori()
            return esiti
          },
        }}
        onAnteprima={dati => {
          setFatturaFornitore(dati.fornitore); setFatturaPartitaIva(dati.partitaIva)
          setFatturaNumero(dati.numero); setFatturaData(dati.data); setFatturaTotale(dati.totale)
          setFatturaNomeFile(dati.nomeFile); setFatturaTipoFile(dati.tipoFile)
          setFatturaTestoOriginale(dati.testoOriginale); setRigheFatturaDaAssegnare(dati.righe)
          setCantiereMassivoFattura('')
        }} />
<label style={buttonPrimary}>
  <IconaApp nome="RefreshCw" /> Aggiorna fatture Bluenext
  <input
    type="file"
    multiple
    ref={input => { if (input) input.webkitdirectory = true }}
    style={{ display: 'none' }}
    onChange={async (e) => {
const input = e.currentTarget
      const files = Array.from(e.target.files || [])

      const fatture = files.filter((file) =>
  file.name.toLowerCase().endsWith('.xml') ||
  file.name.toLowerCase().endsWith('.pdf') ||
  file.name.toLowerCase().endsWith('.zip')
)

      if (fatture.length === 0) {
        alert('Nessun file XML o PDF trovato nella cartella selezionata.')
        return
      }

      alert(`Trovate ${fatture.length} fatture da controllare.`)

      for (const file of fatture) {
  const nome = file.name.toLowerCase()

  if (nome.endsWith('.xml')) {
    await caricaFatturaXml(file)
  }

  if (nome.endsWith('.pdf')) {
    await caricaFatturaPdf(file)
  }

  if (nome.endsWith('.zip')) {
    const zip = await JSZip.loadAsync(file)

    const fileZip = Object.values(zip.files).filter((f) =>
      !f.dir &&
      (
        f.name.toLowerCase().endsWith('.xml') ||
        f.name.toLowerCase().endsWith('.pdf')
      )
    )

    if (fileZip.length === 0) {
      alert(`Nessun XML o PDF trovato dentro ${file.name}`)
      continue
    }

    for (const voce of fileZip) {
      const blob = await voce.async('blob')
      const nomeFile = voce.name.split('/').pop() || voce.name

      const fileEstratto = new File([blob], nomeFile, {
        type: nomeFile.toLowerCase().endsWith('.pdf')
          ? 'application/pdf'
          : 'text/xml',
      })

      if (nomeFile.toLowerCase().endsWith('.xml')) {
        await caricaFatturaXml(fileEstratto)
      }

      if (nomeFile.toLowerCase().endsWith('.pdf')) {
        await caricaFatturaPdf(fileEstratto)
      }
    }
  }
}

      input.value = ''
    }}
  />
</label>


    </div>

    {notaInAnteprima && <section aria-label="Anteprima nota di credito"><h3>Nota di credito TD04 — da riconciliare</h3><p>I valori originali restano nel documento. Nessuna assegnazione positiva ordinaria e nessuna classificazione come “storno escluso”.</p><button data-visual-action="primary" type="button" onClick={salvaFatturaFornitore} style={buttonPrimary}>Importa nota di credito</button>{' '}<button data-visual-action="secondary" type="button" onClick={() => { setFatturaNomeFile(''); setFatturaTestoOriginale(''); setRigheFatturaDaAssegnare([]) }} style={buttonSecondary}>Annulla anteprima</button></section>}
    {fatturaNomeFile && (
      <div style={{ marginBottom: 16 }}>
        <strong>File:</strong> {fatturaNomeFile}<br />
        <strong>Fornitore:</strong> {fatturaFornitore || '-'}<br />
        <strong>P.IVA:</strong> {fatturaPartitaIva || '-'}<br />
        <strong>Numero:</strong> {fatturaNumero || '-'}<br />
        <strong>Data:</strong> {fatturaData || '-'}<br />
        <strong>{notaInAnteprima ? 'Totale righe XML (imponibile):' : 'Totale righe IVA incl.:'}</strong>{' '}
{formatMoney(
  righeFatturaDaAssegnare.reduce(
    (tot, r) => tot + Number(r.totale_riga || 0),
    0
  )
)}
      </div>
    )}

{righeFatturaDaAssegnare.length > 0 && !notaInAnteprima && (
  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
    <select
      value={cantiereMassivoFattura}
      onChange={(e) => setCantiereMassivoFattura(e.target.value)}
    >
      <option value="">Assegna tutte le righe a...</option>
      <option value="Generale impresa">Generale impresa</option>
      {opzioniPerNome}
    </select>


    <button
      onClick={() => {
        if (!cantiereMassivoFattura) {
          alert('Seleziona un cantiere')
          return
        }

        setRigheFatturaDaAssegnare((righe) =>
          righe.map((r) => ({
            ...r,
            cantiere: cantiereMassivoFattura,
          }))
        )
      }}
      style={buttonSecondary}
    >
      Applica a tutte
    </button>

    <button data-visual-action="primary"
      onClick={salvaFatturaFornitore}
      style={buttonPrimary}
    >
      <IconaApp nome="Save" /> Salva fattura
    </button>

<button
  onClick={() => {
    setFatturaFornitore('')
    setFatturaPartitaIva('')
    setFatturaNumero('')
    setFatturaData('')
    setFatturaTotale('')
    setFatturaNomeFile('')
    setFatturaTipoFile('')
    setFatturaTestoOriginale('')
    setRigheFatturaDaAssegnare([])
    setCantiereMassivoFattura('')
  }}
  style={buttonSecondary}
>
  <IconaApp nome="BrushCleaning" /> Pulisci anteprima
</button>

  </div>
)}



    {righeFatturaDaAssegnare.length > 0 && !notaInAnteprima && (
      <div style={{ overflowX: 'auto' }}>
        <table style={excelTable}>
          <thead>
            <tr>
  <th style={excelTh}>Riga</th>
  <th style={excelTh}>Descrizione</th>
  <th style={excelTh}>Quantità</th>
  <th style={excelTh}>Prezzo unit. netto</th>
  <th style={excelTh}>UM</th>
  <th style={excelTh}>IVA</th>
  <th style={excelTh}>Totale IVA incl.</th>
  <th style={excelTh}>Cantiere</th>
</tr>
          </thead>

          <tbody>
            {righeFatturaDaAssegnare.map((riga, index) => (
              <tr key={`${riga.numero_riga}-${index}`}>
                <td style={excelTd}>{riga.numero_riga}</td>
<td style={excelTd}>{riga.descrizione}</td>
<td style={excelTd}>{riga.quantita}</td>
<td style={excelTd}>{formatMoney(riga.prezzo_unitario)}</td>
<td style={excelTd}>{riga.unita_misura || '-'}</td>
<td style={excelTd}>{riga.aliquota_iva ? `${riga.aliquota_iva}%` : '-'}</td>
<td style={excelTd}>{formatMoney(riga.totale_riga)}</td>

<td style={excelTd}>
  <select
                    value={riga.cantiere}
                    onChange={(e) => {
                      const valore = e.target.value

                      setRigheFatturaDaAssegnare((righe) =>
                        righe.map((item, i) =>
                          i === index
                            ? { ...item, cantiere: valore }
                            : item
                        )
                      )
                    }}
                  >
                    <option value="">Da assegnare</option>

                    <option value="Generale impresa">
                      Generale impresa
                    </option>

                    {opzioniPerNome}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}

<hr style={{ margin: '24px 0' }} />



<SelettoreAnnoFatture archivio={fattureFornitori} selezionate={selezionate} visibili={visibili}
  corrente={corrente} periodo={periodo} campo="importo_totale" seleziona={scegliPeriodo} stile={buttonSecondary}
  messaggio={messaggioPeriodo} />
{arretrati && !arretrati.inVerifica && (arretrati.aperti.size > 0 || arretrati.daVerificare.size > 0) &&
  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: 10,
    marginBottom: 12, borderRadius: 'var(--ao-radius)', background: 'var(--ao-warning-bg)', color: 'var(--ao-warning)' }}>
    <strong>Anni precedenti</strong>
    {arretrati.aperti.size > 0 && <>
      <span>{arretrati.aperti.size === 1 ? '1 fattura da assegnare' : arretrati.aperti.size + ' fatture da assegnare'}</span>
      {periodo !== 'arretrati' && <button type="button" style={buttonSecondary}
        onClick={() => scegliPeriodo('arretrati')}>Mostra da assegnare</button>}
    </>}
    {arretrati.daVerificare.size > 0 && <button type="button" style={buttonSecondary}
      aria-pressed={periodo === 'verifica'} onClick={() => scegliPeriodo('verifica')}>
      Da verificare ({arretrati.daVerificare.size})
    </button>}
  </div>}
<div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
  <h3 style={{ margin: 0 }}><IconaApp nome="Library" /> Fatture salvate</h3>
  <span role="status">
    {fattureFornitori.length > 0 && (filtrato ? visibili.length + ' di ' : '') + fattureFornitori.length}
    {inCaricamento && (fattureFornitori.length ? ' · Aggiornamento in corso…' : 'Caricamento fatture…')}
  </span>
  <button type="button" data-visual-action="secondary" style={buttonSecondary} disabled={inCaricamento}
    onClick={() => {void aggiornaRegistroFornitori();void chiamate?.aggiorna()}}>
    <IconaApp nome="RefreshCw" /> Ricarica elenco
  </button>
  {filtrato && <button type="button" data-visual-action="secondary" style={buttonSecondary}
    onClick={() => { azzeraFiltriFornitori(); seleziona('tutti') }}>Mostra tutte</button>}
</div>
{suggerito && aperto(suggerito) && <div style={{background:'var(--ao-soft)',padding:10,borderRadius:8}}>
  Intervento proposto · <strong>{suggerito.numero} · {suggerito.cliente}</strong>
  <div>Apri una fattura oppure usa «Trasferisci a intervento» nelle spese personali. Controlla quantità e ricarico prima di confermare.</div>
  <button type="button" onClick={()=>chiamate?.apri(suggerito.id)}>Apri intervento</button>{' '}
  <button type="button" onClick={()=>chiamate?.setPreferito('')}>Togli preselezione</button>
</div>}
<div role="group" aria-label="Vista registro acquisti" className="e9-registry-tools"
  style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
  <button type="button" aria-pressed={!vistaPersonale} style={buttonSecondary}
    onClick={() => setVistaPersonale(false)}>Fatture</button>
  <button type="button" aria-pressed={vistaPersonale} style={buttonSecondary}
    onClick={() => setVistaPersonale(true)}>Spese personali</button>
</div>
{vistaPersonale ? <RiepilogoSpesePersonali dati={spese.personali} fatture={visibili} apri={apriFatturaFornitore}
  stato={vistaPrecedenti && arretrati?.inVerifica && statoPersonali === 'pronto' ? 'caricamento' : statoPersonali} /> : <>
{erroreElenco && <p role="alert">
  Lettura delle fatture non riuscita. {fattureFornitori.length > 0 && 'È visibile l’ultimo elenco caricato. '}
  Controlla la connessione e premi «Ricarica elenco».
</p>}
{!inCaricamento && !erroreElenco && !fattureFornitori.length &&
  <p role="status">Nessuna fattura disponibile per questo account.</p>}
{fattureFornitori.length > 0 && !visibili.length && !inCaricamento && !erroreElenco && !messaggioPeriodo &&
  <p role="status">{cerca && spese.caricamento ? 'Ricerca nelle voci di spesa…'
    : vistaPrecedenti && !selezionate.length ? 'Nessuna fattura in sospeso per questa selezione.'
    : !selezionate.length && typeof periodo === 'number' ? 'Nessuna fattura di acquisto per il ' + periodo + '.'
    : 'Nessuna fattura corrisponde ai filtri.'}</p>}
{spese.errore && <p role="status">Classificazioni non disponibili. Premi «Ricarica elenco» o apri la fattura per verificare le singole righe.</p>}

{visibili.length > 0 && !filtrato && !inCaricamento && !erroreElenco &&
<div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
  <button data-visual-action="destructive"
    onClick={async () => {
      const conferma = confirm('Eliminare tutte le fatture metaDato importate?')
      if (!conferma) return

      const daEliminare = fattureFornitori.filter((f) =>
        String(f.nome_file || '').toLowerCase().includes('metadato')
      )

      if (daEliminare.length === 0) {
        alert('Nessun metaDato trovato.')
        return
      }

      let eliminate = 0
      for (const f of daEliminare) {
        const { error } = await supabase.from('fatture_fornitori').delete().eq('id', f.id)
        if (!error) eliminate++
      }

      await caricaFattureFornitori()
      alert(`Eliminate ${eliminate} di ${daEliminare.length} fatture metaDato.`)
    }}
    style={{
      ...buttonSecondary,
      backgroundColor: 'var(--ao-negative-bg)',
      color: 'var(--ao-negative)',
    }}
  >
    <IconaApp nome="Trash2" /> Elimina metaDato
  </button>

  <button data-visual-action="destructive"
    onClick={async () => {
      const conferma = confirm('Eliminare tutte le fatture senza righe collegate?')
      if (!conferma) return

      let eliminate = 0

      for (const f of fattureFornitori) {
        const { data: righe, error } = await supabase
          .from('fatture_fornitori_righe')
          .select('id')
          .eq('fattura_id', f.id)

        if (error) continue

        if (!righe || righe.length === 0) {
          const { error: erroreEliminazione } = await supabase.from('fatture_fornitori').delete().eq('id', f.id)
          if (!erroreEliminazione) eliminate++
        }
      }

      await caricaFattureFornitori()
      alert(`Eliminate ${eliminate} fatture senza righe.`)
    }}
    style={{
      ...buttonSecondary,
      backgroundColor: 'var(--ao-warning-bg)',
      color: 'var(--ao-warning)',
    }}
  >
    <IconaApp nome="BrushCleaning" /> Elimina fatture senza righe
  </button>
</div>}

{visibili.length > 0 && <div
  style={{
    height: '70vh',
    width: '100%',
    resize: 'both',
    overflow: 'auto',
    minWidth: 0,
    minHeight: 300,
    maxWidth: '100%',
    maxHeight: '80vh',
    border: '1px solid var(--ao-border)',
    borderRadius: 'var(--ao-radius)',
    background: 'var(--ao-surface)',
    boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
  }}
>
  <table
    style={{
      ...excelTable,
      tableLayout: 'auto',
      width: '100%',
      borderCollapse: 'collapse',
    }}
  >
    <thead>
      <tr>
        {colonneFatture.map(([campo, titolo]) => {
          const attiva = ordineFatture.campo === campo
          const crescente = ordineFatture.direzione === 'asc'
          const azione = campo === 'data_fattura'
            ? (attiva && crescente ? 'Mostra prima le più recenti' : 'Mostra prima le meno recenti')
            : (attiva && crescente ? 'Ordina in modo decrescente' : 'Ordina in modo crescente')
          return (
            <th key={campo} scope="col" aria-sort={attiva ? (crescente ? 'ascending' : 'descending') : undefined}
              onClick={() => ordinaFatture(campo)}
              style={{ ...excelTh, cursor: 'pointer', padding: '6px 8px', whiteSpace: 'normal' }}>
              <button type="button" className="e9-sort-control" title={azione}>
                {titolo}
                <span aria-hidden="true" className="e9-sort-indicator">
                  <IconaApp nome={attiva ? (crescente ? 'ArrowUp' : 'ArrowDown') : 'ArrowUpDown'} />
                </span>
              </button>
            </th>
          )
        })}
        <th style={{ ...excelTh, padding: '6px 8px', whiteSpace: 'normal' }}>
          Azioni
        </th>
      </tr>
    </thead>

    <tbody>
      {visibili.map((f, i) => (
          <tr key={f.id || i}>
            <td style={{ ...excelTd, padding: '5px 8px', whiteSpace: 'normal', wordBreak: 'break-word', verticalAlign: 'top' }}>
              <DateLabel value={f.data_fattura}/>
            </td>

            <td style={{ ...excelTd, padding: '5px 8px', whiteSpace: 'normal', wordBreak: 'break-word', verticalAlign: 'top' }}>
              {f.numero_fattura || '-'}
            </td>

            <td style={{ ...excelTd, padding: '5px 8px', whiteSpace: 'normal', wordBreak: 'break-word', verticalAlign: 'top' }}>
              {f.fornitore || '-'}
            </td>

            <td style={{ ...excelTd, padding: '5px 8px', whiteSpace: 'normal', wordBreak: 'break-word', verticalAlign: 'top' }}>
              {formatMoney(Number(f.importo_totale || 0))}
            </td>

            <td style={{ ...excelTd, padding: '5px 8px', whiteSpace: 'normal', wordBreak: 'break-word', verticalAlign: 'top' }}>
              {(() => {
                const stato = statoVisibile(f)
                if (!('voci' in stato)) return stato.titolo
                return <>
                  <strong>{stato.titolo}</strong>
                  <div>{stato.voci}</div>
                  {!stato.completo && !stato.verifica && <small>Apri per controllare le altre righe</small>}
                </>
              })()}
            </td>

            <td style={{ ...excelTd, padding: '5px 8px', whiteSpace: 'normal', wordBreak: 'break-word', overflowWrap: 'anywhere', verticalAlign: 'top' }}>
              {f.nome_file || '-'}
            </td>

            <td style={{ ...excelTd, padding: '5px 8px', whiteSpace: 'normal', verticalAlign: 'top' }}>
              <button data-visual-action="secondary" onClick={() => apriFatturaFornitore(String(f.id))} style={buttonSecondary}>
                <IconaApp nome="Eye" /> Apri
              </button>

              <button data-visual-action="destructive"
                onClick={() => eliminaFatturaFornitore(f)}
                style={{
                  ...buttonSecondary,
                  backgroundColor: 'var(--ao-negative-bg)',
                  color: 'var(--ao-negative)',
                  marginLeft: 6,
                  marginTop: 4,
                }}
              >
                <IconaApp nome="Trash2" /> Elimina
              </button>
            </td>
          </tr>
        ))}
    </tbody>
  </table>
</div>}
</>}

{fatturaApertaId && (
  <div
    style={{
      position: 'fixed',
      inset: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.55)',
      zIndex: 9999,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 20,
    }}
  >
    <div data-guida-scope="ff-righe"
      style={{
        background: 'var(--ao-surface)',
        borderRadius: 'var(--ao-radius)',
        padding: 20,
        width: '95%',
        maxWidth: 1250,
        maxHeight: '85vh',
        overflow: 'auto',
        boxShadow: '0 20px 50px rgba(0,0,0,0.25)',
      }}
    >    
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
    <h3 style={{ margin: 0 }}><IconaApp nome="Eye" /> Righe fattura aperta</h3>
    <PulsanteGuida area="fattureFornitori" contesto="ff-righe" />
  </div>
{testataAperta && !notaAperta && <ScontoFatturaAperta fatturaId={fatturaApertaId} />}
{testataAperta && !notaAperta && <DebitoFattura key={fatturaApertaId} fatturaId={fatturaApertaId} />}
<InviaMaterialiFatturaEconomia key={fatturaApertaId} fatturaId={fatturaApertaId} cantieri={cantieri} onAggiornamentoFattura={async () => { await caricaFattureFornitori(); await aggiornaEconomia?.() }}
  documento={{ righe: righeFatturaAperta, mezzi: spese.mezzi, personali: statoPersonali === 'pronto' ? spese.personali : undefined,
    onCategoria: (id, value) => setRigheFatturaAperta(old => old.map(r => r.id === id ? { ...r, categoria_economica: value } : r)),
    onRiferimento: (id, value) => setRigheFatturaAperta(old => old.map(r => r.id === id ? { ...r, cantiere: value } : r)),
    onSalva: salvaModificheFatturaAperta,
  }} />
{!notaAperta && <>
<RiepilogoSpesePersonali dati={spese.personali} fatture={testataAperta ? [testataAperta] : []}
  apri={apriFatturaFornitore} stato={statoPersonali} singola />
<AddebitoClienteFattura key={`addebito-${fatturaApertaId}`} fatturaId={fatturaApertaId} />
<p role="note" style={{ fontSize: 12, color: 'var(--ao-muted)' }}>Mezzi e manutenzioni rientrano nelle spese generali. Ogni voce usa il totale della riga. Puoi salvare insieme spese e materiali con «Salva e assegna selezionate».</p>
{statoPersonali === 'pronto' && <div
  style={{
    marginTop: 12,
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
    gap: 10,
  }}
>
  {CATEGORIE_FATTURA.map((box) => {
    const importi = righeFatturaAperta.flatMap(r => {
      if (r.categoria_economica !== box.categoria) return []
      const voce = attiva(spese.personali.get(r.id))
      if (voce && voce.tipo !== 'promiscuo') return []
      return [voce ? ripartizione(voce).impresa / 100 : Number(r.totale_riga || 0)]
    })
    const totale = importi.reduce((somma, n) => somma + n, 0)
    const righe = importi.length

    return (
      <div
        key={box.categoria}
        style={{
          border: '1px solid var(--ao-border)',
          borderRadius: 10,
          padding: 10,
          background: 'var(--ao-soft)',
        }}
      >
        <strong><IconaApp nome={box.icona} /> {box.nome}</strong>
        <div style={{ marginTop: 6, fontSize: 18 }}>
          {formatMoney(totale)}
        </div>
        <small>{righe} {righe === 1 ? 'riga' : 'righe'}</small>
      </div>
    )
  })}
</div>}
</>}


      <button data-guida="ff-chiudi" data-visual-action="secondary"
        onClick={() => {
          setFatturaApertaId(null)
          setRigheFatturaAperta([])
        }}
        style={{ ...buttonSecondary, marginTop: 12 }}
           >
        Chiudi fattura
      </button>
    </div>
  </div>
)}


   
    </>

  )
}
