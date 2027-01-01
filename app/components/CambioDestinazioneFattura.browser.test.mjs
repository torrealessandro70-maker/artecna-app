import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import { opzioniBrowser } from '../../tests/support/browserLocale.mjs'
const { chromium } = createRequire(import.meta.url)(process.env.ARTECNA_PLAYWRIGHT_MODULE || 'playwright')

// Come nel Registro, la categoria vive nel componente padre. L'aggiornamento
// dell'elenco rinnova le opzioni e lo storico senza riaprire il documento.
const { outputFiles } = await build({
  stdin: { loader: 'tsx', resolveDir: process.cwd(), contents: `
    import { useState } from 'react'
    import { createRoot } from 'react-dom/client'
    import FatturaOperativa from './app/components/FatturaOperativa'
    function Registro() {
      const [righe, setRighe] = useState(window.originali)
      const [personali, aggiorna] = useState(new Map())
      window.cambia = (id, campi) => setRighe(old => old.map(r => r.id === id ? {...r,...campi} : r))
      window.categorie = righe.map(r => r.categoria_economica)
      return <FatturaOperativa fatturaId={window.fatturaId} cantieri={[...window.cantieri]}
        onAggiornamentoFattura={() => {
          window.prova.aggiornamenti++
          if (window.senzaRete) throw Error('Rete non disponibile')
          aggiorna(new Map(window.voci))
        }}
        documento={{righe, personali,
          onCategoria: (id, categoria_economica) => window.cambia(id,{categoria_economica}),
          onRiferimento: (id, cantiere) => window.cambia(id,{cantiere}),
          onSalva: ids => window.prova.salvataggi.push(ids ?? 'tutte')
        }} />
    }
    createRoot(document.getElementById('root')).render(<Registro />)
  ` },
  bundle: true, write: false, jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [{ name: 'solo-dati-fittizi', setup(builder) {
    builder.onLoad({ filter: /supabaseClient\.ts$/ }, () => ({ contents: 'export const supabase = window.db' }))
  } }]
})

function prepara(caso) {
  const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
  const fattura = window.fatturaId = id(1)
  window.cantieri = [{ id: id(2), nome: 'Cantiere A' }, { id: id(3), nome: 'Cantiere B' },
    { id: id(4), nome: 'Archivio prova', destinazione_amministrativa: 'archivio_acquisti_personali' }]
  const voci = window.voci = new Map()
  const prova = window.prova = { aggiornamenti: 0, eventiQuote: [], scritture: [], salvataggi: [], assegnazioni: [], errori: [] }
  window.addEventListener('artecna:quote-personali', () => prova.eventiQuote.push(prova.aggiornamenti))
  const vietato = azione => { prova.errori.push(azione); throw Error(azione) }
  const righe = window.originali = ['',null,caso === 'registrata' ? 'materiale_cantiere' : ''].map((categoria_economica, i) =>
    Object.freeze({ id:id(10+i), fattura_id:fattura, numero_riga:i+1, descrizione:'Articolo '+(i+1),
      quantita:1, prezzo_unitario:10, totale_riga:10, unita_misura:'Pz', categoria_economica, cantiere:null, cantiere_id:null }))
  const valori = righe.map(r => ({ fattura_riga_id:r.id, quantita_originale:1, quantita_assegnata:0,
    quantita_residua:1, stato:'da_assegnare', assegnazioni:[], gia_presente_nella_raccolta:false,
    quantita_assegnata_economia:0, quantita_assegnata_cantiere:0, quantita_assegnata_impresa:0 }))
  window.db = {
    from(t) {
      if (t !== 'fatture_fornitori') vietato(t)
      return {
        select(c) { return c === 'id,stato' ? this : vietato(c) },
        eq(k, v) { return k === 'id' && v === fattura ? this : vietato(k) },
        single() { return { data: { id:fattura, stato:'da_assegnare' }, error:null } }
      }
    },
    async rpc(nome, a) {
      if (nome === 'leggi_spese_personali' && a.p_fattura === fattura) {
        if (caso === 'incerta' && voci.size > 0) return {data:null,error:{code:'timeout'}}
        return {data:[...voci.values()],error:null}
      }
      if (nome === 'salva_spesa_personale' && a.p_fattura === fattura) {
        prova.scritture.push(a)
        const r = righe.find(v => v.id === a.p_riga)
        if (!r || r.categoria_economica || r.categoria_economica !== a.p_categoria ||
            a.p_revisione !== (voci.get(r.id)?.revisione ?? 0) || a.p_assegnata !== 0 || a.p_totale !== r.totale_riga ||
            voci.has(r.id) !== (a.p_tipo === 'ripristina'))
          vietato('attesa non corrispondente alla riga libera')
        if (caso === 'conflitto' && r.numero_riga === 2) return {data:null,error:{code:'40001'}}
        const voce = { data:'2027-01-01T10:00:00Z', revisione:a.p_revisione+1, riga_id:r.id, fattura_id:fattura,
          totale:r.totale_riga, descrizione:r.descrizione, tipo:a.p_tipo, riferimento:a.p_riferimento,
          iva:a.p_iva, costo:a.p_costo, quota:a.p_quota, uscita:a.p_uscita, motivo:a.p_motivo }
        voci.set(r.id, voce)
        if ((caso === 'incerta' || caso === 'riletta') && r.numero_riga === 2) {
          window.senzaRete = caso === 'incerta'
          return {data:null,error:{code:'timeout'}}
        }
        return {data:voce,error:null}
      }
      if (nome === 'assegna_materiale_fattura_cantiere') {
        const riga = a.p_fattura_riga_id
        if (voci.has(riga)) vietato('doppio addebito')
        prova.assegnazioni.push(a)
        const d = valori.find(v => v.fattura_riga_id === riga)
        Object.assign(d, { quantita_assegnata:1, quantita_residua:0, quantita_assegnata_cantiere:1, stato:'assegnata' })
        return {data:{...d,id:id(50+prova.assegnazioni.length),stato_fattura:'parzialmente_assegnata'},error:null}
      }
      if (a.p_fattura_id !== fattura || !['leggi_disponibilita_materiali_fattura','leggi_assegnazioni_materiali_fattura'].includes(nome)) vietato(nome)
      return {data:valori,error:null}
    }
  }
}

