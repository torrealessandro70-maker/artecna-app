import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { openFixture, uuid } from './fixture-autorizzazioni-reali.mjs'

test('dichiarazioni cumulative: autorizzazioni reali, atomicità e nessun pagamento inventato', async t => {
  const db = await openFixture(); let serial = 800
  try {
    await db.admin.query(fs.readFileSync('supabase/migrations/20261128000200_quadratura_storici_notifiche.sql','utf8'))
    await db.resetIntegrated()
    for (const file of ['20261128000300_incassi_indipendenti_impresa.sql','20261129000100_dichiarazioni_incassi_cumulative.sql']) await db.admin.query(fs.readFileSync('supabase/migrations/'+file,'utf8'))
    await t.test('migrazione: rollback prima del COMMIT, LF/CRLF e nessuna riclassificazione',async()=>{
      const source=fs.readFileSync('supabase/migrations/20261128000300_incassi_indipendenti_impresa.sql','utf8'),a=source.indexOf('CREATE FUNCTION public.conferma_incassi_impresa('),b=source.indexOf('END $$;',a)+7,old=source.slice(a,b).replace('CREATE FUNCTION','CREATE OR REPLACE FUNCTION')
      const sql=fs.readFileSync('supabase/migrations/20261129000100_dichiarazioni_incassi_cumulative.sql','utf8'),rows=(await db.admin.query('SELECT to_jsonb(f) x FROM public.fatture_emesse f ORDER BY id')).rows
      for(const ending of ['\n','\r\n']){
        await db.admin.query(old)
        const transported=sql.replaceAll('\r\n','\n').replaceAll('\n',ending)
        await assert.rejects(db.admin.query(transported.replace(/COMMIT;\s*$/,()=>"DO $$ BEGIN RAISE EXCEPTION 'LOCAL_ROLLBACK_PROBE'; END $$; COMMIT;")),e=>e.message==='LOCAL_ROLLBACK_PROBE')
        await db.admin.query('ROLLBACK')
        await db.admin.query(transported)
        assert.deepEqual((await db.admin.query('SELECT to_jsonb(f) x FROM public.fatture_emesse f ORDER BY id')).rows,rows)
        const result=await db.admin.query(fs.readFileSync('supabase/diagnostics/dichiarazioni-incassi/postcheck.sql','utf8'));assert.equal(result.find(r=>r.rows[0]?.corpo_conforme!==undefined).rows[0].corpo_conforme,true)
      }
    })
    const imp=(await db.user.query('SELECT public.leggi_imprese_contabili() x')).rows[0].x[0].id
    const snapshot=async()=> (await db.user.query("SELECT public.leggi_incassi_impresa($1,'1900-01-01','2999-12-31') x",[imp])).rows[0].x
    const call=async(ops,req=uuid(serial++),fp)=> (await db.user.query('SELECT public.conferma_incassi_impresa($1,$2,$3,$4,true) x',[req,imp,JSON.stringify(ops),fp??(await snapshot()).impronta])).rows[0].x
    const declaration=(amount='5000.00')=>({fattura:uuid(5),stato:amount==='5000.00'?'interamente_incassata':'parzialmente_incassata',documentata:false,quota:amount})
    const before=(await db.admin.query('SELECT to_jsonb(a) x FROM public.acconti_cantiere a ORDER BY id')).rows
    const payments=(await snapshot()).pagamenti
    await t.test('senza banca, identità e data: dichiarazione reale, idempotenza, nessuna quota creata',async()=>{
      const fp=(await snapshot()).impronta,req=uuid(serial++),op=declaration(),result=await call([op],req,fp)
      assert.deepEqual(await call([op],req,fp),result)
      const s=await snapshot(),f=s.fatture.find(f=>f.id===uuid(5))
      assert.equal(Number(f.dichiarazione.importo_cumulativo),5000);assert.equal(f.dichiarazione.data_effettiva,null);assert.equal(f.dichiarazione.documentata,false)
      assert.equal(f.quote.length,0);assert.deepEqual(s.pagamenti,payments)
    })
    await t.test('parziale e successiva prova: stesso incasso, cumulativi sovrapposti mai sommati',async()=>{
      await call([declaration('1000.00')]);assert.equal(Number((await snapshot()).fatture.find(f=>f.id===uuid(5)).dichiarazione.importo_cumulativo),1000)
      const op={...declaration(),documentata:true,quota_id:uuid(serial++),pagamento:uuid(81),verifica_identita_storica:true,cliente:{identificativo:'CF:RSSMRA80A01H501U',fonte:'Documento cliente sintetico',verificato:true}}
      await call([op]);const s=await snapshot();assert.equal(s.pagamenti.length,payments.length);assert.equal(s.fatture.find(f=>f.id===uuid(5)).quote.filter(q=>!q.revocata).length,1)
    })
    await t.test('concorrenza e errore di lotto non producono aggiornamenti parziali',async()=>{
      const old=await snapshot();await assert.rejects(call([{fattura:uuid(6),stato:'da_verificare',documentata:false,quota:'0'},declaration()],uuid(serial++),old.impronta))
      assert.deepEqual((await snapshot()).fatture,old.fatture)
      await assert.rejects(call([{fattura:uuid(6),stato:'da_verificare',documentata:false,quota:'0'}],uuid(serial++),'0'.repeat(64)),e=>e.code==='40001')
    })
    await t.test('nessuna esposizione anonima o tra imprese',async()=>{
      for(const client of [db.anon,db.other])await assert.rejects(client.query('SELECT public.leggi_incassi_impresa($1,current_date,current_date)',[imp]),e=>e.code==='42501')
      assert.deepEqual((await db.admin.query('SELECT to_jsonb(a) x FROM public.acconti_cantiere a ORDER BY id')).rows,before)
    })
  } finally { await db.close() }
})
