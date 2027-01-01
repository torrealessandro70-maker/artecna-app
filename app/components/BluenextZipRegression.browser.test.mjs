import { cartellaProva, opzioniBrowser, apriDettagli, richiediRiconciliazione } from '../../tests/support/browserLocale.mjs'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { createRequire } from 'node:module'
import { openFixture, syntheticXml } from '../../supabase/validators/bluenext-integrato/fixture.mjs'
const load = createRequire(import.meta.url), JSZip = load('jszip'), XLSX = load('xlsx')
const { chromium } = load(process.env.ARTECNA_PLAYWRIGHT_MODULE || 'playwright')
const { ids } = load('../../supabase/validators/riconciliazione-unificata/fixture.cjs')
const root = process.cwd(), dir = cartellaProva('bluenext-zip-regression-')
const hash = b => crypto.createHash('sha256').update(b).digest('hex')
const baseline = process.env.ARTECNA_ZIP_BASELINE
fs.writeFileSync(path.join(dir, 'loader.cjs'), `const ts=require('typescript'),cp=require('node:child_process');module.exports=function(s){if(${JSON.stringify(baseline || '')}&&this.resourcePath.endsWith('BluenextIntegrato.tsx'))s=cp.execFileSync('git',['show',${JSON.stringify(baseline || '')}+':app/components/BluenextIntegrato.tsx'],{encoding:'utf8'});return ts.transpileModule(s,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText}`)
fs.writeFileSync(path.join(dir, 'harness.tsx'), `import React from 'react';import{createRoot}from'react-dom/client';import BluenextIntegrato from '../../app/components/BluenextIntegrato';import{analizzaFonti,preparaFile}from'../../app/engines/fatture/bluenextIntegrato';const client={rpc:async(name:string,args:unknown)=>{const r=await fetch('/rpc',{method:'POST',body:JSON.stringify({name,args})});return r.json()}};Object.assign(window,{parser:{analizzaFonti,preparaFile}});createRoot(document.getElementById('root')!).render(<div id="area-lavoro-principale" style={{height:'95vh',overflow:'auto',padding:12}}><BluenextIntegrato client={client} cantieri={{'${ids.c}':'Cantiere sintetico'}} onAggiorna={()=>{}}/></div>);`)
fs.writeFileSync(path.join(dir, 'supabase-stub.ts'), "export const supabase={rpc:()=>{throw Error('Only injected local fixture allowed')}}")
const webpack = load('next/dist/compiled/webpack/webpack'); webpack.init()
await new Promise((resolve,reject) => webpack.webpack({mode:'development',target:'web',devtool:'source-map',entry:path.join(dir,'harness.tsx'),output:{path:path.join(dir,'public'),filename:'bundle.js'},resolve:{alias:{[path.join(root,'lib/supabaseClient.ts')]:path.join(dir,'supabase-stub.ts')},extensions:['.tsx','.ts','.js']},module:{rules:[{test:/\.tsx?$/,exclude:/node_modules/,use:path.join(dir,'loader.cjs')}]}},(err,stats)=>err||stats.hasErrors()?reject(err||Error(stats.toString({all:false,errors:true}))):resolve()))
const db = await openFixture(), checks = [], calls = []
let server, browser, incomplete = false
try {
  // Reproduce PostgreSQL's real empty aggregate, including the unknown monetary total.
  const empty = (await db.admin.query("SELECT jsonb_build_object('numero',count(*),'totale_registrato',sum(importo),'posizioni',jsonb_agg(to_jsonb(a))) x FROM public.acconti_cantiere a WHERE false")).rows[0].x
  assert.deepEqual(empty, {numero:0,totale_registrato:null,posizioni:null})
  checks.push('PostgreSQL empty aggregate contract: zero count, unknown total, null positions')
  await db.admin.query(fs.readFileSync('supabase/migrations/20261128000200_quadratura_storici_notifiche.sql','utf8'))
  await db.admin.query(fs.readFileSync('supabase/migrations/20261128000300_incassi_indipendenti_impresa.sql','utf8'))
  server = http.createServer(async(req,res) => {
    try {
      if (req.url === '/rpc') {
        let raw='';for await(const part of req)raw+=part
        const {name,args}=JSON.parse(raw);calls.push(name);let data
        if(name==='leggi_imprese_contabili') data=(await db.user.query('SELECT public.leggi_imprese_contabili() x')).rows[0].x
        else if(name==='leggi_incassi_impresa') data=(await db.user.query('SELECT public.leggi_incassi_impresa($1,$2,$3) x',[args.p_impresa,args.p_da,args.p_a])).rows[0].x
        else if(name.startsWith('anteprima_bluenext_')) {
          const impresa=args.p_impresa ?? (await db.user.query('SELECT public.leggi_imprese_contabili() x')).rows[0].x[0].id
          data=(await db.user.query('SELECT public.anteprima_bluenext_impresa($1,$2) x',[impresa,JSON.stringify(args.p_documenti)])).rows[0].x
          // Isolate the renderer contract independently of fixture matching and imported identities.
          data.righe[0]={...data.righe[0],certa:true,cantiere:ids.c,riepilogo:{...empty,numero:incomplete?1:0}}
        } else if(name==='salva_bozza_contabile') data=(await db.user.query('SELECT public.salva_bozza_contabile($1,$2,$3,$4,$5) x',[args.p_id,args.p_impresa,args.p_revisione,args.p_tipo,JSON.stringify(args.p_dati)])).rows[0].x
        else if(name==='leggi_bozze_contabili') data=(await db.user.query('SELECT public.leggi_bozze_contabili($1,$2) x',[args.p_impresa,args.p_id])).rows[0].x
        else throw Error('WRITE_OR_UNEXPECTED_RPC_REJECTED')
        res.setHeader('Content-Type','application/json');res.end(JSON.stringify({data,error:null}));return
      }
      const file=path.join(dir,'public',path.basename(req.url.split('?')[0]))
      if(fs.existsSync(file)&&fs.statSync(file).isFile()){res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':'application/json');res.end(fs.readFileSync(file));return}
      res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script src="/bundle.js"></script>')
    } catch {res.setHeader('Content-Type','application/json');res.end(JSON.stringify({data:null,error:{code:'LOCAL_TEST_ERROR'}}))}
  })
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port
  browser=await chromium.launch({...opzioniBrowser(),headless:true,args:['--disable-background-networking']})
  const archive=new JSZip();for(let i=1;i<=17;i++)archive.file(`invoice-${i}.xml`,syntheticXml(String(i)))
  const zip=await archive.generateAsync({type:'nodebuffer'})
  let original=null, originalDigest=null
  if(process.env.ARTECNA_ORIGINAL_ZIP){original=fs.readFileSync(process.env.ARTECNA_ORIGINAL_ZIP);originalDigest=hash(original)}
  const cases=[['17-documents.zip',zip],['single.xml',Buffer.from(syntheticXml())]]
  if(original)cases.unshift(['original-user.zip',original])
  if(process.env.ARTECNA_ORIGINALS_DIR){
    const combined=new JSZip(),seen=new Set()
    const add=(bytes)=>{const text=bytes.toString('utf8');if(!/<DatiGeneraliDocumento>[\s\S]*?<Data>2026-/.test(text)||seen.has(hash(bytes)))return;seen.add(hash(bytes));combined.file(`document-${seen.size}.xml`,bytes)}
    for(const entry of fs.readdirSync(process.env.ARTECNA_ORIGINALS_DIR)){
      const file=path.join(process.env.ARTECNA_ORIGINALS_DIR,entry)
      if(/\.xml$/i.test(entry))add(fs.readFileSync(file))
      if(/\.zip$/i.test(entry)){const z=await JSZip.loadAsync(fs.readFileSync(file),{checkCRC32:true});for(const e of Object.values(z.files))if(!e.dir&&/\.xml$/i.test(e.name))add(await e.async('nodebuffer'))}
    }
    assert.equal(seen.size,17,'Coverage of original 2026 XML documents')
    cases.push(['originals-2026-17.zip',await combined.generateAsync({type:'nodebuffer'})])
  }
  for(const width of [1440,390]) {
    const context=await browser.newContext({viewport:{width,height:width===390?844:1000},locale:'it-IT',serviceWorkers:'block'})
    await context.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
    const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message))
    for(const [name,buffer]of cases){
      await page.goto(`http://127.0.0.1:${port}`);await page.getByRole('button',{name:'Analizza archivio Bluenext',exact:true}).click()
      await page.locator('input[type=file]').setInputFiles({name,mimeType:name.endsWith('.zip')?'application/zip':'text/xml',buffer})
      await page.getByRole('button',{name:`Rimuovi ${name}`,exact:true}).waitFor()
      await page.getByRole('button',{name:'Analizza XML + Excel',exact:true}).click()
      if(baseline){await page.waitForFunction(()=>!document.querySelector('h2'),null,{timeout:30000});assert(errors.some(x=>x.includes("null (reading 'length')")));break}
      await page.getByRole('heading',{name:'Conferma complessiva',exact:true}).waitFor()
      assert.equal(errors.length,0)
      await apriDettagli(page, 'Abbinamenti, stato fiscale e operazioni avanzate')
      assert.equal(await page.getByRole('button',{name:/^Prepara riconciliazione/}).count(),0)
      await richiediRiconciliazione(page)
      assert(await page.getByRole('button',{name:'Conferma operazioni certe',exact:true}).isDisabled())
      await page.getByRole('button',{name:'Salva bozza privata',exact:true}).click();await page.getByText('Bozza privata salvata.',{exact:false}).waitFor()
      await page.reload();await page.getByRole('button',{name:'Analizza archivio Bluenext',exact:true}).click()
      await page.getByRole('button',{name:'Riprendi una bozza salvata',exact:true}).click();await page.getByRole('button',{name:'Riprendi',exact:true}).first().click()
      await page.getByRole('button',{name:`Rimuovi ${name}`,exact:true}).waitFor()
      assert.equal(await page.getByRole('heading',{name:'Conferma complessiva',exact:true}).count(),0)
      await page.getByRole('button',{name:'Analizza XML + Excel',exact:true}).click();await page.getByRole('heading',{name:'Conferma complessiva',exact:true}).waitFor()
      await richiediRiconciliazione(page)
      assert(await page.getByRole('button',{name:'Conferma operazioni certe',exact:true}).isDisabled())
      checks.push(`${width}: ${name}, nullable summary, preserved draft bytes, reanalysis, no attestation restored`)
    }
    if(baseline){checks.push(`${width}: published component reproduces exact null-length crash`);await context.close();continue}
    incomplete=true;await page.getByRole('button',{name:'Analizza XML + Excel',exact:true}).click();await page.getByRole('alert').filter({hasText:'riepilogo dell’anteprima incompleto'}).waitFor()
    assert.equal(await page.getByRole('heading',{name:'Conferma complessiva',exact:true}).count(),0);incomplete=false
    const broken=new JSZip();broken.file('valid-before.xml',syntheticXml('B1'));broken.file('bad.xml','<broken');broken.file('valid-after.xml',syntheticXml('B2'))
    const workbook=XLSX.utils.book_new();XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet([['Num. documento','Data doc.','Tipo','Cliente','Partita IVA','Importo','Esito invio','Data Importazione','Non Registrata','Id SDI'],['17','27/11/2026','Fattura','CLIENTE FIXTURE','RSSMRA80A01H501U',5000,'Impossibilità di recapito','28/11/2026',true,'18746061890']]),'Report')
    const payload={broken:(await broken.generateAsync({type:'nodebuffer'})).toString('base64'),zip:zip.toString('base64'),excel:XLSX.write(workbook,{type:'buffer',bookType:'xlsx'}).toString('base64')}
    const parsed=await page.evaluate(async p=>{
      const file=(n,b)=>new File([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],n)
      const parse=async list=>window.parser.analizzaFonti(await Promise.all(list.map(([n,b])=>window.parser.preparaFile(file(n,b)))))
      const mixed=await parse([['mixed.zip',p.broken]]),cross=await parse([['all.zip',p.zip],['report.xlsx',p.excel]]),bad=await parse([['damaged.zip',btoa('not a ZIP')]])
      return {mixedCount:mixed.documenti.length,namedError:mixed.anomalie.some(x=>x.includes('bad.xml')&&x.includes('Verifica o sostituisci')),crossCount:cross.documenti.length,reports:cross.documenti.filter(x=>x.report).length,badRejected:bad.documenti.length===0&&bad.anomalie.length>0}
    },payload)
    assert.deepEqual(parsed,{mixedCount:2,namedError:true,crossCount:17,reports:1,badRejected:true});assert.deepEqual(errors,[])
    checks.push(`${width}: incomplete nonzero summary blocked with file/action; bad XML isolated; damaged ZIP; ZIP17 + Excel; no unhandled errors`)
    await context.close()
  }
  assert(!calls.some(n=>n.startsWith('conferma_')))
  const report={green:true,baseline:baseline||null,checks,originalSha256:originalDigest,productionRequests:0,accountingConfirmations:0}
  fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({...report,artifacts:dir}))
} finally {if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));await db.close()}
