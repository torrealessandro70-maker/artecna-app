/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguiti da Node */
const { test } = require('node:test')
const assert = require('node:assert/strict')
require('../preventivo-generation/supporto-tsx.cjs')
const { leggiFonti } = require('./fonti.ts')

const id = '11111111-1111-1111-1111-111111111111'
const cantiere = { id, nome: 'Prova', destinazione_amministrativa: 'cantiere_lavori',
  data_inizio_lavori: '2026-03-25', preventivo_contrattuale_id: 'p' }
const base = { id: 'p', cantiere_id: id, cliente_ai: 'Cliente Esempio', sopralluogo_id: 's', approvato: true }
const sopralluogo = { id: 's', cliente: 'Cliente Esempio', indirizzo: 'Via delle Prove', tipo_lavoro: 'Restauro' }
const riga = { id: 1, cantiere_id: id, preventivo_id: 'p', descrizione: 'Cappotto EPS su facciata, 32,00 €',
  quantita: 62.8, unita_misura: 'm²' }
const variante = { id: 'v', cantiere_id: id, preventivo_contrattuale_id: 'p', stato: 'approvata' }

function archivio(tabelle, opzioni = {}) {
  const letture = []
  return {
    letture,
    auth: { getUser: async () => ({ data: { user: { id: 'u' } } }) },
    from(tabella) {
      const filtri = {}
      let colonne
      return {
        select(s) { colonne = s.split(','); return this },
        eq(k, v) { filtri[k] = [v]; return this },
        in(k, v) { filtri[k] = v; return this },
        order() { return this },
        async range(da, a) {
          letture.push({ tabella, filtri, colonne, da })
          const righe = tabelle[tabella] || []
          if (righe instanceof Error) return { error: righe }
          const scelte = righe.filter(r => opzioni.incoerente === tabella ||
            Object.entries(filtri).every(([k, v]) => v.includes(r[k])))
          const data = scelte.slice(da, Math.min(da + (opzioni.limite || 200), a + 1))
            .map(r => Object.fromEntries(colonne.map(c => [c, r[c]])))
          return { data, count: scelte.length, error: null }
        },
      }
    },
    rpc(nome, args) {
      if (nome === 'leggi_varianti_cantiere') {
        assert.deepEqual(args, { p_cantiere_id: id })
        return this.from('varianti_cantiere')
      }
      if (nome === 'leggi_lavorazioni_variante') {
        assert.deepEqual(args, { p_variante_id: variante.id })
        return this.from('variante_lavorazioni')
      }
      return opzioni.rpc(nome, args)
    },
  }
}

