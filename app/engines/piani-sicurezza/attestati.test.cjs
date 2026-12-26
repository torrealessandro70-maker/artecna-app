/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguiti da Node */
const { test } = require('node:test')
const assert = require('node:assert/strict')
require('../preventivo-generation/supporto-tsx.cjs')
const { leggiAttestato, controllaAttestato, potrebbeEssereSanitario } = require('./attestati.ts')

const oggi = '2026-12-26'
const presenze = 'Mario Rossi — Muratore\nLaura Neri — Operaia'
const corso = {
  tipo: 'corso', nominativo: 'Mario Rossi', titolo: 'Aggiornamento attrezzature',
  ente: 'Centro Esempio', data: '2025-03-09', scadenza: '2028-03-09',
  ore: '8', mansione: 'Muratore', riferimento: 'FO-112/25',
}

test('Corso con dati in righe separate, celle e riferimenti. La data esplicita prevale sul rilascio', () => {
  const x = leggiAttestato([
    'Attestato di frequenza', 'Attestato n. FO-112/25', 'Nome | Mario', 'Cognome | Rossi',
    'Corso: Aggiornamento attrezzature', 'Soggetto formatore', 'Centro Esempio',
    'Data di nascita: 10/03/1984', 'Data corso | 09/03/2025 | Durata | 8 ore',
    'Rilasciato il 11/03/2025', 'Valido fino al 2028-03-09', 'Mansione: Muratore',
  ].join('\n'))
  assert.deepEqual(x, corso)
  assert.deepEqual(controllaAttestato(x, presenze, oggi), [])
})

test('Un attestato narrativo non genera una scadenza a partire da anni, date incomplete o date di nascita', () => {
  const x = leggiAttestato([
    'Si attesta che il Sig. Mario Rossi ha frequentato il corso di formazione.',
    'Durata: 16 ore', 'Validità: 5 anni', 'Scadenza: 2/3/2030', 'Data: 31/02/2025',
    'Nato il 05/07/1980', 'Data di emissione: 20 dicembre 2025',
  ].join('\n'))
  assert.equal(x.nominativo, 'Mario Rossi')
  assert.equal(x.scadenza, '')
  assert.equal(x.data, '')
  assert.equal(x.ore, '16')
  assert.match(controllaAttestato(x, presenze, oggi).join(' '), /scadenza esplicita/)
})

test('Per la visita l’estrazione è limitata a nominativo, mansione, date e riferimento', () => {
  const documento = [
    'GIUDIZIO DI IDONEITÀ ALLA MANSIONE SPECIFICA',
    'Cognome e nome | Mansione specifica | Data visita | Esito | Prescrizioni',
    'Rossi Mario | Muratore | 15/01/2026 | Valore riservato | Annotazione privata',
    'Ente: Dato non necessario', 'Titolo: Testo escluso', 'Ore: 2', 'Medico competente: Nome omesso',
    'Prossima visita: 15/04/2027', 'Protocollo: M-11/26', 'Giudizio: idoneo con limitazioni',
  ].join('\n')
  assert.ok(potrebbeEssereSanitario(documento))
  const x = leggiAttestato(documento)
  assert.deepEqual(x, {
    tipo: 'visita', nominativo: 'Rossi Mario', mansione: 'Muratore', riferimento: 'M-11/26',
    data: '2026-01-15', scadenza: '2027-04-15', titolo: '', ente: '', ore: '',
  })
  assert.deepEqual(controllaAttestato(x, presenze, oggi), [])
})

test('Non trasferisce un giudizio incorporato in un valore o una periodicità senza data', () => {
  const x = leggiAttestato('Visita periodica\nLavoratore: M. Cognome\nMansione: Operaio con prescrizioni\nPeriodicità: annuale\nRiferimento: Idoneo 5')
  assert.equal(x.tipo, 'visita')
  for (const k of ['mansione', 'scadenza', 'riferimento']) assert.equal(x[k], '')
})

