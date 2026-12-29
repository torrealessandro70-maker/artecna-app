// I limiti arrivano in byte interi. Nell'interfaccia usiamo MB decimali e la virgola italiana.
const milione=1_000_000
const formato = new Intl.NumberFormat('it-IT',{maximumFractionDigits:2})
const unita=['B','kB','MB','GB','TB','PB']

export function quantita(byte:number) {
  let n=byte,i=0
  while(n>=1000 && i<unita.length-1){ n/=1000; i++ }
  return formato.format(n)+' '+unita[i]
}

export function campoMB(byte:number|null) {
  if(byte===null)return ''
  const decimali=String(byte%milione).padStart(6,'0').replace(/0+$/,'')
  return String(Math.floor(byte/milione))+(decimali?','+decimali:'')
}

export function leggiMB(campo:string):number|null {
  const testo=campo.trim()
  if(!testo)return null
  const parti=/^(\d+)(?:[,.](\d{1,6}))?$/.exec(testo)
  if(!parti)throw new Error('Usa un numero positivo in MB, con al massimo sei decimali e senza separatori delle migliaia.')
  const valore=Number(parti[1])*milione+Number((parti[2]??'').padEnd(6,'0'))
  if(valore>1e15 || valore<1)throw new Error('Inserisci un valore positivo fino a un miliardo di MB oppure lascia il campo vuoto.')
  return valore
}

export function livello(uso:number|null,limite:number|null) {
  if(uso===null || !limite)return 0
  if(uso>=limite)return 3
  if(uso/limite>=0.95)return 2
  if(uso/limite>=0.80)return 1
  return 0
}
