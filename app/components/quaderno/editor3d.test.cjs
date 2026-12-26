/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguiti da Node */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const geometry = import('../../../public/quaderno-3d/v1/editor/geometry.js')
const p = (x, y) => ({ x, y })
const scene = (...items) => ({ name: 'Soggiorno', items })
const near = (a, b) => assert(Math.abs(a - b) < 1e-10, a + ' ≠ ' + b)
const door = (id, at) => ({ id, kind: 'door', at, w: .8, h: 2.1, sill: 0 })
const solid = points => ({ id: 's1', kind: 'solid', points, h: .02, color: '#A3b8A2' })

test('Editor 3D · distanze, proiezioni sul segmento e area concava nei due versi', async () => {
  const { dist, area, makeWall, along, projectWall } = await geometry
  const w = makeWall(p(-1, -2), p(2, 2))
  assert.equal(dist(w.a, w.b), 5)
  assert.deepEqual(along(w, 2.5), p(.5, 0))
  assert.deepEqual(projectWall(w, p(-3.5, 3)), { x: .5, y: 0, at: 2.5 })
  assert.deepEqual(projectWall(w, p(-4, -6)), { ...w.a, at: 0 })
  assert.deepEqual(projectWall(w, p(5, 6)), { ...w.b, at: 5 })
  assert.deepEqual(projectWall({ a: w.a, b: w.a }, w.b), { ...w.a, at: 0 })
  const L = [p(0, 0), p(4, 0), p(4, 2), p(1, 2), p(1, 3), p(0, 3)]
  assert.equal(area(L), 9)
  assert.equal(area([...L].reverse()), 9)
  assert.equal(area([]), 0)
})

test('Editor 3D · stanza da angoli invertiti, spessore esterno e vertici indipendenti', async () => {
  const { makeRoom, validate, area } = await geometry
  const start = p(3, 5), end = p(-1, 2)
  const items = makeRoom(start, end, 2.86, .2)
  const [floor, north, east, south, west] = items
  assert.equal(validate(scene(...items)), '')
  assert.equal(area(floor.points), 12)
  assert.equal(new Set(items.map(i => i.id)).size, 5)
  assert.deepEqual([north.a, north.b], [p(-1.1, 1.9), p(3.1, 1.9)])
  assert.deepEqual([east.a, east.b], [p(3.1, 1.9), p(3.1, 5.1)])
  assert.deepEqual([south.a, south.b], [p(-1.1, 5.1), p(3.1, 5.1)])
  assert.deepEqual([west.a, west.b], [p(-1.1, 1.9), p(-1.1, 5.1)])
  north.b.x += 1
  start.y += 1
  north.openings.push(door('porta', 1))
  assert.equal(east.a.x, 3.1)
  assert.equal(east.openings.length, 0)
  assert.equal(floor.points[2].y, 5)
})

test('Editor 3D · vani a bordo o adiacenti, collisioni, quote e identificativi', async () => {
  const { makeWall, validate } = await geometry
  const w = makeWall(p(0, 0), p(4, 0))
  const win = { id: 'f', kind: 'window', at: 1.2, w: .8, h: 1.8, sill: 1 }
  const check = changes => validate(scene({ ...w, openings: [door('a', .4), { ...win, ...changes }, door('b', 3.6)] }))
  assert.equal(check({}), '')
  for (const invalid of [{ at: 1.19 }, { at: 3.61 }, { at: -.5 }, { h: 1.81 }, { sill: -.01 },
    { at: Infinity }, { h: NaN }, { w: 0 }, { kind: 'door' }, { kind: 'hole' }, { id: 'a' }, { id: w.id }]) {
    assert(check(invalid))
  }
  const openings = Array.from({ length: 31 }, (_, i) => ({ ...door('d' + i, .05 + .1 * i), w: .1 }))
  assert.equal(validate(scene({ ...w, openings: openings.slice(0, 30) })), '')
  assert(validate(scene({ ...w, openings })))
})

