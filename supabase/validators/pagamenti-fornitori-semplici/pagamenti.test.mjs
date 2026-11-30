import fs from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {openFixture} from './fixture.mjs'
test('supplier declarations preserve real guards, existing registry and atomic cumulative semantics', {timeout:240000}, async()=>{
 const db=await openFixture()
 try {
  const q=(s,a)=>db.admin.query(s,a),u=()=>randomUUID(),ids=['10000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003']
  for(const [i,id] of ids.entries())await q('INSERT INTO public.fatture_fornitori(id,fornitore,numero_fattura,data_fattura,importo_totale,tipo_documento) VALUES($1,$2,$3,$4,$5,$6)',[id,'Fornitore sintetico',String(i+1),i===2?'2025-01-01':'2026-01-01',i===1?-10:100,i===1?'TD04':'TD01'])
  for(let i=0;i<3;i++)await q("INSERT INTO public.pagamenti_fornitori(fornitore_nome,importo_pagato) VALUES('Storico non attribuito',10)")
  const before=(await q('SELECT to_jsonb(d) r FROM public.pagamenti_fornitori d ORDER BY id')).rows
  const migration=fs.readFileSync('supabase/migrations/20261130000100_dichiarazioni_pagamenti_fornitori.sql','utf8')
  const failure=migration.replace(' IF EXISTS(\n  (SELECT fonte'," RAISE EXCEPTION 'SYNTHETIC_ROLLBACK';\n IF EXISTS(\n  (SELECT fonte")
  assert.notEqual(failure,migration)
  await assert.rejects(q(failure),{code:'P0001'});await q('ROLLBACK')
  assert.equal((await q("SELECT count(*)::int n FROM pg_attribute WHERE attrelid='public.pagamenti_fornitori'::regclass AND attname='dichiarazione_titolare' AND NOT attisdropped")).rows[0].n,0)
  await q(migration)
  assert.deepEqual((await q("SELECT to_jsonb(d)-'dichiarazione_titolare' r FROM public.pagamenti_fornitori d ORDER BY id")).rows,before)
  const call=(client,request,ops)=>client.query('SELECT public.dichiara_pagamenti_fornitori($1,$2) result',[request,JSON.stringify(ops)])
  const op=(id,stato='interamente_pagata',cumulativo='100.00',revisione=null)=>({fattura:id,stato,cumulativo,revisione,totale:'100.00'})
  await assert.rejects(call(db.other,u(),[op(ids[0])]),{code:'42501'})
  await assert.rejects(call(db.anon,u(),[op(ids[0])]))
  const creditXml=u()
  await q("INSERT INTO public.fatture_fornitori(id,fornitore,numero_fattura,data_fattura,importo_totale,tipo_documento,xml_testo) VALUES($1,'Fixture','NC','2026-01-01',100,'fattura','<FatturaElettronica><FatturaElettronicaBody><DatiGenerali><DatiGeneraliDocumento><TipoDocumento>TD04</TipoDocumento></DatiGeneraliDocumento></DatiGenerali></FatturaElettronicaBody></FatturaElettronica>')",[creditXml])
  await assert.rejects(call(db.user,u(),[op(creditXml)]),{code:'22023'})
  assert.equal((await q('SELECT count(*)::int n FROM public.pagamenti_fornitori WHERE fattura_id=$1',[creditXml])).rows[0].n,0)
  const request=u(),first=op(ids[0],'parzialmente_pagata','40.00')
  await call(db.user,request,[first]);await call(db.user,request,[first])
  const d=(await q('SELECT * FROM public.pagamenti_fornitori WHERE fattura_id=$1',[ids[0]])).rows[0]
  assert.equal(d.revisione_debito,'1');assert.equal(d.importo_pagato,null);assert.equal(d.data_scadenza,null);assert.equal(d.verificato_at,null);assert.equal(d.dichiarazione_titolare.cumulativo,40)
  await assert.rejects(call(db.user,request,[{...first,cumulativo:'50.00'}]),{code:'PT409'})
  await assert.rejects(call(db.user,u(),[op(ids[0],'interamente_pagata','100.00',0)]),{code:'PT409'})
  await call(db.user,u(),[op(ids[0],'interamente_pagata','100.00',1)])
  assert.equal((await q('SELECT count(*)::int n FROM public.pagamenti_fornitori WHERE fattura_id=$1',[ids[0]])).rows[0].n,1)
  const failed=u();await assert.rejects(call(db.user,failed,[op(ids[2]),{...op(ids[1]),totale:'-10.00'}]))
  assert.equal((await q('SELECT count(*)::int n FROM public.pagamenti_fornitori WHERE fattura_id=$1',[ids[2]])).rows[0].n,0)
  const concurrent=await db.connect('authenticated')
  const outcomes=await Promise.allSettled([call(db.user,u(),[op(ids[2])]),call(concurrent,u(),[op(ids[2])])])
  assert.equal(outcomes.filter(r=>r.status==='fulfilled').length,1)
  assert.equal(outcomes.find(r=>r.status==='rejected').reason.code,'PT409')
  assert.equal((await q('SELECT count(*)::int n FROM public.pagamenti_fornitori WHERE fattura_id=$1',[ids[2]])).rows[0].n,1)
  await assert.rejects(db.user.query("UPDATE public.pagamenti_fornitori SET dichiarazione_titolare='{}'"),{code:'42501'})
  assert.deepEqual((await q("SELECT to_jsonb(d)-'dichiarazione_titolare' r FROM public.pagamenti_fornitori d WHERE fattura_id IS NULL ORDER BY id")).rows,before)
  assert.equal((await q('SELECT signature=artecna_distruzione.hard_delete_catalog() ok FROM artecna_distruzione.hard_delete_catalog_expected')).rows[0].ok,true)
  const linked=[]
  for(const [i,total] of [57.72,81.80,100.91].entries()) {
    const invoice=u();await q("INSERT INTO public.fatture_fornitori(id,fornitore,numero_fattura,data_fattura,importo_totale,tipo_documento) VALUES($1,'Fornitore sintetico',$2,'2026-10-01',$3,'fattura')",[invoice,'linked-'+i,total])
    const existing=(await db.user.query('SELECT public.registra_debito_fornitore($1,NULL) id',[invoice])).rows[0].id
    linked.push({invoice,existing,total})
  }
  await call(db.user,u(),linked.map(r=>({...op(r.invoice),totale:r.total.toFixed(2),cumulativo:r.total.toFixed(2),revisione:0})))
  for(const r of linked) {
    const rows=(await q('SELECT * FROM public.pagamenti_fornitori WHERE fattura_id=$1',[r.invoice])).rows
    assert.equal(rows.length,1);assert.equal(rows[0].id,r.existing);assert.equal(rows[0].importo_pagato,null);assert.equal(rows[0].data_scadenza,null)
    assert.equal(rows[0].dichiarazione_titolare.cumulativo,r.total);assert.equal(rows[0].dichiarazione_titolare.data_effettiva,null)
  }
 } finally { await db.close() }
})

