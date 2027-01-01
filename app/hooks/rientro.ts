type OpzioniRientro = {
  iniziale?: boolean
  intervallo?: number
  focus?: boolean
  online?: boolean
}

// Su smartphone un singolo rientro può generare visibilità, focus e ritorno
// della rete in successione. Riunisci solo questi eventi ravvicinati, senza
// considerare valida una copia del server per un intervallo arbitrario.
export function osservaRientro(
  leggi: (evento?: Event) => Promise<void>,
  { iniziale = false, intervallo, focus = true, online = true }: OpzioniRientro = {},
) {
  let chiuso = false
  let timer: number | undefined
  let inCorso: Promise<void> | undefined
  let ripeti = false

  function annulla() {
    window.clearTimeout(timer)
    timer = undefined
    ripeti = false
  }

  function pianifica(ms: number, evento?: Event) {
    annulla()
    if (chiuso || document.hidden) return
    timer = window.setTimeout(() => {
      void forza(evento).catch(() => console.error('Lettura automatica non riuscita'))
    }, ms)
  }

  function prossimoIntervallo() {
    if (intervallo && !inCorso && timer === undefined) pianifica(intervallo)
  }

  function forza(evento?: Event): Promise<void> {
    annulla()
    if (chiuso || document.hidden) return Promise.resolve()
    if (inCorso) {
      // Un segnale arrivato durante la lettura potrebbe riferirsi a una
      // scrittura successiva. Accodalo senza inviare due volte la coda offline.
      ripeti = true
      return inCorso
    }
    inCorso = leggi(evento).finally(() => {
      inCorso = undefined
      if (ripeti) return forza()
      prossimoIntervallo()
    })
    return inCorso
  }

  const programma = (evento?: Event) => pianifica(180, evento)
  if (focus) window.addEventListener('focus', programma)
  if (online) window.addEventListener('online', programma)
  document.addEventListener('visibilitychange', programma)
  if (iniziale) programma()
  else prossimoIntervallo()

  return {
    programma,
    forza,
    annullaAttesa() {
      annulla()
      prossimoIntervallo()
    },
    chiudi() {
      chiuso = true
      annulla()
      window.removeEventListener('focus', programma)
      window.removeEventListener('online', programma)
      document.removeEventListener('visibilitychange', programma)
    },
  }
}