test('Editor 3D · forme concave valide, niente incroci, ritorni, contatti o geometrie degeneri', async () => {
  const { validate } = await geometry
  assert.equal(validate(scene(solid([p(0, 0), p(3, 0), p(1, 1), p(0, 3)]))), '')
  const ring = n => Array.from({ length: n }, (_, i) => p(Math.cos(i * 2 * Math.PI / n), Math.sin(i * 2 * Math.PI / n)))
  assert.equal(validate(scene(solid(ring(60)))), '')
  for (const points of [
    [], [p(0, 0), p(2, 0)], [p(0, 0), p(2, 0), p(3, 0)], ring(61),
    [p(0, 0), p(3, 3), p(0, 4), p(2, 0)],
    [p(0, 0), p(4, 0), p(2, 0), p(1, 4)],
    [p(0, 0), p(3, 0), p(3, 3), p(1, 0), p(0, 3)],
    [p(0, 0), p(2, 0), p(2, 0), p(3, 3)],
    [p(0, 0), p(2, 0), p(3, 3), p(0, 0)],
  ]) assert(validate(scene(solid(points))))
})

test('Editor 3D · controlla i limiti e rifiuta JSON anomalo senza alterare la scena', async () => {
  const { makeWall, validate, toRoom } = await geometry
  const w = makeWall(p(-200, 200), p(200, -200), 20, .8)
  const items = Array.from({ length: 160 }, (_, i) => ({ ...w, id: String(i) }))
  const valid = { name: 'A'.repeat(90), items }
  const before = JSON.stringify(valid)
  assert.equal(validate(valid), '')
  assert.equal(JSON.stringify(valid), before)
  assert.equal(validate(scene()), '')
  assert.equal(validate(scene(makeWall(p(0, 0), p(.1, 0), .1, .04))), '')
  for (const invalid of [null, 1, [], {}, { name: ' ', items: [] }, { name: 'A'.repeat(91), items: [] },
    { name: 'Stanza', items: {} }, scene(null), scene(w, w), scene(...items, w),
    JSON.parse('{"name":"Stanza","items":[],"__proto__":{}}'),
    scene({ ...solid([p(0, 0), p(1, 0), p(0, 1)]), h: .019 }),
    ...[{ kind: 'mesh' }, { a: null }, { b: p('0', 2) }, { a: p(-201, 0) }, { h: 20.1 }, { b: w.a },
      { h: .09 }, { t: .81 }, { t: .039 }, { id: '<div>' }, { id: '' }, { color: '#abc' },
      { color: ['#abcdef'] }, { openings: null }, { openings: [null] }].map(patch => scene({ ...w, ...patch }))]) {
    assert.match(validate(invalid), /\S/)
    assert.equal(toRoom(invalid), null)
  }
})

test('Editor 3D · andata e ritorno stanza classica su tutte le pareti anche invertendo un asse', async () => {
  const { fromRoom, toRoom, validate, dist } = await geometry
  const room = {
    nome: 'Ingresso', L: 5.2367, P: 3.8149, H: 2.92, S: .1734,
    colore: '#a3b8a2', pavimento: 'noce', arredi: false, taglio: false,
    aperture: ['nord', 'est', 'sud', 'ovest'].map((lato, i) => ({
      tipo: i % 2 ? 'porta' : 'finestra', lato, centro: .45 + i * .3857,
      larghezza: .9, altezza: i % 2 ? 2.1 : 1.2, davanzale: i % 2 ? 0 : .9,
    })),
  }
  const source = JSON.stringify(room), result = fromRoom(room)
  assert.equal(validate(result), '')
  const walls = result.items.slice(1)
  for (const [i, w] of walls.entries()) near(w.openings[0].at, room.aperture[i].centro + room.S / 2)
  const south = walls[2]
  ;[south.a, south.b] = [south.b, south.a]
  south.openings[0].at = dist(south.a, south.b) - south.openings[0].at
  result.items.reverse()
  const back = toRoom(JSON.parse(JSON.stringify(result)))
  assert.equal(back.aperture.length, 4)
  back.aperture.forEach((o, i) => {
    near(o.centro, room.aperture[i].centro)
    assert.deepEqual({ ...o, centro: room.aperture[i].centro }, room.aperture[i])
  })
  assert.deepEqual({ ...back, aperture: [] }, { ...room, aperture: [], arredi: true, taglio: true })
  assert.equal(JSON.stringify(room), source)
  assert.throws(() => fromRoom({ ...room, aperture: [{ ...room.aperture[0], lato: 'altro' }] }))
})

