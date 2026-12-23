import type {CadPoint as P} from '../../engines/cad/entities'

export default function IndicatoreAngolo({p,gradi,nome,k,width}:{p:P;gradi:number;nome:string;k:number;width:number}){
  if(!Number.isFinite(gradi))return null
  const valore=gradi.toLocaleString('it-IT',{maximumFractionDigits:2})
  const testo=nome+' '+valore+'°'
  const w=testo.length*8+18
  const x=p.x+(w+18)*k>width?-w-14:14
  return <g data-angolo={nome} pointerEvents="none" transform={`translate(${p.x} ${p.y}) scale(${k})`}>
    <g transform={`translate(${x} ${p.y<45*k?15:-42})`}>
      <rect width={w} height={28} rx={7} fill="#103453" stroke="white"/>
      <text x={w/2} y={19} textAnchor="middle" fill="#fff" fontFamily="system-ui" fontWeight={650} fontSize={13}>{testo}</text>
    </g>
  </g>
}
