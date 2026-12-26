/* eslint-disable @typescript-eslint/no-require-imports -- suite di test Node CommonJS */
const test = require('node:test')
const assert = require('node:assert/strict')
const moduli = Promise.all([
  import('../../../public/quaderno-3d/v1/editor/geometry.js'),
  import('../../../public/quaderno-3d/v1/editor/visore-mondo.js'),
  import('../../../public/quaderno-3d/v1/editor/visore-ray.js')
])

const vista = {
  cut: true, az: .59, el: .55, target: [2.6, 2.05, 1.35], ortho: true, span: 6.4,
  direction: -.6, altitude: .83, light: .83, sky: 1, shadows: true
}

function stanza(makeRoom) {
  const items = makeRoom({ x: 0, y: 0 }, { x: 5.2, y: 4.1 })
  items[1].openings.push({ at: 3.85, w: 1.75, h: 1.4, sill: .91, kind: 'window' })
  items[4].openings.push({ at: 2.9, w: .9, h: 2.1, sill: 0, kind: 'door' })
  return { items }
}

test('visore • le aperture sono geometriche e il vetro lascia passare la luce', async () => {
  const [{ makeRoom }, , { creaMotore }] = await moduli
  const scene = stanza(makeRoom)
  const { cast } = creaMotore(scene, vista)
  assert.equal(cast(3.35, 2, 1.6, 0, -1, 0, 4).item.mat.kind, 'vetro')
  assert.equal(cast(3.35, 2, 1.6, 0, -1, 0, 4, true), null)
  assert.ok(cast(3.35, 2, .7, 0, -1, 0, 4, true))
  assert.ok(cast(3.35, 2, 2.5, 0, -1, 0, 4, true))
  assert.equal(cast(2, 2.85, 1.6, -1, 0, 0, 4).item.mat.kind, 'noce')
  assert.equal(cast(2, 2, 1.6, 1, 0, 0, 4), null)
  const esterno = creaMotore(scene, { ...vista, cut: false })
  assert.ok(esterno.cast(2, 2, 1.6, 1, 0, 0, 4))
})

test('visore • sezioni temporanee anche su facce inclinate e degeneri', async () => {
  const [, { preparaMondo, ingombro }] = await moduli
  const points = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]
  const path = { kind: 'path', points: [{ x: -40, y: -40 }, { x: 90, y: 90 }] }
  assert.equal(ingombro({ items: [path] }), null)
  const scene = { items: [
    path,
    { kind: 'solid', points, z: 1, h: 0, material: 'cemento' },
    { kind: 'floor', points, z: .5, h: .15, material: 'marmo' },
    { kind: 'solid', points, z: 1.1, h: 2, material: 'pietra' },
    { kind: 'mesh', vertices: points.map((p, i) => ({ ...p, z: i < 2 ? 1 : 3 })),
      faces: [[0, 1, 2, 3], [0, 1, 1]], material: 'tegole' }
  ] }
  const iniziale = structuredClone(scene)
  const { triangles, box } = preparaMondo(scene, { section: 1.2 })
  assert.deepEqual(box.lo, [0, 0, .35])
  assert.deepEqual(box.hi, [1, 1, 3.1])
  const filtro = kind => triangles.filter(t => t.mat.kind === kind)
  assert.equal(filtro('cemento').length, 2)
  assert.equal(filtro('marmo').length, 12)
  assert.equal(filtro('pietra').length, 12)
  assert.ok(filtro('tegole').length >= 2)
  assert.ok(triangles.every(t => t.hi[2] <= 1.20001 && Math.abs(Math.hypot(...t.n) - 1) < 1e-8))
  assert.deepEqual(scene, iniziale)
})

test('visore • rendering deterministico indipendente dai worker, con ombre e luce regolabili', async () => {
  const [{ makeRoom }, , { creaMotore }] = await moduli
  const scene = stanza(makeRoom)
  const iniziale = structuredClone(scene)
  const { rows } = creaMotore(scene, vista)
  const pieno = rows(88, 64, 0, 64, 2, 2)
  assert.equal(pieno.length, 88 * 64 * 4)
  assert.ok(new Set(pieno).size > 70)
  assert.deepEqual([...pieno], [...rows(88, 64, 0, 33, 2, 2), ...rows(88, 64, 33, 64, 2, 2)])
  for (const cambia of [{ shadows: false }, { sky: 0 }, { light: 0 }, { direction: 2 }]) {
    const altra = creaMotore(scene, { ...vista, ...cambia }).rows(88, 64, 0, 64, 2, 2)
    assert.ok(pieno.some((v, i) => v !== altra[i]))
  }
  assert.deepEqual(scene, iniziale)
})

test('visore • Cammina inquadra una finestra della stanza e ignora quelle dietro le pareti', async () => {
  const [{ makeRoom }, { direzioneInterna }] = await moduli
  const scene = stanza(makeRoom)
  const occhio = [2.6, 2.05, 0]
  const angolo = direzioneInterna(scene, occhio)
  assert.ok(angolo < 0 && angolo > -Math.PI / 2)
  scene.items.push({ kind: 'wall', a: { x: 0, y: 1.1 }, b: { x: 5.2, y: 1.1 }, h: 2.8, openings: [] })
  assert.ok(direzioneInterna(scene, occhio) > Math.PI / 2)
  assert.equal(direzioneInterna(scene, [2.6, 2.05, 3]), undefined)
})