test('Editor 3D · esclude dal formato classico scene non rappresentabili senza perdere elementi', async () => {
  const { makeRoom, toRoom } = await geometry
  const project = () => scene(...makeRoom(p(10, -5), p(14, -2)))
  const room = toRoom(project())
  assert.deepEqual([room.L, room.P, room.colore, room.pavimento], [4, 3, '#f2ede4', 'rovere'])
  for (const change of [
    items => items.pop(), items => items.push(solid([p(0, 0), p(1, 0), p(0, 1)])),
    items => { items[1].a.x += .03 }, items => { items[0].points[0].x += .03 },
    items => { items[1].color = '#000000' }, items => { items[1].t = .3 }, items => { items[3].h += .2 },
    items => items[1].openings.push(door('porta', .4)),
  ]) {
    const s = project()
    change(s.items)
    assert.equal(toRoom(s), null)
  }
  assert.equal(toRoom(scene(...makeRoom(p(0, 0), p(19, 3)))), null)
})

test('Editor 3D · la posizione a terra è la stessa in pianta, nelle diverse viste e con zoom', async () => {
  const { camera, fit, snap } = await import('../../../public/quaderno-3d/v1/editor/view.js')
  const { makeRoom } = await geometry
  const s = scene(...makeRoom(p(-1, -2), p(3, 1)))
  for (const plan of [true, false]) for (const az of [-1.4, .58, 1.7, 3.2]) {
    const v = {plan, az, el:.38}
    fit(v,s,360,450)
    for (const zoom of [.5, 1, 2]) {
      const cam = camera(360,450,{...v, unit:v.unit*zoom,dx:13,dy:-19})
      for (const z of [0,2.7]) {
        const pos = cam.project(2.6, -.33, z)
        const restored = cam.ground(pos, z)
        near(restored.x, 2.6)
        near(restored.y, -.33)
      }
      const vertex = cam.project(-1, -2)
      const point = snap(vertex, cam, s, null, true, false)
      near(point.x,-1)
      near(point.y,-2)
    }
  }
})

test('Editor 3D · sezione senza modificare il modello e aggancio a vertice e asse', async () => {
  const {camera,fit,snap} = await import('../../../public/quaderno-3d/v1/editor/view.js')
  const {wallHeight} = await import('../../../public/quaderno-3d/v1/editor/render.js')
  const {makeRoom} = await geometry
  const s = scene(...makeRoom(p(0,0),p(4,3)))
  const before = JSON.stringify(s)
  const v = {plan:false,az:.6,el:.5}
  fit(v,s,1100,820)
  const c=camera(1100,820,v)
  const walls=s.items.filter(i=>i.kind==='wall')
  assert.deepEqual(walls.map(i=>wallHeight(i,s,c,{cut:false})),[2.8,2.8,2.8,2.8])
  assert.equal(walls.filter(i=>wallHeight(i,s,c,{cut:true}) < i.h).length,2)
  const ortho = snap(c.project(2.4,.4),c,s,p(1,1),true,true)
  near(ortho.x,2.4)
  near(ortho.y,1)
  assert.equal(JSON.stringify(s),before)
})
