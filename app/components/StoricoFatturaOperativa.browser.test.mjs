import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import { opzioniBrowser } from '../../tests/support/browserLocale.mjs'

const { chromium } = createRequire(import.meta.url)(process.env.ARTECNA_PLAYWRIGHT_MODULE || 'playwright')

// Sostituiamo solo il trasporto dati. Restano reali il componente, i lettori
// delle RPC, la verifica delle quantità e la composizione dello storico.
const { outputFiles } = await build({
  stdin: { loader: 'tsx', resolveDir: process.cwd(), contents: `
    import { createRoot } from 'react-dom/client'
    import FatturaOperativa from './app/components/FatturaOperativa'
    createRoot(document.getElementById('root')).render(<FatturaOperativa {...window.proprieta} />)
  ` },
  bundle: true, write: false, jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [{ name: 'letture-locali', setup(builder) {
    builder.onLoad({ filter: /supabaseClient\.ts$/ }, () => ({ contents: 'export const supabase = window.db' }))
  } }]
})

function preparaFattura(caso) {
  const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
  const fatturaId = id(1)
  const cantieri = [{ id: id(2), nome: 'Accesso lettore' }, { id: id(3), nome: 'Casa delle rose' }, { id: id(4), nome: 'Villa verde' }]
  const prova = window.prova = { storico: [], anomalie: [], disponibilita: 0 }
  const vietato = azione => { prova.anomalie.push(azione); throw Error(azione) }
  const righe = [], quantita = [], dettagli = [], impresa = []
  function riga(descrizione, economia, cantiere, magazzino, visibili, residuo = 0) {
    const rigaId = id(10 + righe.length)
    const q = economia + cantiere + magazzino + residuo
    const stato = residuo ? 'parzialmente_assegnata' : 'assegnata'
    righe.push({ id: rigaId, fattura_id: fatturaId, descrizione, quantita: q,
      prezzo_unitario: 2, totale_riga: q * 2, unita_misura: 'PZ', cantiere: null, cantiere_id: null,
      categoria_economica: magazzino ? 'magazzino' : 'materiale_cantiere' })
    const valori = { fattura_riga_id: rigaId, quantita_originale: q, quantita_assegnata: q - residuo, quantita_residua: residuo }
    quantita.push({ ...valori, gia_presente_nella_raccolta: false, quantita_assegnata_economia: economia,
      quantita_assegnata_cantiere: cantiere, quantita_assegnata_impresa: magazzino })
    const data = '2027-01-02T09:00:00Z'
    const assegnazioni = visibili.map(([sito, quantita, raccolta], i) => ({
      id: id(100 + righe.length * 10 + i), fattura_riga_id: rigaId, data, created_at: data,
      destinazione: sito ? raccolta ? 'economia' : 'cantiere' : 'impresa',
      categoria: sito ? null : 'magazzino', cantiere_id: sito?.id ?? null, cantiere: sito?.nome ?? null,
      raccolta_id: raccolta ? id(200 + i) : null, raccolta: raccolta ?? null,
      quantita, unita_misura: 'PZ', prezzo_unitario: 2, totale: quantita * 2
    }))
    // Impresa espone i totali globali, ma nessun dettaglio dei cantieri.
    impresa.push({ ...quantita.at(-1), stato, assegnazioni: magazzino ? assegnazioni : [] })
    dettagli.push({ ...valori, stato, assegnazioni: magazzino ? [] : assegnazioni })
  }
  if (caso !== 'magazzino') {
    riga('Tasselli', 5, 0, 0, [[cantieri[1], 5, 'Posa infissi']])
    riga('Maniglie', 0, 3, 0, [[cantieri[2], 3]])
    riga('Cerniere', 2, 4, 0, [[cantieri[1], 2, 'Posa infissi'], [cantieri[2], 4]])
    riga('Viti', 0, 9, 0, [[cantieri[2], 2]])
    riga('Rondelle', 0, 6, 0, [])
    // Un riferimento testuale preesistente non prova la destinazione effettiva.
    righe.at(-1).cantiere = 'Vecchia indicazione'
    riga('Guarnizioni', 3, 0, 0, [[cantieri[1], 3, 'Posa infissi']], 2)
  }
  riga('Scorte', 0, 0, 8, [[null, 8]])
  window.proprieta = { fatturaId, cantieri: caso === 'senzaAccessi' ? [] : cantieri, documento: {
    righe: Object.freeze(righe.map(r => Object.freeze(r))),
    onCategoria: () => vietato('categoria'), onRiferimento: () => vietato('riferimento'),
    onSalva: () => vietato('salvataggio')
  }, onAggiornamentoFattura: () => vietato('aggiornamento') }
  window.db = {
    from(tabella) {
      if (tabella !== 'fatture_fornitori') vietato(tabella)
      return {
        select(colonne) { return colonne === 'id,stato' ? this : vietato(colonne) },
        eq(k, v) { return k === 'id' && v === fatturaId ? this : vietato(k) },
        single() { return { data: { id: fatturaId, stato: caso === 'magazzino' ? 'assegnata' : 'parzialmente_assegnata' }, error: null } }
      }
    },
    async rpc(nome, arg) {
      if (arg.p_fattura_id !== fatturaId) vietato('altra fattura')
      if (nome === 'leggi_disponibilita_materiali_fattura' && arg.p_raccolta_id === null) {
        prova.disponibilita++
        return { data: quantita, error: null }
      }
      if (nome !== 'leggi_assegnazioni_materiali_fattura') vietato(nome)
      const accesso = arg.p_cantiere_id
      prova.storico.push(accesso)
      if (accesso === null) return { data: impresa, error: null }
      if (!cantieri.some(s => s.id === accesso)) vietato('accesso sconosciuto')
      if (caso === 'negato') return { data: null, error: { code: '42501', message: 'Accesso negato' } }
      return { data: dettagli, error: null }
    }
  }
}

