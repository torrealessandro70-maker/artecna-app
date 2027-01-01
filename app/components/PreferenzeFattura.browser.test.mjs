import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import { opzioniBrowser } from '../../tests/support/browserLocale.mjs'
const { chromium } = createRequire(import.meta.url)(process.env.ARTECNA_PLAYWRIGHT_MODULE || 'playwright')

const { outputFiles } = await build({
  stdin: { loader: 'tsx', resolveDir: process.cwd(), contents: `
    import { createRoot } from 'react-dom/client'
    import FatturaOperativa from './app/components/FatturaOperativa'
    const root = createRoot(document.getElementById('root'))
    window.aggiorna = () => root.render(<FatturaOperativa {...window.proprieta}
      cantieri={[...window.proprieta.cantieri]} onDisponibilita={() => window.prova.contesti++}
      onAggiornamentoFattura={() => window.prova.aggiornamenti++} />)
    window.aggiorna()
  ` },
  bundle: true, write: false, jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [{ name: 'dati-fittizi', setup(builder) {
    builder.onLoad({ filter: /supabaseClient\.ts$/ }, () => ({ contents: 'export const supabase = window.db' }))
  } }]
})

function prepara() {
  const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
  const fatturaId = id(1)
  const cantieri = [{ id: id(2), nome: 'Cantiere di prova' },
    { id: id(3), nome: 'Nome di prova', destinazione_amministrativa: 'archivio_acquisti_personali' }]
  const prova = window.prova = { errori: [], contesti: 0, aggiornamenti: 0, xml: 0, scritture: [] }
  const vietato = azione => { prova.errori.push(azione); throw Error(azione) }
  const righe = [null, 'KG', '', 'PZ'].map((unita_misura, i) => Object.freeze({
    id: id(10 + i), numero_riga: i + 1, fattura_id: fatturaId, descrizione: 'Articolo ' + (i + 1),
    quantita: 1, prezzo_unitario: (i+1)*10, totale_riga: (i+1)*10, unita_misura,
    categoria_economica: i === 0 || i === 2 ? '' : null, cantiere: null, cantiere_id: null
  }))
  const valori = righe.map(r => ({
    fattura_riga_id: r.id, quantita_originale: 1, quantita_assegnata: 0, quantita_residua: 1, stato: 'da_assegnare',
    assegnazioni: [], gia_presente_nella_raccolta: false, quantita_assegnata_economia: 0,
    quantita_assegnata_cantiere: 0, quantita_assegnata_impresa: 0
  }))
  window.proprieta = { fatturaId, cantieri, documento: {
    righe: Object.freeze(righe), personali: new Map(), onCategoria: () => vietato('categoria'),
    onRiferimento: () => vietato('riferimento'), onSalva: () => vietato('documento')
  }}
  const voci = []
  window.db = {
    from(t) {
      if (t !== 'fatture_fornitori') vietato(t)
      return {
        select(c) { this.c = c; return this },
        eq(k, v) { return k === 'id' && v === fatturaId ? this : vietato(k) },
        single() {
          if (this.c === 'id,stato') return { data: { id: fatturaId, stato: 'da_assegnare' }, error: null }
          if (this.c !== 'id,xml_testo') vietato(this.c)
          prova.xml++
          const xml_testo = '<xml><DettaglioLinee><NumeroLinea>3</NumeroLinea><UnitaMisura>MQ</UnitaMisura></DettaglioLinee></xml>'
          return { data: { id: fatturaId, xml_testo }, error: null }
        }
      }
    },
    async rpc(nome, args) {
      if (nome === 'leggi_spese_personali' && args.p_fattura === fatturaId) return {data:voci.slice(), error:null}
      if (nome === 'salva_spesa_personale' && args.p_fattura === fatturaId) {
        prova.scritture.push(args)
        const r = righe.find(v => v.id === args.p_riga)
        if (!r || r.totale_riga !== args.p_totale || args.p_assegnata || args.p_categoria !== r.categoria_economica ||
          args.p_revisione !== 0 || voci.some(v => v.riga_id === args.p_riga)) vietato('riga inattesa')
        const voce = { data:'2027-01-01T10:00:00Z', revisione:1, riga_id:r.id, fattura_id:fatturaId,
          totale:r.totale_riga, descrizione:r.descrizione, tipo:args.p_tipo, riferimento:args.p_riferimento,
          iva:args.p_iva, costo:args.p_costo, quota:args.p_quota, uscita:args.p_uscita, motivo:args.p_motivo }
        voci.push(voce)
        return {data:voce, error:null}
      }
      if (args.p_fattura_id !== fatturaId) vietato('fattura')
      if (!['leggi_disponibilita_materiali_fattura', 'leggi_assegnazioni_materiali_fattura'].includes(nome)) vietato(nome)
      return { data: valori, error: null }
    }
  }
}

