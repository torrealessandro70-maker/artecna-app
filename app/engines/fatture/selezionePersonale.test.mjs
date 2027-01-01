import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { buildSync } from 'esbuild'

const { outputFiles } = buildSync({
  entryPoints: [fileURLToPath(new URL('./selezionePersonale.ts', import.meta.url))],
  bundle: true, write: false, platform: 'node', format: 'esm',
})
const { suggerimentiPrivati, anteprimaPersonale, salvaSelezionePrivata } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
const fattura = id(100)
const privata = { tipo: 'personale', riferimento: 'Casa di prova', quota: 0, iva: 0, costo: 0, uscita: null, motivo: 'Uso privato' }
const incerta = { ...privata, tipo: 'da_verificare', iva: null, costo: null }
const mista = { ...privata, tipo: 'promiscuo', quota: 45.5, iva: 25, costo: 30 }
const ripristino = { ...privata, tipo: 'ripristina', quota: null, iva: null, costo: null }
const riga = (n, valori = {}) => ({
  id: id(n), fattura_id: fattura, descrizione: 'Articolo ' + n, quantita: 2, prezzo_unitario: 3,
  totale_riga: 6, categoria_economica: null, cantiere: null, cantiere_id: null, ...valori,
})
const disponibilita = righe => Object.fromEntries(righe.map(r => [r.id, {
  fattura_riga_id: r.id, quantita_assegnata: '0.000000', quantita_originale: '2.000000', quantita_residua: '2.000000',
}]))
const registro = (...scelte) => new Map(scelte.map(([n, scelta, revisione = 1]) => [id(n), {
  ...scelta, riga_id: id(n), fattura_id: fattura, revisione, totale: 6, data: '2027-01-01T10:00:00Z', descrizione: 'Articolo ' + n,
}]))
const libera = () => undefined
const aperta = () => true
const righe = [riga(1), riga(2), riga(3)]
const selezione = () => anteprimaPersonale(fattura, righe, righe.map(r => r.id),
  disponibilita(righe), registro([2, ripristino, 4]), libera).voci

// Il trasporto locale ammette la sola RPC di classificazione, senza leggere XML o allegati.
function simulazione(intercetta) {
  const invii = []
  const client = {
    async rpc(nome, p) {
      invii.push({ nome, p })
      const data = {
        riga_id: p.p_riga, fattura_id: p.p_fattura, revisione: p.p_revisione + 1,
        totale: p.p_totale, data: '2027-01-02T10:00:00Z', descrizione: 'Articolo di prova',
        tipo: p.p_tipo, riferimento: p.p_riferimento, quota: p.p_quota, iva: p.p_iva,
        costo: p.p_costo, uscita: p.p_uscita, motivo: p.p_motivo,
      }
      return intercetta?.(invii.length, data) ?? { data, error: null }
    },
  }
  return { client, invii }
}

test('Nome suggerito solo dall’archivio privato o dai riferimenti personali dell’impresa corrente', () => {
  const archivio = nome => ({ nome, destinazione_amministrativa: 'archivio_acquisti_personali' })
  const lavoro = { nome: 'Cliente cantiere', destinazione_amministrativa: 'cantiere_lavori' }
  const prima = registro([1, privata], [2, { ...mista, riferimento: 'Mista' }],
    [3, { ...incerta, riferimento: 'In sospeso' }], [4, { ...ripristino, riferimento: 'Ripristinata' }])
  assert.deepEqual(suggerimentiPrivati([lavoro], prima), { elenco: ['Casa di prova'], suggerimento: 'Casa di prova' })
  const suggerimento = suggerimentiPrivati([lavoro, archivio(' Rosa Bianchi '), archivio('rosa bianchi')], prima)
  assert.equal(suggerimento.elenco.length, 1)
  assert.equal(suggerimento.suggerimento.toLowerCase(), 'rosa bianchi')
  const diversi = suggerimentiPrivati([archivio('Uno'), archivio('Due'), archivio(' '), archivio('a'.repeat(101))], prima)
  assert.deepEqual(diversi, { elenco: ['Uno', 'Due'], suggerimento: '' })
  const seconda = registro([7, { ...privata, riferimento: 'Altra impresa' }])
  assert.deepEqual(suggerimentiPrivati([], seconda), { elenco: ['Altra impresa'], suggerimento: 'Altra impresa' })
  assert.deepEqual(suggerimentiPrivati([lavoro]), { elenco: [], suggerimento: '' })
})

