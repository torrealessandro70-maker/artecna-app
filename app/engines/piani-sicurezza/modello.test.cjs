/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguiti da Node */
require('../preventivo-generation/supporto-tsx.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { datiAzienda, creaModello, perDispositivo, profiloLocale } = require('./modello.ts')
const { estraiCampi } = require('./estrai.ts')
const pos = [
  'PIANO OPERATIVO DI SICUREZZA', 'Via Passata 37', 'Committente: Cliente Storico | Impresa: Ditta Prova',
  '1. Dati identificativi', 'Voce | Dati identificativi',
  'Impresa affidataria / esecutrice | Ditta Prova – Via Sede 22 – P.IVA 00000000000',
  'Attività | Posa presso il vecchio cliente', 'Datore di lavoro: Mario Esempio | Compiti',
  'Medico competente: Dott. Esempio Prova | Sorveglianza sanitaria ove dovuta e giudizi di idoneità.',
  'RLS: Rappresentante Esempio | Compiti', 'RSPP: Tecnico Esempio | Compiti',
  'Capocantiere e preposto: Vecchio Nome | Sito precedente', 'Squadra | Vecchia squadra',
  'Ancoraggi | Indice allegato', 'RLS: Persona diversa (consultazione / presa visione)',
].join('\n')
const pimus = [
  'PIANO DI MONTAGGIO, USO E SMONTAGGIO', 'Via Passata 37', 'Committente: Cliente Storico | Impresa: Ditta Prova',
  '1. Identificazione e squadra', 'Voce | Dati identificativi',
  'Impresa / datore di lavoro | Ditta Prova, Via Sede 22; Mario Esempio.',
  'Sistema / produttore | Modello antecedente', 'Ancoraggi / protezioni | Configurazione precedente',
].join('\n')
test('da due piani di altro cantiere si recupera il profilo impresa, escluse le nomine di sito', () => {
  const aziende = [datiAzienda(pos), datiAzienda(pimus)]
  const modello = creaModello(aziende, 'pos', 'Ditta Prova')
  assert.deepEqual(Object.keys(modello.valori).sort(), ['datore','impresa','medico','rls','rspp','sede'])
  const raw = perDispositivo(modello)
  assert.deepEqual(profiloLocale(raw), aziende[0])
  assert.doesNotMatch(raw, /Storico|Passata|Vecchi|Indice|allegato|precedente|diversa|Modello/)
  assert.equal(profiloLocale(raw).sede, 'Via Sede 22')
  assert.equal(profiloLocale(raw).datore, 'Mario Esempio')
  assert.equal(creaModello(aziende, 'pimus', 'Ditta Prova').valori.rls, undefined)
  assert.throws(() => creaModello(aziende, 'pos', 'Ditta Differente'))
  assert.throws(() => profiloLocale(JSON.stringify({ ...aziende[0], preposto: 'Vecchio Nome' })))
  assert.equal(estraiCampi('pos', pos, { indirizzo: 'Via Altra 15' }).conflitto, true)
})
test('un dato discordante viene mostrato per la scelta ed escluso dal salvataggio comune', () => {
  const dati = datiAzienda(pos)
  const m = creaModello([dati, { ...dati, datore: 'Altro Nome' }], 'pos', dati.impresa)
  assert.equal(m.valori.datore.length, 2)
  assert.equal(profiloLocale(perDispositivo(m)).datore, undefined)
})
