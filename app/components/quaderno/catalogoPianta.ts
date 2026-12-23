import type {CadPoint as P} from '../../engines/cad/entities'
export type Seg={start:P;end:P}
export const catalogo={
  Tramezzi:[['Tramezzo',300,10],['Muratura',400,30]],
  Porte:[['Battente',80,10],['Doppia',140,12],['Scorrevole',90,12]],
  Finestre:[['Finestra',120,30],['Portafinestra',160,30]],
  Arredi:[['Divano',210,90],['Letto doppio',170,210],['Letto singolo',90,200],['Tavolo',160,85],['Sedia',45,45],['Armadio',240,60],['Cucina',300,60],['Scrivania',140,70]],
  Servizi:[['WC',38,55],['Bidet',38,55],['Lavabo',65,48],['Doccia',90,90],['Vasca',170,75],['Lavatrice',60,60]],
  Impianti:[['Presa',26,26],['Interruttore',26,26],['Punto luce',30,30],['Quadro',40,25],['Acqua fredda',25,25],['Acqua calda',25,25],['Scarico',28,28],['Radiatore',90,15],['Linea elettrica',200,0],['Tubo freddo',200,0],['Tubo caldo',200,0],['Tubo scarico',200,0]]
} as const
export type Gruppo=keyof typeof catalogo
export const gruppi=Object.keys(catalogo) as Gruppo[]
export const colore=(nome:string,g:Gruppo)=>/cald/i.test(nome)?'#c63236':/fredd/i.test(nome)?'#087ac1':/scarico/i.test(nome)?'#795239':g==='Impianti'?'#9b4a0b':g==='Servizi'?'#007976':g==='Arredi'?'#405579':g==='Finestre'?'#0076a6':g==='Porte'?'#984817':'#173654'
export const dist=(a:P,b:P)=>Math.hypot(a.x-b.x,a.y-b.y)
export const centro=(a:P,b:P)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2})
export function proietta(q:P,l:Seg){
  const a=l.start,b=l.end,d=dist(a,b)||1
  const x=(b.x-a.x)/d,y=(b.y-a.y)/d,t=Math.max(0,Math.min(d,x*(q.x-a.x)+y*(q.y-a.y)))
  const punto={x:a.x+x*t,y:a.y+y*t}
  return {x,y,t,d,punto,scarto:dist(q,punto)}
}
// Geometria in pianta, espressa in frazioni dell'ingombro del modello.
export function simbolo(nome:string,c:P,w:number,h:number,ang:number,mano=1,faccia=1){
  const s:Seg[]=[],co=Math.cos(ang),si=Math.sin(ang)
  function pt(x:number,y:number){
    const a=(x-.5)*w*mano,b=(y-.5)*h*faccia
    return {x:c.x+co*a-si*b,y:c.y+si*a+co*b}
  }
  function l(x:number,y:number,u:number,v:number){s.push({start:pt(x,y),end:pt(u,v)})}
  function box(x=0,y=0,u=1,v=1){l(x,y,u,y);l(u,y,u,v);l(u,v,x,v);l(x,v,x,y)}
  function arco(x=.5,y=.5,rx=.4,ry=rx,a=0,b=2*Math.PI,n=20){
    const p=(i:number)=>{const t=a+(b-a)*i/n;return pt(x+rx*Math.cos(t),y+ry*Math.sin(t))}
    for(let i=0;i<n;i++)s.push({start:p(i),end:p(i+1)})
  }
  function anta(x:number,verso:number,r:number){
    const z=r*w/h
    l(x,1,x,1+z);arco(x,1,verso*r,z,0,Math.PI/2,12)
  }
  switch(nome){
    case 'Tramezzo':case 'Muratura':box();break
    case 'Battente':case 'Doppia':case 'Portafinestra':
      l(0,0,0,1);l(1,0,1,1)
      if(nome==='Battente')anta(0,1,1)
      else {anta(0,1,.5);anta(1,-1,.5)}
      break
    case 'Scorrevole':l(0,0,0,1);l(1,0,1,1);box(0,.35,1,.65);l(.25,.5,.75,.5);l(.65,.12,.75,.5);l(.65,.88,.75,.5);break
    case 'Finestra':box();l(0,.36,1,.36);l(0,.64,1,.64);l(.5,0,.5,1);break
    case 'Divano':box();box(.1,.22,.9,.95);l(.1,0,.1,1);l(.9,0,.9,1);l(.5,.22,.5,.95);break
    case 'Letto doppio':case 'Letto singolo':
      box();box(.04,.04,.96,.96);l(.04,.31,.96,.31);l(.04,.36,.96,.36)
      if(nome==='Letto doppio'){box(.09,.08,.46,.25);box(.54,.08,.91,.25)}else box(.14,.08,.86,.25)
      break
    case 'Tavolo':box();box(.04,.07,.96,.93);break
    case 'Sedia':box();l(0,.18,1,.18);break
    case 'Armadio':box();for(let i=0;i<4;i++){l(i/4,0,(i+1)/4,1);l(i/4,1,(i+1)/4,0)}break
    case 'Scrivania':box();box(.7,.12,.94,.88);l(.7,.5,.94,.5);break
    case 'Cucina':box();box(.08,.14,.31,.86);l(.19,.14,.19,.86);box(.67,.05,.91,.95)
      for(const x of [.74,.84])for(const y of [.29,.71])arco(x,y,.032,.16,0,Math.PI*2,10);break
    case 'WC':case 'Bidet':
      box(0,0,1,.22);l(0,.22,0,.62);l(1,.22,1,.62);arco(.5,.62,.5,.38,0,Math.PI,12)
      arco(.5,.58,.34,.27);if(nome==='Bidet')arco(.5,.12,.07,.05);else l(.36,.1,.64,.1);break
    case 'Lavabo':case 'Vasca':box();arco(.5,.55,.44,.36);l(.5,0,.5,.3);arco(.5,.41,.035,.04);break
    case 'Doccia':box();l(0,0,1,1);l(0,1,1,0);arco(.5,.5,.1);break
    case 'Lavatrice':box();l(0,.2,1,.2);arco(.5,.59,.31);arco(.8,.1,.05);break
    case 'Presa':arco();l(.4,.13,.4,.6);l(.6,.13,.6,.6);break
    case 'Interruttore':arco(.33,.67,.23);l(.48,.52,.9,.1);l(.72,.1,.9,.28);break
    case 'Punto luce':arco();l(.2,.2,.8,.8);l(.2,.8,.8,.2);break
    case 'Quadro':box();l(0,0,1,1);break
    case 'Acqua fredda':case 'Acqua calda':arco();l(.22,.5,.78,.5);if(nome==='Acqua calda')l(.5,.22,.5,.78);break
    case 'Scarico':arco();arco(.5,.5,.2);break
    case 'Radiatore':box();for(let i=1;i<10;i++)l(i/10,0,i/10,1);break
    default:l(0,.5,1,.5)
  }
  return s
}
