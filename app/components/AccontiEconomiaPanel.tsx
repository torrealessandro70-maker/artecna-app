import { useRef, useState, type CSSProperties, type RefObject } from 'react'
import DateLabel from '../design/final/DateLabel'

import AccontiSalPanel from './AccontiSalPanel'
import AccontoForm from './AccontoForm'
import AccontiTable from './AccontiTable'
import VistaOperativa from './VistaOperativa'
import { accontiCaricati, type StatoAcconti, type RigaAcconto } from '../engines/economia/accontiCantiere'

type Props = {
  fascicolo?: { origine: 'Economia' | 'SAL'; comando: RefObject<HTMLButtonElement | null> }
  totaleAccontiCantiere: number | null
  residuoDaIncassare: number | null
  statoAcconti: StatoAcconti
  authAccontiDisponibile: boolean
  caricaAcconti: () => Promise<boolean>
  mostraAcconti: boolean
  setMostraAcconti: (v: boolean) => void

  descrizioneAcconto: string
  setDescrizioneAcconto: (v: string) => void
  importoAcconto: string
  setImportoAcconto: (v: string) => void
  dataAcconto: string
  setDataAcconto: (v: string) => void
  metodoAcconto: string
  setMetodoAcconto: (v: string) => void
  notaAcconto: string
  setNotaAcconto: (v: string) => void
  salvaAcconto: () => void | Promise<void>

  accontiCantiere: RigaAcconto[]
  cantiereScheda: string
  cantiereId?: string
  economiaDataDa: string
  economiaDataA: string

  excelTable: CSSProperties
  excelTh: CSSProperties
  excelTd: CSSProperties
  buttonSecondary: CSSProperties

  formatMoney: (n: number) => string
  modificaAcconto: (a: RigaAcconto) => void
  eliminaAcconto: (a: RigaAcconto) => void | Promise<void>
}

// Lo stato di apertura appartiene alla sezione e al cantiere correnti.
export function AccontiFascicolo({ origine, ...props }: Omit<Props, 'mostraAcconti' | 'setMostraAcconti' | 'fascicolo'> & {
  origine: 'Economia' | 'SAL'
}) {
  const [aperto, setAperto] = useState(false)
  const comando = useRef<HTMLButtonElement>(null)
  // Il riepilogo storico SAL seleziona per nome, la gestione per ID quando disponibile.
  const verificaAbbinamenti = origine === 'SAL' && props.cantiereId && accontiCaricati(props.statoAcconti)
    && props.accontiCantiere.some(a => a.cantiere_id &&
      (a.cantiere_id === props.cantiereId) !== (a.cantiere === props.cantiereScheda))
  return (
    <>
      <AccontiEconomiaPanel {...props} fascicolo={{ origine, comando }}
        mostraAcconti={aperto} setMostraAcconti={setAperto} />
      {verificaAbbinamenti && (
        <p role="alert" style={{ color: 'var(--ao-negative)' }}>
          Per alcuni acconti il nome e il codice del cantiere non corrispondono.
          Il riepilogo SAL usa il nome e può riportare un totale diverso.
          Verifica gli abbinamenti prima di stampare.
        </p>
      )}
    </>
  )
}