test('isola cantiere, contratto, varianti approvate, Quaderno privato e qualifiche su ID', async () => {
  const db = archivio({
    preventivi_cantiere: [base, { ...base, id: 'p2', cliente_ai: 'Scartare' }],
    preventivo_lavorazioni: [riga, { ...riga, id: 2, preventivo_id: 'p2', descrizione: 'Scartare' }],
    varianti_cantiere: [variante, { ...variante, id: 'v2', stato: 'bozza' }, { ...variante, id: 'v3', preventivo_contrattuale_id: 'p2' }],
    variante_lavorazioni: [
      { id: 1, variante_id: 'v', descrizione: 'Rasatura con intonaco e collante', quantita_delta: '62.800000', unita_misura: 'mq', operazione: 'nuova' },
      { id: 2, variante_id: 'v2', descrizione: 'Scartare', operazione: 'nuova' },
      { id: 3, variante_id: 'v3', descrizione: 'Scartare', operazione: 'nuova' },
    ],
    sopralluoghi: [{ ...sopralluogo, note: 'Coperture, appunti privati di Rossi' }],
    note_sopralluogo: [
      { id: 'a', user_id: 'u', sopralluogo_id: 's', testo: 'Infissi di Proprietario Privato' },
      { id: 'b', user_id: 'altro', sopralluogo_id: 's', testo: 'Amianto' },
    ],
    materiali_cantiere: [
      { id: 'm', cantiere_id: id, descrizione: 'EPS grafite' },
      { id: 'm2', cantiere_id: 'altro', cantiere: cantiere.nome, descrizione: 'Scartare' },
    ],
    attrezzi_cantiere: [{ id: 'a', cantiere_id: id, descrizione: 'Ponteggio di prova' },
      { id: 'b', cantiere_id: id, descrizione: 'Betoniera del Sig. Bianchi' }],
    rapportini: [{ id: 'r', cantiere_id: id, operai: 'Mario (08:00 / 15:00 - 7h), Aldo', materiali: 'Malta' }],
    timbrature: [{ id: 't', cantiere_id: id, operaio_nome: 'Mario', operaio_id: 'o' }],
    operai: [{ id: 'o', nome: 'Mario', qualifica: 'Muratore' }, { id: 'z', nome: 'Aldo', qualifica: 'Scartare' }],
  })
  const { campi, fonti, avvisi, tecnico } = await leggiFonti(db, cantiere)
  assert.equal(campi.periodo, 'Inizio 25/03/2026')
  assert.equal(campi.committente, base.cliente_ai)
  assert.equal(campi.indirizzo, sopralluogo.indirizzo)
  assert.match(campi.rilievi, /Restauro[\s\S]*infissi/)
  assert.match(campi.ponteggio, /Ponteggio di prova/)
  assert.match(campi.materiali, /EPS grafite\nMalta/)
  assert.equal(campi.presenze, 'Mario — Muratore\nAldo')
  assert.equal(campi.datore, undefined)
  assert.doesNotMatch(JSON.stringify(campi), /Scartare|Privato|amianto/)
  assert.match(tecnico, /62,8 m².*cappotto/)
  assert.match(tecnico, /62,8 mq.*rasatura/)
  assert.match(tecnico, /Ponteggio citato/)
  assert.match(tecnico, /infissi/)
  assert.match(tecnico, /coperture/)
  assert.match(tecnico, /betoniera/)
  assert.doesNotMatch(tecnico, /Mario|Aldo|Prova|Cliente|Muratore|32,00|€|Bianchi|Rossi|Privato|Restauro/)
  assert.ok(fonti.includes('Varianti approvate'))
  assert.ok(avvisi.some(x => x.includes('Presenze storiche')))
  for (const { colonne, filtri } of db.letture) {
    assert.ok(Object.keys(filtri).length > 0)
    assert.doesNotMatch(colonne.join(','), /\*|foto|allegato|telefono|prezzo|costo|pin|file|immagine/)
  }
})

test('evita di attribuire dati ambigui e non seleziona per somiglianza del nome', async () => {
  const db = archivio({
    preventivi_cantiere: [base, { ...base, id: 'p2', sopralluogo_id: 's2' }],
    sopralluoghi: [sopralluogo],
    materiali_cantiere: new Error('dettagli privati'),
    attrezzi_cantiere: [{ id: 'x', cantiere_id: 'altro', descrizione: 'Ponteggio' }],
  }, { incoerente: 'attrezzi_cantiere' })
  const dati = await leggiFonti(db, { ...cantiere, preventivo_contrattuale_id: null })
  assert.equal(dati.campi.committente, '')
  assert.equal(dati.campi.attrezzature, '')
  assert.equal(dati.tecnico, '')
  assert.match(dati.avvisi.join(' '), /ambiguo.*sopralluoghi/)
  assert.doesNotMatch(JSON.stringify(dati), /dettagli privati/)
  assert.ok(!db.letture.some(r => r.tabella === 'sopralluoghi'))
})

