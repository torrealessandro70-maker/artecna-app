/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguiti da Node */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const JSZip = require('jszip')
require('../preventivo-generation/supporto-tsx.cjs')
const { leggiFilePiano } = require('./leggi-file.ts')
const leggi = (nome, contenuto) => leggiFilePiano(new File([contenuto], nome), () => {})

test('TXT locale preserva righe, accenti e simboli senza chiamate di rete', async t => {
  const rete = t.mock.method(global, 'fetch', () => { throw Error('Rete inattesa') })
  const { testo, avvisi } = await leggi('bozza.TXT', '  Cantiere A\r\nN. 2 unità\r12 m² ')
  assert.equal(testo, 'Cantiere A\nN. 2 unità\n12 m²')
  assert.deepEqual(avvisi, [])
  assert.equal(rete.mock.calls.length, 0)
  assert.equal((await leggi('testo.txt', Buffer.from('\uFEFFUnità', 'utf16le'))).testo, 'Unità')
  const storico = await leggi('testo.txt', Buffer.from('Unità', 'latin1'))
  assert.equal(storico.testo, 'Unità')
  assert.match(storico.avvisi[0], /Codifica/)
})

test('limiti espliciti su file, formato, testo e avviso di troncamento', async () => {
  await assert.rejects(leggi('a.txt', ''), /vuoto/)
  await assert.rejects(leggi('a.txt', '   '), /Nessun testo/)
  await assert.rejects(leggi('a.doc', 'a'), /DOCX/)
  await assert.rejects(leggi('a.txt', new Uint8Array(15 * 1024 * 1024 + 1)), /15 MB/)
  const risultato = await leggi('a.txt', 'x'.repeat(150001))
  assert.equal(risultato.testo.length, 150000)
  assert.match(risultato.avvisi[0], /150.000/)
})

test('rifiuta file HTML, binari e immagini rinominate prima di avviare OCR', async () => {
  await assert.rejects(leggi('a.txt', 'a\0b'), /solo testo/)
  await assert.rejects(leggi('a.txt', '<html><body></body></html>'), /solo testo/)
  await assert.rejects(leggi('a.pdf', 'falso'), /PDF non valido/)
  for (const est of ['jpeg', 'jpg', 'png', 'webp']) {
    await assert.rejects(leggi('a.' + est, '<svg></svg>'), /formato dell’immagine/)
  }
})

async function word(xml, macro = false) {
  const zip = new JSZip()
  zip.file('[Content_Types].xml', '<Types/>')
  zip.file('word/document.xml', xml)
  if (macro) zip.file('word/vbaProject.bin', 'prova')
  return leggi('a.docx', await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }))
}

test('Word limita i byte decompressi e scarta macro e dichiarazioni esterne', async () => {
  await assert.rejects(word('X'.repeat(5 * 1024 * 1024 + 1)), /oltre 5 MB/)
  await assert.rejects(word('<!DOCTYPE prova><w:document/>'), /XML non ammessi/)
  await assert.rejects(word('<?xml-stylesheet href="https:\/\/esempio.invalid"?>'), /XML non ammessi/)
  await assert.rejects(word('<w:document/>', true), /macro/)
  await assert.rejects(leggi('file.docx', 'nessun archivio'), /Documento non leggibile/)
})