test('Anteprima delle sole righe selezionate libere, con revisione dopo ripristino e senza modificare la fattura', () => {
  const dati = [riga(1), riga(2, { totale_riga: '3.006' }), riga(3), riga(4, { totale_riga: '1.006' })]
  const storico = registro([2, ripristino, 4], [3, privata])
  const stato = disponibilita(dati), ids = [id(4), id(3), id(2)]
  const prima = structuredClone({ dati, ids, stato, storico })
  const esito = anteprimaPersonale(fattura, dati, ids, stato, storico, libera)
  assert.deepEqual(esito.voci.map(v => v.attesa), [
    { fattura, id: id(2), revisione: 4, totale: 3.006, categoria: null, assegnata: 0 },
    { fattura, id: id(4), revisione: 0, totale: 1.006, categoria: null, assegnata: 0 },
  ])
  assert.ok(Math.abs(esito.totale - 4.012) < 1e-10)
  assert.deepEqual(esito.escluse, ['Riga 3 · Già in archivio personale'])
  assert.deepEqual({ dati, ids, stato, storico }, prima)
})

test('Esclude collegamenti, assegnazioni parziali, storni, dati estranei o incompleti e righe bloccate', () => {
  const dati = [
    riga(1, { fattura_id: id(101) }), riga(2), riga(3), riga(4), riga(5, { totale_riga: 0 }),
    riga(6, { prezzo_unitario: -2 }), riga(7, { quantita: 0 }), riga(8, { categoria_economica: 'storno_escluso' }),
    riga(9, { cantiere_id: id(200) }), riga(10, { cantiere: 'Cantiere di prova' }),
    riga(11, { categoria_economica: 'spesa_generale' }), riga(12), riga(13), riga(14),
  ]
  const stato = disponibilita(dati)
  delete stato[id(2)]
  stato[id(3)].fattura_riga_id = id(4)
  stato[id(4)].quantita_assegnata = '0.000001'
  stato[id(4)].quantita_residua = '1.999999'
  const esito = anteprimaPersonale(fattura, dati, dati.map(r => r.id), stato, registro([13, mista], [14, incerta]),
    k => k === id(12) ? 'Intervento già collegato' : undefined)
  assert.deepEqual(esito.voci, [])
  assert.equal(esito.totale, 0)
  assert.equal(esito.escluse.length, dati.length)
  assert.match(esito.escluse[3], /Già assegnata/)
  assert.match(esito.escluse[11], /Intervento già collegato/)
})

test('Blocca duplicati nella fattura e nello stesso elenco di selezione e ID sconosciuti', () => {
  const duplicate = [...righe, riga(2, { totale_riga: 84 })]
  assert.throws(() => anteprimaPersonale(fattura, duplicate, [id(2)], disponibilita(duplicate), registro(), libera), /Selezione cambiata/)
  for (const ids of [[id(1), id(1)], [id(1), id(50)]]) {
    assert.throws(() => anteprimaPersonale(fattura, righe, ids, disponibilita(righe), registro(), libera), /Selezione cambiata/)
  }
})

test('La revisione ripristinata deve appartenere alla stessa riga della fattura', () => {
  for (const altra of [{ fattura_id: id(300) }, { riga_id: id(2) }]) {
    const storico = registro([1, ripristino, 3])
    storico.set(id(1), { ...storico.get(id(1)), ...altra })
    assert.throws(() => anteprimaPersonale(fattura, righe, [id(1)], disponibilita(righe), storico, libera), /Storico non coerente/)
  }
})

