import {frame,handle,coloriInfissi,sezioniFinestra} from './finestre.js'

// Disegno libero e posa nel muro usano le stesse sezioni normalizzate.
// Solo il vano viene salvato per una posa nel muro.
export const porte=new Map()
function add(code,name,w,h,mat,style='plain',leaves=1,glazing='',repeat=null){
  const key='ed-'+code
  porte.set(key,{key,name,w,h,d:code.startsWith('porta-') ? .16 : .18,mat,style,leaves,glazing,repeat})
}
add('porta-liscia','Porta interna liscia',.91,2.15,'rovere')
add('porta-pannelli','Porta a due bugne',.91,2.15,'noce','panels')
add('porta-vetro','Porta con vetro satinato',.91,2.15,'intonaco','plain',1,'frosted')
add('porta-inglese','Porta inglesina a riquadri',.91,2.15,'intonaco','grid',1,'clear')
add('porta-doppia','Porta doppia a battente',1.82,2.15,'noce','panels',2)
add('porta-balcone','Portafinestra a due ante',1.82,2.15,'intonaco','plain',2,'clear')
add('porta-blindata','Porta blindata con spioncino',.96,2.15,'metallo','security')
add('porta-tagliafuoco','Porta con maniglione antipanico',.91,2.15,'rosso','bar')
add('porta-filo','Porta filomuro opaca',.9,2.4,'intonaco','flush')
add('porta-cannettata','Porta in rovere a doghe verticali',.9,2.3,'rovere','slats')
add('portone-ingresso','Portone ingresso con maniglione verticale',1.2,2.45,'noce','entry')
add('portone-doppio','Portone a due ante in legno',2.2,2.7,'noce','slats',2)
add('casa-scrigno','Porta scorrevole a scomparsa',.95,2.15,'rovere','slide')
add('casa-binario','Porta scorrevole su binario',1.2,2.35,'grafite','rail',1,'frosted')
add('scorrevole','Porta vetrata scorrevole',2.7,2.3,'metallo','slide',2,'clear')
add('sezionale','Portone sezionale per garage',2.7,2.35,'intonaco','lift',1,'clear',['Pannelli',5,3,10])
add('garage-lato','Portone garage scorrevole laterale',3.3,2.4,'grafite','garage')
add('garage-due','Portone garage scorrevole a due ante',4.4,2.5,'metallo','garage',2)
add('garage-serranda','Serranda avvolgibile per garage',2.8,2.4,'metallo','roller')
export const infissoColori={...coloriInfissi,rosso:'#b43630'}
export const scorre=o=>['slide','rail','garage'].includes(porte.get(o.doorType)?.style)||o.windowType?.includes('scorrevole')
export const solleva=o=>['lift','roller'].includes(porte.get(o.doorType)?.style)
export const fissa=o=>o.windowType==='ed-finestra-fissa'
export function tipoPorta(o,key){
  const m=porte.get(key)
  for(const k of ['doorType','depth','panels','glazing','frameColor','frameFinish'])delete o[k]
  if(!m)return
  o.doorType=key;o.depth=m.d
  if(m.glazing)o.glazing=m.glazing
  if(m.repeat)o.panels=m.repeat[1]
}
export function portaNelMuro(key,{w,h,d,n}){
  const o={w,h,sill:0}
  if(!porte.has(key))throw Error('Scegli una porta rettangolare.')
  tipoPorta(o,key)
  o.depth=d
  if(o.panels)o.panels=n??o.panels
  return o
}
export function partiPorta(key,{box,n},vano){
  const m=porte.get(key),{style,leaves,mat}=m
  const glass=vano?vano.glazing:m.glazing
  const rail=style==='rail',garage=style==='garage'
  const jamb=style==='flush' ? .017 : style==='lift'||garage ? .035 : .065/leaves
  const head=rail?.06:.035
  frame(box,jamb,head,false,garage||style==='lift'?'grafite':mat)
  if(style==='lift'||style==='roller'){
    const count=style==='roller'?22:(vano?.panels??n??5)
    const step=(1-head)/count,sp=1-2*jamb
    for(let i=0;i<count;i++){
      const z=step*i
      if(glass&&i===count-2){
        box(jamb,.04,z,sp,.68,.26*step,mat)
        box(jamb,.04,z+.74*step,sp,.68,.24*step,mat)
        for(let k=0;k<3;k++){
          box(jamb+sp*k/3,.04,z+.26*step,.06*sp,.68,.48*step,mat)
          box(jamb+sp*(k/3+.06),.4,z+.26*step,.25*sp,.12,.48*step,'vetro')
          box(jamb+sp*(k/3+.31),.04,z+.26*step,(1/3-.31)*sp,.68,.48*step,mat)
        }
      }else box(jamb,.04,z,sp,.68,.98*step,mat)
    }
    box(.435,.72,.125,.13,.28,.021,'grafite')
    return
  }
  if(rail)box(0,.8,.947,1,.2,.031,'grafite')
  const span=(1-2*jamb)/leaves
  for(let i=0;i<leaves;i++){
    const x=jamb+i*span
    const sliding=style==='slide'&&leaves===2
    const y=sliding?.08+.37*i:.2,p=sliding?.35:.51
    const top=1-head
    if(glass){
      const edge=garage?.075:.112
      for(const k of [0,1])box(x+k*span*(1-edge),y,0,span*edge,p,top,mat)
      const ox=x+span*edge,b=span*(1-2*edge)
      box(ox,y,0,b,p,.115,mat)
      box(ox,y,top-.074,b,p,.074,mat)
      box(ox,y+p*.38,.115,b,p*.12,top-.189,'vetro')
      if(style==='grid'){
        box(x+.48*span,y+p*.53,.115,.04*span,p*.47,top-.189,mat)
        for(const z of [.365,.63])box(ox,y+p*.53,z,b,p*.47,.022,mat)
      }
    }else{
      box(x,y,0,span,p,top,mat)
      if(style==='panels'||style==='security'||style==='entry'){
        const count=style==='entry'?6:style==='security'?4:2
        for(let k=0;k<count;k++)box(x+.115*span,y+p,.06+k*.86/count,.77*span,.07,.78/count,style==='security'?'grafite':mat)
        if(style==='security')box(.484,.78,.68,.032,.11,.015,'grafite')
      }
      if(style==='slats'||garage){
        const count=garage?12:9
        for(let k=0;k<count;k++)box(x+(.03+k*.94/count)*span,y+p,.023,.8*span/count,.055,.91,mat)
      }
    }
    if(style==='bar')box(.16,.71,.44,.68,.29,.044,'grafite')
    else if(garage||style==='entry'||style==='slide'||rail)
      box(x+span*(i?.067:.901),.78,.31,.027*span,.22,style==='entry'?.39:.18,'grafite')
    else handle(box,x+span*(i?.067:.93),.48,i?1:-1)
  }
}
export function sezioniInfisso(o,H,block,pane){
  return sezioniFinestra(o,H,block,pane,o.doorType?partiPorta:undefined)
}
export const coloreTelaio=(o,mat)=>o.frameColor&&(mat!=='grafite'||(porte.get(o.doorType)?.mat==='grafite')||o.windowType)&&mat!=='vetro'?o.frameColor:infissoColori[mat]
