/* eslint-disable @typescript-eslint/no-require-imports -- Prove isolate del dialogo desktop. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { hookHarness, nodes, flush, id } = require('./fotoQueueHarness.cjs')

const giorno = '2026-12-29'
const cantieri = [{ id: id(1), nome: 'A' }, { id: id(2), nome: 'B' }]
const base = {
  cantiereId: id(1), data: giorno, cantieri, operai: [],
  onClose: () => assert.fail('Chiusura inattesa'), onLegacy: () => assert.fail('Legacy inatteso'),
  onSaved: () => assert.fail('Scrittura inattesa'),
}
function finestra(extra, conferma = () => assert.fail('Conferma inattesa')) {
  const h = hookHarness('../../components/RapportinoDesktopDialogV1.tsx', { ...base, ...extra }, {
    globals: { confirm: conferma },
    stubs: { './rapportinoDaAttivita.css': {}, '../guida/PulsanteGuida': { default: 'guida' },
      './RapportinoDesktopEditorV1': { default: 'editor' } },
  })
  return {
    editor: () => nodes(h.render()).find(n => n.type === 'editor')?.props,
    scelta: () => nodes(h.render()).find(n => typeof n.type === 'function')?.props,
  }
}

test('Dallo storico a un altro cantiere e poi a un altro giorno senza riutilizzare ID o chiudere', () => {
  const h = finestra({ rapportinoId: id(3) })
  assert.equal(h.editor().rapportinoId, id(3))
  h.editor().onNuovo('')
  assert.equal(h.editor().inScelta, true)
  h.scelta().apri(id(2), giorno)
  assert.equal(h.editor().cantiereId, id(2))
  assert.equal(h.editor().rapportinoId, undefined)
  h.editor().onNuovo('')
  h.scelta().apri(id(2), '2026-12-30')
  assert.equal(h.editor().data, '2026-12-30')
  assert.equal(h.editor().cantiereId, id(2))
  assert.equal(h.editor().inScelta, false)
})

test('Annullare la scelta o rifiutare lo scarto lascia aperto il rapporto originale', () => {
  const avvisi = []
  const h = finestra({ rapportinoId: id(3) }, testo => { avvisi.push(testo); return false })
  h.editor().onNuovo('Scartare?')
  h.scelta().annulla()
  assert.equal(h.editor().inScelta, false)
  assert.deepEqual(avvisi, [])
  h.editor().onNuovo('Scartare?')
  h.scelta().apri(id(2), giorno)
  assert.deepEqual(avvisi, ['Scartare?'])
  assert.equal(h.editor().rapportinoId, id(3))
  assert.equal(h.editor().cantiereId, id(1))
  assert.equal(h.editor().inScelta, false)
})

test('Il nuovo rapportino non eredita la proposta dell’attività', () => {
  const h = finestra({ daAttivita: { titolo: 'Prova' } }, () => true)
  assert.equal(h.editor().daAttivita.titolo, 'Prova')
  h.editor().onNuovo('Scartare?')
  h.scelta().apri(id(2), giorno)
  assert.equal(h.editor().daAttivita, undefined)
  assert.equal(h.editor().onCambiaContesto, undefined)
})

test('Nuovo distingue modulo vuoto, note non salvate, invio incerto e operazione foto in corso', async () => {
  const avvisi = []
  const dati = { versione_lettura: 2, cantiere_id: id(1), data: giorno, presente: false,
    rapportino_id: null, versione_prestazioni: null, dettaglio: null }
  const h = hookHarness('../../components/RapportinoDesktopEditorV1.tsx', { ...base, onNuovo: v => avvisi.push(v) }, {
    stubs: { '../../lib/supabaseClient': {}, './FotoRapportinoDesktopV1': { default: 'foto' },
      './RapportinoStrutturatoEditorV1': { default: 'modulo' },
      '../engines/rapportini/trasportoDesktopRapportinoV1': {
        creaTrasportoDesktopRapportinoV1: () => ({ leggiStatoV2: async () => Response.json(dati) }),
      } },
  })
  const bottone = tree => nodes(tree).find(n => n.props['data-guida'] === 'ra-altro').props
  assert.equal(bottone(h.render()).disabled, true)
  await flush()
  const scelta = coordinatore => {
    const render = nodes(h.render()).find(n => n.type === 'modulo').props.children
    return bottone(render({ coordinatore }))
  }
  const bozzaV1 = { documento: { note: '' }, prestazioni: { nuove: [] } }
  const evento = { currentTarget: { closest: () => null } }
  scelta({ bozzaV1 }).onClick(evento)
  bozzaV1.documento.note = 'Lavori'
  scelta({ bozzaV1 }).onClick(evento)
  scelta({ bozzaV1, editorProps: { retryDisponibile: true } }).onClick(evento)
  assert.equal(avvisi[0], '')
  assert.match(avvisi[1], /non salvate/)
  assert.match(avvisi[2], /non è confermato/)
  const cambia = nodes(h.render()).find(n => n.type === 'foto').props.onBusyChange
  cambia(true)
  assert.equal(scelta({ bozzaV1 }).disabled, true)
  scelta({ bozzaV1 }).onClick(evento)
  assert.equal(avvisi.length, 3)
  cambia(false)
  assert.equal(scelta({ bozzaV1 }).disabled, false)
  h.unmount()
})
