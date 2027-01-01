import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import { opzioniBrowser } from '../../tests/support/browserLocale.mjs'

const { chromium } = createRequire(import.meta.url)(process.env.ARTECNA_PLAYWRIGHT_MODULE || 'playwright')

// Registro, selettore dell'anno e conteggi reali. Dati di prova già letti, nessuna connessione.
const fixture = String.raw`
import { createRoot } from 'react-dom/client'
import './app/globals.css'
import tema from './app/design/theme/engine.js'
import Registro from './app/components/RegistroFattureFornitoriPanel'
tema.apply(document, tema.resolve(tema.DEFAULT()))
const fatture = ['A','B','C'].map((n,i)=>({id:n,numero_fattura:n,fornitore:'Fornitore '+n,
  data_fattura:i===2?'2025-12-30':'2026-03-10',tipo_documento:'TD01',importo_totale:150,stato:'assegnata'}))
const voce = (id, fattura, tipo, totale, quota, iva, costo) => [id, {
  riga_id:id,fattura_id:fattura,tipo,totale,quota,iva,costo,uscita:null,descrizione:id,riferimento:'Cliente di prova',
  motivo:'Prova',revisione:1
}]
const personali = new Map([
  voce('Maniglia','A','personale',100,0,0,0),
  voce('Guanti','A','personale',50,0,0,0),
  voce('Vernice','B','promiscuo',80,25,0,100),
  voce('Pennello','B','promiscuo',20,50,40,60),
  voce('Scala','B','da_verificare',30,0,null,null),
  voce('Copertura','B','ripristina',20,null,null,null),
  voce('Legno','C','personale',150,0,0,0)
])
window.chiamate = {abilitato:true, disponibile:true, diIntervento:new Map(), impieghi:new Map([
  ['Maniglia',{origine:'personale',originale:10,usata:4,costo:40}],
  ['Guanti',{origine:'personale',originale:1,usata:1,costo:50}]
]),trasferisci:({righe})=>window.richiesta=righe[0]}
window.spese = {personali,perFattura:new Map()}
const root = createRoot(document.getElementById('root'))
const props = {
  cantieri:[],fattureFornitori:fatture,fattureOrdinate:fatture,righeFatturaAperta:[],righeFatturaDaAssegnare:[],
  filtroFattureFornitore:'',statoRegistroFornitori:'pronto',aggiornaRegistroFornitori:()=>{},azzeraDateFornitori:()=>{},
  ordineFatture:{campo:'data_fattura',direzione:'desc'},apriFatturaFornitore:id=>window.aggiorna({fatturaApertaId:id}),
  setRigheFatturaAperta:()=>{},setFatturaApertaId:id=>window.aggiorna({fatturaApertaId:id}),formatMoney:String
}
window.aggiorna = p => root.render(<main><Registro {...props} {...p}/></main>)
window.aggiorna()
`
const { outputFiles } = await build({
  stdin: { contents: fixture, loader: 'tsx', resolveDir: process.cwd() },
  bundle: true, write: false, outdir: 'virtual', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [{ name: 'dati-fittizi', setup(builder) {
    builder.onLoad({filter:/useSpeseFattura\.ts$/},()=>({contents:'export const useSpeseFattura=()=>window.spese'}))
    builder.onLoad({filter:/useChiamate\.ts$/},()=>({contents:'export const useChiamate=()=>window.chiamate'}))
    builder.onLoad({filter:/supabaseClient\.ts$/},()=>({contents:'export const supabase = {}'}))
    builder.onLoad({filter:/(ImportaFattureDocumenti|InviaMaterialiFatturaEconomia|AddebitoClienteFattura|PulsanteGuida|PagamentiFornitoriPanel)\.tsx$/},
      ()=>({contents:'export default function Placeholder(){return null}'}))
  } }]
})
const browser = await chromium.launch({ ...opzioniBrowser(), headless: true })
try {
  for (const width of [1280,360]) {
    const page = await browser.newPage({ viewport:{width,height:850},locale:'it-IT',serviceWorkers:'block' })
    const errori=[]
    await page.route('**/*', route=>{errori.push(route.request().url());return route.abort()})
    page.setDefaultTimeout(6000)
    page.on('pageerror', e=>errori.push(e.message))
    await page.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style id="ao-theme-runtime"></style><div class="ao-app-shell" id="root"></div>')
    for(const f of outputFiles) {
      if(f.path.endsWith('.css'))await page.addStyleTag({content:f.text})
      if(f.path.endsWith('.js'))await page.addScriptTag({content:f.text})
    }
    const clic = name => page.getByRole('button',{name,exact:true}).click()
    await clic('2026')
    await clic('Spese personali')
    const scheda=page.getByRole('region',{name:'Spese personali'})
    const totali=async()=> (await scheda.locator('dd').allInnerTexts()).map(s=>s.split(',')[0])
    const scegli=(name,value)=>scheda.getByRole('combobox',{name,exact:true}).selectOption(value)
    await scheda.getByText('4 righe · 2 fatture').waitFor()
    assert.deepEqual(await totali(), ['130','30','30','—'])
    assert.equal(await scheda.evaluate(n=>n.scrollWidth<=n.clientWidth+1),true)
    await scegli('IVA detraibile','zero')
    await scegli('Costo deducibile','intera')
    assert.deepEqual(await totali(),['60','20','0','—'])
    await scheda.getByText('1 riga · 1 fattura').waitFor()
    await scegli('Uso','personale')
    await scheda.getByText('Nessuna riga corrisponde ai filtri.').waitFor()
    assert.deepEqual(await totali(),[])
    await clic('Azzera filtri personali')
    await scegli('IVA detraibile','parziale')
    await scegli('Costo deducibile','parziale')
    assert.deepEqual(await totali(),['10','10','0','—'])
    await scegli('IVA detraibile','verifica')
    await scegli('Costo deducibile','verifica')
    assert.deepEqual(await totali(),['0','0','30','—'])
    await clic('Azzera filtri personali')
    await scheda.getByRole('searchbox').fill('maniglia')
    assert.deepEqual(await totali(),['60','0','0','—'])
    await clic('Trasferisci a intervento')
    assert.equal(await page.evaluate(()=>window.richiesta.totale),100)
    await clic('Apri fattura A')
    await page.locator('summary').filter({hasText:'Spese personali'}).click()
    await page.locator('details[open]').getByText(/Già trasferiti agli interventi/).waitFor()
    await clic('Chiudi fattura')
    await clic('Azzera filtri personali')
    await clic('2025')
    await scheda.getByText('1 riga · 1 fattura').waitFor()
    assert.deepEqual(await totali(),['150','0','0','—'])
    await page.evaluate(()=>{window.spese.caricamento=true;window.aggiorna()})
    await page.getByText(/Verifica delle spese personali/).waitFor()
    assert.equal(await page.locator('dd').count(),0)
    await page.evaluate(()=>{window.spese.caricamento=false;window.spese.errore=true;window.aggiorna()})
    await page.getByText(/Spese personali e quote aziendali non disponibili/).waitFor()
    assert.equal(await page.locator('dd').count(),0)
    await page.evaluate(()=>{window.spese.errore=false;window.spese.personali.clear();window.aggiorna()})
    await page.getByText(/Nessuna spesa personale/).waitFor()
    await clic('Fatture')
    await page.getByText('Fornitore C',{exact:true}).waitFor()
    assert.deepEqual(errori,[])
    await page.close()
    console.log('Registro e spese personali verificati a '+width+' px')
  }
} finally {
  await browser.close()
}
