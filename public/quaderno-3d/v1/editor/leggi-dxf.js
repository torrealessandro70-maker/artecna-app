// DXF testuale. I tratti restano polilinee, le 3DFACE entrano nel lettore 3D.
// Le coordinate dei blocchi vengono trasformate prima di cambiare unità.
const fail=message=>{throw Error(message)}
const tooBig=()=>fail('DXF troppo complesso. Esporta solo il blocco da inserire.')
const number=value=>{
  if(value===undefined||value===''||!Number.isFinite(+value))fail('Coordinata DXF non valida.')
  return Number(value)
}
const rad=a=>a*Math.PI/180
function curved(out,a,b,bulge){
  const dx=b.x-a.x,dy=b.y-a.y
  if(Math.abs(bulge)<1e-8||!Math.hypot(dx,dy))return
  const t=(1-bulge*bulge)/(4*bulge),x=(a.x+b.x)/2-dy*t,y=(a.y+b.y)/2+dx*t
  const angle=4*Math.atan(bulge),n=Math.ceil(Math.abs(angle)/rad(7.5))
  for(let i=1;i<n;i++){
    const c=Math.cos(angle*i/n),s=Math.sin(angle*i/n)
    out.push({x:x+c*(a.x-x)-s*(a.y-y),y:y+s*(a.x-x)+c*(a.y-y),z:a.z+(b.z-a.z)*i/n})
  }
}
function polyline(vertices,closed){
  if(vertices.length<2)fail('Polilinea DXF senza punti sufficienti.')
  const out=[vertices[0]]
  for(let i=1;i<vertices.length+Number(closed);i++){
    const a=vertices[i-1],b=vertices[i%vertices.length]
    if(a.bulge)curved(out,a,b,a.bulge)
    out.push(b)
    if(out.length>512)tooBig()
  }
  return out
}
export function leggiDXF(buffer){
  if(buffer.byteLength>12*1024*1024)tooBig()
  const text=new TextDecoder().decode(buffer)
  if(text.includes('\0'))fail('Esporta in DXF ASCII, senza compressione.')
  const lines=text.trimEnd().split(/\r\n?|\n/)
  if(lines.length>800000)tooBig()
  const blocks=new Map(),drawing=[],warnings=[],ignored=new Set()
  let group,section='',block=null,poly=null,unit,values=0
  for(let i=0;i<lines.length;i+=2){
    const code=number(lines[i].trim()),value=lines[i+1]?.trim()
    if(value===undefined)fail('File DXF incompleto.')
    if(code===9&&value==='$INSUNITS'&&lines[i+2]?.trim()==='70')unit=({1:'in',2:'ft',4:'mm',5:'cm',6:'m'})[+lines[i+3]]
    if(code===0){
      if(value==='SECTION'){section=lines[i+3]?.trim();continue}
      if(value==='ENDSEC'){section='';group=null;continue}
      if(!['ENTITIES','BLOCKS'].includes(section))continue
      group={type:value,data:[]}
      if(value==='BLOCK'){block=group;block.content=[];continue}
      if(value==='ENDBLK'){block=null;continue}
      if(value==='VERTEX'&&poly){poly.children.push(group);continue}
      if(value==='SEQEND'){poly=null;continue}
      if(value==='POLYLINE'){poly=group;poly.children=[]}
      if(section==='BLOCKS'&&!block)continue
      ;(block?block.content:drawing).push(group)
    }else if(group){
      if(++values>350000)tooBig()
      group.data.push([code,value])
      if(group.type==='BLOCK'&&code===2)blocks.set(value,group)
    }
  }
  function fields(row){
    const get=(k,d)=>row.data.find(([code])=>code===k)?.[1]??d
    const n=(k,d)=>number(get(k,d))
    return {get,n,point:(i=0,z=0)=>({x:n(10+i),y:n(20+i),z:n(30+i,z)})}
  }
  const paths=[],vertices=[],faces=[]
  let total=0,budget=150000
  function visit(rows,transform,depth){
    if(depth>10)tooBig()
    for(const row of rows){
      if((budget-=row.data.length+1)<0)tooBig()
      const {get,n,point}=fields(row),type=row.type
      if(n(67,0)||n(60,0))continue
      if(n(210,0)||n(220,0)||n(230,1)!==1){ignored.add('assi locali inclinati');continue}
      let ps
      if(type==='INSERT'){
        const source=blocks.get(get(2))
        if(!source||n(70,1)!==1||n(71,1)!==1){ignored.add(type);continue}
        const b=fields(source).point(),o=point(),r=rad(n(50,0)),c=Math.cos(r),s=Math.sin(r)
        const sx=n(41,1),sy=n(42,1),sz=n(43,1)
        visit(source.content,p=>{
          const x=(p.x-b.x)*sx,y=(p.y-b.y)*sy
          return transform({x:o.x+c*x-s*y,y:o.y+s*x+c*y,z:o.z+(p.z-b.z)*sz})
        },depth+1)
        continue
      }
      if(type==='LINE')ps=[point(),point(1)]
      else if(type==='LWPOLYLINE'){
        const z=n(38,0),points=[]
        let p
        for(const [code,value] of row.data){
          if(code===10){p={x:number(value),z};points.push(p)}
          if(code===20&&p)p.y=number(value)
          if(code===42&&p)p.bulge=number(value)
        }
        if(points.length!==n(90,points.length)||points.some(p=>p.y===undefined))fail('Vertici DXF incompleti.')
        ps=polyline(points,!!(n(70,0)&1))
      }else if(type==='POLYLINE'){
        if(n(70,0)&(16|64)){ignored.add('mesh DXF');continue}
        const is3d=!!(n(70,0)&8),z=n(30,0)
        if((budget-=row.children.length)<0)tooBig()
        ps=polyline(row.children.map(v=>{
          const f=fields(v),p=f.point()
          return {...p,z:is3d?p.z:z,bulge:f.n(42,0)}
        }),!!(n(70,0)&1))
      }else if(type==='CIRCLE'||type==='ARC'){
        const a=point(),r=n(40),start=type==='CIRCLE'?0:n(50)
        if(r<=0)fail('Raggio DXF non valido.')
        const sweep=type==='CIRCLE'?360:((n(51)-start)%360+360)%360||360
        const steps=Math.max(2,Math.ceil(sweep/7.5))
        ps=Array.from({length:steps+1},(_,i)=>{
          const theta=rad(start+sweep*i/steps)
          return {x:a.x+r*Math.cos(theta),y:a.y+r*Math.sin(theta),z:a.z}
        })
      }else if(type==='3DFACE'||type==='SOLID'||type==='TRACE'){
        const vs=[point(),point(1),point(2)]
        if(get(13)!==undefined){
          const p=point(3),q=vs[2]
          if(p.x!==q.x||p.y!==q.y||p.z!==q.z)vs.splice(type==='3DFACE'?3:2,0,p)
        }
        faces.push(vs.map(p=>vertices.push(transform(p))-1))
        if(faces.length>12000)tooBig()
        continue
      }else{ignored.add(type.slice(0,20));continue}
      if(paths.length>=640||(total+=ps.length)>50000)tooBig()
      paths.push(ps.map(transform))
    }
  }
  visit(drawing,({x,y,z})=>({x,y,z}),0)
  if(!paths.length&&!faces.length)fail('Nessuna geometria DXF leggibile. Esporta lo spazio modello in DXF ASCII con linee o polilinee.')
  if(!unit)warnings.push('Unità DXF assente o non riconosciuta. Verifica la misura.')
  if(ignored.size)warnings.push('Entità escluse dal disegno · '+[...ignored].slice(0,5).join(', '))
  return {paths,vertices,faces,unit:unit||'mm',up:'Z',warnings}
}
