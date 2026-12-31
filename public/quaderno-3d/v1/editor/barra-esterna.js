// La finestra contiene solo i pulsanti. Disegno, file e cronologia restano
// nell'editor originale, che continua a decidere quali comandi può eseguire.
export function barraEsterna({titolo, sorgente, rientra, disponibile, selettore}) {
  const popup = window.open('', '_blank', 'popup=yes,width=348,height=480,resizable=yes,scrollbars=yes')
  if (!popup || popup.closed) return null
  let chiusa = false
  let osserva
  let controllo
  let documento
  function fine(avvisa = true) {
    if (chiusa) return
    chiusa = true
    osserva?.disconnect()
    clearInterval(controllo)
    window.removeEventListener('pagehide', esci)
    if (avvisa) rientra()
  }
  function esci() {
    fine(false)
    if (!popup.closed) popup.close()
  }
  try {
    documento = popup.document
    popup.opener = null
    documento.documentElement.lang = 'it'
    documento.title = titolo + ' · Quaderno 3D'
    for (const foglio of ['../app.css', './barre.css']) {
      // about:blank non dispone di una propria base per i font. Riusa i
      // fogli locali già caricati, risolvendo gli URL rispetto al foglio.
      const url = new URL(foglio, import.meta.url)
      const originale = Array.from(document.styleSheets).find(f=>f.href===url.href)
      if (!originale) continue
      const css = documento.createElement('style')
      css.textContent = Array.from(originale.cssRules,r=>r.cssText).join('\n')
        .replace(/url\("([^"]+)"\)/g, (_,src)=>'url("'+new URL(src,url).href+'")')
      documento.head.append(css)
    }
    const root = documento.createElement('main')
    root.id = 'studio'
    root.className = 'barEsterna'
    const header = documento.createElement('header')
    const nome = documento.createElement('strong')
    nome.textContent = titolo
    const torna = documento.createElement('button')
    torna.type = 'button'
    torna.dataset.barCmd = 'back'
    torna.textContent = 'Rientra nel 3D'
    torna.onclick = () => { fine(); esci() }
    header.append(nome, torna)
    const contenuto = documento.createElement('div')
    contenuto.className = 'barBody'
    const stato = documento.createElement('p')
    stato.setAttribute('role','status')
    root.append(header, contenuto, stato)
    documento.body.append(root)
    const elementi = nodo => Array.from(nodo.querySelectorAll('button:not([data-bar-grip]), select'))
    let originali = [], copie = []
    function aggiorna() {
      if (chiusa) return
      const lista = elementi(sorgente)
      if (lista.length !== originali.length || lista.some((b,i) => originali[i] !== b)) {
        const copia = sorgente.cloneNode(true)
        copia.hidden = false
        copia.querySelector('[data-bar-grip]')?.remove()
        originaleVisibile(copia)
        contenuto.replaceChildren(copia)
        originali = lista
        copie = elementi(copia)
      }
      for (let i=0; i<originali.length; i++) {
        const b = originali[i], copia = copie[i]
        if (b.tagName === 'SELECT') { copia.value = b.value; continue }
        for (const attr of Array.from(copia.attributes)) {
          if (!b.hasAttribute(attr.name)) copia.removeAttribute(attr.name)
        }
        for (const attr of b.attributes) {
          if (copia.getAttribute(attr.name) !== attr.value) copia.setAttribute(attr.name, attr.value)
        }
        if (b.textContent !== copia.textContent) copia.replaceChildren(...Array.from(b.childNodes,n=>n.cloneNode(true)))
        copia.draggable = false
      }
    }
    function originaleVisibile(copia) {
      copia.removeAttribute('data-staccata')
      copia.removeAttribute('inert')
    }
    function inoltra(e) {
      const b = e.target.closest('button,select')
      const origine = originali[copie.indexOf(b)]
      if (!origine || origine.disabled || !sorgente.contains(origine)) return
      if (!disponibile()) {
        stato.textContent = 'Torna al disegno e chiudi le finestre di dialogo per continuare.'
        aggiorna()
        return
      }
      stato.textContent = ''
      if (e.type === 'change' && b.tagName === 'SELECT') {
        origine.value = b.value
        origine.dispatchEvent(new Event('change', {bubbles:true}))
      } else if (e.type === 'click' && b.tagName === 'BUTTON') {
        // Il gesto dell’utente vale nella finestra in cui ha fatto clic.
        const input = selettore(origine.dataset.act)
        if (input) {
          const scelta = documento.importNode(input, false)
          scelta.removeAttribute('id')
          scelta.onchange = () => {
            if (!chiusa && scelta.files.length && disponibile()) {
              input.files = scelta.files
              input.dispatchEvent(new Event('change', {bubbles:true}))
            }
          }
          scelta.click()
        } else origine.click()
      } else return
      aggiorna()
    }
    contenuto.addEventListener('click', inoltra)
    contenuto.addEventListener('change', inoltra)
    aggiorna()
    osserva = new MutationObserver(aggiorna)
    osserva.observe(sorgente, {subtree:true, attributes:true, childList:true, characterData:true})
    popup.addEventListener('pagehide', () => fine(), {once:true})
    window.addEventListener('pagehide', esci, {once:true})
    controllo = setInterval(() => {
      if (popup.closed) fine()
      else if (!sorgente.isConnected) esci()
    }, 750)
    return {chiudi:esci, mostra:()=>popup.focus()}
  } catch {
    esci()
    return null
  }
}