const browser = await chromium.launch({ ...opzioniBrowser(), headless: true })
try {
  const page = await browser.newPage({ locale: 'it-IT', serviceWorkers: 'block' })
  const errori = []
  page.setDefaultTimeout(5000)
  page.on('pageerror', e => errori.push(e.message))
  await page.route('**/*', route => { errori.push(route.request().url()); return route.abort() })
  await page.setContent('<!doctype html><div id="root"></div>')
  await page.evaluate(prepara)
  await page.addScriptTag({ content: outputFiles[0].text })
  const campi = page.locator('[data-guida=ff-um-riga]')
  const unita = () => campi.evaluateAll(select => select.map(s => s.value))
  await campi.first().waitFor()
  const destinazione = page.getByLabel('Destinazione predefinita')
  const riparto = page.getByRole('region', {name:'Ripartizione acquisti'})
  const importi = () => riparto.locator('dd').evaluateAll(dd =>
    dd.map(d => Array.from(d.innerText.matchAll(/\d+,\d\d/g), m => m[0])))
  assert.equal(await destinazione.inputValue(), 'libera')
  assert.deepEqual(await importi(), [['100,00'],['100,00','100,00'],['0,00']])
  await destinazione.selectOption('economia')
  assert.equal(await page.locator('[data-guida=ff-applica]').count(), 1)
  await destinazione.selectOption('libera')
  assert.equal(await page.locator('[data-guida=ff-applica]').count(), 0)
  assert.deepEqual(await unita(), ['Pz', 'KG', 'MQ', 'Pz'])
  const comune = page.locator('[data-guida=ff-um]')
  assert.equal(await comune.inputValue(), 'Pz')
  await campi.first().selectOption('ML')
  await page.getByLabel('Seleziona riga 2', { exact: true }).check()
  await page.evaluate(() => { window.aggiorna(); return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))) })
  assert.deepEqual(await unita(), ['ML', 'KG', 'MQ', 'Pz'])
  await comune.selectOption('NR')
  await page.locator('[data-guida=ff-applica-um]').click()
  assert.deepEqual(await unita(), ['ML', 'NR', 'MQ', 'Pz'])
  assert.deepEqual(await page.evaluate(() => window.proprieta.documento.righe.map(r => r.unita_misura)), [null, 'KG', '', 'PZ'])
  const prova = await page.evaluate(() => window.prova)
  assert.equal(prova.contesti, 1)
  assert.equal(prova.xml, 1)
  assert.deepEqual(prova.errori, [])
  assert.deepEqual(errori, [])
  console.log('U.M. predefinita, XML, scelta manuale e aggiornamento opzioni verificati')
  await page.getByLabel('Seleziona riga 1', { exact: true }).check()
  await page.getByLabel('Destinazione predefinita').selectOption('personale')
  const riferimento = page.getByLabel('Riferimento privato')
  assert.equal(await riferimento.inputValue(), 'Nome di prova')
  await riferimento.fill('Riferimento modificato')
  const apri = page.getByRole('button', { name: /Anteprima spese personali/ })
  assert.equal(await page.getByText('Da confermare', {exact:true}).count(), 2)
  await apri.click()
  const dialogo = page.getByRole('dialog')
  await dialogo.waitFor()
  const tipo = dialogo.getByLabel('Classificazione', {exact:true})
  const conferma = dialogo.getByRole('button', {name:'Conferma e salva'})
  assert.equal(await tipo.inputValue(), 'personale')
  assert.equal(await dialogo.getByLabel('Nome di riferimento').inputValue(), 'Riferimento modificato')
  assert.match(await dialogo.innerText(), /30,00/)
  assert.equal(await dialogo.getByLabel('Quota privata pagata').count(), 0)
  assert.match(await dialogo.innerText(), /IVA detraibile 0% · Costo deducibile 0%/)
  await dialogo.getByText('Annulla', {exact:true}).click()
  assert.deepEqual(await page.evaluate(() => window.prova.scritture), [])
  await apri.click()
  await tipo.selectOption('promiscuo')
  assert.ok(await conferma.isDisabled())
  await dialogo.getByLabel('Uso impresa (%)').fill('40')
  await dialogo.getByLabel('IVA detraibile (%)').fill('25')
  await dialogo.getByLabel('Costo deducibile (%)').fill('35')
  assert.match(await dialogo.innerText(), /Impresa 12,00.*Personale 18,00/)
  await conferma.click()
  await page.getByText('Righe confermate 2 su 2', { exact:false }).waitFor()
  const stato = await page.evaluate(() => window.prova)
  assert.equal(stato.aggiornamenti, 1)
  assert.deepEqual(stato.scritture.map(v => [v.p_totale,v.p_tipo,v.p_quota,v.p_iva,v.p_costo,v.p_uscita,v.p_riferimento]),
    [10,20].map(t => [t,'promiscuo',40,25,35,null,'Riferimento modificato']))
  assert.equal(await destinazione.inputValue(), 'libera')
  assert.deepEqual(await importi(), [['100,00'],['82,00','70,00'],['18,00']])
  await destinazione.selectOption('personale')
  await page.getByLabel('Seleziona riga 4', { exact: true }).check()
  await apri.click()
  assert.equal(await tipo.inputValue(), 'personale')
  await conferma.click()
  await dialogo.waitFor({state:'hidden'})
  assert.deepEqual(await importi(), [['100,00'],['42,00','30,00'],['58,00']])
  await page.locator('[data-guida=ff-categoria]').first().selectOption('personale')
  assert.equal(await tipo.inputValue(), 'da_verificare')
  await dialogo.getByText('Segnala materiali per casa').click()
  await conferma.click()
  await dialogo.waitFor({state:'hidden'})
  const fine = await page.evaluate(() => window.prova)
  assert.equal(fine.scritture.length, 4)
  const privata = fine.scritture[2]
  assert.deepEqual([privata.p_totale,privata.p_tipo,privata.p_iva,privata.p_costo], [40,'personale',0,0])
  assert.deepEqual(await importi(), [['100,00'],['12,00','0,00'],['58,00'],['30,00']])
  const casa = fine.scritture[3]
  assert.deepEqual([casa.p_tipo,casa.p_iva,casa.p_costo],['da_verificare',null,null])
  assert.match(casa.p_motivo, /Materiali per casa/)
  assert.deepEqual(fine.errori, [])
  assert.deepEqual(errori, [])
  console.log('Anteprima modificabile, annullamento, IVA e costo distinti, materiali per casa e residuo libero verificati')
} finally {
  await browser.close()
}