const browser = await chromium.launch({ ...opzioniBrowser(), headless:true })
try {
  const errori = []
  for (const caso of ['singola','registrata','conflitto','cambiata','incerta','riletta']) {
    const page = await browser.newPage({locale:'it-IT',serviceWorkers:'block'})
    page.setDefaultTimeout(7500)
    page.on('pageerror', e => errori.push(e.message))
    await page.route('**/*', route => { errori.push(route.request().url()); return route.abort() })
    await page.setContent('<!doctype html><div id="root"></div>')
    await page.evaluate(prepara, caso)
    await page.addScriptTag({content:outputFiles[0].text})
    const { ids, a, b } = await page.evaluate(() => ({
      ids:window.originali.map(r => r.id), a:window.cantieri[0].id, b:window.cantieri[1].id
    }))
    const destinazione = page.getByLabel('Destinazione predefinita')
    const categoria = i => page.getByLabel('Categoria riga '+i,{exact:true})
    const selezionata = i => page.getByLabel('Seleziona riga '+i,{exact:true}).isChecked()
    const dialogo = page.getByRole('dialog')
    const conferma = dialogo.getByRole('button',{name:'Conferma e salva'})
    const prova = () => page.evaluate(() => window.prova)
    await categoria(1).waitFor()
    await page.getByText('Seleziona tutte',{exact:true}).click()
    await destinazione.selectOption('cantiere')
    await page.locator('[data-guida=ff-cantiere]').selectOption(a)
    await page.getByText('Applica a tutte',{exact:true}).click()
    await page.getByLabel('U.M. riga 2').selectOption('KG')
    await page.getByLabel('Cantiere riga 3').selectOption(b)
    if (caso === 'singola' || caso === 'cambiata') {
      await categoria(1).selectOption('personale')
      await dialogo.waitFor()
      assert.match(await dialogo.innerText(), /solo la destinazione in bozza di questa riga/)
      assert.equal(await dialogo.getByLabel('Classificazione',{exact:true}).inputValue(),'personale')
      assert.match(await dialogo.innerText(), /IVA detraibile 0% · Costo deducibile 0%/)
      if (caso === 'cambiata') {
        await page.evaluate(() => window.cambia(window.originali[0].id,{totale_riga:99}))
        await conferma.click()
        await dialogo.getByText(/Le righe sono cambiate/).waitFor()
        assert.deepEqual((await prova()).scritture,[])
        await page.close()
        continue
      }
      await dialogo.getByText('Annulla',{exact:true}).click()
      assert.deepEqual((await prova()).scritture,[])
      assert.equal(await categoria(1).inputValue(),'materiale_cantiere')
      assert.equal(await page.getByLabel('Cantiere riga 1').inputValue(),a)
      assert.ok(await selezionata(1))
      await categoria(1).selectOption('personale')
    } else {
      await destinazione.selectOption('personale')
      await page.getByRole('button',{name:/Anteprima spese personali/}).click()
      await dialogo.waitFor()
      assert.match(await dialogo.innerText(), /solo per le righe elencate/)
      if (caso === 'registrata') assert.match(await dialogo.innerText(), /Riga 3 · Già classificata o collegata/)
    }
    await conferma.click()
    await dialogo.waitFor({state:'hidden'})
    await page.waitForFunction(() => window.prova.aggiornamenti === 1)
    const stato = await prova()
    assert.deepEqual(stato.scritture.map(v => [v.p_riga,v.p_categoria,v.p_quota,v.p_iva,v.p_costo]),
      ids.slice(0,caso === 'singola' ? 1 : 2).map((id,i) => [id,i ? null : '',0,0,0]))
    assert.deepEqual(stato.salvataggi,[])
    assert.deepEqual(stato.assegnazioni,[])
    assert.deepEqual(stato.eventiQuote,[0])
    const secondaPrivata = caso === 'registrata' || caso === 'riletta'
    assert.deepEqual(await page.evaluate(() => window.categorie),
      ['',secondaPrivata ? '' : 'materiale_cantiere','materiale_cantiere'])
    assert.ok(await selezionata(3))
    assert.equal(await page.getByLabel('Cantiere riga 3').inputValue(),b)
    if (!secondaPrivata) {
      assert.ok(await selezionata(2))
      assert.equal(await page.getByLabel('U.M. riga 2').inputValue(),'KG')
      assert.equal(await page.getByLabel('Cantiere riga 2').inputValue(),a)
    }
    if (caso === 'incerta') {
      assert.ok(await page.locator('[data-guida=ff-salva-assegna]').isDisabled())
      assert.ok(await page.locator('[data-guida=ff-salva]').isDisabled())
    }
    if (caso === 'registrata') {
      await page.getByText('Modifica o ripristina',{exact:true}).nth(1).click()
      await dialogo.getByLabel('Classificazione',{exact:true}).selectOption('ripristina')
      await dialogo.getByLabel('Motivo del ripristino').fill('Verifica ripristino di prova')
      await dialogo.getByText('Conferma ripristino',{exact:true}).click()
      await dialogo.waitFor({state:'hidden'})
      assert.equal((await prova()).scritture[2].p_categoria,null)
      assert.equal(await categoria(2).inputValue(),'')
      assert.equal(await page.getByLabel('U.M. riga 2').inputValue(),'Pz')
      assert.ok(!(await selezionata(2)))
      assert.ok(await selezionata(3))
    }
    if (caso === 'singola') {
      assert.equal(await destinazione.inputValue(),'cantiere')
      await page.getByText('Salva e assegna selezionate',{exact:true}).click()
      await page.waitForFunction(() => window.prova.aggiornamenti === 2)
      const fine = await prova()
      assert.deepEqual(fine.eventiQuote,[0,1])
      assert.deepEqual(fine.salvataggi,[ids.slice(1)])
      // La RPC normalizza le U.M. visualizzate come KG e Pz.
      assert.deepEqual(fine.assegnazioni.map(v => [v.p_fattura_riga_id,v.p_cantiere_id,v.p_unita_misura]),
        [[ids[1],a,'kg'],[ids[2],b,'cad']])
    }
    assert.deepEqual((await prova()).errori,[])
    await page.close()
  }
  assert.deepEqual(errori,[])
  console.log('Cambio di destinazione verificato con annullamento, conferma, esclusioni, conflitto e modifica concorrente.')
} finally {
  await browser.close()
}
