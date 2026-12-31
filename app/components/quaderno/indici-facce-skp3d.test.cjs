/* eslint-disable @typescript-eslint/no-require-imports -- Test eseguiti con Node. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let partiSKP
before(async()=>{
  ;({partiSKP}=await import('../../../public/quaderno-3d/v1/editor/parti-skp.js'))
})
const base=[[0,0],[1,0],[1,1],[0,1]].map(([x,y])=>({x,y,z:0}))

test('SKP · indici e verso dopo riordino di due gusci coincidenti preceduti da un tracciato',()=>{
  const vertices=[...base,...base.map(p=>({...p,z:1}))]
  // La base e un fianco del primo guscio sono rivolti verso l'interno.
  const cube=[[1,2,3,0],[4,5,6,7],[0,1,5,4],[5,6,2,1],[2,3,7,6],[3,0,4,7]]
  const faces=[...cube,...cube.map(f=>f.slice().reverse())]
  const maps=[]
  const {items}=partiSKP({vertices,faces,paths:[base.slice(0,2)]},(...args)=>maps.push(args))
  assert.deepEqual(items.map(i=>i.kind),['path','mesh','mesh'])
  assert.equal(maps.length,2)
  for(const [j,[item,indices,reversed]] of maps.entries()){
    assert.equal(item,items[j+1])
    assert.deepEqual(indices.slice().sort((a,b)=>a-b),cube.map((_,k)=>6*j+k))
    for(const [k,f] of item.faces.entries()){
      const i=indices[k],points=faces[i].map(v=>vertices[v])
      assert.equal(reversed[k],[0,3,7,8,10,11].includes(i))
      assert.deepEqual(f.map(v=>item.vertices[v]),reversed[k]?points.reverse():points)
    }
  }
})

test('SKP · unisce i triangoli complanari solo se anche i materiali coincidono',()=>{
  const part={vertices:base,faces:[[0,1,2],[0,2,3]],colors:['#112233','#112233']}
  assert.equal(partiSKP(part).items.length,1)
  function mappa(materialKeys){
    const result=[]
    partiSKP({...part,materialKeys},(item,indices,reversed)=>result.push([item.points.length,indices,reversed]))
    return result
  }
  assert.deepEqual(mappa([1,1]),[[4,[0],[false]]])
  assert.deepEqual(mappa([1,2]),[[3,[0],[false]],[3,[1],[false]]])
  part.faces[1].reverse()
  assert.deepEqual(mappa([1,2]),[[3,[0],[false]],[3,[1],[true]]])
})

test('SKP · nessuna assegnazione prima della convalida finale',()=>{
  const vertices=base.map(p=>({...p,x:p.x+201})),calls=[]
  assert.throws(()=>partiSKP({vertices,faces:[[0,1,2,3]]},item=>calls.push(item)))
  assert.equal(calls.length,0)
})
