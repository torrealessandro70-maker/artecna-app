// Lettura nel worker. Manteniamo le coordinate dello spazio modello fino
// al posizionamento per conservare le distanze fra layer e fra istanze.
const tau=2*Math.PI
const zero={x:0,y:0,z:0},axisZ={x:0,y:0,z:1}
const labels=new Map(Object.entries({
  LINE:'Linea',LWPOLYLINE:'Polilinea',POLYLINE:'Polilinea',MLINE:'Multilinea',
  CIRCLE:'Cerchio',ARC:'Arco',ELLIPSE:'Ellisse',SPLINE:'Spline',
  '3DFACE':'Faccia 3D',SOLID:'Superficie',TRACE:'Superficie',MESH:'Mesh'
}))
const invalid='Il file DWG non è leggibile. Controlla il formato e la completezza del file.'
class Limit extends Error{}
function limit(ok){
  if(!ok)throw new Limit('DWG troppo complesso. Apri una porzione più piccola del disegno.')
}
const clean=name=>String(name||'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,60)
const point=p=>({x:p.x,y:p.y,z:p.z??0})
const finite=p=>[p.x,p.y,p.z].every(Number.isFinite)
const equal=(a,b)=>a.x===b.x&&a.y===b.y&&a.z===b.z
const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x})
function normalized(p){
  const n=Math.hypot(p.x,p.y,p.z)
  return {x:p.x/n,y:p.y/n,z:p.z/n}
}
// Sistema di riferimento dell'entità DWG (OCS, algoritmo degli assi arbitrari).
function local(transform,normal=axisZ){
  if(normal.x===0&&normal.y===0&&normal.z===1)return transform
  const n=normalized(normal)
  const ref=Math.abs(n.x)<1/64&&Math.abs(n.y)<1/64?{x:0,y:1,z:0}:axisZ
  const u=normalized(cross(ref,n)),v=cross(n,u)
  return p=>transform({
    x:p.x*u.x+p.y*v.x+p.z*n.x,
    y:p.x*u.y+p.y*v.y+p.z*n.y,
    z:p.x*u.z+p.y*v.z+p.z*n.z
  })
}
function instance(parent,e,row,col){
  const transform=local(parent,e.normal)
  const base=e.block.blockEntity?.basePoint||zero,offset=e.insertPoint
  const c=Math.cos(e.rotation??0),s=Math.sin(e.rotation??0)
  return p=>{
    const x=(p.x-base.x)*(e.xScale??1)+col*(e.columnSpacing??0)
    const y=(p.y-base.y)*(e.yScale??1)+row*(e.rowSpacing??0)
    return transform({
      x:offset.x+c*x-s*y,y:offset.y+s*x+c*y,
      z:(offset.z??0)+((p.z??0)-(base.z??0))*(e.zScale??1)
    })
  }
}
function arc(e,circle){
  const start=circle?0:e.startAngle
  const sweep=circle?tau:((e.endAngle-start)%tau+tau)%tau||tau
  const steps=Math.max(2,Math.ceil(sweep*64/tau))
  return Array.from({length:steps+(circle?0:1)},(_,i)=>{
    const a=start+sweep*i/steps
    return {x:e.center.x+e.radius*Math.cos(a),y:e.center.y+e.radius*Math.sin(a),z:e.center.z??0}
  })
}
function tint(e){
  const rgb=e.getActiveColor?.()?.getRgb?.()
  return rgb?.length===3?'#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join(''):'#91afc8'
}