test('Verifica tutte le righe e le scelte prima della prima scrittura, incluse le attese successive', async () => {
  const { client, invii } = simulazione()
  const [a, b] = selezione()
  for (const errata of [{ fattura: id(200) }, { assegnata: 1 }, { categoria: 'magazzino' }, { id: a.attesa.id },
    { id: 'manca' }, { revisione: -1 }, { revisione: 1.5 }, { totale: NaN }, { totale: 0 }, { totale: -1 }]) {
    await assert.rejects(salvaSelezionePrivata(client, [a, { ...b, attesa: { ...b.attesa, ...errata } }], privata, aperta))
  }
  for (const scelta of [ripristino, { ...privata, uscita: 5 }, { ...privata, iva: 10 },
    { ...privata, costo: 20 }, { ...privata, motivo: ' ' }, { ...mista, quota: 100 }, { ...incerta, iva: 0 }]) {
    await assert.rejects(salvaSelezionePrivata(client, [a, b], scelta, aperta))
  }
  await assert.rejects(salvaSelezionePrivata(client, [], privata, aperta))
  assert.equal(invii.length, 0)
})

test('La RPC riceve la categoria originale delle righe XML non classificate, distinguendo stringa vuota e null', async () => {
  const dati = [riga(1, { categoria_economica: '' }), riga(2, { categoria_economica: null })]
  const { voci, escluse } = anteprimaPersonale(fattura, dati, [id(1), id(2)], disponibilita(dati), registro(), libera)
  assert.deepEqual(escluse, [])
  assert.deepEqual(voci.map(v => v.attesa.categoria), ['', null])
  const { client, invii } = simulazione()
  const risultato = await salvaSelezionePrivata(client, voci, privata, aperta)
  assert.equal(risultato.errore, '')
  assert.deepEqual(invii.map(({ p }) => [p.p_riga, p.p_categoria]), [[id(1), ''], [id(2), null]])
})

test('Un invio per riga con revisione attesa, quote private a zero, sospese non definite e promiscue indipendenti', async () => {
  for (const scelta of [privata, incerta, mista]) {
    const { client, invii } = simulazione()
    const voci = selezione()
    const risultato = await salvaSelezionePrivata(client, voci, scelta, aperta)
    assert.equal(risultato.errore, '')
    assert.deepEqual(risultato.salvate.map(v => v.revisione), [1, 5, 1])
    assert.deepEqual(invii, voci.map(({ attesa }) => ({ nome: 'salva_spesa_personale', p: {
      p_fattura: fattura, p_riga: attesa.id, p_revisione: attesa.revisione, p_totale: attesa.totale,
      p_assegnata: 0, p_categoria: null, p_tipo: scelta.tipo, p_riferimento: scelta.riferimento,
      p_quota: scelta.quota, p_iva: scelta.iva, p_costo: scelta.costo, p_uscita: null, p_motivo: scelta.motivo,
    } })))
  }
})

test('Al primo esito ambiguo o conflitto interrompe, mantiene le conferme e non reinvia', async () => {
  for (const guasto of [
    () => { throw Error('Connessione interrotta') },
    () => ({ error: { code: '40001' } }),
    () => ({ error: { code: '42501' } }),
    data => ({ data: { ...data, fattura_id: id(200) } }),
    data => ({ data: { ...data, revisione: 1 } }),
  ]) {
    const { client, invii } = simulazione((n, dati) => n === 2 ? guasto(dati) : undefined)
    const risultato = await salvaSelezionePrivata(client, selezione(), privata, aperta)
    assert.match(risultato.errore, /riga 2/i)
    assert.deepEqual(risultato.salvate.map(v => v.riga_id), [id(1)])
    assert.deepEqual(invii.map(c => c.p.p_riga), [id(1), id(2)])
  }
})

test('Chiudere la scheda interrompe la sequenza prima della riga successiva', async () => {
  const { client, invii } = simulazione()
  const risultato = await salvaSelezionePrivata(client, selezione(), privata, () => invii.length === 0)
  assert.match(risultato.errore, /scheda chiusa/i)
  assert.equal(risultato.salvate.length, 1)
  assert.equal(invii.length, 1)
})
