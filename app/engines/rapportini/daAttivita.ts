import { members, priorities, statuses, type Task } from '../../components/attivitaModel'
import { minuteTime, oraFineAttivita } from '../../components/orariAttivita'
import { aggiungiPrestazioneBozza, modificaPrestazioneBozza } from './bozzaRapportinoV1'
import { creaBozzaRapportinoV2 } from './materialiBozzaV1'

export type PropostaAttivita = Readonly<{
  titolo:string
  note:string
  inizio:string
  fine:string
  righe:readonly {chiave:string; operaio:string}[]
}>

// Solo un'istantanea modificabile. Nessun costo, timbratura o stato operativo sintetico.
export function propostaDaAttivita(task:Task, operai:readonly {id?:string;nome:string;stato?:string}[]):PropostaAttivita {
  const inizio=minuteTime(task.time), fine=oraFineAttivita(inizio,task.minutes)
  if(task.absence)throw Error('Le indisponibilità non generano rapportini.')
  if(!inizio||!fine||task.minutes<=0)throw Error('Controlla inizio, fine e durata.')
  if(fine==='24:00')throw Error('Il rapportino richiede un orario di fine entro le 23:59. Correggi l’orario prima di procedere.')
  const ids=members(task)
  if(ids.length>100)throw Error('Il rapportino accetta al massimo 100 prestazioni.')
  const persone=ids.map(id=>operai.find(o=>o.id===id&&o.stato!=='sospeso'))
  if(persone.some(o=>!o)||(!task.worker&&ids.length))throw Error('Controlla il responsabile e gli operai attivi della squadra.')
  const titolo=task.title.trim()
  const passaggi=task.steps.filter(s=>s.title.trim()).map(s=>(s.done?'✓ ':'□ ')+s.title.trim())
  const note=[
    titolo, task.notes.trim(), passaggi.length ? ['Passaggi',...passaggi].join('\n') : '',
    [statuses[task.status], 'Priorità '+priorities[task.priority]?.toLowerCase(),
     persone[0] && 'Responsabile '+persone[0].nome].filter(Boolean).join(' · ')
  ].filter(Boolean).join('\n\n')
  if(Array.from(note).length>20000)throw Error('Riduci il testo del rapportino a 20.000 caratteri compresi titolo, passaggi e note.')
  // Senza assegnazione è possibile scegliere la persona direttamente nel rapportino.
  const righe=(ids.length?ids:['']).map(operaio=>({chiave:crypto.randomUUID(),operaio}))
  return {titolo,note,inizio,fine,righe}
}

// Il chiamante ha già verificato la lettura per cantiere e giorno. Mai su rapportini esistenti.
export function nuovaBozzaDaAttivita(cantiereId:string, data:string, proposta:PropostaAttivita) {
  const base=creaBozzaRapportinoV2(cantiereId,data)
  let bozza={...base,documento:{...base.documento,note:proposta.note}}
  for(const {chiave,operaio} of proposta.righe) {
    bozza=modificaPrestazioneBozza(aggiungiPrestazioneBozza(bozza,chiave),chiave,{
      operaio_id:operaio,ora_inizio:proposta.inizio,ora_fine:proposta.fine
    })
  }
  return bozza
}