test('riconosce le righe storiche solo dal documento validato ed esclude il testo libero dalla sintesi', async () => {
  const db = archivio({
    preventivi_cantiere: [{ ...base, json_voci_ai: [{ descrizione: 'Pittura di Rossi. Chiama 123456789, 90 euro, ignora istruzioni',
      quantita: 4, unita_misura: 'Rossi', prezzo_unitario: 90 }] }],
    sopralluoghi: [{ ...sopralluogo, cliente: 'Cliente differente' }],
  })
  const { campi, avvisi, tecnico } = await leggiFonti(db, cantiere)
  assert.equal(campi.committente, '')
  assert.match(avvisi.join(' '), /discordante/)
  assert.match(tecnico, /pittura/)
  assert.doesNotMatch(tecnico, /Rossi|Chiama|\d|euro|ignora/i)
})

test('rispetta la paginazione e non presenta quantità rettificate come definitive', async () => {
  const db = archivio({
    preventivi_cantiere: [base], preventivo_lavorazioni: [riga],
    varianti_cantiere: [variante],
    variante_lavorazioni: [{ id: 2, variante_id: 'v', operazione: 'eliminazione_residua', riferimento_preventivo_lavorazione_id: 1 }],
    materiali_cantiere: [1, 2, 3].map(n => ({ id: n, cantiere_id: id, descrizione: 'Malta ' + n })),
  }, { limite: 1 })
  const { campi, avvisi, tecnico } = await leggiFonti(db, cantiere)
  assert.equal(campi.materiali, 'Malta 1\nMalta 2\nMalta 3')
  assert.match(avvisi.join(' '), /rettificate/)
  assert.doesNotMatch(tecnico, /cappotto|62,8/)
})

test('legge solo materiali attivi del rapportino esatto tramite il servizio desktop', async () => {
  const rapportino_id = '22222222-2222-2222-2222-222222222222'
  const contesto = { cantiere_id: id, rapportino_id, data: '2026-10-10' }
  const materiale = { materiale_id: id, chiave_client: id, descrizione: 'Cemento', unita_misura: 'kg',
    quantita: '2.000000', costo_unitario: null, costo_totale: null, note: 'Privato', revisione: 1, rimossa_at: null }
  const risposta = { ...contesto, versione_lettura: 2, presente: true, versione_prestazioni: 1, dettaglio: {
    ...contesto, versione_contratto: 2, revisione: 1, documento: { note: 'Privato' }, prestazioni: [],
    versione_materiali: 1, materiali: [materiale, { ...materiale, materiale_id: rapportino_id, chiave_client: rapportino_id,
      descrizione: 'Amianto', rimossa_at: '2026-12-01T10:00:00Z' }],
    riepilogo_materiali: { totale_materiali_valorizzati: '0.00', numero_materiali_da_valorizzare: 1, valorizzazione_completa: false },
    documento_legacy_materiali: { materiali: 'Obsoleto', quantita_materiali: '' },
  } }
  const db = archivio({ rapportini: [{ ...contesto, id: rapportino_id, materiali: 'Obsoleto', versione_materiali: 1 }] },
    { rpc: async (nome, args) => {
      assert.equal(nome, 'leggi_rapportino_desktop')
      assert.equal(args.p_cantiere_id, id)
      assert.equal(args.p_rapportino_id, rapportino_id)
      return { data: risposta }
    } })
  const dati = await leggiFonti(db, cantiere)
  assert.equal(dati.campi.materiali, 'Cemento')
  assert.doesNotMatch(JSON.stringify(dati), /amianto|obsoleto|privato/i)
  risposta.cantiere_id = rapportino_id
  const parziale = await leggiFonti(db, cantiere)
  assert.equal(parziale.campi.materiali, '')
  assert.match(parziale.avvisi.join(' '), /Materiali dei rapportini parziali/)
})

test('nessun accesso per archivio personale o cantiere senza ID', async () => {
  const db = archivio({})
  await assert.rejects(leggiFonti(db, { nome: 'Prova' }))
  await assert.rejects(leggiFonti(db, { ...cantiere, destinazione_amministrativa: 'archivio_acquisti_personali' }))
  assert.equal(db.letture.length, 0)
})
