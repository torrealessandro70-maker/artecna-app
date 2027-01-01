import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import { opzioniBrowser } from '../../tests/support/browserLocale.mjs'

const { chromium } = createRequire(import.meta.url)(process.env.ARTECNA_PLAYWRIGHT_MODULE || 'playwright')

// Componente reale, dati sintetici e letture locali. Anche la risposta tardiva
// di una richiesta già annullata deve restare confinata al suo cantiere.
const fixture = String.raw`
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import './app/globals.css'
import tema from './app/design/theme/engine.js'
import Anteprima from './app/components/AnteprimaAggiornamentiSal'

tema.apply(document, tema.resolve(tema.DEFAULT()))
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
const euro = n => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
const stato = window.prova = { chiamate: [], azioni: [], errore: false, ritarda: false }
const varianti = ['bozza', 'proposta'].map((fase, i) => ({
  id: id(10 + i), cantiere_id: id(1), preventivo_contrattuale_id: id(101),
  stato: fase, numero: i ? 3 : null, titolo: i ? 'Aggiunta infissi' : 'Riduzione rivestimenti',
  data_variante: '2027-01-02', importo_delta_approvato: null, approvata_at: null
}))
const raccolta = (cantiere, numero, titolo, totale, stato = 'bozza') => ({
  id: id(1000 + numero), cantiere_id: cantiere, numero, titolo, stato, totale,
  data: '2027-01-01', revisione: 1, righe_non_valorizzate: 0, numero_registrazioni: 1, numero_escluse: 0
})
async function leggi(nome, { p_cantiere_id: c, p_variante_id: v }) {
  stato.chiamate.push(nome)
  if (nome === 'leggi_varianti_cantiere') {
    if (stato.ritarda) {
      stato.ritarda = false
      await new Promise(resolve => { stato.rilascia = resolve })
    }
    return { data: c === id(1) ? varianti : [], error: null }
  }
  if (nome === 'leggi_raccolte_economia_cliente') {
    if (stato.errore) {
      stato.errore = false
      return { data: null, error: { code: '42501' } }
    }
    return { data: c === id(1) ? [
      raccolta(c, 1, 'Ore di posa', 120.45), raccolta(c, 2, 'Fornitura tasselli', 7.30),
      raccolta(c, 3, 'Già convertita in variante', 50.03, 'chiusa')
    ] : [raccolta(c, 4, 'Ripristino intonaco', 92.15)], error: null }
  }
  if (nome === 'leggi_lavorazioni_variante' && varianti.some(r => r.id === v)) {
    const riduzione = v === id(10)
    return { data: [{ id: riduzione ? 31 : 32, numero_riga: 1, variante_id: v,
      operazione: riduzione ? 'riduzione_residua' : 'nuova', descrizione: 'Lavorazione sintetica',
      quantita_delta: riduzione ? -1 : 1, prezzo_unitario: riduzione ? 12.10 : 50.03,
      riferimento_preventivo_lavorazione_id: riduzione ? 700 : null, riferimento_variante_lavorazione_id: null,
      delta_contratto: riduzione ? '-12.10' : '50.03' }], error: null }
  }
  throw Error('RPC inattesa: ' + nome)
}
const client = { rpc(nome, args) {
  const query = { then: (ok, ko) => leggi(nome, args).then(ok, ko) }
  for (const filtro of ['select', 'eq', 'in', 'order', 'range', 'abortSignal']) query[filtro] = () => query
  return query
} }
function Scheda() {
  const [numero, scegli] = useState(1)
  return <main style={{ padding: 12 }}>
    <button onClick={() => scegli(2)}>Secondo cantiere</button>
    <Anteprima client={client} cantiereId={id(numero)} contrattoId={id(numero + 100)} formatMoney={euro}>
      <summary>Aggiornamenti contrattuali</summary>
      <section id="approvati">
        <p>Totale approvato {euro(8789.45)}</p>
        <button onClick={() => stato.azioni.push('stampa')}>Stampa dettaglio</button>
        <button onClick={e => stato.azioni.push(e.currentTarget.closest('section').innerText)}>Esporta Excel</button>
      </section>
    </Anteprima>
  </main>
}
createRoot(document.getElementById('root')).render(<Scheda />)
`

