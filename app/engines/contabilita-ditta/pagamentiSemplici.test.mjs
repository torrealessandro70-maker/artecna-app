import {test} from 'node:test'
import a from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
import {createRequire} from 'node:module'
const load=createRequire(import.meta.url)
load.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f)
const {quadroFornitori:q,operazioneFornitore:op}=load('./pagamentiSemplici.ts')
const f={id:'f1',fornitore:'Fixture',numero_fattura:'1',data_fattura:'2026-01-01',importo_totale:100}
const d={id:'d1',fattura_id:'f1',origine_debito:'fattura',importo_totale:100,importo_pagato:30,revisione_debito:1}
test('unknown paid is never inferred from XML, supplier, due date or invoice total',()=>{const r=q([{...f,metodo:'MP05'}],[]);a.equal(r.righe[0].pagato,null);a.equal(r.residuo,null)})
test('cumulative declaration overlaps historical payment instead of adding',()=>{const r=q([f],[{...d,dichiarazione_titolare:{stato:'interamente_pagata',cumulativo:100}}]);a.equal(r.pagato,10000);a.equal(r.dichiarato,7000);a.equal(r.storico,3000);a.equal(r.residuo,0)})
test('partial cumulative updates and subsequent full payment use the same record',()=>{for(const paid of [40,70,100]){const r=q([f],[{...d,dichiarazione_titolare:{stato:paid===100?'interamente_pagata':'parzialmente_pagata',cumulativo:paid}}]);a.equal(r.pagato,paid*100);a.equal(r.storico+r.dichiarato,r.pagato)}})
test('three unlinked legacy records stay separate without guessed supplier matches',()=>{const ds=[1,2,3].map(n=>({...d,id:'legacy'+n,fattura_id:null})),before=JSON.stringify(ds);const r=q([f],ds);a.equal(r.orfani.length,3);a.equal(r.pagato,0);a.equal(JSON.stringify(ds),before)})
test('credit notes, negative documents and refunds cannot be declared as ordinary payments',()=>{for(const o of [{importo_totale:-100},{tipo_documento:'TD04'},{importo_totale:0}])a.throws(()=>op(q([{...f,...o}],[]).righe[0],'interamente_pagata'))})
test('incompatible historical and declared values remain visible and blocked',()=>{for(const x of [{importo_pagato:101},{annullato_at:'2026-01-01'},{dichiarazione_titolare:{cumulativo:20}}]){const r=q([f],[{...d,...x}]).righe[0];a(r.problema);a.equal(r.idonea,false)}})
test('duplicate debts are never consolidated by guessing',()=>a.equal(q([f],[d,{...d,id:'d2'}]).righe[0].idonea,false))
test('year filtering isolates invoice periods from undated payment declarations',()=>{const r=q([f,{...f,id:'f2',data_fattura:'2025-12-31'}],[d],{da:'2026-01-01',a:'2026-12-31'});a.equal(r.righe.length,1);a.equal(r.pagato,3000)})
test('simple full declaration requires no bank details, dates or due date',()=>{const r=op(q([f],[]).righe[0],'interamente_pagata');a.equal(r.cumulativo,'100.00');a.deepEqual(Object.keys(r).sort(),['cumulativo','fattura','revisione','stato','totale'])})
test('partial amount is a cumulative total and validated in cents',()=>{const r=q([f],[d]).righe[0];for(const v of ['', '0','29.99','100','100.01','40.001'])a.throws(()=>op(r,'parzialmente_pagata',v));a.equal(op(r,'parzialmente_pagata','40.00').cumulativo,'40.00')})
test('unpaid and unknown stay distinct without changing originals',()=>{const r=q([f],[]).righe[0];a.equal(op(r,'non_pagata').cumulativo,'0.00');a.equal(op(r,'da_verificare').cumulativo,null);a.equal(f.importo_totale,100)})

test('three linked supplier positions with unknown cumulative are reused, never interpreted as cash or orphans',()=>{
  const cases=[['2026-10-26',57.72],['2026-09-21',81.80],['2026-11-16',100.91]]
  const invoices=cases.map(([date,total],i)=>({...f,id:'linked-invoice-'+i,data_fattura:date,importo_totale:total}))
  const debts=invoices.map((invoice,i)=>({...d,id:'existing-debt-'+i,fattura_id:invoice.id,importo_totale:invoice.importo_totale,importo_pagato:null,data_scadenza:null,verificato_at:null,annullato_at:null,revisione_debito:i+2}))
  const before=JSON.stringify(debts),result=q(invoices,debts)
  a.equal(result.orfani.length,0);a.equal(result.residuo,null);a.equal(result.righe.reduce((n,r)=>n+r.totale,0),24043)
  for(const [i,row] of result.righe.entries()) {
    a.equal(row.pagato,null);a.equal(row.storico,null);a.equal(row.stato,'da_verificare');a.equal(row.debito.id,debts[i].id)
    a.equal(op(row,'interamente_pagata').cumulativo,Number(invoices[i].importo_totale).toFixed(2))
    a.equal(op(row,'interamente_pagata').revisione,i+2)
    a.equal(op(row,'da_verificare').cumulativo,null)
  }
  a.equal(JSON.stringify(debts),before)
})
