/* eslint-disable @typescript-eslint/no-require-imports -- Test dei pannelli isolati dal provider React. */
require('../engines/preventivo-generation/supporto-tsx.cjs')

// Stesso caso dell'editor con tutti i moduli inclusi e testata ARTECNA originale.
const originale = Object.freeze({ originale: true, modello: null })
module.exports = {
  '../modello/Contesto': { useIntestazione: () => originale },
  './avvio/ModuliAbbonamento': { useModulo: () => () => true },
  '../engines/preventivo/salvataggio': require('../engines/preventivo/salvataggio'),
  '../design/IconaApp': { IconaApp: 'IconaApp' },
}