export default function AccontiEconomiaPanel({
  fascicolo,
  totaleAccontiCantiere,
  residuoDaIncassare,
  statoAcconti,
  authAccontiDisponibile,
  caricaAcconti,
  mostraAcconti,
  setMostraAcconti,
  descrizioneAcconto,
  setDescrizioneAcconto,
  importoAcconto,
  setImportoAcconto,
  dataAcconto,
  setDataAcconto,
  metodoAcconto,
  setMetodoAcconto,
  notaAcconto,
  setNotaAcconto,
  salvaAcconto,
  accontiCantiere,
  cantiereScheda,
  cantiereId,
  economiaDataDa,
  economiaDataA,
  excelTable,
  excelTh,
  excelTd,
  buttonSecondary,
  formatMoney,
  modificaAcconto,
  eliminaAcconto,
}: Props) {
  const caricati = accontiCaricati(statoAcconti)
  // Durante la rilettura mantieni la vista sotto al modulo di registrazione.
  const aggiornamento = fascicolo && authAccontiDisponibile && statoAcconti === 'caricamento'
  const gestisci = async () => {
    if (mostraAcconti && caricati) {
      setMostraAcconti(false)
      return
    }
    if (caricati || await caricaAcconti()) setMostraAcconti(true)
  }
  return (
    <section data-guida-contesto={fascicolo?.origine === 'Economia' ? undefined : 'sal'} aria-label="Acconti del cantiere">
      <AccontiSalPanel
        totaleAccontiCantiere={totaleAccontiCantiere}
        residuoDaIncassare={residuoDaIncassare}
        statoAcconti={statoAcconti}
        authDisponibile={authAccontiDisponibile}
        mostraAcconti={mostraAcconti}
        buttonSecondary={buttonSecondary}
        formatMoney={formatMoney}
        onGestisci={gestisci}
        comandoFascicolo={fascicolo?.comando}
      />

      {mostraAcconti && (caricati || aggiornamento) && (
        <VistaOperativa icona="Wallet" titolo="Gestione acconti"
          contesto={`${cantiereScheda} · ${fascicolo?.origine ?? 'Economia · SAL e acconti'}`}
          etichettaRitorno={fascicolo ? (fascicolo.origine === 'SAL' ? '← Torna al SAL' : '← Torna a Economia') : '← Torna a SAL e acconti'}
          ritornoFocusRef={fascicolo?.comando}
          onChiudi={() => setMostraAcconti(false)}>
        {aggiornamento ? <p role="status">Aggiornamento acconti…</p> :
        <div data-guida-scope="sa-acconti" className="acconti-gestione-focus" style={{ width: '100%', minWidth: 0, containerType: 'inline-size', containerName: 'acconti-gestione' }}>
          <p data-guida="sa-acconti-registrati"><strong>Acconti registrati:</strong> {totaleAccontiCantiere === null ? 'Non disponibile' : formatMoney(totaleAccontiCantiere)}</p>
          <div className="acconti-form-focus">
          <AccontoForm
            descrizione={descrizioneAcconto}
            setDescrizione={setDescrizioneAcconto}
            importo={importoAcconto}
            setImporto={setImportoAcconto}
            data={dataAcconto}
            setData={setDataAcconto}
            metodo={metodoAcconto}
            setMetodo={setMetodoAcconto}
            nota={notaAcconto}
            setNota={setNotaAcconto}
            onSalva={salvaAcconto}
          />
          </div>

          {fascicolo && (economiaDataDa || economiaDataA) && (
            <p>
              Elenco filtrato{economiaDataDa && <> dal <DateLabel value={economiaDataDa} /></>}
              {economiaDataA && <> al <DateLabel value={economiaDataA} /></>}.
              Il totale comprende tutti gli acconti del cantiere.
            </p>
          )}
          <AccontiTable
            acconti={accontiCantiere}
            cantiereScheda={cantiereScheda}
            cantiereId={cantiereId}
            economiaDataDa={economiaDataDa}
            economiaDataA={economiaDataA}
            excelTable={excelTable}
            excelTh={excelTh}
            excelTd={excelTd}
            buttonSecondary={buttonSecondary}
            formatMoney={formatMoney}
            onModifica={modificaAcconto}
            onElimina={eliminaAcconto}
          />
          <style>{`
            .acconti-gestione-focus input { width: 100%; min-width: 0; max-width: 100%; box-sizing: border-box; }
            .acconti-form-focus > div { grid-template-columns: repeat(auto-fit, minmax(min(180px, 100%), 1fr)) !important; min-width: 0; }
            .acconti-gestione-focus button { min-height: 44px; max-width: 100%; white-space: normal; overflow-wrap: anywhere; }
            .acconti-gestione-focus table { width: 100%; }
            .acconti-gestione-focus td, .acconti-gestione-focus th { overflow-wrap: anywhere; }
            @container acconti-gestione (max-width: 899px) {
              .acconti-gestione-focus table, .acconti-gestione-focus tbody, .acconti-gestione-focus tr, .acconti-gestione-focus td { display: block; width: 100%; min-width: 0; box-sizing: border-box; }
              .acconti-gestione-focus thead { display: none; }
              .acconti-gestione-focus tr { margin-bottom: 14px; border: 1px solid #cbd5e1; border-radius: 8px; }
              .acconti-gestione-focus td::before { display: block; font-weight: 600; color: #64748b; margin-bottom: 4px; }
              .acconti-gestione-focus td:nth-child(1)::before { content: 'Data'; }
              .acconti-gestione-focus td:nth-child(2)::before { content: 'Descrizione'; }
              .acconti-gestione-focus td:nth-child(3)::before { content: 'Importo'; }
              .acconti-gestione-focus td:nth-child(4)::before { content: 'Metodo'; }
              .acconti-gestione-focus td:nth-child(5)::before { content: 'Nota'; }
              .acconti-gestione-focus td:nth-child(6)::before { content: 'Azioni'; }
            }
          `}</style>
        </div>}
        </VistaOperativa>
      )}
    </section>
  )
}
