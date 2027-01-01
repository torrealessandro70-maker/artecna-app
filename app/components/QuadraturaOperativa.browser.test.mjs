import { cartellaProva, opzioniBrowser } from '../../tests/support/browserLocale.mjs'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url), { chromium } = require(process.env.ARTECNA_PLAYWRIGHT_MODULE || 'playwright')
const dir = cartellaProva('quadratura-browser-')
fs.writeFileSync(path.join(dir, 'harness.tsx'), `import React,{useState}from'react';import{createRoot}from'react-dom/client';import Quadratura from '../../app/components/QuadraturaContabilePanel';import Riconciliazione from '../../app/components/RiconciliazioneUnificata';
const a='00000000-0000-4000-8000-000000000007',f='00000000-0000-4000-8000-000000000005',u='00000000-0000-4000-8000-000000000001',c='00000000-0000-4000-8000-000000000003',i='00000000-0000-4000-8000-000000000011';
const snap={versione:1,autore:u,cantiere_id:c,cantiere:'Cantiere sintetico',acconti:[{id:a,data:'2026-11-20',descrizione:'4° acconto',importo:4545.45,attribuito:0,fiscale:{stato:'Da verificare'}}],fatture:[{id:f,numero:'17',data:'2026-11-27',cliente:'Cliente sintetico',totale:5000,attribuito_netto:0,documento:{valida:true,fonte:'Documento sintetico verificato',impronta:'fixture',gruppi:[{indice:0,imponibile:4545.45,iva:454.55,aliquota:10,natura:null}]},quote:[],collegamenti_netto:[],sdi:{}}],incassi:[{id:i,acconto_id:a,importo:5000,disponibile:5000,ricevuto_il:'2026-11-20',riferimento:'PROVA',metodo:'bonifico'}]};
const calls:string[]=[];let paid=false;const client={rpc:async(name:string)=>{calls.push(name);if(name==='leggi_fattura_sdi')return{data:{revisione:0,esito:'da_verificare'},error:null};if(name!=='leggi_riconciliazione_unificata')throw Error('WRITER_NOT_AUTHORIZED_IN_SMOKE');const d=structuredClone(snap);if(paid){d.acconti[0].attribuito=4545.45;d.incassi[0].disponibile=0;d.fatture[0].attribuito_netto=4545.45;d.fatture[0].quote=[{id:i,attribuzione_id:i,incasso_id:i,importo:5000,revocata:false,allocazioni:[{indice:0,imponibile:4545.45,iva:454.55}]}] as any}return{data:d,error:null}}};Object.assign(window,{fixtureCalls:()=>calls,fixturePaid:()=>{paid=true}});
const fonti=Object.fromEntries(['fatture_emesse','fatture_fornitori','acconti_cantiere','incassi_non_fatturati','pagamenti_operai','pagamenti_fornitori'].map(k=>[k,{stato:'pronta',righe:[]}]));fonti.fatture_emesse.righe=[{id:f,numero_fattura:'17',data_fattura:'2026-11-27',cliente:'Cliente sintetico',cantiere_id:c,totale:5000,importo_incassato:0}] as any;
const quota='00000000-0000-4000-8000-000000000012';
fonti.fatture_emesse.righe[0].quote_finanziarie_impresa={impronta:'a'.repeat(64),quote:[{id:quota,incasso_id:i,importo:5000,revocata:false,direzione:'incasso'}]};
const incassi={dati:{totale:500000,righe:[{totale:500000,quote:[{id:quota,fattura_id:f,importo:'5000',revocata:false,valida:false}]}]},da:'2026-01-01',a:'2026-12-31',errore:''};
function App(){const[open,setOpen]=useState(false);return <main id="area-lavoro-principale" style={{height:'95vh',overflow:'auto',padding:12}}><Quadratura fonti={fonti as any} periodo={{da:'2026-01-01',a:'2026-12-31'}} incassi={incassi as any}/><button onClick={()=>setOpen(true)}>Apri riconciliazione sintetica</button>{open&&<Riconciliazione client={client} fatturaId={f} onChiudi={()=>setOpen(false)}/>}</main>}createRoot(document.getElementById('root')!).render(<App/>);`)
fs.writeFileSync(path.join(dir, 'supabase-stub.ts'), "export const supabase={rpc:()=>{throw Error('Use the injected local client')}}")
fs.writeFileSync(path.join(dir, 'tsx-loader.cjs'), "const ts=require('typescript');module.exports=s=>ts.transpileModule(s,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText")
const webpack = require('next/dist/compiled/webpack/webpack'); webpack.init()
await new Promise((resolve,reject) => webpack.webpack({ mode:'development', target:'web', devtool:false, entry:path.join(dir,'harness.tsx'), output:{path:path.join(dir,'public'),filename:'bundle.js'},resolve:{alias:{[path.resolve('lib/supabaseClient.ts')]:path.join(dir,'supabase-stub.ts')},extensions:['.tsx','.ts','.js']},module:{rules:[{test:/\.tsx?$/,exclude:/node_modules/,use:path.join(dir,'tsx-loader.cjs')}]}},(e,s)=>e||s.hasErrors()?reject(e||Error(s.toString({all:false,errors:true}))):resolve()))
const server=http.createServer((req,res)=>{res.setHeader('Content-Type',req.url==='/bundle.js'?'application/javascript':'text/html; charset=utf-8');res.end(req.url==='/bundle.js'?fs.readFileSync(path.join(dir,'public/bundle.js')):'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script src="/bundle.js"></script>')})
await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port
let browser;const checks=[]
try {
  browser=await chromium.launch({...opzioniBrowser(),headless:true,args:['--disable-background-networking']})
  for (const width of [1440,390]) {
    const context=await browser.newContext({viewport:{width,height:900},locale:'it-IT',serviceWorkers:'block'})
    await context.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort())
    const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+port)
    const quad=page.getByRole('region',{name:'Quadratura contabile'});await quad.getByRole('heading').waitFor()
    assert.equal(await quad.locator('details[open]').count(),0)
    const riepilogo = await quad.innerText()
    assert.match(riepilogo,/Incassi verificati attribuiti alle fatture del periodo\s*5[.]?000,00/)
    assert.match(riepilogo,/Incassato gestionale consolidato\s*5[.]?000,00/)
    assert.match(riepilogo,/Da incassare secondo dichiarazioni\s*0,00/)
    const calcoli = quad.getByText('Fonti, calcoli e alternative',{exact:true})
    await calcoli.click()
    const dettaglio = await quad.innerText()
    assert.match(dettaglio,/Quote dei movimenti datati nel periodo\s*5[.]?000,00/)
    assert.match(dettaglio,/Disponibilità movimenti del periodo\s*0,00/)
    await calcoli.click()
    await quad.getByText(/Fatture, abbinamenti e gestione manuale/).click();await quad.getByLabel('Cerca fattura o cliente').fill('non esistente');assert.equal(await quad.locator('article').count(),0);await quad.getByLabel('Cerca fattura o cliente').fill('17');assert.equal(await quad.locator('article').count(),1)
    await page.getByRole('button',{name:'Apri riconciliazione sintetica'}).click();await page.getByText('Fonte: Documento sintetico verificato',{exact:true}).waitFor()
    assert.equal(await page.getByLabel('Pagamento lordo',{exact:true}).inputValue(),'00000000-0000-4000-8000-000000000011')
    assert.match(await page.getByText(/Quote proposte:/).innerText(),/454,55/)
    assert.equal(await page.getByRole('button',{name:'Conferma riconciliazione unica'}).isDisabled(),true)
    const advanced=page.getByText('Dettagli avanzati: fonti IVA e ripartizione manuale',{exact:true}).locator('..');assert.equal(await advanced.getAttribute('open'),null)
    await advanced.locator('summary').click();await page.getByLabel(/Quota imponibile — IVA/).fill('5000');await page.getByText('Quota superiore alla disponibilità imponibile della fattura.',{exact:true}).waitFor();assert(await page.getByRole('button',{name:'Conferma riconciliazione unica'}).isDisabled())
    await page.getByLabel(/Quota imponibile — IVA/).fill('4545,45');await page.getByLabel('Fonte documentale della base contrattuale').fill('Contratto sintetico conservato');await page.getByLabel(/Ho verificato che la quota/).check()
    await page.getByRole('button',{name:'Torna al riepilogo',exact:true}).click();await page.getByRole('button',{name:'Apri riconciliazione sintetica'}).click();await page.getByText(/Bozza ripresa in questa sessione/).waitFor();assert.equal(await page.getByLabel('Fonte documentale della base contrattuale').inputValue(),'Contratto sintetico conservato');assert.equal(await page.getByLabel(/Ho verificato che la quota/).isChecked(),false)
    await page.getByRole('button',{name:'Torna al riepilogo',exact:true}).click();await page.evaluate(()=>window.fixturePaid());await page.getByRole('button',{name:'Apri riconciliazione sintetica'}).click();await page.getByText(/Pagamento già interamente collegato: residuo finanziario zero/).waitFor()
    assert.equal(await page.getByRole('button',{name:'Conferma riconciliazione unica'}).isVisible(),false)
    await page.getByText('Tipo fiscale, SdI e storni',{exact:true}).click();await page.locator('select[name=esito]').waitFor();const letture=await page.evaluate(()=>window.fixtureCalls())
    assert(letture.includes('leggi_fattura_sdi'))
    assert(letture.filter(nome=>nome==='leggi_riconciliazione_unificata').length>=3)
    assert(letture.every(nome=>['leggi_fattura_sdi','leggi_riconciliazione_unificata'].includes(nome)))
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);assert.deepEqual(errors,[])
    await page.screenshot({path:path.join(dir,'quadratura-'+width+'.png'),fullPage:true});await context.close();checks.push(width+': KPI separati, dettagli chiusi, filtri, proposta, overbooking, ripresa bozza senza attestazioni, finanziario completo e SdI contestuale; zero writer')
  }
  console.log(JSON.stringify({green:true,checks,artifacts:dir,productionConnections:0}));fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify({green:true,checks},null,2))
} finally { if(browser)await browser.close();await new Promise(r=>server.close(r)) }
