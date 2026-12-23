import type {CadPoint as P} from '../../engines/cad/entities'

// Coordinate locali in metri. L'asse y segue la prima rampa, x è la sua normale.
export function assiScala(a:P,b:P,w:number,scala:number){
  const len=Math.hypot(b.x-a.x,b.y-a.y)
  if(!(len>1e-6&&scala>0))return
  const ux=(b.y-a.y)/len,uy=(a.x-b.x)/len
  const pos=(x:number,y:number)=>({x:a.x+(ux*x-uy*y)/scala,y:a.y+(uy*x+ux*y)/scala})
  return {len:len*scala,pos,ux,uy,origine:pos(-w/2,0)}
}
export function misuraScala(a:P,b:P,c:P,w:number,scala:number,u:boolean){
  const assi=assiScala(a,b,w,scala)
  if(!assi)return
  const {ux,uy,len}=assi
  const x=((c.x-a.x)*ux+(c.y-a.y)*uy)*scala
  const y=((c.y-a.y)*ux-(c.x-a.x)*uy)*scala
  const lato=x<0?-1:1
  const l2=u?len-y:Math.abs(x)-w/2
  const gap=u?Math.max(0,Math.abs(x)-w):0
  return {...assi,lato,l2,gap,x,y}
}
export function ripartisci(m:NonNullable<ReturnType<typeof misuraScala>>,h:number,w:number,u:boolean,comune:boolean){
  if(!(h>0&&Number.isFinite(h)&&m.l2>0&&w>0))return
  const {len,l2,x,y,lato,gap,pos}=m
  let best
  let costo=Infinity
  // Minimi quadrati sulle distanze dei due punti B e C. A resta fisso.
  for(let n=4;n<=102;n++){
    const a=100*h/n
    const minimo=Math.max(comune?30:25,62-2*a)/100,massimo=(64-2*a)/100
    if(massimo<minimo-1e-10)continue
    for(let i=1;i<n-2;i++){
      const j=n-2-i
      const k=u?i-j:i,t=u?y:y-w/2
      const p=Math.min(massimo,Math.max(minimo,(i*len+k*t+(u?0:j*l2))/(i*i+k*k+(u?0:j*j))))
      const bx=i*p,cx=lato*(u?w+gap:w/2+j*p),cy=u?(i-j)*p:bx+w/2
      const db=Math.abs(bx-len),dc=Math.hypot(cx-x,cy-y)
      const score=db*db+dc*dc+1e-12*(2*a+100*p-63)**2
      if(score>=costo)continue
      costo=score
      best={n,n1:i+1,a,p:p*100,r:2*a+100*p,db,dc,b:pos(0,bx),c:pos(cx,cy)}
    }
  }
  return best
}
