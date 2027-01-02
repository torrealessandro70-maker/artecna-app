'use client'

import { IconaApp } from '../../design/IconaApp'
import { useMemo, useState, type CSSProperties } from 'react'
import {useAgendaSync} from './useAgendaSync'
import {asTask} from './bridge'
import {cercaAppuntamento} from './interventoAgenda'
import type {AvvioRegistro} from './useAgendaRegistro'
import {collisionNotes,workerLabel} from '../CrewFields'
import type {Task} from '../attivitaModel'
import SyncBar from './SyncBar'
import '../../schedule/schedule.css'

import AgendaTimeline from './AgendaTimeline'
import PopupNuovaAttivita from './PopupNuovaAttivita'
import {
  type AttivitaAgenda, type OpzioneCollegamento
} from './utils'

type SopralluogoAgenda = {
  id?: string
  cliente?: string
  tipo_lavoro?: string
  data_sopralluogo?: string
}

type CantiereAgenda = {
  id?: string
  nome?: string
}

type PreventivoAgenda = {
  id?: string
  cantiere?: string
  nome_file?: string
}

type Props = {
  onApriAttivita?: (id:string)=>void
  onApriIntervento?: (id:string)=>void
  onApriManutenzione?: (id:string, scadenza?:string)=>void
  avvioRegistro?: AvvioRegistro
  user: string
  operai: {id?:string;nome:string;stato?:string}[]
  attivitaDaNotifica?: string
  sopralluoghi: SopralluogoAgenda[]
  cantieri: CantiereAgenda[]
  preventivi: PreventivoAgenda[]
  cardStyle: CSSProperties
  buttonPrimary: CSSProperties
  buttonSecondary: CSSProperties
}

