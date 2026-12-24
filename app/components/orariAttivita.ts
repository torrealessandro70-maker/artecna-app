// Il selettore nativo può restituire anche i secondi. Non arrotondare gli orari.
export function minuteTime(value:string) {
  return /^(?:[01]\d|2[0-3]):[0-5]\d(?::00(?:\.0{1,3})?)?$/.test(value) ? value.slice(0,5) : ''
}

function minuti(value:string) {
  const t=minuteTime(value)
  return t ? Number(t.slice(0,2))*60+Number(t.slice(3)) : NaN
}

// Un turno può finire a mezzanotte, ma non proseguire il giorno successivo.
export function durataDaFine(inizio:string, fine:string) {
  const start=minuti(inizio), end=minuti(fine)
  const durata=(end===0 && start>0 ? 1440 : end)-start
  return durata>0 ? durata : 0
}

export function oraFineAttivita(inizio:string, durata:number) {
  const end=minuti(inizio)+durata
  if(!Number.isInteger(end)||durata<0||end>1440)return ''
  return String(Math.floor(end/60)).padStart(2,'0')+':'+String(end%60).padStart(2,'0')
}
