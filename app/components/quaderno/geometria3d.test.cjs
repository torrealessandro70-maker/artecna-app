/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguiti da Node */
require('../../engines/preventivo-generation/supporto-tsx.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { geometria3d } = require('./geometria3d.ts')
const { createCadLine, createCadRectangle } = require('../../engines/cad/entities/entity-factory.ts')
const { createScaleCalibration } = require('../../engines/cad/scale-manager.ts')
const { incidi, trovaMuro, posizione } = require('./vani.ts')
const { simbolo } = require('./catalogoPianta.ts')
const lettore = import('../../../public/quaderno-3d/v1/import-stanza.js')
const p = (x, y) => ({ x, y })
const scala = (misura, unita) => createScaleCalibration(p(0, 0), p(100, 0), misura, unita)
const pagina = () => ({
  id: 'attiva', titolo: 'Stanza', disegni: [], sfondoDisegno: null,
  workspaceX: 1200, workspaceY: 500, scaleCalibration: scala(1, 'm'),
})
const rettangolo = (id, x, y) => createCadRectangle({
  id, transform: { x, y, width: 400, height: 300, rotation: 0, scaleX: 1, scaleY: 1 },
  metadata: { workspacePageId: 'attiva' },
})
const linea = (start, end, metadata) => createCadLine({
  start, end, metadata: { workspacePageId: 'attiva', ...metadata },
})

test('3D · la pagina corrente separa coordinate locali, globali e livelli senza alterare la fonte', async () => {
  const { stanzeDaFogli } = await lettore
  const foglio = pagina()
  foglio.titolo = 'A'.repeat(90)
  foglio.disegni = [{ id: 'muri', strumento: 'rettangolo', punti: [p(0, 0), p(400, 300)] }]
  foglio.layers = [{ id: 'drawing', visible: true, locked: true }, { id: 'layer-2', visible: false }]
  const divisorio = linea(p(1400, 500), p(1400, 800))
  const primo = { id: 'inizio', workspaceCadEntities: [
    divisorio, linea(p(1300, 500), p(1300, 800), { workspacePageId: 'inizio' }),
    linea(p(1300, 500), p(1300, 800), { workspacePageId: undefined }),
    { ...linea(p(1200, 650), p(1600, 650)), layerId: 'layer-2' },
    { ...linea(p(1200, 650), p(1600, 650)), visible: false },
  ] }
  const originale = structuredClone([primo, foglio])
  const copia = geometria3d([primo, foglio], 1)
  assert.equal(copia.length, 1)
  assert.equal(copia[0].workspaceCadEntities.length, 1)
  const { stanze } = stanzeDaFogli(copia)
  assert.deepEqual(stanze.map(v => [v.L, v.P]), [[2, 3], [2, 3]])
  assert.ok(stanze.every(v => v.nome.length <= 90))
  assert.notEqual(stanze[0].nome, stanze[1].nome)
  copia[0].workspaceCadEntities[0].start.x = -1
  copia[0].disegni[0].punti[0].x = -2
  assert.deepEqual([primo, foglio], originale)
})

test('3D · solo le misure calibrate in metri, centimetri o millimetri generano una stanza', async () => {
  const { stanzeDaFogli } = await lettore
  const foglio = { ...pagina(), workspaceCadEntities: [rettangolo('sala', 1200, 500)] }
  for (const [misura, unita] of [[1, 'm'], [100, 'cm'], [1000, 'mm']]) {
    foglio.scaleCalibration = scala(misura, unita)
    const { stanze } = stanzeDaFogli(geometria3d([foglio], 0))
    assert.deepEqual(stanze, [{ nome: 'Stanza', L: 4, P: 3, aperture: [] }])
  }
  for (const errata of [null, scala(0, 'm'), scala(2, 'ft'), scala(NaN, 'mm')]) {
    foglio.scaleCalibration = errata
    const { stanze, avvisi } = stanzeDaFogli(geometria3d([foglio], 0))
    assert.equal(stanze.length, 0)
    assert.match(avvisi.join(' '), /scala/i)
  }
  assert.deepEqual(geometria3d([foglio], 1), [])
  assert.deepEqual(geometria3d([foglio, foglio], 0), [])
})

test('3D · Pianta mantiene la posizione di un vano inciso su un muro in senso inverso', async () => {
  const { stanzeDaFogli } = await lettore
  const parete = linea(p(1600, 500), p(1200, 500))
  const supporto = trovaMuro([parete], p(1500, 500), 1, 1)
  const apertura = { t: 100, w: 80, h: 12, mano: 1, verso: 1, nome: 'Battente' }
  const { resti } = incidi([parete], supporto, apertura)
  const porta = simbolo('Battente', posizione(supporto, 100), 80, 12, Math.PI).map(s =>
    linea(s.start, s.end, { pianta: 'Porte', blocco: 'anta', supporto, apertura }))
  const foglio = { ...pagina(), workspaceCadEntities: [
    ...resti, ...porta, linea(p(1200, 500), p(1200, 800)), linea(p(1200, 800), p(1600, 800)),
    linea(p(1600, 800), p(1600, 500)),
  ] }
  const copia = geometria3d([foglio], 0)
  const { stanze } = stanzeDaFogli(copia)
  assert.deepEqual(stanze, [{ nome: 'Stanza', L: 4, P: 3,
    aperture: [{ tipo: 'porta', lato: 'nord', centro: 3, larghezza: 0.8 }] }])
})

test('3D · esclude note, firme, immagini, frecce, simboli di arredo e identificativi privati', async () => {
  const { stanzeDaFogli } = await lettore
  const segreto = 'PRIVATO'
  const sala = rettangolo(segreto, 1200, 500)
  sala.metadata.description = segreto
  sala.metadata.approvazione = { firma: segreto }
  sala.transform.extra = segreto
  const foglio = {
    ...pagina(), sfondoDisegno: segreto, workspacePosterImages: [{ sorgente: segreto }],
    oggettiGrafici: [{ sorgente: segreto }], provenienzaQuaderno: { origine: segreto },
    layers: [{ id: 'drawing', name: segreto, visible: true }],
    disegni: [{ id: 'nota', strumento: 'testo', punti: [p(1, 1), p(2, 2)], metadati: { testo: segreto } }],
    cadEntities: [{ type: 'image', source: segreto }, { type: 'text', content: segreto }],
    workspaceCadEntities: [
      sala,
      linea(p(1400, 500), p(1400, 800), { legacyStrumento: 'freccia' }),
      linea(p(1400, 500), p(1400, 800), { pianta: 'Arredi', title: segreto }),
    ],
  }
  const copia = geometria3d([foglio], 0)
  assert.doesNotMatch(JSON.stringify(copia), /PRIVATO|sorgente|testo|approvazione|firma/)
  assert.equal(copia[0].workspaceCadEntities.length, 1)
  assert.equal(stanzeDaFogli(copia).stanze.length, 1)
})
