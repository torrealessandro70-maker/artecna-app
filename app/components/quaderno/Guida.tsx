'use client'
import {createPortal} from 'react-dom'
import type {CadEntity,CadPoint} from '../../engines/cad/entities'

export const strumenti:Record<string,[string,string]>={
  n:['Pianta','Scegli un modello. Per tramezzi e tubi indica due punti. Per i vani tocca il muro, scegli Da A o Da B e indica i cm fino allo stipite. Sposta vano permette di trascinare una porta o finestra lungo il muro. Per elementi liberi usa Sposta blocco. Applica conferma. Sposta blocco agisce su arredi, servizi e impianti. Le reti sono schematiche.'],
  v:['Selezione','Clic su un oggetto o trascina una finestra. Ctrl+A seleziona il disegno.'],
  s:['Sposta','Trascina un elemento. Per spostare un perimetro usa W.'],
  h:['Mano','Trascina il foglio per cambiare inquadratura.'],
  l:['linea','Trascina, rilascia e digita la lunghezza. Invio conferma.'],
  r:['rettangolo','Trascina tra due vertici opposti.'],
  c:['cerchio','Parti dal centro e trascina fino al raggio desiderato.'],
  p:['penna','Trascina per disegnare a mano libera.'],
  e:['evidenziatore','Trascina sul tratto da evidenziare.'],
  f:['freccia','Indica la partenza e la punta della freccia.'],
  b:['perpendicolare','Seleziona la linea di riferimento, poi origine e destinazione.'],
  t:['testo','Tocca il foglio e scrivi. Ctrl+Invio conferma.'],
  g:['gomma','Passa il puntatore sui tratti da cancellare.'],
  i:['pin','Tocca il punto del foglio da contrassegnare.'],
  w:['Stanza','Tocca dentro una stanza o su una linea. Per una scala seleziona una linea e premi Gradini.'],
  o:['Offset','Tocca il bordo per una parallela o l’interno per il perimetro.'],
  x:['Taglia','Tocca il tratto tra due incroci e verifica la parte rossa.'],
  j:['Estendi','Tocca il capo della linea da prolungare fino al primo bordo.'],
  y:['Specchia','Seleziona linea o stanza e indica due punti dell’asse.'],
  q:['Metro','Trascina per misurare e digita una distanza per correggerla.'],
  a:['Area','Indica i vertici in ordine e chiudi il contorno.'],
  d:['Dividi area','Seleziona l’area e traccia la divisione.'],
  k:['Calibra scala','Tocca due punti a distanza nota e inserisci la misura reale.'],
  m:['Sposta tavola','Trascina la tavola selezionata.']
}
export function Guida({comando,aperta,cambia,stato}:{comando:string;aperta:boolean;cambia:()=>void;stato:string}){
  const voce=Object.entries(strumenti).find(([,v])=>v[0]===comando)
  return createPortal(<aside className="qp-aiuto" data-print-ui="true" aria-label="Guida del Quaderno">
    <button type="button" aria-expanded={aperta} onClick={cambia}>? Guida · {voce?.[0].toUpperCase()} {comando==='Stanza'?'Linea / stanza':comando}</button>
    {stato&&<div role="status">{stato}</div>}
    {aperta&&<div className="qp-aiuto-corpo">
      <strong>{voce?.[1][1]}</strong>
      <details open={comando==='Stanza'}><summary>Scale e serie</summary>
      Tocca una linea → Gradini → Scala L / U. Con 3 punti indica il centro della partenza, il centro del bordo di ingresso al pianerottolo e il centro dell’arrivo. Il verde mostra gli eventuali punti corretti. ↕ sposta il pannello. In manuale inserisci dislivello e somma delle corse. Svolta cambia lato, Inverti cambia il verso iniziale. Scambia inverte la distribuzione delle alzate.
      <br/>Per la scala diritta scegli Da punto a punto, indica A e B e tocca Dislivello.
      <br/>Per le copie usa Serie lineare. Direttrice fissa la direzione con due punti.</details>
      <details open><summary>Tastiera</summary>
      Ctrl+A seleziona · Ctrl+C copia · Ctrl+X taglia · Ctrl+V incolla · Ctrl+Z annulla · Ctrl+Y ripristina · Canc elimina · Esc esci.
      <br/>F3 Snap · F8 Orto · F9 Griglia · F10 Polare · ? Guida</details>
      <div>{Object.entries(strumenti).map(([k,[nome]])=><span key={k}><kbd>{k.toUpperCase()}</kbd> {nome==='Stanza'?'Linea / stanza':nome}</span>)}</div>
    </div>}
  </aside>,document.body)
}

export function duplicaCad(e:CadEntity,delta:number,gruppi:Map<string,string>):CadEntity{
  const sposta=(p:CadPoint)=>({x:p.x+delta,y:p.y+delta})
  const ora=new Date().toISOString()
  const t=structuredClone(e)
  t.id=crypto.randomUUID();t.createdAt=t.updatedAt=ora
  if(t.metadata?.supporto){
    const m=t.metadata.supporto as {id:string;start:CadPoint;end:CadPoint}
    const id='supporto'+m.id
    if(!gruppi.has(id))gruppi.set(id,crypto.randomUUID())
    t.metadata.supporto={...m,id:gruppi.get(id),start:sposta(m.start),end:sposta(m.end)}
  }
  for(const key of ['blocco','coppia']){
    const ref=t.metadata?.[key]
    if(t.metadata&&typeof ref==='string'){
      const id=key+ref
      if(!gruppi.has(id))gruppi.set(id,crypto.randomUUID())
      t.metadata[key]=gruppi.get(id)
    }
  }
  if(typeof t.metadata?.stanzaId==='string'){
    const id=t.metadata.stanzaId
    if(!gruppi.has(id))gruppi.set(id,crypto.randomUUID())
    t.metadata.stanzaId=gruppi.get(id)
  }
  if('start' in t){t.start=sposta(t.start);t.end=sposta(t.end)}
  else if('points' in t)t.points=t.points.map(sposta)
  else if('center' in t)t.center=sposta(t.center)
  else if('position' in t)t.position=sposta(t.position)
  else if('transform' in t)t.transform={...t.transform,...sposta(t.transform)}
  return t
}
