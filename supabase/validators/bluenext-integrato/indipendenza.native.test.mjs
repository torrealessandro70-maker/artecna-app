import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { openFixture, uuid, syntheticXml, hash } from './fixture-autorizzazioni-reali.mjs'

test('incassi d’impresa: PostgreSQL locale, registro unico e isolamento', async t => {
 const db = await openFixture(); let n = 500
 const fresh = () => uuid(n++)
 try {
  await db.admin.query(fs.readFileSync('supabase/migrations/20261128000200_quadratura_storici_notifiche.sql','utf8'))
  await db.resetIntegrated()
  const before = (await db.admin.query('SELECT to_jsonb(f) x FROM public.fatture_emesse f ORDER BY id')).rows
  const migration=fs.readFileSync('supabase/migrations/20261128000300_incassi_indipendenti_impresa.sql','utf8')
  await t.test('errore prima del COMMIT: rollback integrale di schema e storici',async()=>{
   await assert.rejects(db.admin.query(migration.replace(/COMMIT;\s*$/,()=>"DO $$ BEGIN RAISE EXCEPTION 'SYNTHETIC_ROLLBACK_PROBE'; END $$;\nCOMMIT;")),e=>e.message==='SYNTHETIC_ROLLBACK_PROBE')
   await db.admin.query('ROLLBACK');assert.equal((await db.admin.query("SELECT to_regclass('artecna_contabilita.imprese_contabili') x")).rows[0].x,null)
   assert.deepEqual((await db.admin.query('SELECT to_jsonb(f) x FROM public.fatture_emesse f ORDER BY id')).rows,before)
  })
  await t.test('gate delle 18 impronte rifiuta una variazione dei SAL e ne esegue rollback',async()=>{
   await assert.rejects(db.admin.query(migration.replace('-- BEGIN POSTCHECK PRESERVAZIONE 18',()=>"UPDATE public.sal_lavorazioni SET importo_maturato=importo_maturato+0.01;\n-- BEGIN POSTCHECK PRESERVAZIONE 18")),e=>e.message==='STOP_PRESERVAZIONE_18_INDIPENDENZA')
   await db.admin.query('ROLLBACK');assert.equal((await db.admin.query("SELECT to_regclass('artecna_contabilita.imprese_contabili') x")).rows[0].x,null)
  })
  const pre=await db.admin.query(fs.readFileSync('supabase/diagnostics/incassi-indipendenti/precheck.sql','utf8'))
  assert.equal(pre.filter(r=>r.command==='COMMIT').length,0);assert.equal(pre.filter(r=>r.command==='ROLLBACK').length,1)
  await db.admin.query(migration)
  const post=await db.admin.query(fs.readFileSync('supabase/diagnostics/incassi-indipendenti/postcheck.sql','utf8'))
  assert.equal(post.filter(r=>r.command==='COMMIT').length,0);assert.equal(post.filter(r=>r.command==='ROLLBACK').length,1)
  const imp = (await db.user.query('SELECT public.leggi_imprese_contabili() x')).rows[0].x[0].id
  const snapshot = async (client=db.user, i=imp) => (await client.query("SELECT public.leggi_incassi_impresa($1,'2026-01-01','2026-12-31') x",[i])).rows[0].x
  const call = async (ops, request=fresh(), fingerprint, client=db.user, i=imp) => (await client.query('SELECT public.conferma_incassi_impresa($1,$2,$3,$4,true) x',[request,i,JSON.stringify(ops),fingerprint??(await snapshot(client,i)).impronta])).rows[0].x
  const operation = (fid=uuid(5),amount='5000.00') => ({fattura:fid,stato:amount==='5000.00'?'interamente_incassata':'parzialmente_incassata',documentata:true,quota:amount,quota_id:fresh(),cliente:{identificativo:'CF:RSSMRA80A01H501U',fonte:'XML sintetico verificato',verificato:true},nuovo:{id:fresh(),importo:amount,data:'2026-11-20',metodo:'bonifico',riferimento:'SYNTHETIC-'+fresh(),fonte:'Documento bancario sintetico',verificato:true}})
  async function isolated(name, fn) { await t.test(name,async()=>{ await db.user.query('BEGIN');try{await fn()}finally{await db.user.query('ROLLBACK')} }) }
  async function rejected(fn,code) { await db.user.query('SAVEPOINT invalid');await assert.rejects(fn,e=>e.code===code);await db.user.query('ROLLBACK TO SAVEPOINT invalid') }
  await t.test('preserva fatture, quattro acconti e pendenza economia',async()=>{
   const after=(await db.admin.query("SELECT to_jsonb(f)-ARRAY['contabilita_impresa_id','contabilita_cliente','contabilita_dichiarazione','contabilita_origine_fiscale'] x FROM public.fatture_emesse f ORDER BY id")).rows
   assert.deepEqual(after,before)
   assert.equal((await db.admin.query('SELECT sum(importo)::text totale FROM public.acconti_cantiere')).rows[0].totale,'24210.47')
   assert.equal((await db.admin.query('SELECT stato FROM artecna_contabilita.acconti_fiscali WHERE acconto_id=$1',[uuid(80)])).rows[0].stato,'incassato')
  })
  await db.admin.query('UPDATE public.fatture_emesse SET cantiere_id=NULL')
  await isolated('pagamento intero senza cantiere, idempotenza e recupero esito',async()=>{
   const op=operation(),req=fresh(),s=await snapshot(),r=await call([op],req,s.impronta)
   assert.equal(r.operazioni[0].residuo,0);assert.deepEqual(await call([op],req,s.impronta),r)
   const p=(await snapshot()).pagamenti.find(p=>p.id===op.nuovo.id);assert.equal(p.cantiere_id,null);assert.equal(p.acconto_id,null)
   assert.deepEqual((await db.user.query('SELECT public.leggi_esito_incassi_impresa($1,$2) x',[imp,req])).rows[0].x,r)
  })
  await isolated('parziale e secondo pagamento sulla stessa fattura',async()=>{
   await call([operation(uuid(5),'2000.00')]);const op=operation(uuid(5),'3000.00');op.stato='interamente_incassata';await call([op])
   const f=(await snapshot()).fatture.find(f=>f.id===uuid(5));assert.equal(f.quote.length,2);assert.equal(f.quote.reduce((s,q)=>s+q.importo,0),5000)
  })
  await isolated('due fatture, un pagamento riutilizzato e quote ripartite',async()=>{
   const first=operation();first.nuovo.importo='10000.00';const second=operation(uuid(6));second.pagamento=first.nuovo.id;delete second.nuovo
   await call([first,second]);const s=await snapshot();assert.equal(s.pagamenti.filter(p=>p.id===first.nuovo.id).length,1);assert.equal(s.pagamenti.find(p=>p.id===first.nuovo.id).disponibile,0)
  })
  await isolated('dichiarazione storica non crea pagamento',async()=>{
   const s=await snapshot(),op=operation();op.documentata=false;await call([op]);assert.equal((await snapshot()).pagamenti.length,s.pagamenti.length)
  })
  await isolated('riutilizzo storico solo dopo verifica esplicita identità',async()=>{
   const op=operation();op.pagamento=uuid(81);delete op.nuovo
   await rejected(()=>call([op]),'23514');op.verifica_identita_storica=true;await call([op]);assert.equal((await snapshot()).pagamenti.length,1)
  })
  await isolated('sovra-attribuzione rifiutata e rollback dell’intero lotto',async()=>{
   const s=await snapshot(),op=operation(uuid(6),'5001.00')
   await rejected(()=>call([operation(),op]),'23514');assert.equal((await snapshot()).impronta,s.impronta)
  })
  await isolated('fotografia obsoleta rifiutata',async()=>{await rejected(()=>call([operation()],fresh(),'0'.repeat(64)),'40001')})
  await isolated('data documento mancante: riga visibile, pagamento bloccato, altre fatture disponibili',async()=>{
   await db.user.query('SET LOCAL ROLE postgres');await db.user.query('UPDATE public.fatture_emesse SET data_fattura=NULL WHERE id=$1',[uuid(5)]);await db.user.query('SET LOCAL ROLE authenticated')
   const s=await snapshot();assert.equal(s.fatture.length,2);assert.equal(s.fatture.find(f=>f.id===uuid(5)).data,null);await rejected(()=>call([operation()]),'22023')
   const xml=syntheticXml(),docs=[{xml,nome:'synthetic.xml',xml_sha:hash(xml),problemi:[]}]
   const p=(await db.user.query('SELECT public.anteprima_bluenext_impresa($1,$2) x',[imp,JSON.stringify(docs)])).rows[0].x
   assert.equal(p.righe[0].certa,false);assert(p.righe[0].problemi.some(p=>p.includes('storica incompleta')))
   await db.user.query('SELECT public.importa_fatture_bluenext($1,NULL)',[[xml]]);assert.equal((await snapshot()).fatture.length,2)
  })
  await isolated('bozza privata: originali, ripresa, revisione, nessuna attestazione',async()=>{
   const id=fresh(),payload={fonti:[{nome:'sintetica.xml',base64:Buffer.from(syntheticXml()).toString('base64')}],operazioni:[operation()],attestazione:true}
   await db.user.query('SELECT public.salva_bozza_contabile($1,$2,0,$3,$4)',[id,imp,'bluenext',JSON.stringify(payload)])
   const row=(await db.user.query('SELECT public.leggi_bozze_contabili($1,$2) x',[imp,id])).rows[0].x[0]
   assert.equal(row.dati.attestazione,undefined);assert.equal(row.dati.operazioni[0].cliente.verificato,undefined);assert.equal(row.dati.operazioni[0].documentata,undefined);assert.equal(row.dati.fonti[0].base64,payload.fonti[0].base64)
   await rejected(()=>db.user.query('SELECT public.salva_bozza_contabile($1,$2,0,$3,$4)',[id,imp,'bluenext','{}']),'40001')
   await rejected(()=>db.user.query('SELECT public.elimina_bozza_contabile($1,$2,1,false)',[id,imp]),'22023')
   await db.user.query('SELECT public.elimina_bozza_contabile($1,$2,1,true)',[id,imp]);assert.deepEqual((await db.user.query('SELECT public.leggi_bozze_contabili($1,$2) x',[imp,id])).rows[0].x,[])
  })
  await isolated('disattivazione dell’operatore aziendale revoca anche l’accesso contabile',async()=>{
   await db.user.query('SET LOCAL ROLE postgres');await db.user.query('UPDATE public.utenti_impresa SET attivo=false WHERE user_id=$1',[uuid(1)]);await db.user.query('SET LOCAL ROLE authenticated');await rejected(()=>snapshot(),'42501')
  })
  await isolated('revoca quota conserva pagamento e dichiarazione originale',async()=>{
   const op=operation();await call([op]);await db.user.query('SELECT public.revoca_quota_impresa($1,$2,$3,$4)',[fresh(),imp,op.quota_id,(await snapshot()).impronta]);assert.equal((await snapshot()).pagamenti.find(p=>p.id===op.nuovo.id).disponibile,5000)
  })
  await isolated('il trigger invoker impedisce la modifica di una fattura pagata via client',async()=>{
   const op=operation();await call([op]);await rejected(()=>db.user.query("UPDATE public.fatture_emesse SET numero_fattura='SYNTHETIC-CHANGE' WHERE id=$1",[uuid(5)]),'23514')
   await rejected(()=>db.user.query('UPDATE public.fatture_emesse SET contabilita_cliente=$1 WHERE id=$2',['{}',uuid(5)]),'42501')
  })
  await isolated('attribuzione successiva con acconto: un pagamento, nessuna variazione contrattuale',async()=>{
   const op=operation();await call([op]);const prima=(await db.user.query('SELECT sum(importo)::text n FROM public.acconti_cantiere')).rows[0].n
   const req=fresh(),args=[req,imp,op.nuovo.id,uuid(3),uuid(7),uuid(5),(await snapshot()).impronta]
   const r=(await db.user.query('SELECT public.attribuisci_gestione_incasso($1,$2,$3,$4,$5,$6,$7) x',args)).rows[0].x
   assert.equal(r.pagamento_creato,false);assert.deepEqual((await db.user.query('SELECT public.attribuisci_gestione_incasso($1,$2,$3,$4,$5,$6,$7) x',args)).rows[0].x,r)
   const s=await snapshot();assert.equal(s.pagamenti.find(p=>p.id===op.nuovo.id).acconto_id,uuid(7));assert.equal(s.fatture.find(f=>f.id===uuid(5)).cantiere_id,uuid(3))
   assert.equal((await db.user.query('SELECT sum(importo)::text n FROM public.acconti_cantiere')).rows[0].n,prima)
  })
  await isolated('attribuzione successiva al solo cantiere',async()=>{
   const op=operation();await call([op]);await db.user.query('SELECT public.attribuisci_gestione_incasso($1,$2,$3,$4,NULL,$5,$6)',[fresh(),imp,op.nuovo.id,uuid(3),uuid(5),(await snapshot()).impronta]);const p=(await snapshot()).pagamenti.find(p=>p.id===op.nuovo.id);assert.equal(p.cantiere_id,uuid(3));assert.equal(p.acconto_id,null)
  })
  await isolated('TD04: storno documentale senza rimborso presunto, rimborso documentato separato',async()=>{
   const xml=syntheticXml('CREDIT-SYN','Storno sintetico','TD04')
   await db.user.query('SELECT public.importa_fatture_bluenext($1,NULL)',[[xml]])
   let s=await snapshot();const f=s.fatture.find(f=>f.numero==='CREDIT-SYN');assert(f,'TD04 importato nel registro di impresa');assert.equal(f.totale,-5000);assert.equal(f.quote.length,0)
   const op=operation(f.id);await call([op]);s=await snapshot();assert.equal(s.pagamenti.find(p=>p.id===op.nuovo.id).direzione,'rimborso');assert.equal(s.fatture.find(v=>v.id===f.id).quote[0].importo,5000)
  })
  await isolated('Bluenext senza cantiere: fonti e pagamento esistente in una conferma atomica',async()=>{
   const xml=syntheticXml(),op=operation();op.pagamento=uuid(81);op.verifica_identita_storica=true;op.richiesta=fresh();delete op.nuovo
   const docs=[{xml,nome:'synthetic.xml',xml_sha:hash(xml),problemi:[],pagamento_impresa:op}],fonti=[{sha256:hash(xml),nome:'synthetic.xml',tipo:'xml',bytes:Buffer.byteLength(xml),base64:Buffer.from(xml).toString('base64')}]
   const p=(await db.user.query('SELECT public.anteprima_bluenext_impresa($1,$2) x',[imp,JSON.stringify(docs)])).rows[0].x
   assert.equal(p.righe[0].certa,true,JSON.stringify(p.righe[0].problemi))
   const request=fresh(),args=[imp,request,JSON.stringify(docs),JSON.stringify(fonti),p.versione,true,true]
   const r=(await db.user.query('SELECT public.conferma_bluenext_impresa($1,$2,$3,$4,$5,$6,$7) x',args)).rows[0].x
   assert.equal(r.confermato,true);const s=await snapshot();assert.equal(s.pagamenti.length,1);assert.equal(s.pagamenti[0].disponibile,0);assert.equal(s.fatture.find(f=>f.id===uuid(5)).iva_documentale.iva_importo,454.55)
   assert.deepEqual((await db.user.query('SELECT public.conferma_bluenext_impresa($1,$2,$3,$4,$5,$6,$7) x',args)).rows[0].x,r)
  })
  await t.test('nessun accesso da altro utente o anonimo',async()=>{
   await assert.rejects(snapshot(db.other),e=>e.code==='42501')
   assert.equal((await db.other.query('SELECT count(*)::int n FROM public.fatture_emesse')).rows[0].n,0)
   await assert.rejects(db.anon.query('SELECT public.leggi_incassi_impresa($1,$2,$3)',[imp,'2026-01-01','2026-12-31']),e=>e.code==='42501')
  })
  await t.test('concorrenza: due conferme della stessa richiesta producono un solo pagamento',async()=>{
   const op=operation(uuid(6)),req=fresh(),s=await snapshot(),second=await db.connect('authenticated')
   const r=await Promise.all([call([op],req,s.impronta),call([op],req,s.impronta,second)])
   assert.deepEqual(r[0],r[1]);assert.equal((await snapshot()).pagamenti.filter(p=>p.id===op.nuovo.id).length,1)
  })
  await t.test('due imprese: RPC, RLS e bozze senza visibilità incrociata',async()=>{
   const otherImp=fresh(),otherInvoice=fresh()
   await db.admin.query("SELECT set_config('request.jwt.claim.sub','',false)")
   await db.admin.query("INSERT INTO artecna_contabilita.imprese_contabili(id,progetto,denominazione,origine) VALUES($1,'sandbox:seconda','Seconda impresa sintetica','Solo test locale')",[otherImp])
   await db.admin.query('INSERT INTO artecna_contabilita.operatori_contabili(impresa_id,user_id) VALUES($1,$2)',[otherImp,uuid(2)])
   await db.admin.query("INSERT INTO public.utenti_impresa(user_id,attivo,ruolo) VALUES($1,true,'titolare')",[uuid(2)])
   await db.admin.query("INSERT INTO public.fatture_emesse(id,numero_fattura,data_fattura,cliente,imponibile,iva,totale,contabilita_impresa_id) VALUES($1,'SECOND-ONLY','2026-11-27','CLIENTE SINTETICO SECONDO',100,22,122,$2)",[otherInvoice,otherImp])
   await assert.rejects(snapshot(db.user,otherImp),e=>e.code==='42501');assert.equal((await snapshot(db.other,otherImp)).fatture.length,1)
   assert.equal((await db.user.query('SELECT count(*)::int n FROM public.fatture_emesse WHERE id=$1',[otherInvoice])).rows[0].n,0)
   const bad=operation(otherInvoice,'122.00');bad.stato='interamente_incassata';await assert.rejects(call([bad],fresh(),(await snapshot()).impronta),e=>e.code==='42501')
   const otherSite=fresh(),otherAdvance=fresh(),otherReceipt=fresh()
   await db.admin.query('INSERT INTO public.cantieri(id,nome,contabilita_impresa_id) VALUES($1,$2,$3)',[otherSite,'Cantiere seconda impresa sintetica',otherImp])
   await db.admin.query('INSERT INTO artecna_contabilita.operatori_contabili(impresa_id,user_id) VALUES($1,$2)',[otherImp,uuid(1)])
   await db.admin.query("INSERT INTO public.utenti_cantiere(user_id,cantiere_id,ruolo) VALUES($1,$2,'owner')",[uuid(1),otherSite])
   await assert.rejects(db.user.query('UPDATE public.fatture_emesse SET cantiere_id=$1 WHERE id=$2',[otherSite,uuid(5)]),e=>e.code==='42501')
   await db.admin.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[uuid(1)])
   await db.admin.query("INSERT INTO public.acconti_cantiere(id,cantiere_id,descrizione,importo,data_incasso) VALUES($1,$2,'Acconto sintetico seconda impresa',1000,'2026-11-20')",[otherAdvance,otherSite])
   const legacy=(await db.user.query("SELECT public.conferma_incasso_lordo_cliente($1,$2,1100,'2026-11-20','bonifico','SYNTHETIC-MULTI-COMPANY','Documento sintetico verificato') x",[otherReceipt,otherAdvance])).rows[0].x
   assert.equal(legacy.impresa_id,otherImp)
  })
 } finally { await db.close() }
})

