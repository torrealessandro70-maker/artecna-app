/* eslint-disable @typescript-eslint/no-require-imports -- Prove offline dei video della guida. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const vm = require('node:vm')
const leggi = nome => fs.readFileSync(path.join(__dirname, nome), 'utf8')
const dati = {}
vm.runInNewContext(ts.transpileModule(leggi('filmati.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: dati })

test('La Guida offre tre filmati indipendenti e distingue gli avvisi dalla trasmissione', () => {
  assert.equal(dati.filmati.length, 3)
  assert.equal(new Set(dati.filmati.map(f => f.id)).size, 3)
  const [acconto, fattura, agenda] = dati.filmati.map(f => f.passi.map(p => p[1]).join(' '))
  assert.match(acconto, /Gestisci acconti.*Stato fiscale acconto.*Registra stato fiscale.*Fattura da emettere.*Centro notifiche/)
  assert.match(fattura, /Registro.*Fatture emesse.*duplicati.*Nuova fattura.*Salva fattura/)
  assert.match(agenda, /Nuova attività.*Salva attività.*Impostazioni notifiche.*Avvisi Agenda/)
  assert.match(dati.filmati[1].introduzione, /non la trasmette allo SdI/)
})

test('Anteprime e video locali esistono, con tempi crescenti entro la durata', () => {
  for (const f of dati.filmati) {
    assert.match(f.id, /^[a-z0-9-]+$/)
    const file = path.resolve(__dirname, '../../public/guida', f.id)
    const mp4 = fs.readFileSync(file + '.mp4')
    assert.equal(mp4.toString('ascii', 4, 8), 'ftyp')
    assert.ok(mp4.indexOf('moov') > 0 && mp4.indexOf('moov') < mp4.indexOf('mdat'))
    const mvhd = mp4.indexOf('mvhd')
    assert.ok(mvhd > 0 && mp4[mvhd + 4] === 0)
    assert.equal(Math.round(mp4.readUInt32BE(mvhd + 20) / mp4.readUInt32BE(mvhd + 16)), f.durata)
    assert.equal(fs.readFileSync(file + '.webp').toString('ascii', 8, 12), 'WEBP')
    assert.equal(f.passi[0][0], 0)
    let ultimo = -1
    for (const [secondo, testo] of f.passi) {
      assert.ok(secondo > ultimo && secondo < f.durata && testo.trim())
      ultimo = secondo
    }
  }
})

test('Nessuna riproduzione automatica e nessuna interazione con moduli o salvataggi', () => {
  const ui = leggi('VideoGuida.tsx')
  assert.match(leggi('Guida.tsx'), /modo==='video' && <VideoGuida/)
  assert.match(ui, /preload="none"/)
  assert.match(ui, /scelto && <Lettore key=\{scelto.id\}/)
  assert.doesNotMatch(ui, /autoPlay|\.submit\(|\bfetch\(|https?:\/\//i)
  for (const pulsante of ui.matchAll(/<button\b[^>]+/g)) assert.match(pulsante[0], /type="button"/)
})
