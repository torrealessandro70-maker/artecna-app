/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguiti da Node */
const fs = require('node:fs')
const ts = require('typescript')

// I pannelli caricati nel contesto di prova importano anche componenti TSX condivisi.
function carica(modulo, fileName) {
  const { outputText } = ts.transpileModule(fs.readFileSync(fileName, 'utf8'), {
    fileName,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  })
  modulo._compile(outputText, fileName)
}

require.extensions['.ts'] = carica
require.extensions['.tsx'] = carica
