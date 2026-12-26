// Proiezione in Canvas 2D delle superfici della stanza, senza WebGL o risorse esterne.
// Origine all'angolo nord-ovest. X est, Y altezza, Z sud. Tutte le misure sono in metri.
export function disegnaFallback(canvas,room,angle=.63,tilt=.5,zoom=1,inside=false) {
  const ctx=canvas.getContext('2d')
  if(!ctx) return false
  const W=canvas.width, V=canvas.height, {L,P,H}=room
  if(!W || !V || ![L,P,H].every(n=>Number.isFinite(n)&&n>0)) return false
  const S=room.S>0?room.S:0, tau=Math.PI*2
  const clamp=(a,b,c)=>Math.min(c,Math.max(a,b)), s=Math.sin(angle), c=Math.cos(angle)
  const pitch=inside?clamp(-1.3,tilt,1.3):clamp(.015,tilt,1.569)
  const st=Math.sin(pitch),ct=Math.cos(pitch), max=Math.max(L,P,H)
  const angoli=[[0,0],[L,0],[L,P],[0,P]]
  const adatta=Math.min(W/((L+2*S)*Math.abs(c)+(P+2*S)*Math.abs(s)),
    V/((H+.17)*ct+((P+2*S)*Math.abs(c)+(L+2*S)*Math.abs(s))*st))
  const scala=inside?Math.min(V*.82,W*.78)*zoom:adatta*.855*zoom
  const ox=L*(inside?.71:.50),oz=P*(inside?.867:.5),oy=inside?Math.min(H*.58,1.48):(H-.17)/2
  const vista=([x,y,z])=>{
    x-=ox;y-=oy;z-=oz
    const v=s*x+c*z
    return [c*x-s*z,ct*y-st*v,-ct*v-st*y]
  }
  const proietta=([x,y,d])=>{
    const f=inside?scala/d:scala
    return [W/2+x*f,V*(inside?.50:.49)-y*f]
  }
  // Taglia al piano vicino anche le superfici che oltrepassano la posizione dell'occhio.
  const poligono=pts=>{
    let q=pts.map(vista)
    if(inside){
      const ps=[],near=.032
      let a=q.at(-1)
      for(const b of q) {
        if((a[2]<near)!==(b[2]<near)) {
          const t=(near-a[2])/(b[2]-a[2])
          ps.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),near])
        }
        if(b[2]>=near)ps.push(b)
        a=b
      }
      q=ps
    }
    return q.map(proietta)
  }
  const grad=(x,y,u,v,cols)=>{
    const g=ctx.createLinearGradient(x,y,u,v)
    cols.forEach((col,i)=>g.addColorStop(i/(cols.length-1),col))
    return g
  }
  const tono=(hex,k)=>{
    const raw=hex.replace('#','')
    const n=parseInt(raw.length===3?raw.split('').map(x=>x+x).join(''):raw,16)
    return 'rgb('+[16,8,0].map(b=>clamp(0,Math.round(((n>>b)&255)*k),255)).join(',')+')'
  }
  const riempi=(q,col,bordo,curva=0)=>{
    if(q.length<3)return
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity
    for(const [x,y] of q){x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1)}
    if(x1<0||x0>W||y1<0||y0>V)return
    ctx.beginPath()
    if(curva) {
      const mezza=(p,q)=>[p[0]+curva*(q[0]-p[0]),p[1]+curva*(q[1]-p[1])]
      q.forEach((p,i)=>{
        const a=mezza(p,q[(i+q.length-1)%q.length]),b=mezza(p,q[(i+1)%q.length])
        if(!i)ctx.moveTo(...a);else ctx.lineTo(...a)
        ctx.quadraticCurveTo(...p,...b)
      })
    } else q.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
    ctx.closePath()
    ctx.fillStyle=Array.isArray(col)?grad(x0,y0,x0,y1,col):col
    ctx.fill()
    if(bordo){ctx.strokeStyle=bordo;ctx.stroke()}
  }
  const poly=(ps,...args)=>riempi(poligono(ps),...args)
  const piano=(x,z,u,v,y,col,bordo,curva)=>poly([[x,y,z],[u,y,z],[u,y,v],[x,y,v]],col,bordo,curva)
  const vistaDa=(x,z)=>inside?[ox-x,oz-z]:[s,c]
  const profondita=([x,y,z])=>vista([x,y,z])[2]
  const ordina=items=>items.sort((a,b)=>profondita(b[0])-profondita(a[0])).forEach(item=>item[1]())
  function box(x,y,z,w,h,d,col,curva=0,bordo='rgba(48,33,17,.10)'){
    const u=x+w,v=z+d,t=y+h,[dx,dz]=vistaDa(x+w/2,z+d/2)
    const a=dx>0?u:x,b=dz>0?v:z
    if(!inside||Math.abs(dx)>w/2)
      poly([[a,y,z],[a,y,v],[a,t,v],[a,t,z]],[tono(col,.85),tono(col,.7)],bordo,curva)
    if(!inside||Math.abs(dz)>d/2)
      poly([[x,y,b],[u,y,b],[u,t,b],[x,t,b]],[tono(col,1.01),tono(col,.87)],bordo,curva)
    if(!inside||oy>t)piano(x,z,u,v,t,[tono(col,1.14),tono(col,1.04)],bordo,curva)
  }
  const circolo=(x,y,z,rx,rz,n=48)=>Array.from({length:n},(_,i)=>[x+Math.cos(i*tau/n)*rx,y,z+Math.sin(i*tau/n)*rz])
  function vaso(x,y,z,r0,r1,h,col) {
    const a=circolo(x,y,z,r0,r0),b=circolo(x,y+h,z,r1,r1)
    const [dx,dz]=vistaDa(x,z)
    const punti=[]
    for(let i=0;i<a.length;i++){
      const t=(i+.5)*tau/a.length,j=(i+1)%a.length
      if(Math.cos(t)*dx+Math.sin(t)*dz<0)continue
      const color=tono(col,.89+.18*Math.cos(t-2.45))
      punti.push([a[i],()=>poly([a[i],a[j],b[j],b[i]],color,color)])
    }
    ordina(punti)
    if(!inside||oy>y+h)poly(b,[tono(col,1.05),tono(col,1.18)],'rgba(53,38,22,.20)')
  }
  function ombra(x,z,w,d,a=.10,dy=.002){
    for(let i=6;i>0;i--){
      const t=.52+i*.085
      poly(circolo(x,dy,z,w*t,d*t,32),'rgba(42,27,10,'+a/4.5+')')
    }
  }
  let seed=4882
  function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  ctx.save()
  ctx.setTransform(1,0,0,1,0,0)
  ctx.clearRect(0,0,W,V)
  ctx.lineWidth=Math.max(.65,Math.min(W,V)/1100)
  ctx.lineJoin='round'
  ctx.fillStyle=grad(0,0,0,V,inside?['#e1e9e9','#fffcf3']:['#f5f6f5','#e7eaeb','#e0e4e6'])
  ctx.fillRect(0,0,W,V)
  if(!inside) {
    const ombre=poligono(angoli.map(([x,z])=>[x,-.18,z]))
    ctx.save()
    ctx.shadowColor='rgba(37,44,52,.28)';ctx.shadowBlur=Math.min(W,V)*.045;ctx.shadowOffsetY=Math.min(W,V)*.027
    riempi(ombre,'#7c7770')
    ctx.restore()
    box(-S,-.17,-S,L+2*S,.17,P+2*S,'#b1aa9d')
  } else piano(-S,-S,L+S,P+S,H,['#c7c4be','#e9e8e1','#d8d6d1'])
  // Tavole sfalsate o lastre, venature e ombra di contatto.
  const pietra=room.pavimento==='pietra'
  const legno=room.pavimento==='noce'?'#956849':pietra?'#d4cfc5':'#cfa878'
  piano(0,0,L,P,0,tono(legno,.84))
  const passo=Math.max(pietra?.72:.195,max/46), lung=Math.max(pietra?.72:1.55,max/18)
  for(let j=0;j*passo<P;j++) {
    const z=j*passo,v=Math.min(P,z+passo)
    for(let i=pietra?0:-(j*5%7)/7;i*lung<L;i++){
      const x=Math.max(0,i*lung),u=Math.min(L,(i+1)*lung),k=.92+rnd()*.13
      piano(x,z,u,v,0,[tono(legno,k+.045),tono(legno,k-.01)],pietra?'#b8b2a9':'rgba(99,66,34,.21)')
      if(!pietra) for(let d=0;d<4;d++){
        const a=z+rnd()*(v-z),b=x+rnd()*(u-x)*.67
        poly([[b,0,a],[Math.min(u,b+rnd()*1.35),0,a],[b,0,Math.min(v,a+.007)]],d%2?'rgba(75,35,8,.075)':'rgba(255,244,218,.15)')
      }
    }
  }
  const muri=[
    ['nord',L,(u,y,d=0)=>[u,y,d],c],
    ['est',P,(u,y,d=0)=>[L-d,y,u],-s],
    ['sud',L,(u,y,d=0)=>[u,y,P-d],-c],
    ['ovest',P,(u,y,d=0)=>[d,y,u],s]
  ]
  const fori=(lato)=>(room.aperture||[]).filter(a=>a.lato===lato).slice().sort((a,b)=>a.centro-b.centro)
  const visibili=muri.filter(m=>inside||m[3]>1e-5)
  for(const [l,n,p] of visibili){
    for(let j=1;j<=6;j++){
      const f=Math.min(.05*j,Math.min(L,P)*.2)
      poly([p(0,0),p(n,0),p(n,0,f),p(0,0,f)],'rgba(67,49,26,'+(.010*(7-j))+')')
    }
    for(const a of fori(l).filter(a=>a.tipo==='finestra')){
      const x=a.centro-a.larghezza*.47,u=a.centro+a.larghezza*.47
      const z=Math.min((a.davanzale||0)*.62,Math.min(P,L)*.24),b=Math.min(z+a.altezza*.72,l==='est'||l==='ovest'?L:P)
      const dx=Math.min(n-u,b*.24)
      poly([p(x,0,z),p(u,0,z),p(u+dx,0,b),p(x+dx,0,b)],['rgba(255,253,222,.38)','rgba(255,253,222,.14)'])
    }
  }
  const e=Math.min(1,L/4.0,P/3.15,H/2.5), xs=Math.min(.41*L,Math.max(1.38*e,.39*L))
  function muro([l,n,p,facing],esterno=false){
    const colore=room.colore||'#f1eee8'
    const k=esterno?.83:l==='nord'?.98:l==='ovest'?.89:l==='est'?.925:.94
    const faccia=[tono(colore,k*1.04),tono(colore,k*.975),tono(colore,k*.91)]
    const lato=tono(colore,.77)
    const v=esterno?-S:0
    const quad=(x,y,u,t,col,d=v,bordo,curva)=>{if(u>x&&t>y)poly([p(x,y,d),p(u,y,d),p(u,t,d),p(x,t,d)],col,bordo,curva)}
    const cornice=(x,y,u,t,d,sp,col)=>{
      quad(x,y,x+sp,t,col,d);quad(u-sp,y,u,t,col,d)
      quad(x,y,u,y+sp,col,d);quad(x,t-sp,u,t,col,d)
    }
    const aperture=fori(l)
    const tagli=[]
    // Il gradiente unico mantiene continua la parete ai lati dei vani.
    const estremi=poligono([p(0,0,v),p(n,0,v),p(n,H,v),p(0,H,v)])
    if(estremi.length<3) return
    const ys=estremi.map(v=>v[1])
    const fondo=grad(0,Math.min(...ys),0,Math.max(...ys),faccia)
    quad(0,0,n,H,fondo)
    quad(0,0,n,.088*e,tono(colore,1.07));quad(0,.088*e,n,.094*e,'rgba(63,47,38,.22)')
    if(!inside) {
      for (const q of [0,n]) {
        const vicino=(l==='nord'||l==='sud')?(q===0?s:-s):(q===0?c:-c)
        if((esterno && vicino>0)||(!esterno && vicino<0))
          poly([p(q,0),p(q,H),p(q,H,-S),p(q,0,-S)],lato)
        else if(esterno){
          const u=q===0?-S:n+S
          poly([p(q,0,-S),p(q,H,-S),p(u,H,-S),p(u,0,-S)],fondo)
          poly([p(q,H),p(q,H,-S),p(u,H,-S),p(u,H)],tono(colore,1.065))
        }
      }
      poly([p(0,H),p(n,H),p(n,H,-S),p(0,H,-S)],tono(colore,1.065),'rgba(48,41,30,.1)')
    }
    for(let i=0;i<5;i++){
      const d=(i+1)*.025*e
      quad(0,0,d,H,'rgba(47,35,22,.02)')
      quad(n-d,0,n,H,'rgba(47,35,22,.02)')
    }
    for(const a of aperture){
      const porte=a.tipo==='porta',x=a.centro-a.larghezza/2, u=x+a.larghezza
      const y=porte?0:(a.davanzale||0), t=y+a.altezza, w=a.larghezza,h=a.altezza
      const b=Math.min(.057*e,.09*w,.09*h)
      if(!(x>=-.001 && u<=n+.001 && y>=0 && t<=H+.001 && b>0))continue
      tagli.push([x,u,y,t])
      quad(x-b*.7,y,u+b*.7,t+b*.7,'rgba(43,31,24,.21)')
      quad(x,y,u,t,'#6a6057')
      if(porte){
        quad(x+b,0,u-b,t-b,['#af8666','#cba888','#aa7756'])
        for(let i=1;i<20;i++) quad(x+b+(w-2*b)*i/20,0,x+b+(w-2*b)*i/20+.002,t-b,'rgba(74,49,23,.12)')
        cornice(x+2*b,h*.52,u-2*b,t-2.3*b,v,.008*e,'rgba(89,52,30,.5)')
        cornice(x+2*b,h*.09,u-2*b,h*.46,v,.008*e,'rgba(89,52,30,.5)')
        quad(u-b*2.7,h*.46,u-b*2.0,h*.53,'#544538')
        quad(u-b*4.46,h*.492,u-b*2.08,h*.512,'#e9c497')
      } else {
        const a0=x+b,a1=u-b,z0=y+b,z1=t-b
        quad(a0,z0,a1,z1,['#96bccf','#dce9e8','#f4f4e4','#a3b6a4'])
        poly([p(a0,z0,v),p(a0,z0+h*.21,v),p(a1,z1,v),p(a1,z1-h*.21,v)],'rgba(255,255,255,.26)')
        quad(a.centro-b*.5,z0,a.centro+b*.5,z1,'#faf9f2')
        quad(a0,y+h*.63,a1,y+h*.63+b*.54,'#fcfcf7')
        quad(a0,z0,a1,z0+.014,'rgba(90,118,123,.29)')
        if(!esterno)poly([p(x-b,y),p(u+b,y),p(u+b,y,.08),p(x-b,y,.08)],'#fffdf1','#d9d4c7')
      }
      cornice(x,y,u,t,v,b,'#f9f8f2')
    }
    if(l==='nord'&&room.arredi&&!esterno){
      for (let j=0;j<2;j++){
        const x=xs+(-.74+j*.78)*e,y=1.22*e,w=.66*e,h=.86*e
        if(x<0||x+w>L || tagli.some(([a,b,y0,y1])=>x+w>a&&x<b&&y+h>y0&&y<y1)) continue
        quad(x+.037*e,y-.033*e,x+w+.037*e,y+h-.033*e,'rgba(50,34,18,.18)')
        quad(x,y,x+w,y+h,'#624d3d')
        quad(x+.022*e,y+.022*e,x+w-.022*e,y+h-.022*e,'#fffaf1')
        const X=x+w*.108,Y=y+h*.094,a=w*.784,b=h*.812
        const art=(u,v)=>p(X+u*a,Y+v*b,.015)
        quad(X,Y,X+a,Y+b,j?'#d7e2dc':'#e9ddc9')
        poly(Array.from({length:36},(_,k)=>art((j?.69:.36)+.18*Math.cos(k*tau/36),.698+.135*Math.sin(k*tau/36))),j?'#bd7854':'#c58454')
        poly([art(0,0),art(0,.32),art(.46,.51),art(.7,.47),art(1,.34),art(1,0)],j?'#91a392':'#b0a290')
        poly([art(0,0),art(0,.26),art(.32,.23),art(.6,.32),art(1,.41),art(1,0)],j?'#466b63':'#596956')
        poly([art(0,0),art(0,.14),art(.67,.2),art(1,.12),art(1,0)],'#354b49')
      }
    }
  }
  ordina(visibili.map(m=>[m[2](m[1]/2,H/2),()=>muro(m)]))
  if(room.arredi) {
    const X=xs,Z=1.758*e
    const tappeto=(d,col)=>piano(X-(1.26-d)*e,Z-(.825-d)*e,X+(1.26-d)*e,Z+(.825-d)*e,.011*e,col,null,.034)
    tappeto(0,'#a99a85');tappeto(.012,'#e9deca');tappeto(.06,'#baab92');tappeto(.071,'#e7ddca')
    for(let i=0;i<28;i++) {
      const x=X+(-1.168+i*.086)*e
      poly([[x,.012*e,Z-.739*e],[x+.013*e,.012*e,Z-.739*e],[x+.013*e,.012*e,Z+.739*e],[x,.012*e,Z+.739*e]],'rgba(255,255,245,.14)')
    }
    ombra(X,.62*e,1.6*e,.48*e,.155)
    ombra(X+.09*e,Z,.58*e,.35*e,.21,.014*e)
    function divano(){
      const [dx,dz]=vistaDa(X,.5*e)
      function pezzo(x,y,z,w,h,d,col,curva){
        box(X+x*e,y*e,z*e,w*e,h*e,d*e,col,curva)
      }
      const braccio=x=>pezzo(x,.19,.108,.175,.449,.86,'#7e9787',.085)
      const schiena=()=>pezzo(-1.085,.25,.085,2.17,.54,.179,'#728879',.026)
      for(const x of [-1.025,.941]) for(const z of [.2,.78]) pezzo(x,0,z,.075,.15,.075,'#5e4936',.06)
      pezzo(-1.1,.135,.09,2.2,.175,.84,'#6c8276',.024)
      braccio(dx>0?-1.15:.975)
      if(dz>=0)schiena()
      for(const j of (dx>0?[0,1]:[1,0])){
        const x=-.977+.983*j
        const seduta=()=>pezzo(x,.295,.25,.965,.158,.706,'#94aa98',.054)
        const schienale=()=>pezzo(x,.4,.19,.964,.472,.194,'#879f8d',.062)
        const cuscino=()=>pezzo(j?.53:-.91,.43,.365,.382,.357,.158,j?'#b67c50':'#e9dbc3',.145)
        if(dz>=0){seduta();schienale();cuscino()}
        else {seduta();cuscino();schienale()}
      }
      if(dz<0)schiena()
      braccio(dx>0?.975:-1.15)
    }
    function tavolo(){
      for(let i=0;i<3;i++){
        const a=tau*i/3
        box(X+(.31*Math.cos(a)-.023)*e,.015*e,Z+(.31*Math.sin(a)-.023)*e,.046*e,.34*e,.046*e,'#544739')
      }
      vaso(X,.349*e,Z,.465*e,.47*e,.065*e,'#b78960')
      box(X-.263*e,.415*e,Z-.067*e,.275*e,.025*e,.187*e,'#576858')
      box(X-.239*e,.442*e,Z-.043*e,.249*e,.025*e,.16*e,'#e0cba6')
      vaso(X+.175*e,.416*e,Z-.055*e,.085*e,.067*e,.119*e,'#e5e0d4')
      poly(circolo(X+.175*e,.535*e,Z-.055*e,.044*e,.044*e,24),'#8f8276')
    }
    function pianta(x,z){
      const vasi=[]
      vaso(x,0,z,.181*e,.242*e,.405*e,'#dcd3bd')
      poly(circolo(x,.408*e,z,.215*e,.215*e),'#6b5240')
      for(let i=0;i<21;i++){
        const a=i*2.3999,dx=Math.sin(a),dz=Math.cos(a),r=(.36+rnd()*.22)*e*(1-i*.027)
        const h=(.69+.043*i+rnd()*.12)*e
        const q=(t,b,y)=>[x+r*dx*t+dz*b*e,y,z+r*dz*t-dx*b*e]
        const base=q(0,0,.4*e),o=q(.36,0,h-.23*e),u=q(1.08,0,h-.025*e),m=q(.61,0,h-.074*e)
        vasi.push([m,()=>{
          poly([base,o,q(.39,.009,h-.22*e),q(.02,.012,.4*e)],'#536445')
          const foglia=(sign,col)=>poly([o,q(.40,sign*.066,h-.149*e),q(.58,sign*.105,h-.058*e),q(.82,sign*.07,h),u,m],col,null,.27)
          foglia(1,i%3?'#466e4f':'#789250');foglia(-1,i%3?'#6c915c':'#94ad72')
        }])
      }
      ordina(vasi)
    }
    const px=L-.56*e,pz=.53*e
    ombra(px,pz,.42*e,.32*e,.15)
    ordina([[[X,.41*e,.5*e],divano],[[X,.23*e,Z],tavolo],[[px,.78*e,pz],()=>pianta(px,pz)]])
  }
  if(!inside&&!room.taglio) ordina(muri.filter(m=>m[3]<-1e-5).map(m=>[m[2](m[1]/2,H/2),()=>muro(m,true)]))
  ctx.restore()
  return true
}
