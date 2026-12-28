type Campo = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement

// Scegliendo l'operaio, il rapportino ricrea la prestazione dentro il gruppo
// di destinazione. Il numero della prestazione resta lo stesso anche se cambia
// l'ordine visivo. Non occorre conservare il nominativo o l'identificativo.
export function ritrova(ambito: HTMLElement, nodo?: HTMLElement) {
  if (!nodo || nodo.isConnected) return nodo
  const {guida,guidaRiga} = nodo.dataset
  if (guidaRiga===undefined) return
  return Array.from(ambito.querySelectorAll<HTMLElement>('[data-guida-riga]'))
    .find(n => n.dataset.guida===guida && n.dataset.guidaRiga===guidaRiga)
}

// Il valore rimane nel modulo. La guida conserva soltanto il riferimento al
// comando che ha originato la proposta e non invoca la validazione del form.
export function compilato(campo: Campo, chiave: string) {
  if (campo.matches(':disabled,[readonly],[aria-invalid="true"]')) return false
  const v = campo.validity
  // I numeri del preventivo accettano decimali anche senza step esplicito.
  const decimale = (chiave === 'pr-quantita' || chiave === 'pr-prezzo') &&
    v.stepMismatch && !campo.hasAttribute('step') && !v.badInput && !v.rangeOverflow &&
    !v.rangeUnderflow && !v.customError
  if (!v.valid && !decimale) return false
  if (campo.type === 'checkbox' || campo.type === 'radio') return (campo as HTMLInputElement).checked
  const testo = campo.value.trim()
  if (!testo) return false
  if (chiave === 'sa-percentuale' || chiave === 'sa-nuova-percentuale') {
    return /^(?:\d+\.?\d*|\.\d+)$/.test(testo) && Number(testo) <= 100
  }
  return true
}

export function seguente(nodi: HTMLElement[], indice: number) {
  for (let i=indice+1; i<nodi.length; i++) {
    const n = nodi[i]
    if (n.matches('input,textarea,select') && n.matches(':disabled,[readonly],[aria-disabled="true"]')) continue
    // Se il salvataggio non è disponibile non proporre l'azione alternativa
    // che lo segue, per esempio Annulla o Crea rapportino.
    if (n.matches(':disabled,[aria-disabled="true"]')) break
    return i
  }
  return indice
}

export function ascoltaCompilazione(indica: (nodo: HTMLElement, avanti: boolean) => void) {
  let timer = 0
  let composizione = false
  function annulla() {
    window.clearTimeout(timer)
  }
  function inizia() {
    composizione = true
    annulla()
  }
  function reset() {
    composizione = false
    annulla()
  }
  function aggiorna(e: Event) {
    const campo = e.target
    if (!(campo instanceof HTMLInputElement || campo instanceof HTMLTextAreaElement ||
          campo instanceof HTMLSelectElement)) return
    const scelta = campo.matches('select,[type="checkbox"],[type="radio"]')
    if (e.type==='change' && !scelta) return
    annulla()
    if (campo.matches('[type="file"],[type="password"],[type="hidden"],[readonly],:disabled')) return
    const nodo = campo.closest<HTMLElement>('[data-guida]')
    if (!nodo || !nodo.matches('input,select,textarea,label')) return
    // Rileva la scelta prima che il modulo smonti il selettore dell'operaio.
    if (scelta && e.type!=='focusin' && nodo.dataset.guidaRiga!==undefined) {
      indica(nodo,compilato(campo,nodo.dataset.guida!))
      return
    }
    indica(nodo,false)
    if (e.type==='focusin' || composizione || (e as InputEvent).isComposing) return
    // Attendi il render della scelta e l'eventuale comparsa di campi collegati.
    timer = window.setTimeout(()=>{
      if (!campo.isConnected || !nodo.contains(campo) || !nodo.dataset.guida) return
      if (compilato(campo,nodo.dataset.guida)) indica(nodo,true)
    }, scelta ? 0 : 650)
  }
  function fineComposizione(e: Event) {
    reset()
    aggiorna(e)
  }
  const eventi: Record<string,(e: Event) => void> = {
    focusin:aggiorna, input:aggiorna, change:aggiorna,
    compositionstart:inizia, compositionend:fineComposizione,
    pointerdown:annulla, focusout:reset,
  }
  for (const [k,fn] of Object.entries(eventi)) window.addEventListener(k,fn,true)
  window.addEventListener('blur',reset)
  return () => {
    reset()
    for (const [k,fn] of Object.entries(eventi)) window.removeEventListener(k,fn,true)
    window.removeEventListener('blur',reset)
  }
}
