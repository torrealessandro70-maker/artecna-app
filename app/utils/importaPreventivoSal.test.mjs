import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

// Loader locale per Node 24, senza installare librerie o connettersi alla rete.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '../engines/economia/accordiContrattuali' && context.parentURL?.endsWith('/importaPreventivoSal.ts'))
      return nextResolve(specifier + '.ts', context)
    return nextResolve(specifier, context)
  },
})
const { importaLavorazioniSelezionateNelSal: importa } = await import('./importaPreventivoSal.ts')

const cantiere = { id: 'C', nome: 'Cantiere sintetico' }
const righe = [850, 750].map((v, i) => ({
  id: i + 1, ordine: i + 1, descrizione: 'Voce sintetica', quantita: 1,
  unita_misura: 'corpo', prezzo_unitario: v, importo_previsto: v,
  importo_contrattuale: v * .75, prezzo_unitario_contrattuale: v * .75, conguaglio: 0,
}))
const accordo = { versione: 1, richiesta: 'fixture', revisione: 1, preventivo_id: 'P',
  cantiere_id: 'C', totale_originale: 1600, importo_concordato: 1200, ribasso_percentuale: 25, righe }

function fixture({ contratto = 'P', doc = {}, presenti = [], accordato = false,
  rpcData = 2, rpcError = null } = {}) {
  const calls = [], inserzioni = []
  const p = { id: 'P', cantiere_id: 'C', importo_totale: 1600,
    accordo_contrattuale: accordato ? accordo : null, ...doc }
  const db = {
    from(tab) {
      const out = tab === 'cantieri' ? { id: 'C', preventivo_contrattuale_id: contratto }
        : tab === 'preventivi_cantiere' ? p
        : tab === 'preventivo_lavorazioni' ? righe
        : tab === 'sal_lavorazioni' ? presenti.map(id => ({ source_lavorazione_id: id })) : null
      const read = () => Promise.resolve({ data: out, error: null })
      return {
        select() { return this }, eq() { return this },
        order: read, in: read, maybeSingle: read,
        insert(payload) { inserzioni.push({ tab, payload }); throw Error('INSERT diretto vietato') },
      }
    },
    async rpc(nome, args) {
      calls.push({ nome, args })
      if (nome === 'candidati_accordo_contrattuale')
        return { data: [{ id: 'P', accordo, lavorazioni: righe }], error: null }
      return { data: rpcData, error: rpcError }
    },
  }
  return { db, calls, inserzioni }
}
const run = (f, selezione = ['1','2']) => importa(f.db, 'P', cantiere, selezione)

test('Base ordinaria: chiamata RPC con soli ID e conteggio server', async () => {
  const f = fixture()
  assert.equal(await run(f), 2)
  assert.deepEqual(f.calls, [{ nome: 'importa_sal_contrattuale_base',
    args: { p_cantiere:'C', p_preventivo:'P', p_ids:[1,2] } }])
  assert.deepEqual(f.inserzioni, [])
})
test('Importazione parziale esclude sorgente gia presente', async () => {
  const f = fixture({ presenti:[1], rpcData:1 })
  assert.equal(await run(f), 1)
  assert.deepEqual(f.calls[0].args.p_ids, [2])
})
test('Tutto gia importato: nessuna scrittura', async () => {
  const f = fixture({ presenti:[1,2] })
  assert.equal(await run(f), 0)
  assert.deepEqual(f.calls, [])
  assert.deepEqual(f.inserzioni, [])
})
test('Preventivo non designato: stop prima della RPC', async () => {
  const f = fixture({ contratto:'ALTRO' })
  await assert.rejects(run(f), /solo il preventivo contrattuale/)
  assert.deepEqual(f.calls, [])
})
test('Preventivo non associato al cantiere: stop', async () => {
  const f = fixture({ doc:{ cantiere_id:'ALTRO' } })
  await assert.rejects(run(f), /Preventivo non disponibile/)
  assert.deepEqual(f.calls, [])
})
test('Contratto assente: stop', async () => {
  const f = fixture({ contratto:null })
  await assert.rejects(run(f), /impostare un preventivo contrattuale/)
  assert.deepEqual(f.calls, [])
})
test('Accordo contrattuale conserva la RPC originale', async () => {
  const f = fixture({ accordato:true })
  assert.equal(await run(f), 2)
  const writes = f.calls.filter(c => c.nome !== 'candidati_accordo_contrattuale')
  assert.deepEqual(writes, [{ nome:'importa_sal_accordato', args:{ p_cantiere:'C',p_preventivo:'P',p_ids:[1,2] } }])
  assert.deepEqual(f.inserzioni, [])
})
test('Errore RPC propagato senza fallback alla scrittura diretta', async () => {
  const errore = { code:'42501', message:'accesso negato' }
  const f = fixture({ rpcError:errore })
  await assert.rejects(run(f), actual => actual === errore)
  assert.deepEqual(f.inserzioni, [])
  assert.equal(f.calls.length, 1)
})
test('Risposta RPC incoerente non dichiara un falso successo', async () => {
  for (const rpcData of [null, '2', -1, 3, 0.5, NaN]) {
    const f = fixture({ rpcData })
    await assert.rejects(run(f), /Risposta importazione SAL non verificabile/)
    assert.deepEqual(f.inserzioni, [])
  }
})
test('Zero righe restituito dalla RPC (importazione concorrente gia completata)', async () => {
  const f = fixture({ rpcData:0 })
  assert.equal(await run(f),0)
})
test('Nessuna selezione: nessuna RPC', async () => {
  const f = fixture()
  assert.equal(await run(f,[]),0)
  assert.deepEqual(f.calls, [])
})
