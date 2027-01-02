import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'
import { fileURLToPath } from 'node:url'

const file = fileURLToPath(new URL('./festivita.ts', import.meta.url))
const { outputFiles } = buildSync({ entryPoints: [file], bundle: true, write: false, format: 'esm' })
const { daIndirizzo, festivita, iniziale, italia, leggiCalendari, sedeArtecna } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
const ct = { comune: 'Catania', regione: 'Sicilia' }

test('Festivi nazionali, domeniche e sabati ordinari', () => {
  for (const data of ['01-01','01-06','04-25','05-01','06-02','08-15','11-01','12-08','12-25','12-26'])
    assert.ok(festivita('2027-' + data) && festivita('2027-' + data) !== 'Domenica')
  assert.equal(festivita('2027-01-03'), 'Domenica')
  assert.equal(festivita('2027-01-02'), '')
  assert.equal(festivita('2027-03-19'), '')
  assert.equal(festivita('2027-11-04'), '')
  assert.equal(festivita('2025-10-04'), '')
  assert.match(festivita('2026-10-04'), /San Francesco/)
  assert.match(festivita('2027-10-04'), /San Francesco/)
})

test('Pasqua e Pasquetta ai cambi d’ora, di mese e negli anni bisestili', () => {
  for (const [d,l] of [['2024-03-31','2024-04-01'], ['2026-04-05','2026-04-06'],
    ['2027-03-28','2027-03-29'], ['2028-04-16','2028-04-17'], ['2038-04-25','2038-04-26']]) {
    assert.match(festivita(d), /Pasqua/)
    assert.equal(festivita(l), 'Pasquetta')
  }
  assert.match(festivita('2038-04-25'), /Liberazione/)
  for (const iso of ['2027-02-29', '2027-04-31', '', '2027-1-01', '2026-13-25']) assert.equal(festivita(iso), '')
})

test('Il patrono dipende dal Comune e dalla Regione', () => {
  assert.match(festivita('2027-02-05',ct), /Sant’Agata/)
  assert.equal(festivita('2027-02-05',sedeArtecna), '')
  assert.match(festivita('2027-06-15',sedeArtecna), /San Vito/)
  assert.equal(festivita('2027-06-15',ct), '')
  assert.equal(festivita('2027-02-05',{ ...ct, regione:'Lazio' }), '')
  assert.equal(festivita('2027-02-05',{ ...ct, comune:'Gravina di Catania' }), '')
  assert.match(festivita('2027-01-17',{ ...ct, comune:"ACI SANT'ANTONIO" }), /Abate/)
  assert.match(festivita('2027-10-04',{ regione:'Emilia-Romagna', comune:'Bologna' }), /San Francesco.*San Petronio/)
})

test('Indirizzi liberi, CAP, province e omonimie', () => {
  assert.deepEqual(daIndirizzo('Via Messina 518, 95126 Catania (CT)'), ct)
  assert.deepEqual(daIndirizzo('Via A, 95030 Mascalucia, Catania, Sicilia, Italia'), sedeArtecna)
  assert.deepEqual(daIndirizzo('Mascalucia, Catania, Italia'), sedeArtecna)
  assert.equal(daIndirizzo('Via Roma, 15, Gravina di Catania, Catania, Italia').comune, 'Gravina di Catania')
  assert.equal(daIndirizzo('Via Catania, 82'), undefined)
  assert.equal(daIndirizzo('Via Roma 23, 95000 Altro Comune, Catania, Italia'), undefined)
})

test('Festivi aggiuntivi regionali o comunali, annuali o per una sola data', () => {
  const extra = [{ ...ct, comune:'', data:'05-15', nome:'Ricorrenza' },
    { ...sedeArtecna, data:'2027-04-13', nome:'Festa locale' }]
  assert.equal(festivita('2027-05-15',ct),'')
  assert.match(festivita('2027-05-15',ct,extra), /Ricorrenza/)
  assert.match(festivita('2028-05-15',sedeArtecna,extra), /Ricorrenza/)
  assert.equal(festivita('2027-05-15',italia,extra),'')
  assert.match(festivita('2027-04-13',sedeArtecna,extra), /Festa locale/)
  assert.equal(festivita('2027-04-13',ct,extra),'')
  assert.equal(festivita('2028-04-13',sedeArtecna,extra),'')
  const dati = { sede: sedeArtecna, cantieri: { a:ct }, extra }
  assert.deepEqual(leggiCalendari(JSON.stringify(dati)),dati)
  assert.equal(leggiCalendari('{'),null)
  assert.equal(leggiCalendari(JSON.stringify({ ...iniziale(italia), extra:[{ ...extra[0], data:'02-31' }] })),null)
})
