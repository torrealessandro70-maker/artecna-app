import {glyph} from './panel.js'
import {toast} from '../ui.js'
import {aggancia, posiziona, areaGruppo} from './magneti-barre.js'
import {barraEsterna} from './barra-esterna.js'

const chiave = 'artecna.quaderno3d.finestre.v1'
const lati = {left:'sinistro', right:'destro', top:'superiore', bottom:'inferiore'}
const presa = '<svg width="12" height="22" viewBox="0 0 12 22" fill="currentColor" aria-hidden="true">'+
  [5,11,17].map(y=>'<circle cx="3" cy="'+y+'" r="1.45"/><circle cx="9" cy="'+y+'" r="1.45"/>').join('')+'</svg>'
const fuori = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5H4v15h15v-7M14 3h7v7m0-7L10 14"/></svg>'

export function leggiDisposizione(testo, ids) {
  const posizioni = new Map()
  try {
    const dati = JSON.parse(testo)
    if (!Array.isArray(dati)) return posizioni
    for (const voce of dati) {
      if (!voce) continue
      const {id,x,y,vincolo}=voce
      if (!ids.has(id) || !Number.isFinite(x) || !Number.isFinite(y)) continue
      const valido = vincolo && (vincolo.id==='' || ids.has(vincolo.id)) &&
        Object.hasOwn(lati,vincolo.lato) && Number.isFinite(vincolo.delta)
      posizioni.set(id,{x,y,vincolo:valido ? vincolo : null})
    }
    for (const [id,p] of posizioni) {
      const visti = new Set([id])
      let altro = p.vincolo?.id
      while (altro) {
        if (visti.has(altro) || !posizioni.has(altro)) { p.vincolo=null; break }
        visti.add(altro)
        altro=posizioni.get(altro).vincolo?.id
      }
    }
  } catch { return new Map() }
  return posizioni
}

function pulsante(comando, nome, icona) {
  const b=document.createElement('button')
  b.type='button'
  b.dataset.barCmd=comando
  b.title=nome
  b.setAttribute('aria-label',nome)
  b.innerHTML=icona
  return b
}