const { outputFiles } = await build({
  stdin: { contents: fixture, loader: 'tsx', resolveDir: process.cwd() },
  bundle: true, write: false, outdir: 'virtual', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }
})
const browser = await chromium.launch({ ...opzioniBrowser(), headless: true })
try {
  for (const width of [1440, 360]) {
    const context = await browser.newContext({ viewport: { width, height: 850 }, locale: 'it-IT', serviceWorkers: 'block' })
    const errori = []
    await context.route('**/*', route => {
      errori.push(route.request().url())
      return route.abort()
    })
    const page = await context.newPage()
    page.setDefaultTimeout(5000)
    page.on('pageerror', e => errori.push(e.message))
    page.on('popup', () => errori.push('Apertura finestra inattesa'))
    page.on('download', () => errori.push('Download inatteso'))
    await page.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style id="ao-theme-runtime"></style><div class="ao-app-shell" id="root"></div>')
    for (const f of outputFiles) {
      if (f.path.endsWith('.css')) await page.addStyleTag({ content: f.text })
      if (f.path.endsWith('.js')) await page.addScriptTag({ content: f.text })
    }
    const apri = async () => {
      const titolo = page.locator('summary').filter({ hasText: /^Aggiornamenti contrattuali$/ })
      await titolo.waitFor()
      if (!await titolo.evaluate(el => el.parentElement.open)) await titolo.click()
    }
    const testo = async () => (await page.locator('main').innerText()).replace(/\s+/g, ' ')
    const verificaLarghezza = async () =>
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
    await page.getByText('Aggiornamenti contrattuali', { exact: true }).waitFor()
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    assert.deepEqual(await page.evaluate(() => window.prova.chiamate), [])
    await apri()
    const anteprima = page.getByText('In attesa di approvazione', { exact: true })
    await anteprima.waitFor()
    await page.getByText(/Anteprima non ufficiale/i).waitFor()
    await page.getByText(/165,68/).first().waitFor()
    assert.match(await testo(), /127,75 €/)
    assert.match(await testo(), /37,93 €/)
    const approvati = await page.locator('#approvati').innerText()
    assert.match(approvati, /8\.789,45\s*€/)
    const dettaglio = page.locator('summary').filter({ hasText: /Vedi dettaglio/ })
    await dettaglio.click()
    const dettaglioVisibile = await testo()
    for (const titolo of ['Ore di posa', 'Fornitura tasselli', 'Aggiunta infissi', 'Riduzione rivestimenti'])
      assert.ok(dettaglioVisibile.includes(titolo), titolo)
    assert.doesNotMatch(dettaglioVisibile, /Già convertita/)
    assert.match(dettaglioVisibile, /[-−]\s*12,10 €/)
    const letture = ['leggi_varianti_cantiere', 'leggi_lavorazioni_variante', 'leggi_lavorazioni_variante', 'leggi_raccolte_economia_cliente']
    assert.deepEqual(await page.evaluate(() => window.prova.chiamate), letture)
    await verificaLarghezza()
    await page.emulateMedia({ media: 'print' })
    assert.equal(await anteprima.isVisible(), false)
    assert.doesNotMatch(await testo(), /165,68|Ore di posa|In attesa di approvazione/)
    assert.equal(await page.locator('#approvati').isVisible(), true)
    await page.emulateMedia({ media: 'screen' })
    await anteprima.waitFor()

    const aggiorna = page.getByRole('button', { name: /Aggiorna/i })
    await page.evaluate(() => { window.prova.errore = true })
    await aggiorna.click()
    const riprova = page.getByRole('button', { name: /Riprova/i })
    await riprova.waitFor()
    assert.doesNotMatch(await testo(), /165,68/)
    assert.equal(await page.locator('#approvati').innerText(), approvati)
    await riprova.click()
    await page.getByText(/165,68/).first().waitFor()

    await page.evaluate(() => { window.prova.ritarda = true })
    await aggiorna.click()
    await page.waitForFunction(() => !!window.prova.rilascia)
    await page.getByRole('button', { name: 'Secondo cantiere' }).click()
    await apri()
    await page.getByText(/92,15/).first().waitFor()
    await page.evaluate(async () => {
      window.prova.rilascia()
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
    })
    assert.match(await testo(), /92,15 €/)
    assert.doesNotMatch(await testo(), /165,68|Ore di posa|Riduzione rivestimenti/)
    assert.equal(await page.locator('#approvati').innerText(), approvati)
    assert.deepEqual(await page.evaluate(() => window.prova.azioni), [])
    assert.ok((await page.evaluate(() => window.prova.chiamate)).every(nome => letture.includes(nome)))
    await page.getByRole('button', { name: 'Esporta Excel' }).click()
    assert.deepEqual(await page.evaluate(() => window.prova.azioni), [approvati])
    await verificaLarghezza()
    assert.deepEqual(errori, [])
    await context.close()
    console.log('Anteprima aggiornamenti SAL, verificati ' + width + ' px')
  }
} finally {
  await browser.close()
}
