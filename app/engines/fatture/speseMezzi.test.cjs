const { test } = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('node:fs')
const path = require('node:path')

function modulo(nome) {
  const oggetto = {}
  const { outputText } = ts.transpileModule(fs.readFileSync(path.join(__dirname, nome + '.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  new Function('exports', outputText)(oggetto)
  return oggetto
}
const { VOCI_SPESE, voceSpesa, riferimentoSpesa, leggiSpesa, suggerimentiMezzi, PREFISSO_SPESA } = modulo('speseMezzi')
const { payloadClassificazione, creaSalvataggioDocumento } = modulo('classificazioneDocumento')
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
const base = { id: id(1), categoria_economica: 'spesa_generale', cantiere: 'Generale impresa' }

test('I sottotipi sopravvivono al salvataggio senza estendere il contratto della RPC', () => {
  assert.equal(new Set(VOCI_SPESE.map(v => v.id)).size, VOCI_SPESE.length)
  for (const voce of VOCI_SPESE) {
    for (const mezzo of ['', 'Furgone "A" · 2']) {
      const cantiere = riferimentoSpesa(base, voce, mezzo)
      const [r] = payloadClassificazione([{ ...base, cantiere, cantiere_id: null }])
      assert.deepEqual(r, { id: base.id, categoria_economica: 'spesa_generale', cantiere })
      assert.deepEqual(leggiSpesa(r), { voce, mezzo: voce.gruppo === 'Mezzi' ? mezzo : '', riferimento: base.cantiere })
      assert.equal(riferimentoSpesa(r, voce, mezzo), cantiere)
    }
  }
})

test('Un cambio voce conserva il riferimento iniziale. I suggerimenti ignorano maiuscole e spazi superflui', () => {
  const prima = { ...base, cantiere: riferimentoSpesa(base, voceSpesa('olio'), 'Furgone A') }
  const dopo = { ...prima, cantiere: riferimentoSpesa(prima, voceSpesa('carburante'), 'Furgone B') }
  assert.equal(leggiSpesa(dopo).riferimento, base.cantiere)
  const nomi = suggerimentiMezzi([{ mezzo: '' }, { mezzo: '  furgone   a' }, leggiSpesa(dopo), leggiSpesa(prima)])
  assert.deepEqual(nomi, ['Furgone A', 'Furgone B'])
})

test('Nessuna conversione di altri riferimenti, categorie o collegamenti al cantiere', () => {
  const voce = voceSpesa('olio')
  const cantiere = riferimentoSpesa(base, voce, 'Furgone A')
  assert.equal(leggiSpesa(base), null)
  assert.equal(leggiSpesa({ ...base, cantiere: PREFISSO_SPESA + '["ignota","",""]' }), null)
  assert.equal(leggiSpesa({ ...base, cantiere: PREFISSO_SPESA + '[' }), null)
  assert.equal(leggiSpesa({ ...base, cantiere, categoria_economica: 'materiale_cantiere' }), null)
  assert.equal(leggiSpesa({ ...base, cantiere, cantiere_id: id(8) }), null)
  assert.throws(() => riferimentoSpesa({ ...base, cantiere_id: id(8) }, voce, ''))
  assert.throws(() => riferimentoSpesa({ ...base, cantiere: 'x'.repeat(500) }, voce, ''))
  assert.throws(() => riferimentoSpesa(base, voce, 'x'.repeat(81)))
})

test('Una fattura mista invia una sola classificazione per riga e nessun importo dal client', async () => {
  const righe = Array.from({ length: 4 }, (_, n) => ({ id: id(n + 1), cantiere: null, categoria_economica: 'materiale_cantiere' }))
  righe.push({ ...base, id: id(5), cantiere: riferimentoSpesa(base, voceSpesa('olio'), ''), totale_riga: 8.18 })
  let chiamate = 0
  const client = { rpc: async (nome, args) => {
    chiamate++
    assert.equal(nome, 'salva_classificazione_fattura')
    assert.equal(args.p_righe.length, 5)
    assert.deepEqual(args.p_righe.slice(0,4), righe.slice(0,4))
    assert.equal(leggiSpesa(args.p_righe[4]).voce.id, 'olio')
    assert.equal('totale_riga' in args.p_righe[4], false)
    return { data: { fattura_id: id(11), richiesta_id: id(12), costi_legacy_creati: 1,
      righe: args.p_righe.map(r => ({ ...r, spesa_legacy_id: r.id === id(5) ? id(13) : null })) } }
  }}
  const registro = creaSalvataggioDocumento(client, () => id(12))
  await Promise.all([registro.salva(id(11), righe), registro.salva(id(11), righe)])
  assert.equal(chiamate, 1)
})

test('Le cinque opzioni del riepilogo usano le categorie accettate dal registro', () => {
  const { CATEGORIE_FATTURA } = modulo('../../components/categorieFattura')
  assert.deepEqual(CATEGORIE_FATTURA.map(v => v.nome), [
    'Materiali cantiere', 'Attrezzi ditta', 'Magazzino', 'Spese generali', 'Storni esclusi',
  ])
  const righe = CATEGORIE_FATTURA.map((v, i) => ({ id: id(i + 1), categoria_economica: v.categoria }))
  assert.deepEqual(payloadClassificazione(righe).map(r => r.categoria_economica), [
    'materiale_cantiere', 'attrezzo_ditta', 'magazzino', 'spesa_generale', 'storno_escluso',
  ])
})
