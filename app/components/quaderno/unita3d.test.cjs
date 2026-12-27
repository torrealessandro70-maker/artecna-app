/* eslint-disable @typescript-eslint/no-require-imports -- Test locali con node:test. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const units = '../../../public/quaderno-3d/v1/units.js'

test('Unità 3D · default in cm, suffissi misti e segni su quote e spostamenti', async () => {
  const { unit, parseLength } = await import(units)
  assert.equal(unit(), 'cm')
  for (const s of ['25', ' 25 CM ', '0,25m', '250mm', '+.25 m', '25,000']) {
    assert.equal(parseLength(s), .25, s)
  }
  assert.deepEqual(['4,2m', '-50', '200 mm'].map(s => parseLength(s)), [4.2, -.5, .2])
  assert.equal(parseLength('10', 'mm'), .01)
  assert.equal(parseLength('10cm', 'mm'), .1)
  for (const s of ['', ' ', '5km', '10x2', '2m 5cm', '0x10', '1e2', 'NaN', 'Infinity', '1,0.2', '3m²', '3.']) {
    assert.ok(Number.isNaN(parseLength(s)), s)
  }
})

test('Unità 3D · conversione reversibile senza separatori delle migliaia e senza cambi al modello', async () => {
  const { setUnit, unit, lengthText, parseLength, formatLength, areaText } = await import(units)
  const { makeWall } = await import('../../../public/quaderno-3d/v1/editor/geometry.js')
  const wall = makeWall({x:0, y:0}, {x:4, y:0}, 3.2, .25)
  const original = JSON.stringify(wall)
  try {
    for (const [u, text] of [['mm','3200 mm'], ['m','3,20 m'], ['cm','320 cm']]) {
      setUnit(u)
      assert.equal(lengthText(3.2), text)
      for (const n of [-10.00001, .001, 12.34567, 400, wall.h, wall.t]) {
        assert.equal(parseLength(formatLength(n)), n)
      }
      assert.equal(areaText(5.2),'5,20 m²')
      assert.equal(JSON.stringify(wall), original)
    }
    assert.throws(() => setUnit('ft'))
    assert.equal(unit(), 'cm')
  } finally { setUnit('cm') }
})

test('Unità 3D · preferenza sul dispositivo e ripiego con dati non validi o memoria bloccata', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const map = new Map()
  try {
    Object.defineProperty(globalThis, 'localStorage', { configurable:true, value:{
      getItem:key=>map.get(key), setItem:(key,v)=>map.set(key,v)
    }})
    const first = await import(units + '?first')
    assert.equal(first.unit(), 'cm')
    assert.equal(first.setUnit('mm'), true)
    assert.equal((await import(units + '?reload')).unit(), 'mm')
    for (const key of map.keys()) map.set(key, 'constructor')
    assert.equal((await import(units + '?invalid')).unit(), 'cm')
    Object.defineProperty(globalThis, 'localStorage', {configurable:true, get(){throw Error('bloccata')}})
    const blocked = await import(units + '?blocked')
    assert.equal(blocked.unit(), 'cm')
    assert.equal(blocked.setUnit('m'), false)
    assert.equal(blocked.parseLength('1,25'), 1.25)
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  }
})
