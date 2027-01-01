import { cartellaProva, opzioniBrowser } from '../../tests/support/browserLocale.mjs'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { openFixture,uuid } from '../../supabase/validators/bluenext-integrato/fixture.mjs'
const require=createRequire(import.meta.url),{chromium}=require(process.env.ARTECNA_PLAYWRIGHT_MODULE||'playwright')
const dir=cartellaProva('incassi-impresa-browser-')
fs.writeFileSync(path.join(dir,'harness.tsx'),`import React from'react';import{createRoot}from'react-dom/client';import Incassi from'../../app/components/IncassiImpresaOperativa';const client={rpc:async(name:string,args:unknown)=>{const r=await fetch('/rpc',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,args})});return r.json()}};createRoot(document.getElementById('root')!).render(<main id="area-lavoro-principale" style={{height:'95vh',overflow:'auto',padding:12}}><Incassi client={client} periodo={{da:'2026-01-01',a:'2026-12-31'}}/></main>);`)
fs.writeFileSync(path.join(dir,'stub.ts'),"export const supabase={rpc:()=>{throw Error('Only the injected local client is authorized')}}")
fs.writeFileSync(path.join(dir,'loader.cjs'),"const ts=require('typescript');module.exports=s=>ts.transpileModule(s,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText")
const webpack=require('next/dist/compiled/webpack/webpack');webpack.init()
await new Promise((resolve,reject)=>webpack.webpack({mode:'development',target:'web',devtool:false,entry:path.join(dir,'harness.tsx'),output:{path:path.join(dir,'public'),filename:'bundle.js'},resolve:{alias:{[path.resolve('lib/supabaseClient.ts')]:path.join(dir,'stub.ts')},extensions:['.tsx','.ts','.js']},module:{rules:[{test:/\.tsx?$/,exclude:/node_modules/,use:path.join(dir,'loader.cjs')}]}},(e,s)=>e||s.hasErrors()?reject(e||Error(s.toString({all:false,errors:true}))):resolve()))
const db=await openFixture(),checks=[];let browser,server,forceRollback=false,rollbackObserved=0
try {
 for(const file of ['20261128000200_quadratura_storici_notifiche.sql','20261128000300_incassi_indipendenti_impresa.sql'])await db.admin.query(fs.readFileSync('supabase/migrations/'+file,'utf8'))
 const specs={leggi_imprese_contabili:[],leggi_incassi_impresa:['p_impresa','p_da','p_a'],conferma_incassi_impresa:['p_richiesta','p_impresa','p_operazioni','p_impronta','p_attestazione'],salva_bozza_contabile:['p_id','p_impresa','p_revisione','p_tipo','p_dati'],leggi_bozze_contabili:['p_impresa','p_id'],elimina_bozza_contabile:['p_id','p_impresa','p_revisione','p_conferma'],leggi_gestioni_incassi_impresa:['p_impresa'],leggi_esito_incassi_impresa:['p_impresa','p_richiesta']}
 server=http.createServer(async(req,res)=>{
  try {
   if(req.url==='/rpc'&&req.method==='POST') {
    let body='';for await(const part of req){body+=part;if(body.length>2000000)throw Error('LIMIT')}
    const {name,args}=JSON.parse(body),keys=specs[name];if(!keys)throw Error('RPC_NOT_AUTHORIZED')
    const values=keys.map(k=>['p_operazioni','p_dati'].includes(k)?JSON.stringify(args[k]):args[k])
    let r
    if(name==='conferma_incassi_impresa'&&forceRollback){
     forceRollback=false;await db.user.query('BEGIN')
     try{await db.user.query(`SELECT public.${name}(${keys.map((_,i)=>'$'+(i+1)).join(',')}) data`,values);await db.user.query("DO $$ BEGIN RAISE EXCEPTION 'SYNTHETIC_BROWSER_ROLLBACK' USING ERRCODE='23514'; END $$;")}
     catch(e){await db.user.query('ROLLBACK');if(e.message==='SYNTHETIC_BROWSER_ROLLBACK')rollbackObserved++;throw e}
    }else r=await db.user.query(`SELECT public.${name}(${keys.map((_,i)=>'$'+(i+1)).join(',')}) data`,values)
    res.setHeader('Content-Type','application/json');res.end(JSON.stringify({data:r.rows[0].data,error:null}));return
   }
   res.setHeader('Content-Type',req.url==='/bundle.js'?'application/javascript':'text/html;charset=utf-8');res.end(req.url==='/bundle.js'?fs.readFileSync(path.join(dir,'public/bundle.js')):'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script src="/bundle.js"></script>')
  }catch(e){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({data:null,error:{code:e.code??'LOCAL_FIXTURE_ERROR'}}))}
 })
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port
 browser=await chromium.launch({...opzioniBrowser(),headless:true,args:['--disable-background-networking']})
 for(const width of [1440,390]) {
  await db.admin.query('TRUNCATE artecna_contabilita.quote_lorde_clienti,artecna_contabilita.richieste_incassi_impresa,artecna_contabilita.bozze_contabili')
  await db.resetIntegrated();await db.admin.query('UPDATE public.fatture_emesse SET cantiere_id=NULL,contabilita_cliente=NULL,contabilita_dichiarazione=NULL')
  const context=await browser.newContext({viewport:{width,height:900},locale:'it-IT',serviceWorkers:'block'})
  await context.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(url)
  await page.getByRole('button',{name:'Gestisci incassi e fatture d’impresa'}).click()
  const first=page.locator('fieldset').filter({has:page.locator('legend',{hasText:'Fattura 17'})});await first.waitFor({state:'attached'})
  assert.equal(await page.locator('details[open]').count(),0)
  await page.getByText('Dettagli avanzati di ogni fattura, documentazione e ripartizioni',{exact:true}).click()
  assert.match(await first.innerText(),/cantiere e acconto sono facoltativi/)
  await page.getByLabel('Includi fattura 17',{exact:true}).check()
  await first.getByLabel('Situazione dell’incasso').selectOption('interamente_incassata')
  await first.getByText('Documentazione facoltativa del pagamento e identità cliente',{exact:true}).click()
  await first.getByLabel('Pagamento verificato sul documento originale; la sola dichiarazione non basta').check()
  await first.getByLabel('Pagamento esistente o nuovo',{exact:true}).selectOption(uuid(81))
  await first.getByLabel(/Identificativo cliente documentato/).fill('CF:RSSMRA80A01H501U')
  await first.getByLabel('Fonte dell’identità cliente').fill('Documento cliente sintetico verificato')
  await first.getByLabel('Identità riscontrata sul documento originale').check()
  await first.getByLabel(/Ho riscontrato l’identità cliente sul documento originale/).check()
  await page.getByRole('button',{name:'Salva bozza privata',exact:true}).click()
  await page.getByText('Bozza privata salvata.',{exact:false}).waitFor()
  await page.reload();await page.getByRole('button',{name:'Gestisci incassi e fatture d’impresa'}).click()
  await page.getByRole('button',{name:'Riprendi una bozza salvata'}).click();await page.getByRole('button',{name:'Riprendi',exact:true}).click()
  await page.getByText('Bozza ripresa.',{exact:false}).waitFor()
  await page.getByText('Dettagli avanzati di ogni fattura, documentazione e ripartizioni',{exact:true}).click()
  await first.getByText('Documentazione facoltativa del pagamento e identità cliente',{exact:true}).click()
  assert.equal(await first.getByLabel('Pagamento verificato sul documento originale; la sola dichiarazione non basta').isChecked(),false)
  await first.getByLabel('Pagamento verificato sul documento originale; la sola dichiarazione non basta').check()
  assert.equal(await first.getByLabel('Identità riscontrata sul documento originale').isChecked(),false)
  await first.getByLabel('Identità riscontrata sul documento originale').check();await first.getByLabel(/Ho riscontrato l’identità cliente sul documento originale/).check()
  await first.getByLabel('Quota effettiva (€)').fill('5000.01');assert.equal(await page.getByRole('button',{name:'Conferma incassi dichiarati',exact:true}).isDisabled(),true)
  await first.getByLabel('Quota effettiva (€)').fill('5000.00');await first.getByLabel('Pagamento verificato sul documento originale; la sola dichiarazione non basta').check();await page.getByLabel('Ho verificato le fonti e le conseguenze delle operazioni selezionate').check()
  forceRollback=true;await page.getByRole('button',{name:'Conferma complessiva',exact:true}).click();await page.getByText('Conferma rifiutata dal database;', {exact:false}).waitFor()
  assert.equal((await db.admin.query('SELECT count(*)::int n FROM artecna_contabilita.quote_lorde_clienti')).rows[0].n,0)
  assert.equal(await page.getByRole('button',{name:'Conferma complessiva',exact:true}).count(),0)
  await page.getByText('Dettagli avanzati di ogni fattura, documentazione e ripartizioni',{exact:true}).click()
  await first.getByText('Documentazione facoltativa del pagamento e identità cliente',{exact:true}).click()
  await first.getByLabel('Pagamento verificato sul documento originale; la sola dichiarazione non basta').check();await first.getByLabel('Identità riscontrata sul documento originale').check();await first.getByLabel(/Ho riscontrato l’identità cliente sul documento originale/).check();await page.getByLabel('Ho verificato le fonti e le conseguenze delle operazioni selezionate').check()
  await page.getByRole('button',{name:'Conferma complessiva',exact:true}).click();await page.getByText('Operazioni confermate.',{exact:false}).waitFor()
  await page.getByText('Dettagli avanzati di ogni fattura, documentazione e ripartizioni',{exact:true}).click()
  assert.match(await first.innerText(),/Copertura finanziaria completata/)
  const data=(await db.admin.query('SELECT count(*)::int n,sum(importo)::text totale FROM artecna_contabilita.incassi_lordi_clienti')).rows[0];assert.equal(data.n,1);assert.equal(data.totale,'5000.00')
  assert.equal((await db.admin.query('SELECT sum(importo)::text n FROM public.acconti_cantiere')).rows[0].n,'24210.47')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  await page.screenshot({path:path.join(dir,`result-${width}.png`),fullPage:true})
  assert.deepEqual(errors,[]);checks.push({width,paymentWithoutSite:true,draftReload:true,attestationsCleared:true,overbookingBlocked:true,reuseWithoutDuplicates:true,advancedClosed:true,controlledRollbackRecovered:true});await context.close()
 }
 assert.equal(rollbackObserved,2);console.log(JSON.stringify({green:true,checks,artifacts:dir}))
}finally{await browser?.close();if(server)await new Promise(r=>server.close(r));await db.close()}