export function leggiDWG(buffer,acad){
  if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<6)throw Error(invalid)
  if(buffer.byteLength>32*1024*1024)throw Error('Il disegno DWG supera 32 MB.')
  const version=new TextDecoder().decode(new Uint8Array(buffer,0,6))
  if(!/^AC(?:1006|1009|1012|1014|1015|1018|1021|1024|1027|1032)$/.test(version))
    throw Error('Formato DWG non riconosciuto. Scegli un DWG da R10 al formato 2018.')
  if(!acad?.DwgReader?.readFromStream)throw Error('Lettore DWG non disponibile. Ricarica il Quaderno.')
  const warnings=new Set(),skipped=new Set()
  let doc
  try{
    doc=acad.DwgReader.readFromStream(buffer,(_,event)=>{
      if([-1,1,3].includes(event.notificationType))
        warnings.add('Il lettore DWG ha segnalato dati non supportati o incompleti.')
    })
  }catch{throw Error(invalid)}
  const entities=doc?.modelSpace?.entities
  if(!entities?.[Symbol.iterator])throw Error(invalid)
  const units={1:'in',2:'ft',4:'mm',5:'cm',6:'m'}
  const unit=units[doc.header?.insUnits]||'mm'
  if(!units[doc.header?.insUnits])warnings.add('Unità DWG assente o non gestita. Verifica la scala prima di inserire.')
  const parts=[],active=new Set(),groups=new Map(),sequence=new Map()
  let work=100000,positions=750000,triangles=300000,splineWork=300000,hidden=0,broken=0
  // Nei disegni grandi raggruppa i tratti per tipo e layer. Ogni blocco
  // conserva un gruppo distinto per ciascuna istanza e per ciascun layer.
  function part(group,category,title){
    let out=group.get(category)
    if(!out||out.paths.length>=250){
      limit(parts.length<4000)
      const n=(sequence.get(title)||0)+1
      sequence.set(title,n)
      out={name:title+' #'+n,category,unit,up:'Z',vertices:[],faces:[],colors:[],paths:[]}
      group.set(category,out)
      parts.push(out)
    }
    return out
  }
  function visit(list,parent,inherited,block){
    for(const e of list){
      limit(--work>=0)
      if(e.isInvisible||e.layer?.isOn===false||(e.layer?.flags&1)){hidden++;continue}
      const original=clean(e.layer?.name)||'0'
      const category=original==='0'?inherited:original
      const type=e.objectName
      try{
        if(type==='INSERT'||type==='MINSERT'){
          const ref=e.block
          const count=ref?.entities?.count??ref?.entities?.length
          if(!count||active.has(ref)){skipped.add('blocchi vuoti, esterni o ciclici');continue}
          const rows=e.rowCount??1,cols=e.columnCount??1
          limit(active.size<16&&Number.isSafeInteger(rows)&&Number.isSafeInteger(cols)&&rows>0&&cols>0&&rows*cols*count<=work)
          active.add(ref)
          try{
            for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
              visit(ref.entities,instance(parent,e,r,c),category,block||{title:clean(ref.name)||'Blocco',group:new Map()})
            }
          }finally{active.delete(ref)}
          continue
        }
        if(!labels.has(type)){
          if(skipped.size<20)skipped.add(clean(type)||'entità personalizzate')
          continue
        }
        const poly=type==='POLYLINE',mesh=poly&&(e.flags&(16|64))
        const title=block?.title||(mesh?'Mesh':labels.get(type))
        let group=block?.group
        if(!group){
          const combine=(entities.count??entities.length)>250||type==='3DFACE'
          group=(combine&&groups.get(title))||new Map()
          if(combine)groups.set(title,group)
        }
        const out=()=>part(group,category,title)
        function path(raw,transform=parent,closed=false){
          limit((positions-=raw.length)>=0)
          const ps=Array.from(raw,p=>transform(point(p)))
          if(ps.length<2||!ps.every(finite)||ps.every(p=>equal(p,ps[0]))){broken++;return}
          if(closed&&!equal(ps[0],ps.at(-1)))ps.push(ps[0])
          // Mantieni in comune l'estremo quando una polilinea supera il limite.
          for(let i=0;i<ps.length-1;i+=511)out().paths.push(ps.slice(i,i+512))
        }
        function surface(raw,faces,transform=parent){
          limit((positions-=raw.length)>=0)
          const ps=Array.from(raw,p=>transform(point(p)))
          if(!ps.every(finite)){broken++;return}
          const color=tint(e)
          let item,base
          for(const f of faces){
            if(f.length<3||f.length>4||!f.every(i=>Number.isInteger(i)&&ps[i])){broken++;continue}
            limit((triangles-=f.length-2)>=0)
            if(!item){
              item=out();base=item.vertices.length
              for(const p of ps)item.vertices.push(p)
            }
            const [a,b,c,d]=f.map(i=>i+base)
            item.faces.push([a,b,c]);item.colors.push(color)
            if(d!==undefined&&!equal(item.vertices[c],item.vertices[d])){
              item.faces.push([a,c,d]);item.colors.push(color)
            }
          }
        }
        if(e.thickness)warnings.add('Gli spessori delle entità 2D sono esclusi.')
        limit((e.vertices?.length||0)<=positions)
        switch(type){
          case 'LINE':path([e.startPoint,e.endPoint]);break
          case 'CIRCLE':case 'ARC':
            path(arc(e,type==='CIRCLE'),local(parent,e.normal),type==='CIRCLE')
            break
          case 'ELLIPSE':path(e.polygonalVertexes(65));break
          case 'SPLINE':
            // Il valutatore NURBS di acad-ts è ricorsivo rispetto al grado.
            splineWork-=Math.max(e.controlPoints.length,e.fitPoints?.length||0)*2**e.degree
            limit(e.degree<=10&&splineWork>=0)
            path(e.polygonalVertexes(65),parent,e.isClosed||e.isPeriodic)
            break
          case 'MLINE':
            path(e.vertices.map(v=>v.position),parent,e.flags&2)
            warnings.add('Delle multilinee viene mantenuto solo il tracciato di riferimento.')
            break
          case 'POLYLINE':case 'LWPOLYLINE':
            if(poly&&(e.flags&64)){
              limit(e.faces.length<=triangles)
              surface(Array.from(e.vertices,v=>v.location),e.faces.map(f=>
                [f.index1,f.index2,f.index3,f.index4].filter(Boolean).map(i=>Math.abs(i)-1)))
            }else if(poly&&(e.flags&16)){
              const m=e.mVertexCount,n=e.nVertexCount,faces=[]
              limit(m>1&&n>1&&m*n===e.vertices.length&&m*n<=triangles)
              for(let i=0;i<m-(e.flags&1?0:1);i++)for(let j=0;j<n-(e.flags&32?0:1);j++){
                const a=i*n,b=(i+1)%m*n,k=(j+1)%n
                faces.push([a+j,b+j,b+k,a+k])
              }
              surface(Array.from(e.vertices,v=>v.location),faces)
            }else if(poly&&(e.flags&8)){
              path(Array.from(e.vertices,v=>v.location),parent,e.isClosed)
            }else{
              let count=e.vertices.length
              for(const v of e.vertices)if(v.bulge)count+=24
              limit(count<=positions)
              path(e.getPoints(24),local(parent,e.normal),e.isClosed)
            }
            break
          case 'MESH':limit(e.faces.length<=triangles);surface(e.vertices,e.faces);break
          case '3DFACE':case 'SOLID':case 'TRACE':{
            const points=[e.firstCorner,e.secondCorner,e.thirdCorner]
            if(e.fourthCorner&&!equal(e.thirdCorner,e.fourthCorner))points.push(e.fourthCorner)
            if(type!=='3DFACE'&&points.length===4)[points[2],points[3]]=[points[3],points[2]]
            surface(points,[points.map((_,i)=>i)],type==='3DFACE'?parent:local(parent,e.normal))
            break
          }
        }
      }catch(err){
        if(err instanceof Limit)throw err
        broken++
      }
    }
  }
  visit(entities,point,'0',null)
  if(skipped.size)warnings.add('Entità DWG escluse · '+[...skipped].join(', ')+'.')
  if(hidden)warnings.add('Entità invisibili o su layer spenti o congelati escluse · '+hidden+'.')
  if(broken)warnings.add('Entità o facce DWG illeggibili o degeneri escluse · '+broken+'.')
  if(!parts.length)throw Error('Nessuna geometria DWG importabile nello spazio modello. '+[...warnings].join(' '))
  const notes=[...warnings]
  for(const item of parts)item.warnings=notes
  return parts
}
