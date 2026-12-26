import * as T from './vendor/three.module.min.js'
import {RoundedBoxGeometry} from './vendor/RoundedBoxGeometry.js'
const pi=Math.PI
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
function tex(w,h,paint){
 const c=document.createElement('canvas');c.width=w;c.height=h
 const g=c.getContext('2d');paint(g,w,h)
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
}
function rng(){let seed=15346;return ()=>((seed=seed*16807%2147483647)/2147483647)}
function parquet(kind){
 return tex(1024,1024,(g,w,h)=>{
 const r=rng(),tile=kind==='pietra',walnut=kind==='noce'
 g.fillStyle=tile?'#bcb8af':walnut?'#603f2a':'#aa7e52';g.fillRect(0,0,w,h)
 const step=tile?256:64
 for(let j=0;j<h;j+=step){
  const first=tile?0:-Math.floor(r()*490)
  for(let i=first;i<w;i+=tile?256:512){
   const b=tile?256:512
   g.save();g.beginPath();g.rect(i+.9,j+.9,b-1.6,step-1.8);g.clip()
   const value=(r()-.5)*(tile?6:15)
   g.fillStyle=tile?'hsl(35 16% '+(82+value)+'%)':walnut?'hsl(23 35% '+(42+value)+'%)':'hsl('+(31+r()*4)+' 49% '+(70+value)+'%)'
   g.fillRect(i,j,b,step)
   for(let c=0;c<115&&!tile;c++){
    const u=j+r()*step,y=r()*12
    g.strokeStyle=r()<.5?'#5c270c16':'#fff1c720';g.lineWidth=.25+r()*1.8
    g.beginPath();g.moveTo(i-5,u);g.bezierCurveTo(i+160,u-y,i+240,u+y,i+b,u+3);g.stroke()
   }
   g.restore()
  }
 }
 for(let k=0;k<70000;k++){g.fillStyle=r()<.5?'#784a3112':'#ffffff21';g.fillRect(r()*w,r()*h,tile?2:6,.9)}
 })
}
function textile(color){
 return tex(512,512,(g,w,h)=>{
 g.fillStyle=color;g.fillRect(0,0,w,h)
 const r=rng();for(let i=0;i<58000;i++){
  g.fillStyle=r()<.5?'#30180020':'#fffbef36';g.fillRect(r()*512,r()*512,1+r()*3,1+r())
 }})
}
function illustration(type){
 return tex(300,394,(g,w,h)=>{
  g.fillStyle='#efece3';g.fillRect(0,0,w,h)
  const circle=(x,y,r,c)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,pi*2);g.fill()}
  if(type===0){
   circle(150,153,114,'#c76d42');g.fillStyle='#c76d42';g.fillRect(36,153,228,198)
   for(let j=0;j<7;j++){g.beginPath();g.strokeStyle='#ffebca';g.lineWidth=5;g.arc(228,295,54+11*j,pi,2*pi);g.stroke()}
   circle(115,130,38,'#f8d08b')
  }else{
   circle(180,105,73,'#e1ab64')
   for(const [x,y,a,c] of [[85,310,-.66,'#64776b'],[140,296,.52,'#304d4a'],[198,344,-.7,'#bd6038']]){
    g.fillStyle=c;g.beginPath();g.ellipse(x,y,70,164,a,0,pi*2);g.fill()
   }
  }
 })
}
function vista(){
 return tex(780,480,(g,w,h)=>{
  const grad=g.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#83c2e6');grad.addColorStop(.54,'#eff6ed');grad.addColorStop(.55,'#8dc1ce');grad.addColorStop(1,'#6babb6');g.fillStyle=grad;g.fillRect(0,0,w,h)
  const r=rng()
  for(let k=0;k<3;k++){
   g.fillStyle=['#a7c7cf','#8dabb0','#86a899'][k];g.beginPath();g.moveTo(0,h)
   for(let i=0;i<=w;i+=5)g.lineTo(i,249+57*k+Math.sin(k*2+i/100)*42+Math.sin(i/34)*9+r()*5)
   g.lineTo(w,h);g.fill()
  }
  for(let i=0;i<56;i++){
   const x=r()*w,y=365+r()*113;g.fillStyle=['#f3ded0','#fff3dc','#f8f2e3'][i%3];g.fillRect(x,y,22+r()*45,100)
   g.fillStyle='#bf7a55';g.fillRect(x-2,y-3,39,7)
  }
  for(let i=0;i<140;i++){g.fillStyle=['#608263','#70895e','#456651'][i%3];g.beginPath();g.arc(r()*w,h+14-r()*28,16+r()*31,0,2*pi);g.fill()}
 })
}
const flat=(color,opts={})=>new T.MeshBasicMaterial({color,...opts})
export function creaScena(canvas,context){
 const ren=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'})
 ren.setClearColor(0,0);ren.shadowMap.enabled=true;ren.shadowMap.type=T.PCFSoftShadowMap
 const scene=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,.05,160),eye=new T.PerspectiveCamera(67,1,.025,80)
 const root=new T.Group();scene.add(root)
 const ambient=new T.HemisphereLight(0xfffaf2,0xe7edff,1.88)
 const fill=new T.DirectionalLight(0xfff0d7,1.78);fill.position.set(6,9,4);fill.castShadow=true
 const sc=fill.shadow.camera;sc.left=-6;sc.right=6;sc.top=6;sc.bottom=-6;sc.near=.1;sc.far=32
 fill.shadow.mapSize.set(1536,1536);fill.shadow.bias=-.0002;fill.shadow.normalBias=.012;fill.shadow.radius=3
 const rim=new T.DirectionalLight(0xfff6e1,.9);rim.position.set(-2,4,-5)
 scene.add(fill,rim,ambient)
 const mats=new Map(),assets=new Map()
 const texture=(key,fn)=>{if(!assets.has(key)){const t=fn();assets.set(key,t)}return assets.get(key)}
 const mat=col=>{
  if(col?.isMaterial)return col
  if(!mats.has(col))mats.set(col,new T.MeshStandardMaterial({color:col,roughness:.8}))
  return mats.get(col)
 }
 function part(p,geo,m,x,y,z,cast=true,receive=true){
  const mesh=new T.Mesh(geo,mat(m));mesh.position.set(x,y,z);mesh.castShadow=cast;mesh.receiveShadow=receive;p.add(mesh);return mesh
 }
 function group(p,x,y,z,angle=0){const g=new T.Group();g.position.set(x,y,z);g.rotation.y=angle;p.add(g);return g}
 function box(p,w,h,d,m,x,y,z,r=0,cast=true){
  return part(p,r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),m,x,y,z,cast)
 }
 function cyl(p,r,h,m,x,y,z,r2=r,n=32){return part(p,new T.CylinderGeometry(r,r2,h,n),m,x,y,z)}
 function sphere(p,x,y,z,rx,ry,rz,m){const obj=part(p,new T.SphereGeometry(1,16,12),m,x,y,z);obj.scale.set(rx,ry,rz);return obj}
 function panel(p,w,h,m,x,y,z,ground=false){
  const o=part(p,new T.PlaneGeometry(w,h),m,x,y,z,false);if(ground)o.rotation.x=-pi/2;return o
 }
 function ao(p,x,y,z,w,d,a=.33){
  const map=texture('ao',()=>tex(180,180,g=>{const grad=g.createRadialGradient(90,90,5,90,90,90);grad.addColorStop(0,'rgba(21,27,34,.92)');grad.addColorStop(.48,'rgba(30,26,23,.66)');grad.addColorStop(1,'rgba(25,27,30,0)');g.fillStyle=grad;g.fillRect(0,0,180,180)}))
  panel(p,w,d,flat('#ffffff',{map,transparent:true,opacity:a,depthWrite:false}),x,y,z,true)
 }
 const charcoal='#283344',white='#fffcf2',oak='#b47746',metal='#273442'
 let walls={},roof,grid,room
 function wall(side,len,x,z,ang){
  const {H,S,aperture,colore}=room,g=group(root,x,0,z,ang)
  walls[side]=g
  const sideReverse=['ovest','sud'].includes(side)
  const openings=aperture.filter(a=>a.lato===side).map(a=>({...a,u:sideReverse?len-a.centro:a.centro})).sort((a,b)=>a.u-b.u)
  const start=-len/2
  function section(a,b,base,top){
   if(b-a<.0001||top-base<.0001)return
   const c=start+(a+b)/2
   box(g,b-a,top-base,S,colore,c,(top+base)/2,-S/2,0,false)
   if(base===0)box(g,b-a,.082,.022,white,c,.041,.011,0,false)
   if(top===H)box(g,b-a,.015,S+.006,'#8594a2',c,H+.0075,-S/2,0,false)
  }
  let a=0
  for(const o of openings){
   const w=o.larghezza,b=o.davanzale,h=o.altezza,u=o.u-w/2
   section(a,u,0,H);section(u,u+w,0,b);section(u,u+w,b+h,H);a=u+w
   const f=group(g,start+o.u,b,0)
   if(o.tipo==='porta'){
    const d=Math.min(w*.08,.068)
    for(const s of [-1,1])box(f,d,h+.06,S+.06,white,s*w/2,(h+.06)/2,-S/2,.006,false)
    box(f,w+.068,.065,S+.06,white,0,h+.029,-S/2,.006,false)
    box(f,w-.04,h-.035,.045,'#c18a5e',0,h/2,-S*.36,.006,false)
    for(let i=1;i<5;i++)box(f,w-.09,.009,.012,'#8b6246',0,h*i/5,-S*.36+.022)
    box(f,.058,.17,.036,metal,w*.35,h*.48,-S*.36+.038,.01)
    box(f,Math.min(w*.35,.16),.024,.034,metal,w*.35-.048,h*.48+.035,-S*.36+.077,.009)
   }else{
    const landscape=texture('vista',vista)
    panel(f,w,h,flat('#ffffff',{map:landscape,side:T.DoubleSide}),0,h/2,-S*.9)
    box(f,w+.17,.046,S+.135,'#f6eadb',0,-.013,-S*.37,.009)
    for(const t of [-1,0,1])box(f,.049,h,.096,charcoal,t*(w/2-.022),h/2,-S*.49,.004)
    for(const t of [0,h])box(f,w,.058,.1,charcoal,0,t,-S*.5,.004)
    for(const t of [-1,1])box(f,.018,.13,.025,'#eaece8',t*.049,h*.48,-S*.48+.058)
    if(w>1&&h>.8&&H-h-b>.14){
     box(f,w+.09,.08,.105,'#cfbda5',0,h+.068,.07,.012)
     for(let i=0;i<4;i++)box(f,w+.055,.014,.078,'#dbc5a1',0,h-.028*i,.072,.002)
    }
   }
  }
  section(a,len,0,H)
  if(side==='nord'&&room.arredi&&room.L>3.9&&room.H>2.25&&!openings.some(o=>o.u-o.larghezza/2<len*.45)){
   for(let i=0;i<2;i++){
    const x=-len*.26+(i-.5)*.695,y=Math.min(1.75,H-.68)
    box(g,.63,.835,.055,'#684f3e',x,y,.04,.008)
    box(g,.598,.803,.012,white,x,y,.069)
    panel(g,.536,.711,flat('#ffffff',{map:texture('print'+i,()=>illustration(i))}),x,y,.077)
   }
  }
 }
 function furniture(){
  const {L,P}=room
  const scale=Math.min(1,L/4.7,P/3.6,room.H/2.5),a=group(root,0,.005,-P/2)
  a.scale.setScalar(scale)
  const x=-L/scale*.176,z=.63
  const sofa=group(a,x,0,z),fabric='#67867f',light='#83a199',dark='#416062'
  ao(sofa,0,.003,0,3.8,1.5,.65)
  for(const s of [-1,1])for(const t of [-1,1])cyl(sofa,.042,.16,metal,1.135*s,.08,.3*t)
  box(sofa,2.64,.26,.95,dark,0,.25,0,.075)
  box(sofa,2.64,.67,.21,fabric,0,.49,-.375,.075)
  for(const s of [-1,1]){
   box(sofa,.22,.52,.96,fabric,s*1.215,.46,0,.075)
   box(sofa,1.084,.178,.746,light,.548*s,.435,.096,.073)
   const back=box(sofa,1.082,.555,.244,fabric,.55*s,.72,-.216,.099);back.rotation.x=-.14
   const cushion=box(sofa,.48,.48,.185,s===1?'#bd6841':'#f2dfbd',s*.855,.728,.024,.09);cushion.rotation.set(-.31,-.27*s,.21*s)
  }
  const rug=group(a,-.135,.015,1.91)
  const rugMat=new T.MeshStandardMaterial({map:texture('rug',()=>textile('#e3d6c1'))})
  box(rug,3.32,.022,2.04,rugMat,0,0,0,.008,false)
  for(const s of [-1,1]){
   for(const v of [.055,.073,.135])box(rug,.012,.002,2.015,'#9b7955',(1.66-v)*s,.012,0,0,false)
   for(let j=0;j<39;j++)box(rug,.055,.006,.014,'#e7d8c4',s*1.68,.005,j*.051-.96,0,false)
  }
  const table=group(rug,-.32,.014,.066)
  ao(table,0,.001,0,1.95,1.22,.47)
  for(const s of [-1,1]){const leg=cyl(table,.185,.366,'#8b4e29',s*.373,.18,0);leg.scale.z=1.28}
  const top=cyl(table,.685,.065,oak,0,.394,0,.685,64);top.scale.z=.585
  box(table,.32,.048,.215,'#415365',.206,.45,.04).rotation.y=.22
  box(table,.26,.035,.18,'#f8f1db',.21,.49,.05).rotation.y=.11
  sphere(table,-.233,.525,-.046,.096,.111,.096,'#f4e3cb');cyl(table,.045,.112,'#f4e3cb',-.233,.605,-.046)
  for(let i=0;i<5;i++){const leaf=sphere(table,-.232+(i-2)*.054,.763,-.036+i*.012,.025,.137,.018,'#496642');leaf.rotation.z=-(i-2)*.39}
  const chair=group(a,1.416,.05,2.153,-2.14)
  ao(chair,0,0,0,1.44,1.35,.39)
  for(const s of [-1,1])for(const t of [-1,1])cyl(chair,.032,.33,'#533321',s*.316,.15,t*.291)
  box(chair,.9,.28,.8,'#be6942',0,.35,0,.116)
  box(chair,.9,.686,.24,'#c47750',0,.565,-.31,.119).rotation.x=-.15
  for(const s of [-1,1])box(chair,.15,.37,.756,'#c47750',s*.39,.472,0,.074)
  box(chair,.54,.33,.2,'#efe0c2',0,.65,-.104,.097).rotation.x=-.2
  const plant=group(a,L/scale*.5-.53,0,.57),rand=rng()
  ao(plant,0,.004,0,1.2,1.21,.45);cyl(plant,.275,.48,'#ede1cf',0,.24,0,.201);cyl(plant,.244,.04,'#59422b',0,.473,0)
  for(let j=0;j<28;j++){
   const stem=group(plant,0,.475,0,j*2.39),h=.48+rand()*.83,u=.06+rand()*.25
   cyl(stem,.006,h,'#65704b',u*.49,h/2,0,.01,6).rotation.z=-Math.atan2(u,h)
   const leaf=sphere(stem,u+.06,h,0,.065+rand()*.031,.222+rand()*.1,.031,['#345934','#668348','#3e6844','#70935c'][j%4])
   leaf.rotation.z=-.12-rand()*1.08;leaf.rotation.y=rand()-.5
  }
  const lamp=group(a,x+1.678,.013,.412);ao(lamp,0,.005,0,.8,.85)
  cyl(lamp,.17,.045,metal,0,.02,0);cyl(lamp,.018,1.606,'#88663e',0,.803,0)
  cyl(lamp,.186,.298,'#ffebc1',0,1.672,0,.289,36)
 }
 function build(r){
  const seen=new Set()
  root.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material&&!seen.has(o.material)){o.material.dispose();seen.add(o.material)}})
  root.clear();mats.clear();room=r;walls={}
  const {L,P,H,S}=r
  grid=new T.GridHelper(80,160,0xacc2d1,0xacc2d1);grid.position.y=-.194;grid.material.transparent=true;grid.material.opacity=.32;root.add(grid)
  ao(root,.08,-.185,.14,L*1.64,P*1.58,.41)
  box(root,L+2*S,.174,P+2*S,'#52657a',0,-.093,0,.006,false)
  const map=texture(r.pavimento,()=>parquet(r.pavimento))
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(L/2.5,P/2.5)
  panel(root,L,P,new T.MeshStandardMaterial({map}),0,.0001,0,true)
  const edge='#afbcca'
  for(const s of [-1,1]){
    box(root,L+2*S,.058,S,edge,0,.019,s*(P+S)/2,0,false)
    box(root,S,.058,P,edge,s*(L+S)/2,.019,0,0,false)
  }
  wall('nord',L,0,-P/2,0);wall('sud',L,0,P/2,pi);wall('ovest',P,-L/2,0,pi/2);wall('est',P,L/2,0,-pi/2)
  for(const s of [-1,1])for(const t of [-1,1]){
   const w=walls[t===-1?'nord':'sud']
   const k=group(w,(L+S)*s/2,0,-S/2)
   box(k,S,H,S,r.colore,0,H/2,0,0,false);box(k,S,.015,S, '#8594a2',0,H+.0075,0,0,false)
  }
  roof=box(root,L+.01,.055,P+.01,'#f4f1ec',0,H+.028,0,0,false)
  if(room.arredi)furniture()
 }
 function draw(view){
  const {angle,tilt,zoom,inside}=view,{L,P,H,S}=room,ratio=canvas.width/canvas.height
  const cam=inside?eye:ortho
  const ax=Math.sin(angle),az=Math.cos(angle),ay=Math.sin(tilt),ac=Math.cos(tilt)
  grid.visible=!inside;roof.visible=inside
  for(const [key,value] of Object.entries({nord:-az,sud:az,ovest:-ax,est:ax}))walls[key].visible=inside||!room.taglio||value<.025
  if(inside){
   eye.position.set(L*.21,Math.min(1.58,H*.72),P*.367)
   eye.aspect=ratio;eye.fov=clamp(74/zoom,38,96)
   eye.lookAt(eye.position.clone().add(new T.Vector3(-ax*ac,-ay,-az*ac)))
  }else{
   const width=(L+S*2)*Math.abs(az)+(P+S*2)*Math.abs(ax),height=(H+.2)*ac+((L+2*S)*Math.abs(ax)+(P+2*S)*Math.abs(az))*ay
   const b=Math.max(height*1.15,width*1.17/ratio)/(2*zoom)
   ortho.left=-b*ratio;ortho.right=b*ratio;ortho.top=b;ortho.bottom=-b
   const dist=42,mid=H*.49
   cam.position.set(ax*ac*dist,mid+ay*dist,az*ac*dist);cam.lookAt(0,mid,0)
  }
  cam.updateProjectionMatrix();ren.setViewport(0,0,canvas.width,canvas.height);ren.render(scene,cam)
 }
 return {build,draw}
}
