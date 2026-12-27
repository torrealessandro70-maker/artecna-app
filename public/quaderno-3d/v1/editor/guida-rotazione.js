const giro=2*Math.PI
const rosso='#b92e31',verde='#047853',blu='#1569bb',ambra='#b84b06'
const limita=(n,min,max)=>Math.max(min,Math.min(max,n))

// Il centro è quello della selezione iniziale. Il bordo del goniometro
// sta nel piano XY del disegno, quindi in prospetto diventa un'ellisse.
export function disegnaRotazione(ctx,cam,{origin,angle=0,axes,start}){
  if(!origin||!Number.isFinite(angle)||!(cam.unit>0))return
  const {x,y,z=0}=origin,o=cam.project(x,y,z),{w,h}=cam
  const r=limita(Math.min(w,h)*.15,44,90)
  const asse=axes?.angle||0
  const dx=start?start.x-x:0,dy=start?start.y-y:0
  const iniziale=Math.hypot(dx,dy)>1e-8?Math.atan2(dy,dx):asse
  const punto=(a,d=r)=>cam.project(x+Math.cos(a)*d/cam.unit,y+Math.sin(a)*d/cam.unit,z)
  const pos=(p,d)=>{
    const u=p.x-o.x,v=p.y-o.y,t=d/Math.hypot(u,v)
    return {x:o.x+u*t,y:o.y+v*t}
  }
  ctx.save()
  ctx.lineCap=ctx.lineJoin='round'
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.font='bold 11px Inter, Arial'
  function tratto(punti,colore,spessore,tratteggio=[]){
    ctx.beginPath();ctx.setLineDash(tratteggio)
    for(let i=0;i<punti.length;i++){
      const p=punti[i]
      if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y)
    }
    ctx.strokeStyle='#ffffffcf';ctx.lineWidth=spessore+2;ctx.stroke()
    ctx.strokeStyle=colore;ctx.lineWidth=spessore;ctx.stroke()
    ctx.setLineDash([])
  }
  function cerchio(p,d,colore){
    ctx.beginPath();ctx.arc(p.x,p.y,d,0,giro);ctx.fillStyle=colore;ctx.fill()
    ctx.lineWidth=1.5;ctx.strokeStyle='white';ctx.stroke()
  }
  function arco(a,delta){
    const n=Math.max(2,Math.ceil(Math.abs(delta)*16))
    return Array.from({length:n+1},(_,i)=>punto(a+delta*i/n))
  }
  tratto(arco(asse,giro),'#496581ac',1)
  // Tacche a 15° come i passi con Maiusc. Gli assi restano fermi.
  for(let i=1;i<24;i++)if(i%6){
    const a=asse+i*Math.PI/12
    tratto([punto(a,r-(i%3?4:7)),punto(a)],'#496581b8',1)
  }
  const lettere=[]
  function direzione(p,nome,colore){
    // Due assi proiettati possono coincidere. Distanziare le lettere
    // senza spostare i riferimenti fuori dalla loro retta.
    const fine=r+18
    const t=[fine,fine+24,fine-24,-fine,-fine+24,-fine-24,28,-28].find(d=>{
      const a=pos(p,d)
      return a.x>=11&&a.x<=w-11&&a.y>=11&&a.y<=h-11&&
        lettere.every(v=>Math.hypot(v.x-a.x,v.y-a.y)>21)
    })
    tratto([o,pos(p,-fine)],colore,1.1,[4,5])
    tratto([o,pos(p,Math.max(fine,t||0))],colore,1.6)
    if(t)lettere.push({...pos(p,t),nome,colore})
  }
  direzione(punto(asse),'X',rosso)
  direzione(punto(asse+Math.PI/2),'Y',verde)
  const alto=cam.project(x,y,z+1/cam.unit)
  const perpendicolare=cam.plan||Math.abs(alto.y-o.y)<1e-6
  if(!perpendicolare)direzione(alto,'Z',blu)

  const fine=iniziale+angle
  const lungo=limita(Math.hypot(dx,dy)*cam.unit,r,Math.hypot(w,h))
  if(start||angle)tratto([o,punto(iniziale,lungo)],'#223b56',1.5,[6,5])
  if(angle){
    const delta=angle%giro||Math.sign(angle)*giro
    tratto(arco(iniziale,delta),ambra,2.6)
    tratto([o,punto(fine,lungo)],ambra,1.9)
    cerchio(punto(fine),4,ambra)
  }
  cerchio(o,6,blu);cerchio(o,2,'white')
  if(perpendicolare){
    // In pianta Z esce dal foglio, rappresentato da un punto nel cerchio.
    const p=[-1,1,-3,3].map(i=>punto(asse+i*Math.PI/4,22)).find(v=>
      v.x>=11&&v.x<=w-11&&v.y>=11&&v.y<=h-11)
    if(p)lettere.push({...p,nome:'Z',colore:blu})
  }
  for(const p of lettere){
    cerchio(p,9.5,p.colore)
    ctx.fillStyle='white';ctx.fillText(p.nome,p.x,p.y+.5)
  }
  const testo=(Math.round(angle*18000/Math.PI)/100).toLocaleString('it-IT')+'°'
  ctx.font='600 12px Inter, Arial'
  const b=ctx.measureText(testo).width/2+8
  // Allontana i gradi dalle lettere anche quando Y e Z sono sovrapposti.
  const distanze=lettere.map(p=>p.y-o.y)
  const sotto=o.y+Math.max(r+18,...distanze)+27
  const sopra=o.y+Math.min(-r-18,...distanze)-27
  const cx=limita(o.x,b+4,w-b-4)
  const cy=limita(sotto<=h-16?sotto:sopra,16,h-16)
  ctx.beginPath();ctx.roundRect(cx-b,cy-11,2*b,22,6)
  ctx.fillStyle=angle?ambra:'#223b56';ctx.fill()
  ctx.fillStyle='white';ctx.fillText(testo,cx,cy+.5)
  ctx.restore()
}
