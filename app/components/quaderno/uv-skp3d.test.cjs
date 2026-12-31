/* eslint-disable @typescript-eslint/no-require-imports -- File binari di prova costruiti in memoria. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
const {create,createVff,buildPlainPng,faceUvBasis,computeFaceUv}=require('openskp')
let uvFaccia,uvScrittura,leggi,scrivi
before(async()=>{
  const base='../../../public/quaderno-3d/v1/'
  ;({uvFaccia,uvScrittura}=await import(base+'editor/uv-skp.js'))
  ;({parseSkp:leggi}=await import(base+'vendor/lettori/skp-reader.js'))
  ;({create:scrivi}=await import(base+'vendor/lettori/skp.js'))
})
const vertici=ps=>ps.map(([x,y,z])=>({x,y,z}))
const vicino=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b)

for(const crea of [create,createVff]){
  test('SKP '+crea.name+' · texture su due lati dopo rotazione, traslazione, scala e scrittura',()=>{
    const png=buildPlainPng(2,2,[255,0,20,255])
    const dipingi=m=>({
      material:m.addTextureMaterialBytes('Fronte',png,{appliedWidth:3,appliedHeight:4}),
      backMaterial:m.addTextureMaterialBytes('Retro',png,{appliedWidth:5,appliedHeight:2})
    })
    // I primi tre punti del contorno sono allineati.
    const ps=[[12,3,7],[12,7,7],[12,11,7],[12,11,11],[12,3,11]]
    const fronte=[[1,0],[1.5,.5],[2,1],[2,2],[1,1]],retro=[[0,2],[.5,1.5],[1,1],[1,-2],[0,-1]]
    const ancore=uv=>[0,2,4].map(i=>[ps[i],uv[i]])
    const m=crea()
    m.addFace(ps,{...dipingi(m),frontUv:ancore(fronte),backUv:ancore(retro)})
    const letto=leggi(m.toBytes()),f=letto.root.faces[0]
    const spostati=ps.map(([x,y,z])=>[10-2*z,9+x,7+y/2])
    function posa(back){
      const t=letto.materialsById.get(back?f.backMaterialId:f.materialId).texture
      const uv=uvFaccia(f,vertici(ps),t,back)
      assert.equal(uv.length,9)
      return uvScrittura(uv,spostati,t)
    }
    const copia=scrivi(),materiali=dipingi(copia)
    copia.addGroup(g=>g.addFace(spostati,{...materiali,frontUv:posa(false),backUv:posa(true)}))
    const r=leggi(copia.toBytes()),faccia=r.definitions.get(r.root.instances[0].refIdx).faces[0]
    const {xr,yr}=faceUvBasis(faccia.normal)
    for(const back of [false,true]){
      const t=r.materialsById.get(back?faccia.backMaterialId:faccia.materialId).texture
      const matrix=back?faccia.uvTransformBack:faccia.uvTransform
      assert.ok(matrix)
      for(const [j,p] of spostati.entries()){
        const [u,v]=computeFaceUv(p,xr,yr,matrix,t.width,t.height)
        const [x,y]=(back?retro:fronte)[j]
        vicino(u,x)
        vicino(v,y)
      }
    }
  })
}

test('SKP · una texture ereditata dal gruppo resta alla scala originale sulla faccia spostata',()=>{
  const m=scrivi(),t={width:3,height:4}
  const material=m.addTextureMaterialBytes('Tessuto',buildPlainPng(),{appliedWidth:t.width,appliedHeight:t.height})
  const ps=[[0,0,0],[6,0,0],[6,4,0]],spostati=ps.map(([x,y,z])=>[x+20,y+30,z])
  const uv=uvFaccia({normal:[0,0,1]},vertici(ps),t)
  const frontUv=uvScrittura(uv,spostati,t,true)
  m.addGroup(g=>g.addFace(spostati,{frontUv}),{material})
  const r=leggi(m.toBytes()),gruppo=r.root.instances[0],faccia=r.definitions.get(gruppo.refIdx).faces[0]
  assert.equal(faccia.materialId,null)
  const tex=r.materialsById.get(gruppo.materialId).texture
  const {xr,yr}=faceUvBasis(faccia.normal)
  for(const [j,p] of spostati.entries()){
    const [u,v]=computeFaceUv(p,xr,yr,faccia.uvTransform,tex.width,tex.height)
    vicino(u,ps[j][0]/3)
    vicino(v,ps[j][1]/4)
  }
})

test('SKP · i tre ancoraggi di una posa prospettica su piano inclinato coincidono con OpenSKP',()=>{
  const f={normal:[0,-.6,.8],uvTransform:[2,1,.01,0,3,-.03,1,-1,1]}
  const ps=[[4,0,0],[12,0,0],[12,4,3],[4,4,3]],t={width:3,height:7}
  const {xr,yr}=faceUvBasis(f.normal)
  const pins=uvScrittura(uvFaccia(f,vertici(ps),t),ps,t)
  for(const [p,[u,v]] of pins){
    const [x,y]=computeFaceUv(p,xr,yr,f.uvTransform,t.width,t.height)
    vicino(u,x)
    vicino(v,y)
  }
})

test('SKP · posa predefinita e casi privi di tre ancoraggi utilizzabili',()=>{
  const ps=[[2,6,0],[6,6,0],[6,12,0]],vs=vertici(ps),t={width:2,height:3}
  const f={normal:[0,0,-1],uvProjectedBack:true}
  const uv=uvFaccia(f,vs,t)
  assert.deepEqual(uv,[0,-1,2,1,-3,2,2,-3,4])
  assert.equal(uvFaccia(f,vs,null),null)
  assert.equal(uvFaccia(f,vs,t,true),null)
  assert.equal(uvFaccia({...f,uvTransform:Array(9).fill(0)},vs,t),null)
  assert.equal(uvFaccia(f,[vs[0],undefined,vs[2]],t),null)
  assert.equal(uvFaccia(f,[vs[0],vs[1],vs[1]],t),null)
  assert.equal(uvScrittura(uv,ps.slice(0,2)),undefined)
  assert.equal(uvScrittura(uv,[ps[0],ps[1],[8,6,0]]),undefined)
  assert.equal(uvScrittura([0,0,0,1,1,1,2,2,2],ps),undefined)
  assert.equal(uvScrittura(uv,ps,{width:1e-6,height:1e-6}),undefined)
})
