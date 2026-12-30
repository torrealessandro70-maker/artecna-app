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
    selettore: () => {
      const scelta = nodes(h.render()).find(n => typeof n.type === 'function')
      return nodes(scelta.type(scelta.props)).find(n => n.type === 'select').props
    },
  }
}

function gruppi(selettore) {
  return Array.from(nodes(selettore.children)).filter(n => n.type === 'optgroup').map(n => [
    n.props.label, Array.from(nodes(n.props.children)).filter(o => o.type === 'option').map(o => o.props.value),
  ])
}

test('Scelta cantiere come in Home, ordine italiano per gruppo e nessuna modifica alla lista originale', () => {
  const attivo = { destinazione_amministrativa: 'cantiere_lavori', fase_lavori: 'in_corso' }
  const elenco = Object.freeze([
    { ...attivo, id: id(1), nome: 'Via 10' },
    { ...attivo, id: id(2), nome: 'A', lavori_conclusi: true },
    { ...attivo, id: id(3), nome: 'Via 2' },
    { ...attivo, id: id(4), nome: 'B', fase_lavori: 'in_programma' },
    { ...attivo, id: id(5), nome: 'C', destinazione_amministrativa: 'archivio_acquisti_personali' },
    { id: id(6), nome: 'D' },
    { ...attivo, nome: 'Senza ID' },
    { ...attivo, id: id(7), nome: 'àlfa' },
  ])
  const selettore = finestra({ cantieri: elenco }).selettore()
  assert.equal(selettore.value, id(1))
  assert.deepEqual(gruppi(selettore), [
    ['Cantieri in corso', [id(7), id(3), id(1)]],
    ['Altri cantieri', [id(2), id(4), id(5), id(6)]],
  ])
})

test('Nessun gruppo vuoto, selezione per ID anche con nomi uguali e nessuna scelta automatica', () => {
  const omonimi = cantieri.map(c => ({ ...c, nome: 'Stesso nome' }))
  const h = finestra({ cantieri: omonimi, cantiereId: undefined })
  const scelta = h.selettore()
  assert.equal(scelta.value, '')
  assert.deepEqual(gruppi(scelta), [['Altri cantieri', [id(1), id(2)]]])
  scelta.onChange({ target: { value: id(2) } })
  assert.equal(h.selettore().value, id(2))
  assert.deepEqual(gruppi(finestra({ cantieri: [] }).selettore()), [])
  const unico = { ...cantieri[0], destinazione_amministrativa: 'cantiere_lavori', fase_lavori: 'in_corso' }
  assert.deepEqual(gruppi(finestra({ cantieri: [unico] }).selettore()), [['Cantieri in corso', [id(1)]]])
})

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
