// I riferimenti sono locali al catalogo del disegno. Nella cronologia e
// nel JSON le immagini sono condivise dalle facce, mai replicate per vertice.
const lista=(a,n)=>Array.isArray(a)&&a.length<=n
const intero=(x,max)=>Number.isInteger(x)&&x>=-1&&x<max
const nome=(s,n)=>typeof s==='string'&&s.length<=n&&!/[\x00-\x1f]/.test(s)
const colore=s=>typeof s==='string'&&/^#[a-f\d]{6}$/i.test(s)
const flag=x=>typeof x==='boolean'
const campi=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k))
const reale=x=>Number.isFinite(x)&&Math.abs(x)<=1e10
const uv=a=>a===null||lista(a,9)&&a.length===9&&a.every((x,j)=>j%3?reale(x):intero(x,256)&&x>=0)

export function datiElemento(s){
  if(!campi(s,['catalog','node','inherited','color','sides'])||!nome(s.catalog,96)||
    !intero(s.node,10000)||!intero(s.inherited,4096)||!colore(s.color)||!lista(s.sides,2048))return false
  return s.sides.every(f=>lista(f,4)&&(f.length===2||f.length===4&&uv(f[2])&&uv(f[3]))&&
    intero(f[0],4096)&&intero(f[1],4096))
}

export function datiSKP(s,items){
  if(!campi(s,['id','materials','nodes','layers','baseColor'])||!nome(s.id,96)||!s.id||!colore(s.baseColor)||
    !lista(s.materials,4096)||!lista(s.nodes,10000)||!lista(s.layers,80))return false
  let bytes=0
  for(const m of s.materials){
    if(!campi(m,['name','color','opacity','texture'])||!nome(m.name,512)||!m.name||!colore(m.color)||
      !Number.isFinite(m.opacity)||m.opacity<0||m.opacity>1)return false
    if(!('texture'in m))continue
    const t=m.texture
    if(!campi(t,['data','filename','width','height','colorized','type'])||
      !nome(t.filename,255)||t.filename.includes('/')||t.filename.includes('\\')||
      !flag(t.colorized)||![0,1].includes(t.type)||![t.width,t.height].every(x=>reale(x)&&x>0)||
      typeof t.data!=='string'||(bytes+=t.data.length)>16e6||t.data.length%4||
      !/^(?:iVBORw0KGgo|\/9j\/|SUkq|TU0A)/.test(t.data)||!/^[a-zA-Z0-9+/]+={0,2}$/.test(t.data))return false
  }
  for(const t of s.layers)if(!campi(t,['id','name','color'])||!nome(t.id,96)||!nome(t.name,512)||!colore(t.color))return false
  const depth=[]
  for(const [j,n] of s.nodes.entries()){
    if(!campi(n,['name','parent','group','tag','material','bound'])||!nome(n.name,512)||
      !intero(n.parent,j)||!flag(n.group)||!flag(n.bound)||!nome(n.tag,96)||!intero(n.material,s.materials.length))return false
    depth[j]=(depth[n.parent]||0)+1
    if(depth[j]>64)return false
  }
  for(const i of items){
    const a=i.skp
    if(a?.catalog===s.id&&(!intero(a.node,s.nodes.length)||!intero(a.inherited,s.materials.length)||
      a.sides.some(f=>!intero(f[0],s.materials.length)||!intero(f[1],s.materials.length))))return false
  }
  return true
}

export function originale(i,s){
  const a=i.skp
  return a&&a.catalog===s?.id&&a.color===i.color&&!i.material&&
    a.sides.length===(i.kind==='mesh'?i.faces.length:i.kind==='face'?1:0)?a:null
}

export function latoSKP(s,a,j,retro=false){
  const f=a?.sides[j]
  if(!f)return null
  return s.materials[f[retro?1:0]]??s.materials[a.inherited]??s.materials[f[retro?0:1]]
}