test('writer precedente: duplicazione concorrente dello stesso pagamento fra cantieri rifiutata',async()=>{
 const db=await openFixture()
 try{
  await db.admin.query(fs.readFileSync('supabase/migrations/20261128000200_quadratura_storici_notifiche.sql','utf8'))
  await db.admin.query(fs.readFileSync('supabase/migrations/20261128000300_incassi_indipendenti_impresa.sql','utf8'))
  await db.admin.query("INSERT INTO public.utenti_cantiere(user_id,cantiere_id,ruolo) VALUES($1,$2,'owner')",[uuid(1),uuid(4)])
  await db.admin.query("INSERT INTO public.acconti_cantiere(id,cantiere_id,descrizione,importo,data_incasso) VALUES($1,$2,'Acconto sintetico separato',1000,'2026-11-20')",[uuid(990),uuid(4)])
  const second=await db.connect('authenticated'),reference='SYNTHETIC-CROSS-SITE'
  const insert=(client,id,acconto)=>client.query("SELECT public.conferma_incasso_lordo_cliente($1,$2,1100,'2026-11-20','bonifico',$3,'Documento sintetico verificato')",[id,acconto,reference])
  const r=await Promise.allSettled([insert(db.user,uuid(991),uuid(7)),insert(second,uuid(992),uuid(990))])
  assert.equal(r.filter(x=>x.status==='fulfilled').length,1);assert.equal(r.filter(x=>x.status==='rejected'&&x.reason.code==='23505').length,1)
  assert.equal((await db.admin.query('SELECT count(*)::int n FROM artecna_contabilita.incassi_lordi_clienti WHERE lower(riferimento)=lower($1)',[reference])).rows[0].n,1)
 }finally{await db.close()}
})
