import {lengthText,areaText} from './units.js'

export function pianta(c,r,zoom){
 const g=c.getContext('2d'),k=c.width/c.clientWidth, W=c.width/k,H=c.height/k,{L,P,S}=r
 g.setTransform(k,0,0,k,0,0);g.clearRect(0,0,W,H)
 const availableW=Math.max(40,W-(W<550?94:172)),availableH=Math.max(40,H-(W<550?172:210))
 const u=Math.min(availableW/(L+S*2),availableH/(P+S*2))*zoom
 const ox=W/2-L*u/2+9,oy=H/2-P*u/2+8
 g.translate(ox,oy)
 const line=(x,y,x2,y2,col='#8fa7bc',lw=1)=>{g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.strokeStyle=col;g.lineWidth=lw;g.stroke()}
 const rect=(x,y,w,h,col)=>{g.fillStyle=col;g.fillRect(x*u,y*u,w*u,h*u)}
 const text=(x,y,t,size=13,col='#24486c')=>{g.fillStyle=col;g.textAlign='center';g.textBaseline='middle';g.font='600 '+size+'px Inter, Arial';g.fillText(t,x,y)}
 const step=Math.max(1,u*(u<60?1:.5))
 for(let x=0;x<W;x+=step){line(x,-H,x,H,'#d7e2ee');line(-x,-H,-x,H,'#d7e2ee')}
 for(let y=0;y<H;y+=step){line(-W,y,W,y,'#d7e2ee');line(-W,-y,W,-y,'#d7e2ee')}
 rect(-S,-S,L+2*S,P+2*S,'#264160');rect(0,0,L,P,'#fff')
 const side=(length)=>{
  const y=-S*u-20
  for(const x of [0,length]){line(x,y+8,x,y-9);line(x-4,y+4,x+4,y-4)}
  const label=lengthText(length/u)
  g.font='600 13px Inter, Arial'
  const width=g.measureText(label).width+14
  line(0,y,length,y);g.fillStyle='#ebf2fa';g.fillRect((length-width)/2,y-11,width,22);text(length/2,y,label)
 }
 side(L*u);g.save();g.translate(0,P*u);g.rotate(-Math.PI/2);side(P*u);g.restore()
 const hits=[]
 for(const [i,a] of r.aperture.entries()){
  const dx=['nord','sud'].includes(a.lato),east=a.lato==='est',south=a.lato==='sud'
  const x=(dx?a.centro:east?L:0)*u,y=(dx?south?P:0:a.centro)*u,l=a.larghezza*u,t=S*u
  hits.push({x:x+ox+(dx?0:(east?1:-1)*t*.5),y:y+oy+(dx?(south?1:-1)*t*.5:0),i,dx,l,t})
  g.save();g.translate(x,y)
  if(!dx)g.transform(0,1,east?-1:1,0,0,0);else if(south)g.scale(1,-1)
  g.fillStyle='#fff';g.fillRect(-l/2,-t-1,l,t+2)
  if(a.tipo==='porta'){
   line(-l/2,0,-l/2,l,'#bd651e',2.4);g.strokeStyle='#bd651e';g.lineWidth=1.5;g.beginPath();g.arc(-l/2,0,l,0,Math.PI/2);g.stroke()
  }else{
   g.fillStyle='#b8e3ff';g.fillRect(-l/2,-t,l,t)
   for(const v of [-t,-t/2,0])line(-l/2,v,l/2,v,'#1c69aa',1.8)
   line(0,-t,0,0,'#1c69aa',2)
  }
  g.restore()
 }
 if(L*u>90&&P*u>60){text(L*u/2,P*u/2-8,'Stanza',14);text(L*u/2,P*u/2+12,areaText(L*P),15,'#135bb8')}
 return {u,ox,oy,hits}
}
