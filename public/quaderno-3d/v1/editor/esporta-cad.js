import {storeys} from './livelli.js'
import {dist} from './geometry.js'
import {asMesh,convexParts} from './kernel.js'
import {preparaFianchi} from './fianchi.js'
import {finishes} from './project.js'
import {fasi} from './fasi.js'

const nomi={wall:'Muro',floor:'Solaio',solid:'Solido',face:'Superficie',mesh:'Modello',path:'Linea',door:'Porta',window:'Finestra',void:'Apertura'}
const nome=i=>i.label||nomi[i.kind]
const baseZ=i=>(i.z??0)-(i.kind==='floor'?i.h:0)
const xy=(x,y)=>({x,y})
const vertice=(p,z)=>({...p,z})
const metri=x=>{
  if(!Number.isFinite(x))throw Error('Sono presenti coordinate non valide.')
  return String(Number(x.toFixed(9)))
}
function piani(scene){
  if(!scene.items.length)throw Error('Inserisci prima una geometria.')
  const elementi=new Map(scene.items.map(i=>[i.id,i]))
  const piani=storeys(scene).map(livello=>{
    const oggetti=livello.ids.map(id=>elementi.get(id)).filter(Boolean)
    const profili=preparaFianchi(oggetti.filter(i=>i.kind==='wall'))
    return {livello,oggetti,profili}
  })
  if(piani.reduce((n,p)=>n+p.oggetti.length,0)!==scene.items.length)throw Error('Controlla l’assegnazione ai piani.')
  return piani
}

function asse(w){
  const L=dist(w.a,w.b),u=(w.b.x-w.a.x)/L,v=(w.b.y-w.a.y)/L
  return (s,t)=>xy(w.a.x+s*u-t*v,w.a.y+s*v+t*u)
}
function rettangolo(w,o,spessore){
  const p=asse(w),a=o.at-o.w/2,b=o.at+o.w/2,t=spessore/2
  return [p(a,-t),p(b,-t),p(b,t),p(a,t)]
}
function infisso(w,o){
  return {points:rettangolo(w,o,Math.min(w.t,o.depth||.06)),z:baseZ(w)+(o.sill||0),h:o.h}
}

function facce(i){
  if(i.kind==='face')return [i.points]
  if(i.kind==='solid'&&!i.h)return [i.points.map(p=>vertice(p,i.z||0))]
  const {faces,vertices}=i.kind==='mesh'?i:asMesh(i)
  return faces.map(f=>f.map(k=>vertices[k]))
}
function triangoli(poligoni,quadrilateri=false){
  const out=[]
  for(const poligono of poligoni)for(const p of convexParts(poligono)){
    if(quadrilateri&&p.length===4)out.push(p)
    else for(let j=2;j<p.length;j++)out.push([p[0],p[j-1],p[j]])
  }
  return out
}

