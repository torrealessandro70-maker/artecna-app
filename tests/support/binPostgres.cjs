/* eslint-disable @typescript-eslint/no-require-imports -- Utilità dei test Node in CommonJS. */
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const programma = nome => process.platform === 'win32' ? nome + '.exe' : nome

// Individua solo i binari locali. Ogni prova crea il proprio cluster effimero.
// Se è stato indicato un percorso esplicito, non passare a un server differente.
function binPostgres(versione = 17, preferito) {
  const principale = String(versione).split('.')[0]
  const personalizzato = preferito || process.env['ARTECNA_PG' + principale + '_BIN'] ||
    (principale === '17' && process.env.ARTECNA_PG_BIN)
  const dir = path.resolve(__dirname, '../../.run')
  const pacchetto = '@embedded-postgres/' + process.platform + '-' + process.arch
  const percorsi = personalizzato ? [personalizzato] : [
    path.join(dir, principale === '17' ? 'pg-economia' : 'pg18', 'node_modules', pacchetto, 'native/bin'),
    ...(principale === '17' ? [path.join(dir, 'cantiere-prereq-runtime/minimal/pgsql/bin')] : []),
    ...(process.platform === 'win32' ? [
      path.join(os.tmpdir(), 'artecna-postgres' + principale + '-minimal-runtime/pgsql/bin'),
      path.join(os.tmpdir(), 'artecna-postgres-test-runtime/pgsql/bin'),
      path.join(process.env.ProgramFiles || 'C:/Program Files', 'PostgreSQL', principale, 'bin'),
    ] : [path.join('/usr/lib/postgresql', principale, 'bin')]),
    ...(process.env.PATH || '').split(path.delimiter).filter(Boolean),
  ]
  if (!personalizzato) {
    const config = spawnSync('pg_config', ['--bindir'], { encoding: 'utf8', windowsHide: true, timeout: 5000 })
    if (config.status === 0 && config.stdout.trim()) percorsi.push(config.stdout.trim())
  }
  for (const bin of new Set(percorsi)) {
    if (!['postgres', 'initdb', 'pg_ctl'].every(nome =>
      fs.statSync(path.join(bin, programma(nome)), { throwIfNoEntry: false })?.isFile())) continue
    const v = spawnSync(path.join(bin, programma('postgres')), ['--version'],
      { encoding: 'utf8', windowsHide: true, timeout: 5000 })
    const trovata = v.status === 0 && v.stdout.match(/PostgreSQL\) (\d+\.\d+)/)?.[1]
    if (trovata && (trovata === String(versione) || trovata.split('.')[0] === String(versione))) return path.resolve(bin)
  }
  throw Error('PostgreSQL ' + versione + ' locale richiesto. Indica ARTECNA_PG' + principale + '_BIN per i test.')
}
module.exports = { binPostgres, programma }
