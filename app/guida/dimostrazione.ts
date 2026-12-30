import { aiuti, comandi, presente, tappe } from './percorsi'
import { valoriMostra } from './valoriMostra'

const home = ['ho-personalizza','ho-anno','ho-periodo','ho-box-cantieri','ho-box-sal',
  'ho-box-agenda','ho-box-notifiche','ho-aggiorna','ho-fonti']

const calcoli: Record<string,string> = {
  'ra-ore':'Ore: 5,5', 'sa-maturato':'300,00 €', 'pr-totale':'600,00 €', 'so-totale':'600,00 €',
}

const conclusioni = new Set(['ag-salva','at-salva','so-salva','ra-salva','ca-aggiungi','va-salva',
  'va-salva-appunti','sa-nuova-salva','pr-applica','va-salva-raccolta'])

export function percorsoMostra(ambito: HTMLElement) {
  if (ambito.dataset.guidaContesto==='home') {
    const elenco = comandi(ambito)
    return home.flatMap(k => elenco.filter(n=>n.dataset.guida===k).slice(0,1))
  }
  const elenco = tappe(ambito)
  // Nei piani «Guidami» segue ogni campo. La dimostrazione ripercorre i
  // passaggi principali e approfondisce solo le sezioni che l'utente ha aperto.
  const piano = ambito.dataset.guidaScope
  if (piano==='pos' || piano==='pimus') {
    const essenziali = new Set(['cantiere','documenti','suggerimenti','tecnico','genera',
      'indirizzo','committente','impresa','gruppo-fase','fase-attivita','fase-rischi',
      'gruppo-responsabile','fabbricante','libretto','gruppo-disegno','disegno',
      'controlli','mancanti','anteprima','salva'])
    return elenco.filter(n=>essenziali.has(n.dataset.guida!.slice(3)))
  }
  const riga = elenco.find(n=>n.matches('input,textarea,select') && n.closest('tr,li,fieldset'))
  // Una riga di esempio è sufficiente anche quando la tabella contiene molte voci.
  const percorso = riga ? tappe(ambito,riga) : elenco
  const fine = percorso.findIndex(n => conclusioni.has(n.dataset.guida!))
  return fine<0 ? percorso : percorso.slice(0,fine+1)
}

export function creaScene(ambito: HTMLElement) {
  return percorsoMostra(ambito).map(nodo=>{
    const chiave = nodo.dataset.guida!
    const [titolo,aiuto] = aiuti[chiave]
    const testo = chiave==='po-cantiere' || chiave==='pi-cantiere'
      ? 'Controlla sempre il cantiere selezionato. «Villa Aurora» è solo un esempio. Il cursore seguirà i comandi e i campi delle sezioni già aperte.'
      : chiave==='pr-totale' || chiave==='so-totale'
      ? 'L’esempio considera una sola voce. Per 24 m² a 25 €/m² ottieni 600,00 €. Nella tua scheda controlla la somma di tutte le voci.'
      : aiuto
    const campo = nodo.matches('input,textarea,select') ? nodo :
      nodo.querySelector<HTMLElement>('input[type=checkbox],input[type=radio]')
    const bersaglio = campo && presente(campo) ? campo : nodo
    const scelta = bersaglio.matches('select,[type=checkbox],[type=radio]') || !!calcoli[chiave]
    const valore = calcoli[chiave] ?? valoriMostra[chiave]
    return {chiave, titolo, testo, bersaglio, valore, scelta}
  })
}

// L'unica scrittura è il testo di esempio nel pannello grafico.
export function testoAnimato(valore: string, tempo: number, scelta: boolean) {
  const trascorso = tempo-700
  if (trascorso<0) return ''
  return scelta ? valore : valore.slice(0,1+Math.floor(trascorso/Math.min(58,1250/valore.length)))
}

export function posizionePannello(b: {top:number;height:number}, altezza: number, schermo: number) {
  const sotto = schermo - b.top - b.height
  return sotto < altezza+24 && b.top > sotto
}

export function salvaPosizioni() {
  const posizioni = new Map<Element, {left:number;top:number}>()
  function centra(n: HTMLElement) {
    for(let p:HTMLElement|null=n.parentElement;p;p=p.parentElement){
      if(!posizioni.has(p) && (p.scrollHeight>p.clientHeight || p.scrollWidth>p.clientWidth)) {
        posizioni.set(p,{left:p.scrollLeft,top:p.scrollTop})
      }
    }
    n.scrollIntoView({behavior:'instant',block:'center',inline:'nearest'})
  }
  function ripristina(){
    for(const [n,p] of posizioni) if (n.isConnected) n.scrollTo({...p,behavior:'instant'})
    posizioni.clear()
  }
  return {centra,ripristina}
}
