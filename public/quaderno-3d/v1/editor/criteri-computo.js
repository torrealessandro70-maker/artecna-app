import {dist} from './geometry.js'

const eps=1e-7
export const regoleBase={mode:'net',limit:2,reveals:'deducted'}
export function pieno(regole){
  if(regole.mode==='limit')return o=>o.w*o.h<=regole.limit+1e-9
  return regole.mode==='gross'
}
const numero=n=>n.toLocaleString('it-IT',{maximumFractionDigits:4})
export const criterioFinitura=r=>r.mode==='gross'?'Finitura pareti, vuoto per pieno':
  r.mode==='limit'?'Finitura pareti, vuoto per pieno fino a '+numero(r.limit)+' m² per vano':'Finitura netta delle pareti'

// Il bordo appartiene al vano una sola volta, indipendentemente dal numero
// di fianchi rivestiti. Due vani contigui non hanno una spalletta comune.
function latoVerticale(wall,o,segno,length,walls){
  const bordo=o.at+segno*o.w/2
  const comune=v=>Math.max(0,Math.min(o.sill+o.h,v.sill+v.h)-Math.max(o.sill,v.sill))
  if(bordo>eps&&bordo<length-eps){
    const vicino=wall.openings.find(v=>v!==o&&Math.abs(v.at-segno*v.w/2-bordo)<eps)
    return vicino?Math.max(0,o.h-comune(vicino)):o.h
  }
  // Una spalletta sul limite del tratto è possibile se il muro continua
  // su un secondo tratto, ad esempio dopo «Dividi muro» sullo stipite.
  const estremo=segno<0?wall.a:wall.b
  const ux=segno*(wall.b.x-wall.a.x)/length,uy=segno*(wall.b.y-wall.a.y)/length
  for(const next of walls){
    if(next===wall||Math.abs((next.z||0)-(wall.z||0))>eps||Math.abs(wall.t-next.t)>eps)continue
    const inizio=dist(next.a,estremo)<eps
    if(!inizio&&dist(next.b,estremo)>eps)continue
    const dest=inizio?next.b:next.a
    const x=dest.x-estremo.x,y=dest.y-estremo.y
    if(x*ux+y*uy<=0||Math.abs(x*uy-y*ux)>eps)continue
    const l=dist(next.a,next.b)
    const vicino=next.openings.find(v=>Math.abs((inizio?v.at:l-v.at)-v.w/2)<eps)
    return Math.max(0,Math.min(next.h,o.h+o.sill)-o.sill-(vicino?comune(vicino):0))
  }
  return 0
}

export function imbotti(wall,walls,regole){
  const lunghezza=dist(wall.a,wall.b),gross=pieno(regole)
  let jambs=0,heads=0,sills=0
  if(regole.reveals!=='none')for(const o of wall.openings){
    if(regole.reveals==='deducted'&&(typeof gross==='function'?gross(o):gross))continue
    jambs+=latoVerticale(wall,o,-1,lunghezza,walls)+latoVerticale(wall,o,1,lunghezza,walls)
    if(o.sill+o.h<wall.h-eps)heads+=o.w
    if(o.sill>eps)sills+=o.w
  }
  return {jambs:jambs*wall.t,heads:heads*wall.t,sills:sills*wall.t}
}

export const pannelloRegole=`
  <div class="q3rules">
    <label>Finiture dei muri<select id="q3WallMode">
      <option value="net">Netto dei vani</option>
      <option value="gross">Vuoto per pieno</option>
      <option value="limit">Vuoto per pieno fino a…</option>
    </select></label>
    <label hidden>Limite per vano (m²)<input id="q3WallLimit" inputmode="decimal" maxlength="10" autocomplete="off"></label>
    <label>Spallette, architravi e davanzali<select id="q3Reveals">
      <option value="deducted">Solo per i vani detratti</option>
      <option value="all">Per tutti i vani</option>
      <option value="none">Escludi dal computo</option>
    </select></label>
    <p class="q3ruleHelp"></p>
  </div>
  <div class="q3deductions" role="status"></div>
  <details class="q3wallDetails"><summary>Dettaglio delle facce</summary>
    <p>Destra e sinistra seguono il verso da A a B. Le aree escludono le parti coperte da altri muri.</p>
    <div></div>
  </details>`