const cifre='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$'
function guid(){
  let n=0n,s=''
  for(const b of crypto.getRandomValues(new Uint8Array(16)))n=n*256n+BigInt(b)
  for(let i=0;i<22;i++){s=cifre[Number(n%64n)]+s;n/=64n}
  return "'"+s+"'"
}
const stringa=s=>"'"+String(s).replace(/[\x00-\x1f\x7f]/g,' ').replace(/'/g,"''")
  .replace(/[^\x20-\x7e]|\\/g,c=>'\\X2\\'+c.charCodeAt(0).toString(16).padStart(4,'0').toUpperCase()+'\\X0\\')+"'"
function reale(x){
  const s=metri(x)
  if(s.includes('e'))return x.toExponential(8).replace('e','E')
  return s.includes('.')?s:s+'.'
}
const lista=xs=>'('+xs.join(',')+')'
const vettore=(x,y,z)=>lista((z==null?[x,y]:[x,y,z]).map(reale))

// IFC4. Tutti i prodotti sono in metri e con quota relativa al proprio piano.
// Le aperture sono sottratte dai lettori IFC mediante IfcRelVoidsElement.
export function esportaIFC(scene){
  const dati=piani(scene),righe=[]
  const r=(tipo,...arg)=>{const ref='#'+(righe.length+1);righe.push(ref+'=IFC'+tipo+lista(arg)+';');return ref}
  const punto=(x,y,z)=>r('CARTESIANPOINT',vettore(x,y,z))
  const quota=z=>r('AXIS2PLACEMENT3D',punto(0,0,z),'$','$')
  const origine=quota(0),su=r('DIRECTION','(0.,0.,1.)')
  const contesto=r('GEOMETRICREPRESENTATIONCONTEXT',"$","'Model'",3,'1.E-6',origine,'$')
  const unita=r('UNITASSIGNMENT',lista(['LENGTHUNIT','AREAUNIT','VOLUMEUNIT'].map((u,n)=>
    r('SIUNIT','*','.'+u+'.','$',['.METRE.','.SQUARE_METRE.','.CUBIC_METRE.'][n]))))
  const progetto=r('PROJECT',guid(),'$',stringa(scene.name||'Quaderno 3D'),'$','$','$','$',lista([contesto]),unita)
  const base=r('LOCALPLACEMENT','$',origine)
  const edificio=r('BUILDING',guid(),'$',stringa(scene.name||'Edificio'),'$','$',base,'$','$','.ELEMENT.','$','$','$')
  const aggrega=(padre,figli)=>r('RELAGGREGATES',guid(),'$','$','$',padre,lista(figli))
  aggrega(progetto,[edificio])
  const colori=new Map(),materiali=new Map()
  function tinta(geometria,hex){
    if(!hex)return
    if(!colori.has(hex)){
      const rgb=r('COLOURRGB','$',...[1,3,5].map(j=>reale(parseInt(hex.slice(j,j+2),16)/255)))
      const ombra=r('SURFACESTYLESHADING',rgb,'0.')
      colori.set(hex,r('SURFACESTYLE','$','.BOTH.',lista([ombra])))
    }
    r('STYLEDITEM',geometria,lista([colori.get(hex)]),'$')
  }
  function materiale(codice){
    if(!materiali.has(codice))materiali.set(codice,r('MATERIAL',stringa(finishes[codice]?.[0]||codice),'$','$'))
    return materiali.get(codice)
  }
  function proprieta(id,i){
    if(i.strata||i.material){
      const layers=i.strata?.map(s=>r('MATERIALLAYER',materiale(s.material),reale(s.ratio*(i.t||i.h)),'$','$','$','$','$'))
      const m=layers?r('MATERIALLAYERSET',lista(layers),stringa(nome(i)),'$'):materiale(i.material)
      r('RELASSOCIATESMATERIAL',guid(),'$','$','$',lista([id]),m)
    }
    const fase=r('PROPERTYSINGLEVALUE',"'Fase'",'$','IFCLABEL('+stringa(fasi[i.phase||'existing'])+')','$')
    const p=r('PROPERTYSET',guid(),'$',"'ARTECNA'","$",lista([fase]))
    r('RELDEFINESBYPROPERTIES',guid(),'$','$','$',lista([id]),p)
  }
  function forma(tipo,entita,colore){
    tinta(entita,colore)
    const rappresentazione=r('SHAPEREPRESENTATION',contesto,tipo==='Curve3D'?"'Axis'":"'Body'",stringa(tipo),lista([entita]))
    return r('PRODUCTDEFINITIONSHAPE','$','$',lista([rappresentazione]))
  }
  function estruso({points,z,h},colore){
    const ps=points.map(p=>punto(p.x,p.y))
    const profilo=r('ARBITRARYCLOSEDPROFILEDEF','.AREA.','$',r('POLYLINE',lista([...ps,ps[0]])))
    return forma('SweptSolid',r('EXTRUDEDAREASOLID',profilo,quota(z),su,reale(h)),colore)
  }
  function superficie(i){
    const index=new Map(),tri=[]
    for(const f of triangoli(facce(i)))tri.push(lista(f.map(p=>{
      if(!index.has(p))index.set(p,index.size+1)
      return index.get(p)
    })))
    const v=r('CARTESIANPOINTLIST3D',lista([...index.keys()].map(p=>vettore(p.x,p.y,p.z))))
    return forma('Tessellation',r('TRIANGULATEDFACESET',v,'$',i.kind==='mesh'?'.T.':'.F.',lista(tri),'$'),i.color)
  }
  const livelli=[]
  for(const {livello,oggetti,profili} of dati){
    const pos=r('LOCALPLACEMENT',base,quota(livello.z))
    const piano=r('BUILDINGSTOREY',guid(),'$',stringa(livello.name),'$','$',pos,'$','$','.ELEMENT.',reale(livello.z))
    livelli.push(piano)
    const elenco=[]
    function elemento(classe,i,geo,...altro){
      const local=r('LOCALPLACEMENT',pos,origine)
      const id=r(classe,guid(),'$',stringa(nome(i)),'$','$',local,geo,...altro)
      if(classe!=='OPENINGELEMENT')elenco.push(id)
      return id
    }
    for(const i of oggetti){
      let id
      if(i.kind==='wall'){
        const corpo=estruso({points:profili.spigoli(i),h:i.h,z:baseZ(i)},i.color)
        id=elemento('WALL',i,corpo,stringa(i.id),'.NOTDEFINED.')
        for(const o of i.openings){
          const foro=estruso({points:rettangolo(i,o,i.t+.04),z:baseZ(i)+(o.sill||0),h:o.h})
          const vano=elemento('OPENINGELEMENT',{kind:'void'},foro,stringa(o.id),'.OPENING.')
          r('RELVOIDSELEMENT',guid(),'$','$','$',id,vano)
          if(o.kind==='void')continue
          const porta=o.kind==='door',geo=estruso(infisso(i,o),porta?'#ae805e':'#aed4e2')
          const inf=elemento(porta?'DOOR':'WINDOW',o,geo,stringa(o.id),reale(o.h),reale(o.w),
            porta?'.DOOR.':'.WINDOW.','.NOTDEFINED.','$')
          r('RELFILLSELEMENT',guid(),'$','$','$',vano,inf)
        }
      }else if(i.kind==='path'){
        const linea=r('POLYLINE',lista(i.points.map(p=>punto(p.x,p.y,p.z||0))))
        id=elemento('ANNOTATION',i,forma('Curve3D',linea,i.color))
      }else{
        const pav=i.kind==='floor'
        const geo=pav||i.kind==='solid'&&i.h>0?estruso({points:i.points,h:i.h,z:baseZ(i)},i.color):superficie(i)
        id=elemento(pav?'SLAB':'BUILDINGELEMENTPROXY',i,geo,stringa(i.id),pav?'.FLOOR.':'.NOTDEFINED.')
      }
      proprieta(id,i)
    }
    if(elenco.length)r('RELCONTAINEDINSPATIALSTRUCTURE',guid(),'$','$','$',lista(elenco),piano)
  }
  aggrega(edificio,livelli)
  const data=new Date().toISOString().slice(0,19)
  return new Blob(['ISO-10303-21;\nHEADER;\n', "FILE_DESCRIPTION(('ViewDefinition [CoordinationView]'),'2;1');\n",
    "FILE_NAME('ARTECNA.ifc','"+data+"',('ARTECNA'),('ARTECNA'),'Quaderno 3D','ARTECNA OS','');\n",
    "FILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n",righe.join('\n'),'\nENDSEC;\nEND-ISO-10303-21;\n'],{type:'application/x-step'})
}

// Negli scambi geometrici il contorno è già forato. Due prismi diversi per architrave
// e sottodavanzale evitano di ricoprire anche i vani senza infisso.
function prismi(w,profili){
  const L=dist(w.a,w.b),corners=profili.spigoli(w),p=asse(w)
  const bordo=(s,sign)=>s===0?corners[sign>0?0:3]:s===L?corners[sign>0?1:2]:p(s,sign*w.t/2)
  const out=[]
  function parte(a,b,z,H){
    if(b-a<1e-8||H-z<1e-8)return
    out.push({kind:'solid',z:baseZ(w)+z,h:H-z,points:[bordo(a,-1),bordo(b,-1),bordo(b,1),bordo(a,1)]})
  }
  let x=0
  for(const o of [...w.openings].sort((a,b)=>a.at-b.at)){
    const a=o.at-o.w/2,b=o.at+o.w/2,z=o.sill||0
    parte(x,a,0,w.h);parte(a,b,0,z);parte(a,b,z+o.h,w.h)
    x=b
  }
  parte(x,L,0,w.h)
  return out
}

// Coordinate assolute in metri, Z verso l'alto. Ogni oggetto ha i propri
// indici a base zero. Conserva anche le facce senza diagonali per SketchUp.
export function geometriaScambio(scene,{conservaFacce=false}={}){
  return piani(scene).map(({livello,oggetti,profili})=>{
    const elementi=[]
    function aggiungi(i,corpi,fase,owner=i.id){
      const indici=new Map(),vertici=[],poligoni=[],tri=[],linee=[]
      function indice({x,y,z=0}){
        const punto=conservaFacce?{x,y,z:z+livello.z}:{x:+metri(x),y:+metri(y),z:+metri(z+livello.z)}
        if(![punto.x,punto.y,punto.z].every(Number.isFinite))throw Error('Sono presenti coordinate non valide.')
        const k=punto.x+','+punto.y+','+punto.z
        if(!indici.has(k))indici.set(k,vertici.push(punto)-1)
        return indici.get(k)
      }
      if(i.kind==='path'){
        const ids=i.points.map(indice)
        for(let j=1;j<ids.length;j++)if(ids[j-1]!==ids[j])linee.push([ids[j-1],ids[j]])
      }else if(conservaFacce&&(i.kind==='mesh'||i.kind==='face')){
        // In SKP le facce concave sono ammesse. Se divise in triangoli
        // possono perdere i vertici intermedi condivisi con una faccia vicina.
        for(const faccia of facce(i))poligoni.push(faccia.map(indice))
      }else{
        for(const corpo of corpi)for(const faccia of facce(corpo))for(const parte of convexParts(faccia)){
          const ids=parte.map(indice),prima=tri.length
          // Nei rilievi possono esserci punti intermedi sullo stesso lato.
          for(let j=2;j<ids.length;j++){
            const t=[ids[0],ids[j-1],ids[j]]
            const [a,b,c]=t.map(k=>vertici[k])
            const u=b.x-a.x,v=b.y-a.y,w=b.z-a.z,x=c.x-a.x,y=c.y-a.y,z=c.z-a.z
            if(Math.hypot(v*z-w*y,w*x-u*z,u*y-v*x)>1e-14)tri.push(t)
          }
          if(tri.length>prima)poligoni.push(ids)
        }
      }
      if(!poligoni.length&&!linee.length)return
      const base={wall:'#efede4',floor:'#dfc39f',door:'#ae805e',window:'#aed4e2',path:'#124d76'}
      const colore=i.color||i.frameColor||finishes[i.material||i.frameFinish]?.[1]||base[i.kind]||'#a7c3d6'
      if(!/^#[0-9a-f]{6}$/i.test(colore))throw Error('Colore non valido nel disegno.')
      elementi.push({...(conservaFacce?{source:i,owner}:{}),nome:nome(i),fase:fasi[fase||'existing'],colore,vertici,facce:poligoni,triangoli:tri,linee})
    }
    for(const i of oggetti){
      if(i.kind!=='wall')aggiungi(i,[i],i.phase)
      else{
        aggiungi(i,prismi(i,profili),i.phase)
        for(const o of i.openings)if(o.kind!=='void')
          aggiungi(o,[{kind:'solid',...infisso(i,o)}],i.phase,i.id)
      }
    }
    return {nome:livello.name,z:livello.z,oggetti:elementi}
  })
}
// In COLLADA 1.4.1 anche gli attributi name sono NCName, senza spazi o
// punteggiatura libera. Gli identificativi XML non derivano dai nomi utente.
const nomeDAE=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .replace(/[^a-zA-Z0-9_-]+/g,'_').replace(/^(?![a-zA-Z_])/,'_')

export function esportaDAE(scene){
  const piani=geometriaScambio(scene)
  const effetti=[],materiali=[],geometrie=[],nodi=[],colori=new Map()
  function materiale(hex){
    if(colori.has(hex))return colori.get(hex)
    const id='m'+(colori.size+1)
    const rgb=[1,3,5].map(k=>metri(parseInt(hex.slice(k,k+2),16)/255)).join(' ')
    effetti.push(`<effect id="${id}-fx"><profile_COMMON><technique sid="common"><lambert>`+
      `<diffuse><color>${rgb} 1</color></diffuse></lambert></technique></profile_COMMON></effect>`)
    materiali.push(`<material id="${id}" name="Colore_${hex.slice(1)}"><instance_effect url="#${id}-fx"/></material>`)
    colori.set(hex,id)
    return id
  }
  for(const [j,piano] of piani.entries()){
    nodi.push(`<node id="p${j}" name="${nomeDAE(piano.nome)}">`)
    for(const o of piano.oggetti){
      const id='g'+(geometrie.length+1),mat=materiale(o.colore)
      const nome=nomeDAE(o.nome+'_'+o.fase),n=o.vertici.length
      const pos=o.vertici.map(p=>[p.x,p.y,p.z].join(' ')).join(' ')
      const tipo=o.linee.length?'lines':'triangles',celle=o.linee.length?o.linee:o.triangoli
      geometrie.push(`<geometry id="${id}" name="${nome}"><mesh><source id="${id}-pos">`+
        `<float_array id="${id}-xyz" count="${3*n}">${pos}</float_array>`+
        `<technique_common><accessor source="#${id}-xyz" count="${n}" stride="3">`+
        '<param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/>'+
        '</accessor></technique_common></source>'+
        `<vertices id="${id}-v"><input semantic="POSITION" source="#${id}-pos"/></vertices>`+
        `<${tipo} count="${celle.length}" material="${mat}"><input semantic="VERTEX" source="#${id}-v" offset="0"/>`+
        `<p>${celle.map(f=>f.join(' ')).join(' ')}</p></${tipo}></mesh></geometry>`)
      nodi.push(`<node id="n-${id}" name="${nome}"><instance_geometry url="#${id}">`+
        `<bind_material><technique_common><instance_material symbol="${mat}" target="#${mat}"/>`+
        '</technique_common></bind_material></instance_geometry></node>')
    }
    nodi.push('</node>')
  }
  if(!geometrie.length)throw Error('Inserisci prima una geometria.')
  const data=new Date().toISOString()
  return new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n',
    '<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">',
    '<asset><contributor><authoring_tool>ARTECNA OS</authoring_tool></contributor>',
    `<created>${data}</created><modified>${data}</modified><unit meter="1" name="meter"/><up_axis>Z_UP</up_axis></asset>`,
    '<library_effects>',effetti.join('\n'),'</library_effects>',
    '<library_materials>',materiali.join('\n'),'</library_materials>',
    '<library_geometries>',geometrie.join('\n'),'</library_geometries>',
    `<library_visual_scenes><visual_scene id="scena" name="${nomeDAE(scene.name||'Quaderno 3D')}">`,
    nodi.join('\n'),'</visual_scene></library_visual_scenes>',
    '<scene><instance_visual_scene url="#scena"/></scene></COLLADA>'],{type:'model/vnd.collada+xml'})
}

