import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { buildSync } from 'esbuild'

const { outputFiles } = buildSync({
  entryPoints: [fileURLToPath(new URL('./ripartoAcquisti.ts', import.meta.url))],
  bundle: true, write: false, platform: 'node', format: 'esm',
})
const { ripartoAcquisti } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
const fattura = id(100)
const riga = (n, totale_riga, categoria_economica = null) =>
  ({ id: id(n), fattura_id: fattura, quantita: 10, totale_riga, categoria_economica })
const personale = (n, totale, modifiche = {}) => [id(n), {
  riga_id: id(n), fattura_id: fattura, totale, tipo: 'personale', quota: 0, iva: 0, costo: 0, uscita: null,
  riferimento: 'Casa', motivo: 'Uso privato', data: '2027-01-01T10:00:00Z', descrizione: 'Articolo', revisione: 1,
  ...modifiche,
}]
const sospesa = { tipo: 'da_verificare', iva: null, costo: null }
const uso = (n, usata, costo, origine = 'personale') =>
  [id(n), { fattura, usata, originale: 10, costo, origine, voci: [] }]
const vuoto = { totale: 0, ditta: 0, personali: 0, sospese: 0, escluse: 0, nonClassificate: 0 }

test('le righe libere sono già incluse nei costi ditta e assegnarle non le somma due volte', () => {
  const righe = [riga(1, '12.30'), riga(2, 20, 'spesa_generale'), riga(3, -0.02)]
  const totali = { ...vuoto, totale: 3228, ditta: 3228 }
  assert.deepEqual(ripartoAcquisti(righe, new Map()), { ...totali, nonClassificate: 1228 })
  assert.deepEqual(ripartoAcquisti(righe.map(r => ({ ...r, categoria_economica: 'materiale_cantiere' })), new Map()), totali)
})

test('quote miste, sospese e storni firmati restano distinti senza aggiungere IVA o uscite', () => {
  const righe = [riga(1, 23.97), riga(2, 7, 'materiale_cantiere'), riga(3, 5), riga(4, -1.5, 'storno_escluso'), riga(5, 6)]
  const voci = new Map([
    personale(1, 23.97, { tipo: 'promiscuo', quota: 50, iva: 25, costo: 80, uscita: 30 }),
    personale(2, 7), personale(3, 5, sospesa),
    personale(5, 6, { tipo: 'ripristina', quota: null, iva: null, costo: null }),
    personale(6, 8, { fattura_id: id(101) }),
  ])
  assert.deepEqual(ripartoAcquisti(righe, voci),
    { totale: 4047, ditta: 1799, personali: 1898, sospese: 500, escluse: -150, nonClassificate: 600 })
})

test('gli interventi usano solo la porzione trasferita e lasciano sospeso il residuo libero riservato', () => {
  const righe = [riga(1, 20), riga(2, 10), riga(3, 30), riga(4, 5)]
  const voci = new Map([personale(1, 20), personale(2, 10), personale(3, 30, sospesa)])
  const usi = new Map([uso(1, 4, 8), uso(2, 10, 10), uso(3, 7, 21, 'libera')])
  assert.deepEqual(ripartoAcquisti(righe, voci, usi),
    { totale: 6500, ditta: 4400, personali: 1200, sospese: 900, escluse: 0, nonClassificate: 500 })
  assert.equal(voci.get(id(1)).totale, 20)
  usi.set(...uso(3, 10, 30, 'libera'))
  assert.deepEqual(ripartoAcquisti(righe, voci, usi),
    { totale: 6500, ditta: 5300, personali: 1200, sospese: 0, escluse: 0, nonClassificate: 500 })
})

test('le frazioni di centesimo XML si arrotondano sul documento anche con storni negativi', () => {
  const righe = [riga(1, '1.00600000'), riga(2, 2.006), riga(3, 3.006)]
  assert.deepEqual(ripartoAcquisti(righe, new Map()), { ...vuoto, totale: 602, ditta: 602, nonClassificate: 602 })
  assert.deepEqual(ripartoAcquisti(righe, new Map(righe.map((r, i) => personale(i+1, Number(r.totale_riga))))),
    { ...vuoto, totale: 602, personali: 602 })
  assert.deepEqual(ripartoAcquisti([riga(1, 1.005)], new Map()), { ...vuoto, totale: 101, ditta: 101, nonClassificate: 101 })
  assert.deepEqual(ripartoAcquisti([riga(1, '-1.005', 'storno_escluso')], new Map()), { ...vuoto, totale: -101, escluse: -101 })
  assert.deepEqual(ripartoAcquisti(righe.slice(0, 2), new Map([personale(1, 1.006)])),
    { ...vuoto, totale: 301, ditta: 200, personali: 101, nonClassificate: 200 })
})

test('un documento incompleto o incoerente non produce importi stimati', () => {
  const r = riga(1, 20)
  const voce = new Map([personale(1, 20)])
  assert.equal(ripartoAcquisti([], new Map()), null)
  assert.equal(ripartoAcquisti([r], undefined), null)
  assert.equal(ripartoAcquisti([r, r], voce), null)
  assert.equal(ripartoAcquisti([r, { ...riga(2, 8), fattura_id: id(101) }], voce), null)
  for (const importo of [null, undefined, ' ', '12x', false, Infinity, NaN, 1e15]) {
    assert.equal(ripartoAcquisti([riga(1, importo)], new Map()), null)
  }
  for (const v of [personale(2, 20), personale(1, 21), personale(1, 20, { quota: 10 }), personale(1, 20, { fattura_id: id(101) })]) {
    assert.equal(ripartoAcquisti([r], new Map([v])), null)
  }
  assert.equal(ripartoAcquisti([riga(1, 20, 'storno_escluso')], voce), null)
  for (const u of [uso(1, 11, 20), uso(1, 1, 21), uso(1, 10, 19), uso(1, 5, 10, 'libera'), uso(2, 1, 2)]) {
    assert.equal(ripartoAcquisti([r], voce, new Map([u])), null)
  }
  assert.equal(ripartoAcquisti([r], new Map(), new Map([uso(1, 5, 10)])), null)
})