function spiegazione(r){
  const modo=r.mode==='gross'?'Le finiture comprendono tutti i vani.':
    r.mode==='limit'?'Detrai solo i vani oltre '+numero(r.limit)+' m² ciascuno.':
    'Le finiture escludono porte, finestre e fori.'
  return modo+' '+(r.reveals==='none'?'Gli imbotti sono esclusi.':
    r.reveals==='all'?'Gli imbotti di tutti i vani sono conteggiati a parte.':
    r.mode==='gross'?'Gli imbotti sono compresi nel pieno.':'Gli imbotti dei soli vani detratti sono conteggiati a parte.')
}

export function criteriDialogo(el,scene,refresh){
  let salvato={...regoleBase,...scene.meta?.measureRules}
  const regole={...salvato}
  const mode=el('#q3WallMode'),limit=el('#q3WallLimit'),reveals=el('#q3Reveals')
  mode.value=regole.mode;limit.value=String(regole.limit).replace('.',',');reveals.value=regole.reveals
  function aggiorna(){
    regole.mode=mode.value;regole.reveals=reveals.value
    if(regole.mode==='limit'){
      const value=limit.value.trim().replace(',','.')
      const ok=/^\d{1,5}(?:\.\d{0,4})?$/.test(value)&&Number(value)>0&&Number(value)<=10000
      limit.setAttribute('aria-invalid',String(!ok))
      if(ok)regole.limit=Number(value)
    }else limit.removeAttribute('aria-invalid')
    refresh()
  }
  mode.onchange=reveals.onchange=limit.oninput=aggiorna
  function aggiornaVista(data){
    const s=data.stats
    el('.q3rules').hidden=!s.walls||data.phaseView==='demo'||data.phases?.new.stats.walls===0
    limit.parentNode.hidden=regole.mode!=='limit'
    el('.q3ruleHelp').textContent=spiegazione(regole)+' Il volume della muratura rimane netto.'
    const msg=[]
    if(s.duplicates)msg.push('Doppioni esclusi · '+s.duplicates)
    if(s.reductions)msg.push('Elementi con sovrapposizioni detratte · '+s.reductions)
    if(s.covered>1e-5)msg.push('Fianchi coperti esclusi · '+numero(s.covered)+' m²')
    const info=el('.q3deductions')
    info.textContent=msg.join('   •   ');info.hidden=!msg.length
    const details=el('.q3wallDetails'),list=el('.q3wallDetails div')
    const walls=data.wallDetails||data.phases?.new.wallDetails||[]
    details.hidden=!walls.length
    const draw=()=>{
      if(!details.open)return
      const rows=[]
      for(const wall of walls){
        const section=document.createElement('section')
        const title=document.createElement('b')
        title.textContent=wall.label
        section.append(title)
        for(const [key,label] of [['side+','Destra'],['side-','Sinistra']]){
          const {gross,net,effective}=wall[key],line=document.createElement('p')
          line.textContent=label+' · '+numero(gross)+' m² lordi · '+numero(net)+' m² netti'
          const strong=document.createElement('strong')
          strong.textContent=numero(effective)+' m² in computo'
          line.append(strong);section.append(line)
        }
        rows.push(section)
      }
      list.replaceChildren(...rows)
    }
    details.ontoggle=draw;draw()
    el('.q3criteria p').textContent=
      (data.phaseView==='demo'?'':spiegazione(regole)+' ')+
      'Le finiture seguono le facce reali, il battiscopa segue il filo a pavimento. Le fasce detraggono la sola porzione di vano che le attraversa. Spallette, intradossi degli architravi e davanzali sono superfici in m² per l’intero spessore del muro, una volta per vano. Le altre testate e la sommità sono escluse. '+
      'Le superfici in asse servono da riferimento. La muratura è al netto dei vani. In demolizione si sceglie m³ oppure m² su un lato, senza finiture o battiscopa. Porte e finestre seguono la fase del muro. '+
      'Le parti sovrapposte sono conteggiate una volta per piano, fase e tipo di elemento, dando precedenza al primo disegnato. Per le mesh importate, i tracciati e gli oggetti a pezzo si escludono le copie identiche. Verifica gli incroci parziali fra questi elementi.'
  }
  return {regole,aggiornaVista,invalid:()=>limit.getAttribute('aria-invalid')==='true',
    changed:()=>Object.keys(regole).some(k=>regole[k]!==salvato[k]),
    applied:()=>{salvato={...regole}},
    value:()=>Object.keys(regole).some(k=>regole[k]!==regoleBase[k])?{...regole}:undefined}
}
