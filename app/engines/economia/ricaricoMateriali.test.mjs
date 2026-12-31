import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'
import { fileURLToPath } from 'node:url'

const bundle = buildSync({ entryPoints: [fileURLToPath(new URL('./ricaricoMateriali.ts', import.meta.url))],
  bundle: true, write: false, platform: 'node', format: 'esm' })
const { anteprimaRicarico, salvaRicarico } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

const bozza = { id: 'raccolta', revisione: 12, stato: 'bozza', totale: 126.62, nonValorizzate: 0 }
const materiale = (ordine, prezzoOrigine, quantita, prezzo, totale) => ({
  id: 'm' + ordine, tipo: 'materiale', ordine, descrizione: 'Materiale ' + ordine, um: 'pz',
  origine: 'fattura_fornitore', prezzoOrigine, quantita, prezzo, totale, esclusa_proposta: false,
})
const righe = [
  materiale(1, 0.84375, 2, 0.84375, 1.69),
  materiale(2, 5.125, 2, 9, 18),
  { ...materiale(3, 0, 1, 0, 0), esclusa_proposta: true },
  materiale(4, null, 1, 6.93, 6.93),
  { ...materiale(5, 20, 4, 20, 80), tipo: 'manodopera' },
  { ...materiale(6, 20, 1, 20, 20), tipo: 'generica' },
]
test('anteprima sui prezzi originali, solo materiali inclusi con base valida e importi arrotondati per riga', () => {
  const copia = structuredClone(righe)
  const p = anteprimaRicarico(bozza, righe, '20,00')
  assert.deepEqual(p.modifiche.map(v => [v.riga.id, v.prezzo, v.totale]), [['m1', '1.012500', 2.03], ['m2', '6.150000', 12.30]])
  assert.equal(p.personalizzate, 1)
  assert.equal(p.escluse, 1)
  assert.deepEqual(p.senzaBase, [4])
  assert.deepEqual([p.attuale, p.nuovo, p.totaleBozza], [26.62, 21.26, 121.26])
  assert.deepEqual(righe, copia)
})
test('ricarico decimale, ripetizione senza cumulo, cambio percentuale e ripristino', () => {
  const r = materiale(1, 0.812345, 3, 0.974814, 2.92)
  const leggi = testo => anteprimaRicarico({ ...bozza, totale: 2.92 }, [r], testo)
  assert.equal(leggi('20').modifiche.length, 0)
  assert.equal(leggi('12,50').modifiche[0].prezzo, '0.913888')
  assert.deepEqual(leggi('12.5'), leggi('12,50'))
  assert.equal(leggi('0').modifiche[0].prezzo, '0.812345')
  assert.equal(leggi('0').totaleBozza, 2.44)
})
test('prezzo a sei decimali arrotondato per eccesso alla metà esatta e totale parziale segnalato', () => {
  const r = materiale(1, 1.000001, 2, 1.000001, 2)
  const p = anteprimaRicarico({ ...bozza, totale: 2, nonValorizzate: 1 }, [r, materiale(2, null, 1, null, null)], '50')
  assert.equal(p.modifiche[0].prezzo, '1.500002')
  assert.equal(p.parziale, true)
})
test('intera operazione bloccata prima della prima scrittura su input incoerenti, chiusura o duplicati', async () => {
  let chiamate = 0
  const client = { rpc() { chiamate++; throw Error() } }
  for (const [b, rr, testo] of [
    ...['', ' ', '1,234', 'NaN', '1e2', 'abc', '-3', '20%'].map(t => [bozza, righe, t]),
    [{ ...bozza, stato: 'chiusa' }, righe, '10'], [bozza, [...righe, righe[0]], '10'],
    [bozza, [righe[0], { ...righe[1], totale: 0 }], '10'],
    [bozza, [righe[0], { ...righe[1], prezzoOrigine: 999999999999 }], '100'],
  ]) await assert.rejects(() => salvaRicarico(client, b, rr, testo, () => true, () => {}))
  assert.equal(chiamate, 0)
})
function trasporto(fallimento) {
  const richieste = []
  return { richieste, async rpc(nome, p) {
    richieste.push([nome, p])
    if (fallimento === 'conflitto' && richieste.length === 2) return { error: { code: 'PT409' }, data: null }
    if (fallimento === 'rete') throw Error('Interruzione')
    const r = righe.find(v => v.id === p.p_riga_id)
    return { error: null, data: {
      raccolta: { ...bozza, revisione: p.p_revisione_attesa + 1 },
      riga: { id: r.id, raccolta_id: bozza.id, prezzo_unitario: r.prezzoOrigine, quantita: r.quantita },
      prezzo_cliente: Number(p.p_prezzo_cliente), totale_riga: fallimento === 'totale' ? 99 : r.ordine === 1 ? 2.03 : 12.30,
    } }
  } }
}
test('solo prezzo cliente, con revisione crescente e nessuna seconda scrittura a parità di prezzo', async () => {
  const client = trasporto(), progressi = []
  await salvaRicarico(client, bozza, righe, '20', () => true, n => progressi.push(n))
  assert.deepEqual(progressi, [1, 2])
  assert.deepEqual(client.richieste, ['1.012500', '6.150000'].map((prezzo, i) => ['valorizza_materiale_economia', {
    p_raccolta_id: 'raccolta', p_riga_id: 'm' + (i + 1), p_prezzo_cliente: prezzo, p_revisione_attesa: 12 + i,
  }]))
  const aggiornate = [materiale(1, 0.84375, 2, 1.0125, 2.03), materiale(2, 5.125, 2, 6.15, 12.30)]
  await salvaRicarico(client, { ...bozza, revisione: 14, totale: 14.33 }, aggiornate, '20', () => true, () => assert.fail())
  assert.equal(client.richieste.length, 2)
})
test('al primo conflitto, esito ambiguo o disconnessione nessun reinvio automatico', async () => {
  for (const problema of ['conflitto', 'rete', 'totale']) {
    const client = trasporto(problema), progressi = []
    const esito = await salvaRicarico(client, bozza, righe, '20', () => true, n => progressi.push(n))
    const iniziali = problema === 'conflitto' ? 1 : 0
    assert.match(esito, new RegExp(iniziali + ' su 2'))
    assert.equal(client.richieste.length, iniziali + 1)
    assert.equal(progressi.length, iniziali)
  }
})
