/* eslint-disable @typescript-eslint/no-require-imports -- Script Node locale. */
const fs = require('node:fs')
const path = require('node:path')
const vendor = path.resolve(__dirname, '../../public/quaderno-3d/v1/vendor')
const file = path.join(vendor, 'three.triangulation.min.js')

// Copia le dichiarazioni complete della versione r180 già distribuita con
// la vista arredata. Un aggiornamento di Three richiede di verificare i nomi
// e le dipendenze prima di rigenerare il modulo usato dall'editor.
function estrai() {
  const full = fs.readFileSync(path.join(vendor, 'three.core.min.js'), 'utf8').replace(/\r/g, '')
  function parte(inizio, fine) {
    const i = full.indexOf(inizio)
    const j = full.indexOf(fine, i + 1)
    if (i < 0 || j < 0 || full.lastIndexOf(inizio) !== i) throw Error('Verificare il modulo Three.js e le dichiarazioni di ' + inizio)
    return full.slice(i, j)
  }
  if (!full.includes('const t="180"') || !full.includes('gl as ShapeUtils') || !full.includes('$s as Vector2')) {
    throw Error('Versione di Three.js diversa da r180')
  }
  return [
    parte('/**\n * @license', 'const t="180"').trimEnd(),
    '// Three.js r180 · LICENSE-three.txt · node tools/quaderno-3d/triangolazione.cjs',
    parte('function qs(', 'function Js('),
    parte('class $s{', 'class Qs{'),
    parte('function Uh(', 'class bl extends '),
    'export {gl as ShapeUtils,$s as Vector2};',
    '',
  ].join('\n')
}

if (require.main === module) fs.writeFileSync(file, estrai())
module.exports = { estrai }
