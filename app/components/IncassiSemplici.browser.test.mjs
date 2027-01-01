import { cartellaProva, opzioniBrowser } from '../../tests/support/browserLocale.mjs'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { createRequire } from 'node:module'
import { openFixture, uuid, syntheticXml } from '../../supabase/validators/bluenext-integrato/fixture-autorizzazioni-reali.mjs'
const load=createRequire(import.meta.url),JSZip=load('jszip'),{chromium}=load(process.env.ARTECNA_PLAYWRIGHT_MODULE||'playwright')
const dir=cartellaProva('incassi-semplici-browser-'),checks=[]
fs.writeFileSync(path.join(dir,'loader.cjs'),"const ts=require('typescript');module.exports=s=>ts.transpileModule(s,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText")
fs.writeFileSync(path.join(dir,'stub.ts'),"export const supabase={rpc:()=>{throw Error('No external client')}}")
fs.writeFileSync(path.join(dir,'harness.tsx'),`import React from'react';import{createRoot}from'react-dom/client';import Bluenext from'../../app/components/BluenextIntegrato';import{analizzaFonti,preparaFile}from'../../app/engines/fatture/bluenextIntegrato';const client={rpc:async(name:string,args:unknown)=>{const r=await fetch('/rpc',{method:'POST',body:JSON.stringify({name,args})});return r.json()}};Object.assign(window,{parser:{analizzaFonti,preparaFile}});createRoot(document.getElementById('root')!).render(<div id="area-lavoro-principale" style={{height:'95vh',overflow:'auto',padding:12}}><Bluenext client={client} cantieri={{'${uuid(3)}':'Cantiere fixture'}} onAggiorna={()=>{}}/></div>);`)
const webpack=load('next/dist/compiled/webpack/webpack');webpack.init()
await new Promise((resolve,reject)=>webpack.webpack({mode:'development',target:'web',devtool:false,entry:path.join(dir,'harness.tsx'),output:{path:path.join(dir,'public'),filename:'bundle.js'},resolve:{alias:{[path.resolve('lib/supabaseClient.ts')]:path.join(dir,'stub.ts')},extensions:['.tsx','.ts','.js']},module:{rules:[{test:/\.tsx?$/,exclude:/node_modules/,use:path.join(dir,'loader.cjs')}]}},(e,s)=>e||s.hasErrors()?reject(e||Error(s.toString({all:false,errors:true}))):resolve()))
const zip=new JSZip(),seen=new Set(),hash=b=>crypto.createHash('sha256').update(b).digest('hex')
function add(b){const x=b.toString('utf8');if(!/<DatiGeneraliDocumento>[\s\S]*?<Data>202[56]-/.test(x)||seen.has(hash(b)))return;seen.add(hash(b));zip.file('document-'+seen.size+'.xml',b)}
if(process.env.ARTECNA_ORIGINALS_DIR){for(const name of fs.readdirSync(process.env.ARTECNA_ORIGINALS_DIR)){const file=path.join(process.env.ARTECNA_ORIGINALS_DIR,name);if(/\.xml$/i.test(name))add(fs.readFileSync(file));else if(/\.zip$/i.test(name)){const z=await JSZip.loadAsync(fs.readFileSync(file),{checkCRC32:true});for(const e of Object.values(z.files))if(!e.dir&&/\.xml$/i.test(e.name))add(await e.async('nodebuffer'))}}}
else for(let i=1;i<=24;i++)add(Buffer.from(i===15?syntheticXml(String(i)).replaceAll('5000.00','8467.51').replaceAll('4545.45','7697.74').replaceAll('454.55','769.77'):syntheticXml(String(i))))
assert.equal(seen.size,24,'24 XML distinti richiesti, nessuna fixture ridotta')
const archive=await zip.generateAsync({type:'nodebuffer'}),db=await openFixture();let server,browser
const calls=[],specs={leggi_imprese_contabili:[],leggi_incassi_impresa:['p_impresa','p_da','p_a'],anteprima_bluenext_impresa:['p_impresa','p_documenti'],conferma_bluenext_impresa:['p_impresa','p_richiesta','p_documenti','p_fonti','p_versione','p_riconcilia','p_attestazione'],salva_bozza_contabile:['p_id','p_impresa','p_revisione','p_tipo','p_dati'],leggi_bozze_contabili:['p_impresa','p_id']}
try{
 await db.admin.query(fs.readFileSync('supabase/migrations/20261128000200_quadratura_storici_notifiche.sql','utf8'));await db.resetIntegrated()
 for(const file of ['20261128000300_incassi_indipendenti_impresa.sql','20261129000100_dichiarazioni_incassi_cumulative.sql'])await db.admin.query(fs.readFileSync('supabase/migrations/'+file,'utf8'))
 const imp=(await db.user.query('SELECT public.leggi_imprese_contabili() x')).rows[0].x[0].id
 await db.admin.query('ALTER TABLE public.fatture_emesse ADD COLUMN IF NOT EXISTS xml_testo text')
 server=http.createServer(async(req,res)=>{try{
  if(req.url==='/rpc'){
   let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>65000000)throw Error('LIMIT')}
   const {name,args}=JSON.parse(raw),keys=specs[name];if(!keys)throw Error('Unexpected RPC')
   calls.push({name,documenti:name==='conferma_bluenext_impresa'?args.p_documenti.map(d=>({numero:d.documento.numero,stato:d.pagamento_impresa?.stato,documentata:d.pagamento_impresa?.documentata,quota:d.pagamento_impresa?.quota})):undefined})
   const values=keys.map(k=>['p_documenti','p_fonti','p_dati'].includes(k)?JSON.stringify(args[k]):args[k]);const result=await db.user.query('SELECT public.'+name+'('+keys.map((_,i)=>'$'+(i+1)).join(',')+') data',values)
   res.setHeader('Content-Type','application/json');res.end(JSON.stringify({data:result.rows[0].data,error:null}));return
  }
  const asset=path.join(dir,'public',path.basename(req.url.split('?')[0]));const js=req.url.endsWith('.js')&&fs.existsSync(asset);res.setHeader('Content-Type',js?'application/javascript':'text/html;charset=utf-8');res.end(js?fs.readFileSync(asset):'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script src="/bundle.js"></script>')
 }catch(e){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({data:null,error:{code:e.code??'LOCAL_TEST_ERROR'}}))}})
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port
 browser=await chromium.launch({...opzioniBrowser(),headless:true,args:['--disable-background-networking']})
 for(const width of [1440,390]){
  const context=await browser.newContext({viewport:{width,height:width===390?844:1000},locale:'it-IT',serviceWorkers:'block'});await context.route('**/*',r=>new URL(r.request().url()).origin===url?r.continue():r.abort())
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(url)
  const docs=await page.evaluate(async base64=>{const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));return(await window.parser.analizzaFonti([await window.parser.preparaFile(new File([bytes],'fatture24.zip'))])).documenti},archive.toString('base64'))
  assert.equal(docs.length,24)
  if(process.env.ARTECNA_ORIGINALS_DIR){assert.equal(docs.filter(d=>d.documento.data.startsWith('2026')).length,17);assert.equal(docs.filter(d=>d.documento.data.startsWith('2025')).length,7)}
  await db.admin.query('TRUNCATE artecna_contabilita.bluenext_evidenze,artecna_contabilita.bluenext_fonti,artecna_contabilita.bluenext_lotti,artecna_contabilita.richieste_incassi_impresa,artecna_contabilita.bozze_contabili,artecna_contabilita.quote_lorde_clienti')
  for(const [index,d]of docs.entries()){
   const x=d.documento,inv=x.numero==='17'&&x.data.startsWith('2026')?uuid(5):uuid(1000+index),pid=x.numero==='15'&&x.data.startsWith('2026'),is17=inv===uuid(5)
   await db.admin.query(`INSERT INTO public.fatture_emesse(id,numero_fattura,data_fattura,cliente,imponibile,iva,totale,cantiere_id,importo_incassato,contabilita_impresa_id,xml_testo) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT(id) DO UPDATE SET numero_fattura=excluded.numero_fattura,data_fattura=excluded.data_fattura,cliente=excluded.cliente,imponibile=excluded.imponibile,iva=excluded.iva,totale=excluded.totale,cantiere_id=excluded.cantiere_id,importo_incassato=excluded.importo_incassato,xml_testo=excluded.xml_testo,contabilita_dichiarazione=NULL,bluenext_identita=NULL,bluenext_impronta=NULL`,[inv,x.numero,x.data,x.cliente,x.imponibile,x.iva,x.totale,is17?uuid(3):null,pid?x.totale:0,imp,is17?d.xml+'\n':d.xml])
  }
  await db.admin.query('DELETE FROM public.fatture_emesse WHERE id=$1',[uuid(6)])
  await db.admin.query('INSERT INTO artecna_contabilita.quote_lorde_clienti(id,incasso_id,fattura_id,importo,autore) VALUES($1,$2,$3,5000,$4)',[uuid(90),uuid(81),uuid(5),uuid(1)])
  const before=(await db.admin.query('SELECT to_jsonb(a) x FROM public.acconti_cantiere a ORDER BY id')).rows
  const inizio=calls.length
  await page.getByRole('button',{name:'Analizza archivio Bluenext',exact:true}).click()
  await page.locator('input[type=file]').setInputFiles({name:'fatture24.zip',mimeType:'application/zip',buffer:archive});await page.getByRole('button',{name:'Rimuovi fatture24.zip',exact:true}).waitFor()
  await page.getByRole('button',{name:'Analizza XML + Excel',exact:true}).click()
  const table=page.getByRole('region',{name:'Situazione incassi delle fatture'});await table.waitFor();assert.equal(await table.locator('tbody tr').count(),24)
  assert.equal(await page.locator('details[open]').count(),0)
  const data15=docs.find(d=>d.documento.numero==='15'&&d.documento.data.startsWith('2026')).documento.data
  const pid=table.getByRole('row').filter({has:page.getByRole('checkbox',{name:'Includi 15 del '+data15,exact:true})})
  const intestazione=pid.getByRole('rowheader')
  assert.equal(await intestazione.locator('time').getAttribute('datetime'),data15)
  assert.equal(await intestazione.locator('time').innerText(),data15.split('-').reverse().join('/'))
  assert.match(await intestazione.innerText(),/Storico dichiarato:\s*8[.]?467,51/)
  await table.getByRole('button',{name:'Seleziona come interamente incassate'}).click()
  assert.equal(await table.locator('input[type=checkbox]:checked').count(),23)
  assert.match(await table.innerText(),/Già riconciliata · residuo zero/)
  const partial=docs.find(d=>d.documento.numero==='1'&&d.documento.data.startsWith('2026')),date=partial.documento.data
  await table.getByLabel('Situazione 1 del '+date,{exact:true}).selectOption('parzialmente_incassata');await table.getByLabel('Importo parziale 1 del '+date,{exact:true}).fill('999999.00')
  assert.equal(await page.getByRole('button',{name:'Conferma fatture e incassi dichiarati',exact:true}).isDisabled(),true)
  await table.getByLabel('Importo parziale 1 del '+date,{exact:true}).fill('100.00')
  for(const [numero,stato]of [['2','non_incassata'],['3','da_verificare']]){const d=docs.find(d=>d.documento.numero===numero&&d.documento.data.startsWith('2026'));await table.getByLabel('Situazione '+numero+' del '+d.documento.data,{exact:true}).selectOption(stato)}
  await page.getByRole('button',{name:'Conferma fatture e incassi dichiarati',exact:true}).click();await page.getByRole('region',{name:'Situazione finanziaria aggiornata'}).waitFor({timeout:20000})
  const conferme=calls.slice(inizio).filter(c=>c.name==='conferma_bluenext_impresa')
  assert.equal(conferme.length,1)
  assert.equal(conferme[0].documenti.length,23)
  const state=(await db.user.query("SELECT public.leggi_incassi_impresa($1,'1900-01-01','2999-12-31') x",[imp])).rows[0].x
  assert.equal(state.pagamenti.length,1);assert.equal(state.fatture.flatMap(f=>f.quote).filter(q=>!q.revocata).length,1)
  assert.equal(state.fatture.filter(f=>f.dichiarazione?.documentata===false).length,23)
  assert.equal(state.fatture.find(f=>f.numero==='1'&&f.data.startsWith('2026')).dichiarazione.importo_cumulativo,100)
  assert.equal(state.fatture.find(f=>f.numero==='2'&&f.data.startsWith('2026')).dichiarazione.importo_cumulativo,0)
  assert.equal(state.fatture.find(f=>f.numero==='3'&&f.data.startsWith('2026')).dichiarazione.importo_cumulativo,null)
  assert(state.fatture.filter(f=>f.dichiarazione).every(f=>f.dichiarazione.data_effettiva===null))
  assert.deepEqual((await db.admin.query('SELECT to_jsonb(a) x FROM public.acconti_cantiere a ORDER BY id')).rows,before)
  const financial=page.getByRole('region',{name:'Situazione finanziaria aggiornata'});assert.match(await financial.innerText(),/Incassi dichiarati/)
  await page.getByText('Dettagli avanzati dei documenti, fonti e ripartizioni',{exact:true}).click();await page.getByRole('region',{name:'Documento 15',exact:true}).getByRole('button',{name:'Prepara situazione pagamento 15'}).click()
  const pidForm=page.getByRole('region',{name:'Documento 15',exact:true}).locator('fieldset');await pidForm.getByText('Dettagli avanzati, fonti e conseguenze',{exact:true}).click();assert.match(await pidForm.innerText(),/Storico dichiarato 8[.]?467,51/)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  assert.deepEqual(errors,[]);await page.screenshot({path:path.join(dir,'result-'+width+'.png'),fullPage:true});checks.push({width,documents:24,selected:23,confirmations:1,bankFieldsRequired:false,originalDocuments:!!process.env.ARTECNA_ORIGINALS_DIR,existingPaymentPreserved:true,pidatellaHistoricalVisible:true});await context.close()
 }
 const report={green:true,checks,productionRequests:0,artifacts:dir};fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report))
}finally{await browser?.close();if(server)await new Promise(r=>server.close(r));await db.close()}