const browser = await chromium.launch({ ...opzioniBrowser(), headless: true })
try {
  for (const caso of ['completo', 'negato', 'senzaAccessi', 'magazzino']) {
    const page = await browser.newPage({ locale: 'it-IT', serviceWorkers: 'block' })
    const errori = []
    page.setDefaultTimeout(5000)
    page.on('pageerror', e => errori.push(e.message))
    await page.route('**/*', route => { errori.push(route.request().url()); return route.abort() })
    await page.setContent('<!doctype html><div id="root"></div>')
    await page.evaluate(preparaFattura, caso)
    await page.addScriptTag({ content: outputFiles[0].text })
    const tabella = page.getByRole('region', { name: 'Tabella operativa fattura' })
    await tabella.locator('tbody tr').filter({ hasText: 'Scorte' }).waitFor()
    await tabella.getByText('Lettura assegnazioni…').first().waitFor({ state: 'hidden' })
    const intestazioni = await tabella.locator('thead th').allInnerTexts()
    const cella = (nome, colonna) => tabella.locator('tbody tr').filter({ hasText: nome })
      .locator('td').nth(intestazioni.indexOf(colonna))
    const riferimento = nome => cella(nome, 'Riferimento')
    const testo = async nome => (await riferimento(nome).innerText()).replace(/\s+/g, ' ')
    assert.equal(await tabella.locator('details[open]').count(), 0)
    assert.equal(await tabella.getByText(/Vedi assegnazioni\s*\(0\)/i).count(), 0)
    assert.match(await testo('Scorte'), /Magazzino 8 PZ/)
    assert.equal(await riferimento('Scorte').locator('select,input').count(), 0)
    if (caso !== 'magazzino') {
      for (const nome of ['Tasselli', 'Maniglie', 'Cerniere', 'Viti', 'Rondelle']) {
        assert.equal(await cella(nome, 'Residuo').innerText(), '0')
        assert.equal(await riferimento(nome).locator('select,input').count(), 0)
        assert.doesNotMatch(await testo(nome), /Accesso lettore|Vecchia indicazione|Scegli cantiere|Consulta storico/i)
      }
      assert.match(await testo('Rondelle'), /non disponib|non visibil|mancant/i)
    }
    if (caso === 'completo') {
      assert.match(await testo('Tasselli'), /Casa delle rose/)
      assert.match(await testo('Tasselli'), /Posa infissi/)
      assert.match(await testo('Tasselli'), /5\s*PZ/)
      assert.match(await testo('Maniglie'), /Villa verde/)
      assert.match(await testo('Maniglie'), /3\s*PZ/)
      const mista = await testo('Cerniere')
      for (const atteso of ['Casa delle rose', 'Posa infissi', 'Villa verde', '2 PZ', '4 PZ'])
        assert.ok(mista.includes(atteso), mista)
      assert.equal(await cella('Viti', 'Già assegnata').innerText(), '9')
      assert.match(await testo('Viti'), /Villa verde/)
      assert.match(await testo('Viti'), /2\s*PZ/)
      assert.match(await testo('Viti'), /parzial|non visibil|non disponib|incomplet/i)
      const parziale = riferimento('Guarnizioni')
      assert.equal(await cella('Guarnizioni', 'Residuo').innerText(), '2')
      assert.match(await testo('Guarnizioni'), /Già assegnato Casa delle rose .*Posa infissi 3 PZ Per il residuo/)
      const sito = parziale.getByRole('combobox', { name: /Cantiere/ })
      assert.ok(await sito.isVisible() && await sito.isEnabled())
      assert.equal(await sito.inputValue(), '')
      assert.equal(await parziale.getByRole('combobox', { name: /Raccolta/ }).inputValue(), '')
    } else if (caso !== 'magazzino') {
      assert.match(await testo('Tasselli'), /non disponib|non visibil|mancant/i)
      assert.doesNotMatch(await testo('Tasselli'), /Casa delle rose|Villa verde|Posa infissi/)
    }
    const prova = await page.evaluate(() => window.prova)
    assert.deepEqual(prova.anomalie, [])
    assert.equal(prova.disponibilita, 1)
    assert.equal(prova.storico[0], null)
    assert.equal(prova.storico.length, ['completo', 'negato'].includes(caso) ? 2 : 1)
    if (prova.storico.length === 2) assert.ok(prova.storico[1])
    assert.deepEqual(errori, [])
    await page.close()
    console.log('Storico fattura verificato, caso ' + caso)
  }
} finally {
  await browser.close()
}