test('Blocca referti, diagnosi e documenti con più intestatari senza ripetere dati del documento', () => {
  for (const testo of [
    'Referto clinico\nMario Rossi', 'Diagnosi: dato riservato', 'Anamnesi: dato riservato',
    'Lavoratore: Mario Rossi\nLavoratore: Anna Bianchi', 'Corsista: Mario Rossi e Anna Bianchi',
    'Corso: ABC\nNome e cognome | Mansione\nMario Rossi | Operaio\nAnna Bianchi | Muratrice',
  ]) {
    assert.throws(() => leggiAttestato(testo), e => e.message.includes('singolo attestato') && !/Mario|Anna|riservato/.test(e.message))
  }
})

test('Il filtro sanitario consente solo la citazione generica del medico nella tabella POS', () => {
  const mansione = 'Medico competente: Dott. X Y | Sorveglianza sanitaria ove dovuta e giudizi di idoneità.'
  assert.equal(potrebbeEssereSanitario('POS\nMedico competente, se previsto\nDott. X Y'), false)
  assert.equal(potrebbeEssereSanitario('POS\r\n' + mansione + '\r\nAltre mansioni'), false)
  assert.equal(potrebbeEssereSanitario('Sorveglianza sanitaria ove dovuta e giudizi di idoneità.'), true)
  for (const dato of ['Visita medica', 'Giudizio: idoneo', 'Diagnosi: dato clinico', 'Referto medico', 'Giudizio del medico del lavoro']) {
    assert.equal(potrebbeEssereSanitario(mansione + '\n' + dato), true)
    assert.equal(potrebbeEssereSanitario(mansione + ' | ' + dato), true)
  }
})

test('Scadenze esplicite, date future, coerenza e limite dei trenta giorni', () => {
  const controlla = patch => controllaAttestato({ ...corso, ...patch }, presenze, oggi).join(' ')
  assert.match(controlla({ scadenza: '2026-12-25' }), /scaduto/)
  assert.match(controlla({ data: '2027-01-01' }), /futura/)
  assert.match(controlla({ scadenza: '2025-02-01' }), /incoerenti/)
  assert.match(controlla({ scadenza: oggi }), /30 giorni/)
  assert.match(controlla({ scadenza: '2027-01-25' }), /30 giorni/)
  assert.equal(controlla({ scadenza: '2027-01-26' }), '')
  assert.match(controlla({ ore: '-8' }), /durata/)
  assert.match(controlla({ data: '2026-02-29' }), /validità delle date/)
})

test('Cerca la persona nelle presenze, distinguendo omonimi, nomi incompleti e assenza', () => {
  const controlla = persone => controllaAttestato(corso, persone, oggi).join(' ')
  assert.match(controlla('Mario Rossetti — Muratore'), /non compare/)
  assert.match(controlla(presenze + '\nRossi Mario — Operaio'), /ambiguo/)
  assert.equal(controlla('ROSSI MARIO — Muratore'), '')
  assert.match(controllaAttestato({ ...corso, nominativo: 'Mario' }, 'Mario Rossi\nMario Verdi', oggi).join(' '), /ambiguo/)
  assert.match(controllaAttestato(leggiAttestato('Documento'), '', oggi).join(' '), /mancante.*nominativo/)
})

test('Distingue le caratteristiche dei materiali dai giudizi sui lavoratori', () => {
  for (const t of ['Cavo idoneo per posa esterna', 'Attrezzatura idonea', 'Usare un supporto idoneo.', 'Il lavoratore utilizza un cavo idoneo.'])
    assert.equal(potrebbeEssereSanitario(t), false)
  for (const t of ['Esito: idoneo', 'Giudizio finale: IDONEA', 'Non idoneo', 'Il lavoratore è idoneo',
    'Lavoratrice: Nome Cognome | Idonea', 'La dipendente risulta idonea', 'IDONEO', 'Idoneo alla mansione'])
    assert.equal(potrebbeEssereSanitario(t), true)
})
