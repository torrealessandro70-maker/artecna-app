// Tre ancoraggi reali evitano di memorizzare una coppia UV per ogni vertice.
// Scegli una diagonale lunga e il punto più distante da quella retta, anche
// quando i primi vertici del contorno sono allineati.
function ancoraggi(ps){
  const [x,y]=ps[0]
  let b,c,distanza=0,area=0
  for(const [j,[u,v]] of ps.entries()){
    const d=(u-x)**2+(v-y)**2
    if(d>distanza){distanza=d;b=j}
  }
  if(!b)return
  const [s,t]=ps[b]
  for(const [j,[u,v]] of ps.entries()){
    const a=Math.abs((s-x)*(v-y)-(t-y)*(u-x))
    if(a>area){area=a;c=j}
  }
  if(area>1e-12)return [0,b,c].sort((a,b)=>a-b)
}

function valide(uv,{width,height}){
  if(![width,height].every(v=>Number.isFinite(v)&&v>0)||!uv.every(v=>Number.isFinite(v)&&Math.abs(v)<=1e10))return false
  // Lo scrittore classico verifica il determinante dopo la conversione in pollici.
  const [[u,v],[a,b],[c,d]]=[0,3,6].map(i=>[uv[i+1]*width,uv[i+2]*height])
  const det=u*(b-d)-v*(a-c)+(a*d-b*c)
  return Number.isFinite(det)&&Math.abs(det)>=1e-9
}

// Le coordinate e la normale sono locali alla definizione SketchUp, prima
// delle trasformazioni di istanza. La base del piano è comune a fronte e retro.
export function uvFaccia(face,vertices,texture,back=false){
  if(!texture||!Array.isArray(vertices)||vertices.length<3||!Array.isArray(face?.normal)||face.normal.length!==3||
     (back?face.uvProjectedBack:face.uvProjected))return null
  const [nx,ny,nz]=face.normal,r=Math.hypot(nx,ny)
  if(!face.normal.every(Number.isFinite)||!Math.hypot(r,nz))return null
  const ps=[]
  for(const p of vertices){
    if(!p||![p.x,p.y,p.z].every(Number.isFinite))return null
    const {x,y,z}=p
    ps.push(r<1e-3?[nz<0?-x:x,y]:[(nx*y-ny*x)/r,r*z-nz*(nx*x+ny*y)/r])
  }
  const ids=ancoraggi(ps)
  if(!ids)return null
  const m=(back?face.uvTransformBack:face.uvTransform)??[1,0,0,0,1,0,0,0,1]
  if(!Array.isArray(m)||m.length!==9||!m.every(Number.isFinite))return null
  const [a,b,c,d,e,f,g,h,i]=m,uv=[]
  for(const k of ids){
    // Risolvi (u,v,1) M = q (x,y,1). Per una posa prospettica la
    // ricostruzione affine coincide esattamente sui tre ancoraggi.
    const [x,y]=ps[k],A=a-x*c,B=d-x*f,C=b-y*c,D=e-y*f,X=x*i-g,Y=y*i-h
    const det=A*D-B*C
    if(!det)return null
    uv.push(k,(X*D-Y*B)/det/texture.width,(A*Y-C*X)/det/texture.height)
  }
  return valide(uv,texture)?uv:null
}

export function uvScrittura(uv,points,texture={width:1,height:1},inherited=false){
  if(!Array.isArray(uv)||uv.length!==9||!Array.isArray(points)||!texture||!valide(uv,texture))return
  const pins=[]
  for(const i of [0,3,6]){
    const p=points[uv[i]]
    if(!Number.isInteger(uv[i])||!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite))return
    // OpenSKP applica la scala del materiale solo quando è esplicito sulla faccia.
    const u=uv[i+1],v=uv[i+2]
    pins.push([p,inherited?[u*texture.width,v*texture.height]:[u,v]])
  }
  // Dopo la modifica della geometria i punti potrebbero essere allineati.
  const [a,b,c]=pins.map(([p])=>p)
  const [x,y,z]=b.map((v,i)=>v-a[i]),[u,v,w]=c.map((v,i)=>v-a[i])
  if(Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)>1e-12)return pins
}
