import type {AttivitaAgenda as Item} from './utils'
import type {Task} from '../attivitaModel'

export const duplicateNotice='Indisponibilità già registrata'
export const uniqueIndex='agenda_attivita_indisponibilita_unica_a41'

// The caller provides one user's complete schedule, before filters. The id
// distinguishes editing a record from creating a second record in the same slot.
export function duplicateTask(t:Task,all:readonly Task[]){
 if(!t.absence||!t.worker||!t.day||!t.time||!(t.minutes>0))return
 return all.find(a=>a.id!==t.id&&a.absence&&a.worker===t.worker&&a.day===t.day
  &&a.time===t.time&&a.minutes===t.minutes)
}

export function duplicateItem(t:Item,all:readonly Item[]){
 const worker=t.piano?.operaio
 if(!t.piano?.indisponibile||!worker)return
 return all.find(a=>a.id!==t.id&&a.piano?.indisponibile&&a.piano.operaio===worker&&a.data===t.data
  &&a.ora===t.ora&&(a.oraFine||a.ora)===(t.oraFine||t.ora))
}