export default function AgendaContainer({ user,operai,onApriAttivita,
  attivitaDaNotifica, avvioRegistro, onApriIntervento, onApriManutenzione,
  sopralluoghi,
  cantieri,
  preventivi,
  cardStyle,
  buttonPrimary,
  buttonSecondary,
}: Props) {
  const sync=useAgendaSync(user)
  const caricato=sync.ready
  const tasks=useMemo(()=>sync.items.map(asTask),[sync.items])
  const attivita=useMemo(()=>{
    const byDay=new Map<string,Task[]>()
    for(const task of tasks){
      if(!byDay.has(task.day))byDay.set(task.day,[])
      byDay.get(task.day)!.push(task)
    }
    return sync.items.map((a,i)=>({
      ...a,
      responsabile:tasks[i].worker?workerLabel(tasks[i].worker,operai):undefined,
      collaboratori:tasks[i].crew?.map(id=>workerLabel(id,operai)),
      sovrapposizioni:collisionNotes(tasks[i],byDay.get(a.data)??[],operai),
      collegamento:a.collegamento?.tipo==='cantiere'?{...a.collegamento,etichetta:cantieri.find(c=>c.id&&c.id===a.collegamento?.id)?.nome||a.collegamento.etichetta}:a.collegamento
    }))
  },[sync.items,tasks,operai,cantieri])
  const idRemoti=new Set(attivita.map(a=>a.id))
  const [popupAperto, setPopupAperto] = useState(false)
  const [attivitaInModifica, setAttivitaInModifica] =
    useState<AttivitaAgenda | null>(null)

  const opzioniCollegamento = useMemo<OpzioneCollegamento[]>(() => {
    const opzioni: OpzioneCollegamento[] = []

    sopralluoghi.forEach((sopralluogo, indice) => {
      const id = String(sopralluogo.id || indice)
      const cliente = sopralluogo.cliente || 'Cliente non indicato'
      opzioni.push({
        tipo: 'sopralluogo',
        id,
        valore: `sopralluogo:${id}`,
        etichetta: [cliente, sopralluogo.tipo_lavoro, sopralluogo.data_sopralluogo]
          .filter(Boolean)
          .join(' · '),
      })
    })

    cantieri.forEach((cantiere) => {
      if(!cantiere.id)return
      const id=cantiere.id
      opzioni.push({
        tipo: 'cantiere',
        id,
        valore: `cantiere:${id}`,
        etichetta: cantiere.nome || 'Cantiere senza nome',
      })
    })

    preventivi.forEach((preventivo, indice) => {
      const id = String(preventivo.id || indice)
      opzioni.push({
        tipo: 'preventivo',
        id,
        valore: `preventivo:${id}`,
        etichetta: preventivo.nome_file || preventivo.cantiere || 'Preventivo',
      })
    })

    const clienti = Array.from(
      new Set(sopralluoghi.map((sopralluogo) => sopralluogo.cliente).filter(Boolean))
    ) as string[]
    clienti.forEach((cliente) => {
      opzioni.push({
        tipo: 'cliente',
        valore: `cliente:${cliente}`,
        etichetta: cliente,
      })
    })

    return opzioni
  }, [cantieri, preventivi, sopralluoghi])

  const cambiaStato = (id:string)=>{
    const a=sync.items.find(t=>t.id===id)
    if(!a||a.piano?.indisponibile)return
    const completed=a.stato!=='completata'
    void sync.commit({...a,stato:completed?'completata':'da_fare',
      checklist:completed?a.checklist?.map(s=>({...s,completata:true})):a.checklist})
  }
  const elimina = (id:string)=>{
    const a=sync.items.find(t=>t.id===id)
    if(a&&!a.piano?.indisponibile&&confirm('Eliminare questa attività anche da Attività e dagli altri dispositivi?'))void sync.commit(a,true)
  }

  const bozza = avvioRegistro?.bozza
  const appuntamento = caricato && bozza ? cercaAppuntamento(bozza,sync.items) : null
  const chiudiPopup = () => {
    avvioRegistro?.chiudi()
    setPopupAperto(false)
    setAttivitaInModifica(null)
  }

  return (
    <section className="ao-agenda" data-guida-scope="agenda" style={{ ...cardStyle, maxWidth: 1050, margin: '0 auto' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          marginBottom: 24,
        }}
      >
        <div>
          <h1 style={{ margin: 0 }}><IconaApp nome="CalendarDays" /> Agenda</h1>
          <p style={{ margin: '6px 0 0', color: 'var(--ao-muted)' }}>
            Attività operative collegate ai Fascicoli ARTECNA.
          </p>
          <SyncBar sync={sync} workers={operai}/>
        </div>
        <button data-guida="ag-nuova" data-visual-action="primary"
          type="button" disabled={!caricato||sync.busy||sync.blocked||sync.conflicts.length>0}
          onClick={() => {
            setAttivitaInModifica(null)
            setPopupAperto(true)
          }}
          style={{
            ...buttonPrimary,
            minHeight: 52,
            padding: '12px 18px',
            fontSize: 16,
            fontWeight: 800,
          }}
        >
          <IconaApp nome="Plus" /> Nuova attività
        </button>
      </div>

      {caricato && attivitaDaNotifica && !idRemoti.has(attivitaDaNotifica) && <p role='status'>Attività non disponibile in Agenda.</p>}
      {appuntamento?.conflitto && <div role="alert">
        Controlla le attività già collegate a {bozza?.collegamento?.tipo==='manutenzione' ? 'questa manutenzione' : 'questo intervento'} prima di procedere.
        <button type="button" onClick={chiudiPopup} style={buttonSecondary}>Chiudi</button>
      </div>}
      {!caricato ? (
        <div style={{ padding: 20, color: 'var(--ao-muted)' }}>Caricamento agenda...</div>
      ) : (
        <AgendaTimeline onApriAttivita={onApriAttivita} onApriIntervento={onApriIntervento}
          onApriManutenzione={onApriManutenzione}
          attivita={attivita}
          attivitaDaNotifica={attivitaDaNotifica && idRemoti.has(attivitaDaNotifica) ? attivitaDaNotifica : undefined}
          onModifica={(item) => {
            if(item.piano?.indisponibile){onApriAttivita?.(item.id);return}
            setAttivitaInModifica(item)
            setPopupAperto(true)
          }}
          onCambiaStato={cambiaStato}
          onElimina={elimina}
          buttonSecondary={buttonSecondary}
        />
      )}

      {(bozza ? appuntamento && !appuntamento.conflitto : popupAperto) && (
        <PopupNuovaAttivita key={bozza?.id} bozzaIntervento={bozza}
          aperto operai={operai} tasks={tasks} issue={sync.issue|| (sync.conflicts.length ? sync.message : "")} busy={sync.busy||sync.blocked||sync.conflicts.length>0}
          attivitaInModifica={bozza ? appuntamento?.esistente : attivitaInModifica}
          opzioniCollegamento={opzioniCollegamento}
          onChiudi={chiudiPopup}
          onSalva={async item=>{if(await sync.commit(item))chiudiPopup()}}
          buttonPrimary={buttonPrimary}
          buttonSecondary={buttonSecondary}
        />
      )}
    </section>
  )
}
