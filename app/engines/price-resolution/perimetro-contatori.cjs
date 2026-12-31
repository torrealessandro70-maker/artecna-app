/* eslint-disable @typescript-eslint/no-require-imports -- Confronto offline con le revisioni Git originali. */
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path')
const { execFileSync } = require('node:child_process')

const primaDelRegistro = 'c93ad93ce06e87abbe9110de1c6f0ac0e2bac0aa'
const cartella = path.resolve(__dirname, '../../..')
function versione(ref, file) {
  return execFileSync('git', ['show', ref + ':' + file], { cwd: cartella, encoding: 'utf8' }).replace(/\r\n/g, '\n')
}

// L'unica differenza ammessa nel codice corrente è la strumentazione nei
// punti previsti. In particolare non cambiano prompt, richieste e validatori.
function conContatori(file, testo) {
  const comune = "import { misuraAI } from '../../../lib/misuraAI.server'\n"
  const profondo = "import { misuraAI } from '../../../../lib/misuraAI.server'\n"
  switch (file) {
    case 'app/api/prezzi/web/route.ts':
    case 'app/api/prezzi/analisi-ai/route.ts':
      return profondo + testo
        .replace('  try {\n    const auth', '  let account: string | null = null\n  try {\n    const auth')
        .replace(/^(    if ?\(auth\.error.*\n)/m, '$1    if (!auth.data.user.is_anonymous) account = auth.data.user.id\n')
        .replace('  let input\n', '  const misura = misuraAI(account)\n  let input\n')
        .replace(/^(\s*)if( ?)\(response\.status/gm, '$1misura(response)\n$1if$2(response.status')
    case 'app/api/analizza-rapportino/route.ts': {
      // Stessa richiesta al provider. Solo sessione, misurazione e messaggi
      // di errore passano dal nuovo percorso con identità verificata.
      const inserimento = testo.slice(testo.indexOf('      const { error: erroreUtilizzoAi }'), testo.indexOf('      if (erroreUtilizzoAi)'))
        .replace(/^  /gm, '').replace('await supabase', 'await accesso.supabase').trimEnd()
      return comune + testo
        .replace("import { createClient } from '@supabase/supabase-js'", "import { sessioneRapportinoAI } from './sessione'")
        .replace('    const openai =', [
          '    const accesso = await sessioneRapportinoAI(req)',
          '    if (accesso.status !== 200) {',
          "      return NextResponse.json({ error: accesso.status === 503 ? 'Verifica accesso non disponibile' : 'Accesso aziendale richiesto' }, { status: accesso.status })",
          '    }', '    const openai =',
        ].join('\n'))
        .replace(/    const supabaseUrl =[\s\S]*?(?=    const contenuto =)/, [
          '    misuraAI(accesso.utente)(completion)', '', inserimento, '',
          "    if (erroreUtilizzoAi) console.error('Registrazione utilizzo AI non riuscita')", '', '',
        ].join('\n'))
        .replace('catch (error: unknown)', 'catch')
        .replace('error instanceof Error ? error.message : ', '')
    }
    case 'app/api/analizza-nota-ai/route.ts':
      return comune + testo.replace('await req.json(), openai)', 'await req.json(), openai, fetch, misuraAI(req))')
    case 'app/api/varianti/osservatore/route.ts':
      return profondo + testo
        .replace('userId: data.user.id, async read', 'userId: data.user.id, anonimo: data.user.is_anonymous, async read')
        .replace('async analyze(input)', 'async analyze(input, utente)')
        .replace('process.env.OPENAI_API_KEY }))', 'process.env.OPENAI_API_KEY }), fetch, misuraAI(utente))')
    case 'app/api/genera-preventivo-ai/route.ts':
      return comune + testo.replace('    if (misure) {', '    misuraAI(req)(response)\n    if (misure) {')
    case 'app/api/migliora-voce-ai/route.ts':
      return comune + testo.replace('    const testo = (', '    misuraAI(req)(response)\n    const testo = (')
    case 'app/engines/osservatore/analizza.ts':
      return testo
        .replace('fetcher: typeof fetch = fetch)', 'fetcher: typeof fetch = fetch, misura?: (risposta: unknown, audio?: boolean) => void)')
        .replace("          language: 'it',\n        })", "          language: 'it',\n          response_format: 'verbose_json',\n        })\n        misura?.(trascrizione, true)")
        .replace('    const testoRisposta =', '    misura?.(response)\n    const testoRisposta =')
    case 'app/engines/preventivo-generation/servizio.ts':
      return testo
        .replace('type Session = { read', 'type Session = { utente?: string | null; read')
        .replace('generate(input: ResponseCreateParamsNonStreaming)', 'generate(input: ResponseCreateParamsNonStreaming, utente: string | null)')
        .replace('dep.generate(request)', 'dep.generate(request, session.utente ?? null)')
    default:
      return testo
  }
}

function verificaOggi(file) {
  const atteso = conContatori(file, versione(primaDelRegistro, file))
  assert.equal(fs.readFileSync(path.join(cartella, file), 'utf8').replace(/\r\n/g, '\n'), atteso, file)
}

module.exports = { versione, verificaOggi, primaDelRegistro }
