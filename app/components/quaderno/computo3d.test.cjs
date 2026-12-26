/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguiti da Node */
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const ts=require('typescript')
const ExcelJS=require('exceljs')
const library=import('../../../public/quaderno-3d/v1/editor/catalogo.js')
const project=import('../../../public/quaderno-3d/v1/editor/project.js')
const calculations=import('../../../public/quaderno-3d/v1/editor/computo.js')
const workbook=import('../../../public/quaderno-3d/v1/editor/computo-xlsx.js')
const p=(x,y)=>({x,y})

function parser(name){
  const src=fs.readFileSync(path.join(__dirname,'../../engines/document-parser',name+'.ts'),'utf8')
  const {outputText}=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  const exports={}
  new Function('exports','require',outputText)(exports,id=>id.startsWith('.')?parser(id):require(id))
  return exports
}

test('Libreria 3D · oggetti validi anche ai limiti dimensionali e identificativi nuovi',async()=>{
  const {catalogo,creaOggetto}=await library
  const {check}=await project
  const seen=new Set()
  assert(catalogo.length>=17)
  for(const entry of catalogo)for(const index of [2,3,4]){
    const data=Object.fromEntries(entry.fields.map(f=>[f[0],f[index]]))
    const result=creaOggetto(entry.key,data)
    assert.equal(check(result),'',entry.key)
    for(const i of result.items){
      assert(!seen.has(i.id));seen.add(i.id)
    }
  }
  assert.throws(()=>creaOggetto('trave',{w:0}))
  assert.throws(()=>creaOggetto('scala',{n:2.5}))
  assert.throws(()=>creaOggetto('tetto',{z:Infinity}))
  assert.throws(()=>creaOggetto('nessuno'))
})

test('Libreria 3D · scale e falde hanno le quote e i volumi previsti',async()=>{
  const {creaOggetto}=await library
  const {compute}=await calculations
  const stairs=creaOggetto('scala',{w:1.2,d:3.6,h:2.7,n:15,z:1})
  assert.equal(stairs.items.length,15)
  assert.equal(stairs.items[0].z,1)
  assert(Math.abs(stairs.items.at(-1).h-2.7)<1e-8)
  const roof=creaOggetto('tetto',{w:6,d:4,h:1,s:.2,z:3})
  assert(Math.abs(compute(roof).stats.solids-4.8)<1e-9)
  assert.equal(Math.max(...roof.items.flatMap(i=>i.vertices.map(v=>v.z))),4.2)
})

const sample={name:'Sala',items:[
  {kind:'wall',id:'w',a:p(0,0),b:p(3,4),h:3,t:.2,openings:[
    {kind:'door',at:1,w:1,h:2,sill:0},{kind:'window',at:3,w:1.5,h:1,sill:1}
  ]},
  {kind:'floor',points:[p(0,0),p(4,0),p(4,3),p(0,3)],h:.1,material:'pietra'},
  {kind:'path',points:[p(0,0),p(0,3),p(4,3)]},
  {kind:'solid',h:0,points:[p(0,0),p(1,0),p(1,1)]}
]}
test('Computo 3D · detrae i vani e conserva le misure di piani e linee senza inventare prezzi',async()=>{
  const {compute}=await calculations
  const blank=compute(sample)
  assert.equal(blank.quoted,0)
  assert(blank.rows.every(r=>r.amount===null&&r.price===null))
  const result=compute(sample,{pareti:5.25,pavimento_pietra:12.15,tracciato:0})
  assert.equal(result.stats.gross,15)
  assert.equal(result.stats.openings,3.5)
  assert.equal(result.stats.net,11.5)
  assert.equal(result.stats.faces,.5)
  assert.equal(result.stats.paths,7)
  const byId=Object.fromEntries(result.rows.map(r=>[r.id,r]))
  assert.equal(byId.pareti.quantity,23)
  assert.equal(byId.battiscopa.quantity,8)
  assert.equal(byId.muratura.quantity,2.3)
  assert.equal(byId.pavimento_pietra.quantity,12)
  assert.equal(result.quoted,3)
  assert.equal(result.total,266.55)
})

test('Computo 3D · quantità del gruppo e dei materiali sono alternative',async()=>{
  const {compute}=await calculations
  const {creaOggetto}=await library
  const data=creaOggetto('tavolo')
  data.meta={groups:[{id:'uno',ids:data.items.map(o=>o.id)}]}
  const prices={oggetto_tavolo:120,volume_metallo:34,volume_rovere:124}
  const grouped=compute(data,prices)
  assert.equal(grouped.total,120)
  assert.equal(grouped.rows.length,1)
  const parts=compute(data,prices,{byMaterial:true})
  assert(parts.total>0&&parts.total<120)
  assert(!parts.rows.some(r=>r.id==='oggetto_tavolo'))
  data.items.shift()
  assert.equal(compute(data,prices).stats.objects,0)
})

test('Computo 3D · codici, quantità, subtotali e campi vuoti nel lettore Excel di ARTECNA',async()=>{
  const {compute,tabellaComputo,csvComputo}=await calculations
  const {excel}=await workbook
  const {parseExcelDocument}=parser('excel')
  for(const prices of [{},{pareti:10.23,pavimento_pietra:11.2}]){
    const c=compute(sample,prices)
    const bytes=excel(tabellaComputo(c))
    const wb=new ExcelJS.Workbook()
    await wb.xlsx.load(bytes)
    const sheet=wb.getWorksheet('Computo')
    assert.match(sheet.getCell('F2').formula,/ROUND\(D2\*E2,2\)/)
    assert(sheet.getCell('F'+(c.rows.length+2)).formula.includes('SUM'))
    const report=await parseExcelDocument(new File([bytes],'Computo.xlsx'))
    const rows=report.rows.filter(r=>r.rowType==='voce')
    assert.equal(rows.length,c.rows.length)
    for(const [k,r] of c.rows.entries()){
      assert.equal(rows[k].descrizione,r.description)
      assert.equal(rows[k].quantita,r.quantity)
      assert.equal(rows[k].prezzoUnitario??null,r.price)
      assert.equal(rows[k].totale??null,r.amount)
    }
    assert.equal(csvComputo(c).split('\r\n').length,rows.length+2)
  }
})
