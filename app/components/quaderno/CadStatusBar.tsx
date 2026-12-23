import type { RefObject } from 'react'

type CadStatusBarProps = {
  zoom: number
  snapAttivo: boolean
  gridAttivo: boolean
  orthoAttivo: boolean
  polarAttivo: boolean
  layerAttivo: string
  scala: string
  coordinate?: RefObject<HTMLSpanElement | null>
  comando?: string
}

export default function CadStatusBar(p:CadStatusBarProps) {
  const livelli:Record<string,string> = {drawing:'Disegni',background:'Sfondo',images:'Immagini',pins:'Pin'}
  return <div data-print-ui="true" className="qp-readout">
    <strong>{p.comando}</strong>
    <span ref={p.coordinate}>X —   Y — px</span>
    <span>Zoom {Math.round(p.zoom*100)}%</span>
    {['Snap','Griglia','Orto','Polare'].map((nome,i)=>
      <span key={nome} data-on={[p.snapAttivo,p.gridAttivo,p.orthoAttivo,p.polarAttivo][i]}>{nome}</span>)}
    <span>Livello · {livelli[p.layerAttivo] ?? p.layerAttivo}</span>
    <span>Scala · {p.scala}</span>
  </div>
}
