const { test } = require('node:test')
const a = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
const lettura = {}
new Function('exports', ts.transpileModule(fs.readFileSync(path.join(__dirname, 'lettura.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(lettura)

const rapportini = { tipo: 'rapportini' }
const cantiere = { tipo: 'cantiere', id: 'A', nomeUnivoco: 'Casa, lotto (2)' }
const foto = (id, campi = {}) => ({
  id, cantiere_id: 'A', cantiere: cantiere.nomeUnivoco, allegato_v1_id: null,
  created_at: '2026-10-10', file_url: 'https://foto.invalid/' + id, ...campi,
})

// Le risposte sono controllate dal test, inclusi record estranei per verificare il filtro locale.
function prova(risposta) {
  const richieste = [], controller = new AbortController()
  const client = { from(tabella) {
    a.equal(tabella, 'foto_cantiere')
    const q = { filtri: [], ordine: [] }
    return {
      select(campi) { q.campi = campi.split(','); return this },
      eq(k, v) { q.filtri.push(['eq', k, v]); return this },
      is(k, v) { q.filtri.push(['is', k, v]); return this },
      order(k, opzioni) { q.ordine.push([k, opzioni]); return this },
      range(da, a) { q.range = [da, a]; return this },
      async abortSignal(signal) {
        a.equal(signal, controller.signal)
        richieste.push(q)
        return risposta(q, controller)
      },
    }
  } }
  return { richieste, controller, leggi: ambito => lettura.leggiIndiceFoto(client, ambito, controller.signal) }
}

test('Rapportini, pagine di soli metadati con ordinamento stabile e deduplica fra pagine', async () => {
  const righe = Array.from({ length: 241 }, (_, i) => foto(String(1000 - i)))
  righe.splice(120, 0, righe[119])
  const p = prova(({ range: [da, fine] }) => ({ data: righe.slice(da, fine + 1) }))
  const risultato = await p.leggi(rapportini)
  a.deepEqual(p.richieste.map(q => q.range), [[0, 119], [120, 239], [240, 359]])
  for (const q of p.richieste) {
    a.deepEqual(q.filtri, [])
    a.deepEqual(q.ordine, [['created_at', { ascending: false, nullsFirst: false }], ['id', { ascending: false }]])
    a.deepEqual(q.campi.slice().sort(), [
      'id', 'cantiere_id', 'cantiere', 'rapportino_id', 'allegato_v1_id', 'created_at', 'data_foto',
      'categoria', 'nota', 'geolocalizzazione', 'file_path', 'file_url', 'thumbnail_url',
    ].sort())
  }
  a.deepEqual(risultato.map(f => f.id), [...new Set(righe.map(f => f.id))].sort().reverse())
})

test('Cantiere, ID dopo rinomina e solo foto storiche prive di ID con nome univoco', async () => {
  const rinominata = foto('a', { cantiere: 'Prima' })
  const storica = foto('b', { cantiere_id: null, created_at: '2026-11-02' })
  const p = prova(q => ({ data: q.filtri.length === 1
    ? [rinominata, foto('c', { cantiere_id: 'B' }), foto('d', { created_at: null })]
    : [storica, rinominata, foto('e', { cantiere_id: null, cantiere: 'Altra' })] }))
  a.deepEqual((await p.leggi(cantiere)).map(f => f.id), ['b', 'a', 'd'])
  a.deepEqual(p.richieste.map(q => q.filtri), [
    [['eq', 'cantiere_id', 'A']],
    [['is', 'cantiere_id', null], ['eq', 'cantiere', cantiere.nomeUnivoco]],
  ])
})

test('Cantiere omonimo, nessuna query per nome o assegnazione implicita', async () => {
  const p = prova(() => ({ data: [foto('a'), foto('b', { cantiere_id: null }), foto('c', { cantiere_id: 'B' })] }))
  a.deepEqual((await p.leggi({ tipo: 'cantiere', id: 'A' })).map(f => f.id), ['a'])
  a.deepEqual(p.richieste.map(q => q.filtri), [[['eq', 'cantiere_id', 'A']]])
})

test('V1 e origine non verificata senza percorsi pubblici, legacy con URL o miniatura', async () => {
  const campi = { file_path: 'file', thumbnail_url: 'miniatura', rapportino_id: 'R' }
  const p = prova(() => ({ data: [
    foto('a', { ...campi, allegato_v1_id: 'V1' }), foto('b', { ...campi, allegato_v1_id: undefined }),
    foto('c', campi), foto('d', { ...campi, file_url: null }),
  ] }))
  const [miniatura, intera, incerta, privata] = await p.leggi(rapportini)
  for (const f of [privata, incerta]) {
    a.deepEqual([f.file_url, f.file_path, f.thumbnail_url, f.immagine_base64], [null, null, null, ''])
  }
  a.deepEqual([privata.id, privata.allegato_v1_id, privata.rapportino_id], ['a', 'V1', 'R'])
  a.equal(intera.immagine_base64, intera.file_url)
  a.equal(intera.file_path, 'file')
  a.equal(miniatura.immagine_base64, 'miniatura')
})

test('Annullamento prima e durante la lettura, nessun risultato tardivo', async () => {
  for (const prima of [true, false]) {
    const p = prova((_, controller) => { controller.abort(); return { data: [foto('a')] } })
    if (prima) p.controller.abort()
    await a.rejects(p.leggi(rapportini), { name: 'AbortError' })
    a.equal(p.richieste.length, prima ? 0 : 1)
  }
})

test('Pagina successiva in errore o risposta non valida, indice parziale scartato', async () => {
  for (const errore of [{ data: [], error: { code: '57014' } }, { data: null }]) {
    const p = prova(q => q.range[0] ? errore : { data: Array(120).fill(foto('a')) })
    await a.rejects(p.leggi(rapportini), /Elenco foto non disponibile/)
    a.equal(p.richieste.length, 2)
  }
})