export function preparaBarre(studio,selettore) {
  const q = s=>studio.querySelector(s)
  const barre=new Map()
  const elenco=()=>Array.from(barre.values())
  const mobili=()=>elenco().filter(b=>b.finestra && !b.esterna)
  const attiva=()=>q('.cadMenus .active')?.dataset.menu
  const area=()=>{
    const y=Math.max(0,document.querySelector('#top').getBoundingClientRect().bottom)+6
    return {x:6,y,w:innerWidth-12,h:Math.max(92,innerHeight-y-6)}
  }
  const dimensioni=b=>({id:b.id,x:b.x,y:b.y,w:b.finestra.offsetWidth,h:b.finestra.offsetHeight,vincolo:b.vincolo})
  let livello=5, trascinamento=null, ridisegno=0
  const osserva=new ResizeObserver(ricalcola)
  const menu=pulsante('list','Barre degli strumenti',glyph('PanelsTopLeft',18)+'<span>Barre</span>')
  menu.id='cadBarre'
  menu.className='soft'
  menu.setAttribute('aria-haspopup','dialog')
  document.querySelector('#help').before(menu)
  const pannello=document.createElement('dialog')
  pannello.id='cadGestioneBarre'
  pannello.setAttribute('aria-labelledby','cadTitoloBarre')
  document.body.append(pannello)
  menu.onclick=gestione

  function registra(id,titolo,sorgente) {
    const origine=document.createComment(id)
    sorgente.before(origine)
    const b={id,titolo,sorgente,origine,vincolo:null}
    barre.set(id,b)
    const grip=pulsante('float','Sposta barra '+titolo+' · trascina o fai clic',presa)
    grip.dataset.barGrip=id
    if (id==='strumenti') {
      // La barra personalizzabile ricrea i pulsanti quando cambia l'ordine.
      const supporto=document.createElement('div')
      supporto.className='barBinario'
      sorgente.before(supporto)
      supporto.append(grip,origine,sorgente)
    } else sorgente.prepend(grip)
    maniglia(b, grip, true)
  }
  registra('strumenti','Strumenti',q('#cadTools'))
  registra('file','File e stampa',q('.cadActions'))
  for (const gruppo of studio.querySelectorAll('[data-ribbon]')) registra(gruppo.dataset.ribbon,gruppo.dataset.ribbon,gruppo)
  registra('preferiti','Fasi e libreria',q('.cadRibbon .pinned'))
  const [vista,navigazione,agganci,zoom]=studio.querySelectorAll('#cadDesk .cadCluster')
  registra('vista','Viste',vista)
  registra('navigazione','Navigazione',navigazione)
  registra('agganci','Griglia e agganci',agganci)
  registra('zoom','Unità e zoom',zoom)

  function salva() {
    const dati=elenco().filter(b=>b.finestra).map(({id,x,y,vincolo})=>({id,x,y,vincolo}))
    try {
      if (dati.length) localStorage.setItem(chiave,JSON.stringify(dati))
      else localStorage.removeItem(chiave)
    } catch { toast('Disposizione valida per questa sessione. Il browser blocca le preferenze.') }
  }

  function colloca(b,p) {
    b.x=p.x; b.y=p.y
    b.finestra.style.left=b.x+'px'
    b.finestra.style.top=b.y+'px'
    const v=b.vincolo
    const nome=v?.id ? barre.get(v.id)?.titolo : null
    b.finestra.dataset.aggancio=v ? nome||v.lato : ''
    b.manico.title='Trascina per spostare'+(v?' · Agganciata '+(nome?'a '+nome:'al bordo '+lati[v.lato]):'')
  }

  // Posizionare i genitori prima dei figli conserva anche catene di barre.
  function disponi() {
    const spazio=area(), viste=new Set(), posizioni=[]
    const rettangoli=mobili().map(dimensioni)
    function disegna(b) {
      if (!b?.finestra || b.esterna || viste.has(b)) return
      viste.add(b)
      if (b.vincolo?.id) disegna(barre.get(b.vincolo.id))
      const r=rettangoli.find(f=>f.id===b.id)
      const limite=b.vincolo?.id ? spazio : areaGruppo(r,rettangoli,spazio)
      colloca(b,posiziona(r,b.vincolo,posizioni,limite))
      posizioni.push({...r,x:b.x,y:b.y})
    }
    rettangoli.forEach(r=>disegna(barre.get(r.id)))
  }
  function ricalcola() {
    if (ridisegno) return
    ridisegno=requestAnimationFrame(()=>{
      ridisegno=0
      if (!studio.hidden && !trascinamento) disponi()
    })
  }
  function primoPiano(b) {
    if (b.esterna) b.esterna.mostra()
    else if (b.finestra) b.finestra.style.zIndex=String(++livello)
  }
  function liberaFigli(b) {
    for (const f of elenco()) if (f.vincolo?.id===b.id) f.vincolo=null
  }

  function stacca(b, posizione) {
    if (b.finestra) return
    const win=document.createElement('section')
    win.dataset.barWindow=b.id
    win.setAttribute('aria-label','Barra '+b.titolo)
    win.setAttribute('role','region')
    const testa=document.createElement('header')
    b.manico=pulsante('move','Sposta '+b.titolo,presa+'<span>'+b.titolo+'</span>')
    maniglia(b,b.manico,false)
    const esci=pulsante('out','Apri '+b.titolo+' in una finestra separata',fuori)
    const posto=pulsante('home','Rimetti '+b.titolo+' al suo posto',glyph('RotateCcw',16))
    esci.onclick=e=>{e.stopPropagation(); esterna(b)}
    posto.onclick=e=>{e.stopPropagation(); ripristina(b); salva()}
    testa.append(b.manico,esci,posto)
    const contenuto=document.createElement('div')
    contenuto.className='barBody'
    b.sorgente.hidden=false
    b.sorgente.dataset.staccata=b.id
    contenuto.append(b.sorgente)
    win.append(testa,contenuto)
    b.finestra=win
    studio.append(win)
    win.addEventListener('pointerdown',()=>primoPiano(b),true)
    primoPiano(b)
    aggiornaPosti()
    const limite=area()
    const r=dimensioni(b)
    const scarto=((mobili().length-1)%6)*30
    b.vincolo=posizione?.vincolo||null
    colloca(b,posizione||{x:Math.round((innerWidth-r.w)/2)+scarto,y:limite.y+72+scarto})
    osserva.observe(win)
    if (!posizione) disponi()
  }
  function ripristina(b) {
    if (!b.finestra) return
    liberaFigli(b)
    b.esterna?.chiudi()
    b.esterna=null
    osserva.unobserve(b.finestra)
    b.origine.after(b.sorgente)
    delete b.sorgente.dataset.staccata
    if (b.sorgente.dataset.ribbon) b.sorgente.hidden=attiva()!==b.id
    b.finestra.remove()
    b.finestra=null
    b.manico=null
    b.vincolo=null
    aggiornaPosti()
    ricalcola()
  }
  function esterna(b) {
    if (b.esterna) return primoPiano(b)
    const popup=barraEsterna({
      titolo:b.titolo, sorgente:b.sorgente, selettore,
      disponibile:()=>{
        const frame=window.frameElement
        return !studio.inert && !studio.hidden && !document.querySelector('dialog:modal') &&
          (!frame || (frame.getClientRects().length && !frame.closest('dialog:not([open])') &&
            !Array.from(frame.ownerDocument.querySelectorAll('dialog:modal')).some(d=>!d.contains(frame))))
      },
      rientra:()=>{
        b.esterna=null
        b.finestra.hidden=false
        primoPiano(b)
        aggiornaPosti()
        disponi()
        if (pannello.open) gestione()
      }
    })
    if (!popup) {
      toast('Il browser ha bloccato la finestra. Consenti i popup per ARTECNA e riprova.')
      return
    }
    stacca(b)
    liberaFigli(b)
    b.vincolo=null
    b.esterna=popup
    b.finestra.hidden=true
    aggiornaPosti()
    salva()
  }

  function muovi(b,x,y,senzaAggancio) {
    // Una barra non può agganciarsi a un'altra che si sta già muovendo con lei.
    function segue(altro) {
      while (altro) {
        if (altro.id===b.id) return true
        altro=barre.get(altro.vincolo?.id)
      }
      return false
    }
    const r={...dimensioni(b),x,y}
    const rettangoli=mobili().map(dimensioni)
    const altri=rettangoli.filter(altro=>!segue(altro))
    const limite=areaGruppo(r,rettangoli,area())
    const p=senzaAggancio ? posiziona(r,null,altri,limite) : aggancia(r,altri,limite)
    b.vincolo=p.vincolo || null
    colloca(b,p)
    disponi()
  }

  function maniglia(b, manico, iniziale) {
    manico.addEventListener('keydown',e=>{
      if (iniziale || !['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)) return
      e.stopPropagation()
      e.preventDefault()
      const passo=e.shiftKey?1:12
      muovi(b,b.x+passo*((e.key==='ArrowRight')-(e.key==='ArrowLeft')),
        b.y+passo*((e.key==='ArrowDown')-(e.key==='ArrowUp')),e.altKey||e.shiftKey)
      salva()
    })
    manico.onclick=e=>{
      e.stopPropagation()
      if (iniziale && !b.finestra) { stacca(b); salva(); b.manico.focus({preventScroll:true}) }
    }
    if (!iniziale) manico.ondblclick=()=>{ripristina(b);salva()}
    manico.onpointerdown=e=>{
      if (e.button!==0 || !e.isPrimary || trascinamento) return
      const {clientX:x,clientY:y,pointerId}=e
      const prima=iniziale?null:{x:b.x,y:b.y,vincolo:b.vincolo}
      const ctrl=new AbortController()
      const opzioni={capture:true,signal:ctrl.signal}
      let mosso=false
      function fine(annulla) {
        ctrl.abort()
        trascinamento=null
        if (!mosso) return
        if (studio.hasPointerCapture(pointerId)) studio.releasePointerCapture(pointerId)
        b.finestra.classList.remove('inMovimento')
        if (annulla) {
          if (prima) { Object.assign(b,prima); disponi() }
          else ripristina(b)
        } else salva()
      }
      trascinamento=()=>fine(true)
      window.addEventListener('pointermove',ev=>{
        if (ev.pointerId!==pointerId) return
        if (!mosso) {
          if (Math.hypot(ev.clientX-x,ev.clientY-y)<5) return
          mosso=true
          studio.setPointerCapture(pointerId)
          if (iniziale) stacca(b)
          b.finestra.classList.add('inMovimento')
        }
        muovi(b,ev.clientX-(prima?x-prima.x:20),ev.clientY-(prima?y-prima.y:17),ev.altKey)
      },opzioni)
      window.addEventListener('pointerup',ev=>{if(ev.pointerId===pointerId)fine(false)},opzioni)
      window.addEventListener('pointercancel',ev=>{if(ev.pointerId===pointerId)fine(true)},opzioni)
      window.addEventListener('blur',()=>fine(true),{signal:ctrl.signal})
      window.addEventListener('keydown',ev=>{
        if (ev.key==='Escape') { ev.stopImmediatePropagation(); ev.preventDefault(); fine(true) }
      },opzioni)
    }
  }

  const avviso=document.createElement('div')
  avviso.className='barraAssente'
  q('.ribbonScroll').append(avviso)
  function aggiornaPosti() {
    const b=barre.get(attiva())
    studio.classList.toggle('senzaBinario',!!barre.get('strumenti').finestra)
    studio.classList.toggle('senzaNastro',!!b?.finestra && !!barre.get('preferiti').finestra)
    avviso.hidden=!b?.finestra
    if (!avviso.hidden) {
      const mostra=pulsante('show','Mostra '+b.titolo,glyph('PanelsTopLeft',16)+b.titolo+(b.esterna?' · Esterna':' · Mobile'))
      const qui=pulsante('home','Riporta '+b.titolo+' qui',glyph('RotateCcw',16)+'Rimetti qui')
      mostra.onclick=e=>{e.stopPropagation(); primoPiano(b)}
      qui.onclick=e=>{e.stopPropagation(); ripristina(b); salva()}
      avviso.replaceChildren(mostra,qui)
    }
  }

  function gestione() {
    pannello.innerHTML='<header><h2 id="cadTitoloBarre">Barre degli strumenti</h2></header>'+
      '<p>Trascina la maniglia a puntini verso un bordo o un’altra barra. Tieni premuto Alt per muoverla senza aggancio.</p>'+
      '<p>Con «Finestra esterna» apri la barra separatamente. Trascina il titolo della finestra sull’altro schermo.</p>'+
      '<div class="barElenco"></div><footer></footer>'
    const chiudi=pulsante('close','Chiudi',glyph('X'))
    chiudi.onclick=()=>pannello.close()
    pannello.querySelector('header').append(chiudi)
    for (const b of elenco()) {
      const riga=document.createElement('div')
      riga.dataset.barId=b.id
      const nome=document.createElement('strong')
      nome.textContent=b.titolo
      const posizione=document.createElement('small')
      posizione.textContent=b.esterna?'Esterna':b.finestra?'Mobile':'In sede'
      nome.append(posizione)
      const mobile=pulsante('float','Sposta '+b.titolo+' nel disegno',glyph('Move',16)+(b.esterna?'Rientra':b.finestra?'Mostra':'Sposta'))
      mobile.onclick=()=>{
        pannello.close()
        if (b.esterna) {
          b.esterna.chiudi()
          b.esterna=null
          b.finestra.hidden=false
          aggiornaPosti()
          disponi()
        }
        stacca(b)
        primoPiano(b)
        b.manico.focus({preventScroll:true})
        salva()
      }
      const est=pulsante('out','Finestra esterna · '+b.titolo,fuori+'<span>Finestra esterna</span>')
      est.onclick=()=>{pannello.close(); esterna(b)}
      const casa=pulsante('home','Rimetti '+b.titolo+' al suo posto',glyph('RotateCcw',16))
      casa.disabled=!b.finestra
      casa.onclick=()=>{ripristina(b);salva();gestione()}
      riga.append(nome,mobile,est,casa)
      pannello.querySelector('.barElenco').append(riga)
    }
    const reset=pulsante('reset','Ripristina tutte le barre',glyph('RotateCcw',17)+'Ripristina tutte le barre')
    reset.onclick=()=>{elenco().forEach(ripristina);salva();pannello.close()}
    pannello.querySelector('footer').append(reset)
    if (!pannello.open) pannello.showModal()
  }

  let salvate=new Map()
  try { salvate=leggiDisposizione(localStorage.getItem(chiave),barre) } catch { /* Preferenze non disponibili. */ }
  for (const [id,p] of salvate) stacca(barre.get(id),p)
  aggiornaPosti()
  disponi()
  window.addEventListener('resize',ricalcola)
  window.addEventListener('scroll',ricalcola,{passive:true})
  const cambiamenti=new MutationObserver(aggiornaPosti)
  cambiamenti.observe(q('.cadMenus'),{attributes:true,subtree:true,attributeFilter:['class']})
  return {
    mostra(id) {
      const b=barre.get(id)
      if (b?.finestra) primoPiano(b)
    }
  }
}