const layerName=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'_').slice(0,48).toUpperCase()
export function esportaDXF(scene){
  const dati=piani(scene),layers=new Map([['0',7]]),entita=[]
  let handle=255
  const chiave=()=>String((++handle).toString(16)).toUpperCase()
  const coord=({x,y,z=0},j,h)=>[10+j,metri(x),20+j,metri(y),30+j,metri(z+h)]
  for(const [j,{livello,oggetti,profili}] of dati.entries()){
    const layer=i=>{
      const nome='P'+(j+1)+'_'+layerName(livello.name)+'_'+layerName(nomi[i.kind])+'_'+layerName(fasi[i.phase||'existing'])
      layers.set(nome,i.phase==='new'?1:i.phase==='demo'?2:7)
      return nome
    }
    function inizio(tipo,l){
      entita.push(0,tipo,5,chiave(),100,'AcDbEntity',8,l)
    }
    function solido(i,l){
      for(const f of triangoli(facce(i),true)){
        inizio('3DFACE',l)
        entita.push(100,'AcDbFace')
        for(let k=0;k<4;k++)entita.push(...coord(f[k]||f[2],k,livello.z))
      }
    }
    for(const i of oggetti){
      const l=layer(i)
      if(i.kind==='path'){
        inizio('POLYLINE',l)
        entita.push(100,'AcDb3dPolyline',66,1,10,0,20,0,30,0,70,8)
        for(const p of i.points){
          inizio('VERTEX',l)
          entita.push(100,'AcDbVertex',100,'AcDb3dPolylineVertex',...coord(p,0,livello.z),70,32)
        }
        inizio('SEQEND',l)
      }else if(i.kind==='wall'){
        for(const prisma of prismi(i,profili))solido(prisma,l)
        for(const o of i.openings)if(o.kind!=='void')
          solido({kind:'solid',...infisso(i,o)},layer({...o,phase:i.phase}))
      }else solido(i,l)
    }
  }
  const tabelle=[0,'TABLE',2,'LTYPE',5,chiave(),100,'AcDbSymbolTable',70,1,
    0,'LTYPE',5,chiave(),100,'AcDbSymbolTableRecord',100,'AcDbLinetypeTableRecord',
    2,'CONTINUOUS',70,0,3,'Solid line',72,65,73,0,40,0,0,'ENDTAB',
    0,'TABLE',2,'LAYER',5,chiave(),100,'AcDbSymbolTable',70,layers.size]
  for(const [n,c] of layers)tabelle.push(0,'LAYER',5,chiave(),100,'AcDbSymbolTableRecord',100,'AcDbLayerTableRecord',
    2,n,70,0,62,c,6,'CONTINUOUS')
  const testa=[0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,6,9,'$MEASUREMENT',70,1,
    9,'$HANDSEED',5,chiave(),0,'ENDSEC',0,'SECTION',2,'TABLES',...tabelle,0,'ENDTAB',0,'ENDSEC',
    0,'SECTION',2,'BLOCKS',0,'ENDSEC',0,'SECTION',2,'ENTITIES']
  return new Blob([testa.join('\r\n'),'\r\n',entita.join('\r\n'),'\r\n0\r\nENDSEC\r\n0\r\nEOF\r\n'],{type:'application/dxf'})
}
