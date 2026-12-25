/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguito da Node */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('node:fs')
const path = require('node:path')
/* eslint-enable @typescript-eslint/no-require-imports */

function modulo(nome) {
  const exports = {}
  const { outputText } = ts.transpileModule(fs.readFileSync(path.join(__dirname, nome + '.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  new Function('exports', 'require', outputText)(exports, modulo)
  return exports
}

const {
  numeroRevisione, approvazioneInCorso, verificaImporto, leggiConfermato,
  salvaVersione, registraEsportazione, approvaConCantiere,
} = modulo('salvataggio')

const oggi = '2026-12-25'
const proposta = (prezzo = 120, descrizione = 'Pittura') => ({
  descrizione_ai: 'Lavori interni',
  json_voci_ai: [{ descrizione, quantita: 1, prezzo_unitario: prezzo, unita_misura: 'mq' }],
})
const bozza = () => ({
  id: 'p1', cantiere: 'Cantiere A', origine_ai: true, approvato: false,
  stato_preventivo: 'bozza_documento', importo_totale: 100, ...proposta(100),
})
const errore = (code = '', message = 'Risposta non disponibile') => ({ data: null, error: { code, message } })

// Supabase in memoria: i filtri vengono verificati all'esecuzione, dopo gli
// eventuali interventi concorrenti; risposte e dati salvati sono copie distinte.
function registro(base = bozza()) {
  const tabelle = { preventivi_cantiere: base ? [structuredClone(base)] : [], cantieri: [] }
  const db = {
    get p() { return tabelle.preventivi_cantiere[0] },
    cantieri: tabelle.cantieri,
    scritture: [],
    from(tabella) {
      const righe = tabelle[tabella]
      assert.ok(righe, tabella)
      let azione = 'select', valori
      const filtri = []
      const q = {
        eq(k, v) { filtri.push([k, v]); return q },
        is(k, v) { assert.equal(v, null); return q.eq(k, v) },
        select() { return q },
        update(x) { azione = 'update'; valori = structuredClone(x); return q },
        insert(x) { azione = 'insert'; valori = structuredClone(x); return q },
        single() { return esegui(false) },
        maybeSingle() { return esegui(true) },
      }
      async function esegui(facoltativa) {
        const richiesta = { tabella, azione, valori }
        const interruzione = await db.prima?.(richiesta)
        if (interruzione) return interruzione
        const corrispondenti = righe.filter(r => filtri.every(([k, v]) => {
          if (k === 'json_voci_ai->0->>revisione_artecna') {
            const n = r.json_voci_ai?.[0]?.revisione_artecna
            return (n == null ? null : String(n)) === v
          }
          return (r[k] ?? null) === v
        }))
        let r = corrispondenti[0]
        if (azione === 'insert') {
          if (righe.some(x => x.id === valori.id)) return errore('23505')
          r = valori
          righe.push(r)
        } else {
          if (!r && facoltativa) return { data: null, error: null }
          if (corrispondenti.length !== 1) return errore('PGRST116')
          if (azione === 'update') Object.assign(r, valori)
        }
        if (azione !== 'select') db.scritture.push(richiesta)
        return db.dopo?.(richiesta) ?? { data: structuredClone(r), error: null }
      }
      return q
    },
  }
  return db
}

test('Modifica da 100 a 120, doppia esportazione e approvazione dalla stessa revisione', async () => {
  const db = registro()
  const modifiche = proposta()
  const p = await salvaVersione(db, bozza(), modifiche)
  assert.equal(p.importo_totale, 120)
  assert.equal(numeroRevisione(p), 1)
  assert.deepEqual(modifiche, proposta())
  const esportato = await registraEsportazione(db, p)
  const invariato = await salvaVersione(db, esportato, modifiche)
  assert.deepEqual(await registraEsportazione(db, invariato), esportato)
  assert.equal(db.scritture.length, 2)
  const approvato = await approvaConCantiere(db, esportato, oggi)
  assert.equal(approvato.approvato, true)
  assert.equal(approvato.data_approvazione, oggi)
  assert.equal(approvato.cantiere_id, db.cantieri[0].id)
  assert.equal(db.cantieri[0].preventivo, 120)
  assert.equal(db.cantieri[0].origine_preventivo_id, p.id)
  assert.deepEqual(db.p.json_voci_ai, p.json_voci_ai)
  await assert.rejects(approvaConCantiere(db, esportato, oggi))
  assert.equal(db.cantieri.length, 1)
})

test('Nuovo manuale, aggiornamento e riordino spostano il numero sulla sola prima riga', async () => {
  const db = registro(null)
  const p = await salvaVersione(db, null, { ...proposta(), cantiere: 'A' }, 'm1')
  assert.equal(p.origine_ai, false)
  assert.equal(p.approvato, false)
  assert.equal(numeroRevisione(p), 1)
  const altre = proposta(20, 'Rasatura')
  altre.json_voci_ai.push(...p.json_voci_ai)
  const aggiornato = await salvaVersione(db, p, altre)
  assert.equal(aggiornato.importo_totale, 140)
  assert.equal(numeroRevisione(aggiornato), 2)
  assert.equal(aggiornato.json_voci_ai[1].revisione_artecna, undefined)
  assert.equal(numeroRevisione(p), 1)
  await assert.rejects(salvaVersione(db, null, proposta(), 'm1'))
  await assert.rejects(approvaConCantiere(db, aggiornato, oggi))
  assert.equal(db.cantieri.length, 0)
})

test('Chiavi jsonb riordinate anche in profondità non generano una nuova revisione', async () => {
  const db = registro()
  const dati = proposta()
  dati.json_voci_ai[0].fonte = { codice: 'A', note: ['x', 'y'] }
  const p = await salvaVersione(db, bozza(), dati)
  const r = db.p.json_voci_ai[0]
  db.p.json_voci_ai[0] = { ...Object.fromEntries(Object.entries(r).reverse()), fonte: { note: ['x', 'y'], codice: 'A' } }
  assert.deepEqual(await salvaVersione(db, p, dati), p)
  assert.equal(db.scritture.length, 1)
  db.p.json_voci_ai[0].fonte.note.reverse()
  await assert.rejects(leggiConfermato(db, p), /Registro/)
})

test('Cambio concorrente a parità di importo e stato fra lettura e scrittura', async () => {
  const db = registro()
  const p = await salvaVersione(db, bozza(), proposta())
  db.prima = ({ azione }) => {
    if (azione === 'update') Object.assign(db.p.json_voci_ai[0], { revisione_artecna: 2, descrizione: 'Finitura' })
  }
  await assert.rejects(salvaVersione(db, p, proposta(120, 'Rasatura')), /Registro/)
  assert.equal(db.p.json_voci_ai[0].descrizione, 'Finitura')
  await assert.rejects(approvaConCantiere(db, p, oggi), /Registro/)
  assert.equal(db.cantieri.length, 0)
  assert.equal(db.scritture.length, 1)
})

test('Due prime revisioni simultanee a parità di prezzo ne salvano una sola', async () => {
  const base = { ...bozza(), stato_preventivo: 'revisionato' }
  const db = registro(base)
  const esiti = await Promise.allSettled(['A', 'B'].map(d => salvaVersione(db, base, proposta(100, d))))
  assert.equal(esiti.filter(e => e.status === 'fulfilled').length, 1)
  assert.equal(db.scritture.length, 1)
  assert.equal(numeroRevisione(db.p), 1)
})

test('Varianti, approvati e approvazioni sospese non sono revisionabili', async () => {
  for (const extra of [{ natura: 'integrativo' }, { approvato: true }, { stato_preventivo: 'creazione_cantiere:test' }]) {
    const p = { ...bozza(), ...extra }
    const db = registro(p)
    await assert.rejects(salvaVersione(db, p, proposta()))
    if (!approvazioneInCorso(p)) await assert.rejects(approvaConCantiere(db, p, oggi))
    assert.deepEqual(db.scritture, [])
  }
  const delta = { ...proposta(1.005), natura: 'integrativo', importo_totale: -2.02 }
  delta.json_voci_ai = [1, 2].map(() => ({ ...delta.json_voci_ai[0], quantita: -1 }))
  assert.equal(verificaImporto(delta), -2.02)
})

test('Importi incoerenti, dati mancanti o non numerici bloccano le scritture', async () => {
  const db = registro()
  await assert.rejects(salvaVersione(db, bozza(), { json_voci_ai: [] }))
  await assert.rejects(salvaVersione(db, bozza(), proposta('x')))
  assert.throws(() => verificaImporto({ ...bozza(), importo_totale: null }))
  db.p.importo_totale = 120
  await assert.rejects(approvaConCantiere(db, structuredClone(db.p), oggi), /totale/)
  assert.deepEqual(db.scritture, [])
})

test('Testata più recente a parità di voci e importo blocca una vecchia conferma', async () => {
  for (const campo of ['cantiere', 'cliente_ai', 'telefono_ai', 'indirizzo_ai', 'descrizione_ai', 'nome_file', 'note']) {
    const db = registro()
    db.p[campo] = 'Modificato'
    await assert.rejects(leggiConfermato(db, bozza()), /Registro/)
    await assert.rejects(approvaConCantiere(db, bozza(), oggi), /Registro/)
    assert.deepEqual(db.scritture, [])
  }
})

test('Aggiornamento dopo la stampa non marca come esportata una revisione più recente', async () => {
  const db = registro()
  const p = await salvaVersione(db, bozza(), proposta())
  const nuova = await salvaVersione(db, p, proposta(120, 'Lavorazione sostitutiva'))
  await assert.rejects(registraEsportazione(db, p), /Registro/)
  assert.equal(numeroRevisione(db.p), 2)
  assert.deepEqual(db.p, nuova)
  assert.equal(db.p.stato_preventivo, 'revisionato')
})

test('Verifica cantiere non disponibile, nessuna prenotazione o inserimento', async () => {
  const db = registro()
  db.prima = ({ tabella }) => tabella === 'cantieri' ? errore() : null
  await assert.rejects(approvaConCantiere(db, bozza(), oggi), /verificare/)
  assert.deepEqual(db.scritture, [])
})

test('Rifiuto della guardia o lettura assente impediscono il salvataggio', async () => {
  const db = registro()
  db.prima = ({ azione }) => azione === 'update' ? errore('P2001', 'Base congelata') : null
  await assert.rejects(salvaVersione(db, bozza(), proposta()), /Base congelata/)
  db.prima = () => errore('PGRST116')
  await assert.rejects(salvaVersione(db, bozza(), proposta()))
  assert.deepEqual(db.scritture, [])
})

test('Risposta di aggiornamento difforme non conferma la revisione', async () => {
  const db = registro()
  db.dopo = ({ azione }) => azione === 'update' ? { data: bozza(), error: null } : null
  await assert.rejects(salvaVersione(db, bozza(), proposta()), /Registro/)
  assert.equal(db.scritture.length, 1)
})

test('Approvazione in attesa di inserimento, doppio clic e nuova modifica bloccati', async () => {
  const db = registro()
  let sblocca, avviato
  const attesa = new Promise(resolve => { sblocca = resolve })
  const ingresso = new Promise(resolve => { avviato = resolve })
  db.prima = ({ tabella, azione }) => {
    if (tabella === 'cantieri' && azione === 'insert') {
      avviato()
      return attesa
    }
  }
  const operazione = approvaConCantiere(db, bozza(), oggi)
  await ingresso
  assert.ok(approvazioneInCorso(db.p))
  assert.equal(db.p.approvato, false)
  await assert.rejects(approvaConCantiere(db, bozza(), oggi))
  await assert.rejects(salvaVersione(db, structuredClone(db.p), proposta()))
  sblocca()
  assert.equal((await operazione).approvato, true)
  assert.equal(db.cantieri.length, 1)
})

for (const fase of ['prima del cantiere', 'dopo il cantiere', 'prima della conferma']) {
  test('Ripresa con lo stesso identificativo dopo interruzione ' + fase, async () => {
    const db = registro()
    const interrompi = ({ tabella, azione }) => {
      if (fase === 'prima della conferma' ? azione === 'update' && db.cantieri.length : tabella === 'cantieri' && azione === 'insert') return errore()
    }
    if (fase === 'dopo il cantiere') db.dopo = interrompi
    else db.prima = interrompi
    await assert.rejects(approvaConCantiere(db, bozza(), oggi), /Complet/)
    assert.equal(db.p.approvato, false)
    assert.ok(approvazioneInCorso(db.p))
    assert.equal(db.cantieri.length, fase === 'prima del cantiere' ? 0 : 1)
    const riservato = db.p.stato_preventivo.split(':')[1]
    db.prima = db.dopo = undefined
    const concluso = await approvaConCantiere(db, structuredClone(db.p), oggi)
    assert.equal(concluso.approvato, true)
    assert.equal(db.cantieri.length, 1)
    assert.equal(db.cantieri[0].id, riservato)
    assert.equal(db.scritture.filter(q => q.tabella === 'cantieri').length, 1)
  })
}

test('Rifiuto esplicito del cantiere ripristina lo stato precedente', async () => {
  const db = registro()
  db.prima = ({ tabella, azione }) => tabella === 'cantieri' && azione === 'insert' ? errore('42501') : null
  await assert.rejects(approvaConCantiere(db, bozza(), oggi), /non creato/)
  assert.deepEqual(db.p, bozza())
  assert.equal(db.cantieri.length, 0)
})

test('Cantiere già esistente o difforme impedisce approvazione e duplicati', async () => {
  const db = registro()
  db.cantieri.push({ id: 'altro', origine_preventivo_id: 'p1', preventivo: 99, nome: 'Cantiere A' })
  await assert.rejects(approvaConCantiere(db, bozza(), oggi))
  db.p.stato_preventivo = 'creazione_cantiere:altro'
  await assert.rejects(approvaConCantiere(db, structuredClone(db.p), oggi))
  assert.deepEqual(db.scritture, [])
})

test('Nessuna nuova creazione se esiste già il collegamento al cantiere', async () => {
  const preventivo = { ...bozza(), cantiere_id: 'cantiere1' }
  const db = registro(preventivo)
  await assert.rejects(approvaConCantiere(db, preventivo, oggi), /associato/)
  assert.deepEqual(db.scritture, [])
})
