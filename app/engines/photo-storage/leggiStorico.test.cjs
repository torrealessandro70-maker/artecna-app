// Moduli reali, archivio simulato, nessuna richiesta di rete.
/* eslint-disable @typescript-eslint/no-require-imports -- Caricamento CommonJS del test locale .cjs */
const { test } = require('node:test')
const a = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
const { encode } = require('fast-png')
/* eslint-enable @typescript-eslint/no-require-imports */
const png = encode({ width: 1, height: 1, channels: 4, depth: 8, data: Uint8Array.of(0, 0, 0, 255) })
const inline = 'data:image/png;base64,' + Buffer.from(png).toString('base64')
const id = '00000000-1111-4111-8111-111111111111'
const user = '00000000-2222-4222-8222-222222222222'
const rapporto = '00000000-3333-4333-8333-333333333333'
const allegato = '00000000-4444-4444-8444-444444444444'
const foto = { id, allegato_v1_id: null, immagine_base64: 'miniatura', thumbnail_url: 'https://altro.invalid/thumb.png' }
const v1 = { ...foto, allegato_v1_id: allegato, rapportino_id: rapporto }
const folder = 'utenti/' + user + '/cantieri/Via_Roma-9/foto/'
const key = folder + '1891234567890_0.png'
const url = p => 'https://archivio.invalid/storage/v1/object/public/preventivi/' + p

function carica(file, fetchFinto) {
  const exports = {}
  const codice = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  new Function('exports', 'require', 'fetch', codice)(exports, name => {
    a.ok(name.startsWith('.'))
    return carica(path.resolve(path.dirname(file), name + '.ts'), fetchFinto)
  }, fetchFinto)
  return exports
}

const trasporti = new WeakMap()
const { leggiStorico } = carica(path.resolve(__dirname, 'leggiStorico.ts'), (endpoint, config) =>
  trasporti.get(config.signal)(endpoint, config))
function prova(opts = {}) {
  const eventi = [], c = new AbortController(), { signal } = c
  let sessioni = 0
  trasporti.set(signal, async (endpoint, config) => {
    a.equal(config.headers.Authorization, 'Bearer finto')
    a.equal(config.cache, 'no-store')
    a.equal(config.redirect, 'error')
    eventi.push(endpoint)
    if (opts.negato) return new Response(null, { status: 403 })
    if (endpoint.startsWith('/api/desktop/foto?')) return Response.json({
      versione_contratto: 1, rapportino_id: rapporto,
      allegati: [{ allegato_id: allegato, rapportino_id: rapporto, foto_cantiere_id: opts.incoerente ? user : id }],
    })
    a.equal(endpoint, '/api/desktop/foto/download?allegato_id=' + allegato)
    return new Response(png, { headers: { 'Content-Type': 'image/png' } })
  })
  const client = {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: ++sessioni === opts.scambio ? id : user }, access_token: 'finto' } } }),
      getUser: async token => {
        a.equal(token, 'finto')
        eventi.push('verifica')
        return { data: { user: { id: opts.errato ? id : user } } }
      },
    },
    storage: { from(bucket) {
      a.equal(bucket, 'preventivi')
      return {
        getPublicUrl: path => ({ data: { publicUrl: url(path) } }),
        async download(path, trasformazioni, parametri) {
          a.deepEqual(trasformazioni, {})
          a.deepEqual(parametri, { signal, cache: 'no-store' })
          eventi.push(path)
          if (opts.annulla) c.abort()
          return opts.manca ? { error: true } : { data: new Blob([png], { type: 'image/png' }) }
        },
      }
    } },
    from(table) {
      a.equal(table, 'foto_cantiere')
      return {
        select(colonna) { a.equal(colonna, 'immagine_base64'); return this },
        eq(k, v) { a.deepEqual([k, v], ['id', id]); return this },
        is(k, v) { a.deepEqual([k, v], ['allegato_v1_id', null]); return this },
        abortSignal(s) { a.equal(s, signal); return this },
        async maybeSingle() { eventi.push('riga'); return { data: { immagine_base64: opts.inline ?? inline } } },
      }
    },
  }
  return { eventi, c, leggi: overrides => leggiStorico(client, { ...foto, ...overrides }, user, signal) }
}
async function originale(blob) {
  a.equal(blob.type, 'image/png')
  a.deepEqual(new Uint8Array(await blob.arrayBuffer()), png)
}

test('Storico, originali della scheda e dei rapportini classici con o senza path', async () => {
  for (const path of [key, folder + 'photo-1891234567890-xyz6c728.png']) {
    for (const caso of [{ file_path: path }, { file_url: url(path) }, { file_path: path, file_url: url(path) }]) {
      const p = prova()
      await originale(await p.leggi(caso))
      a.deepEqual(p.eventi, [path])
    }
  }
})
test('Storico, nessuna lettura per URL esterni, incoerenti, traversal, documenti o altro utente', async () => {
  const p = prova()
  for (const path of [key.replace(user, id), key.replace('/foto/', '/preventivi/'), key.replace('/foto/', '/../foto/'),
    key.replace('/foto/', '/%2e%2e/foto/'), key + '?x', key + '/..', key.replace('.png', '.svg'), folder + 'thumb-1.png']) {
    await a.rejects(p.leggi({ file_path: path }), /Percorso/)
    await a.rejects(p.leggi({ file_url: url(path) }), /Percorso/)
  }
  for (const rif of [url(key).replace('archivio.invalid', 'altro.invalid'), url(key) + '?download', url(key).replace('https:', 'http:'),
    url(key).replace('preventivi', 'diverso'), url(key).replace('_0.', '_1.')]) {
    await a.rejects(p.leggi({ file_url: rif, file_path: key }), /URL/)
  }
  await a.rejects(p.leggi({ file_url: url(key).replace('archivio.invalid', 'altro.invalid') }), /URL/)
  a.deepEqual(p.eventi, [])
})
test('Storico, un solo recupero della riga senza usare la miniatura né il valore ricevuto in elenco', async () => {
  const p = prova()
  await originale(await p.leggi({}))
  a.deepEqual(p.eventi, ['riga'])
  for (const valore of ['', 'data:image/svg+xml;base64,YQ==', 'data:image/jpeg;base64,%%%',
    'data:image/png;base64,YQ==', inline.replace('png', 'jpeg')]) {
    const altro = prova({ inline: valore })
    await a.rejects(altro.leggi({ immagine_base64: inline }))
    a.deepEqual(altro.eventi, ['riga'])
  }
})
test('Storico, URL originale nella sola colonna immagine_base64 riletto e verificato', async () => {
  for (const path of [key, folder + 'photo-1891234567890-ab34cd78.png']) {
    const p = prova({ inline: url(path) })
    await originale(await p.leggi({ file_path: null, file_url: null, immagine_base64: 'https://altro.invalid/' }))
    a.deepEqual(p.eventi, ['riga', path])
  }
})
test('Storico, URL nella riga fuori progetto, di altro utente o non originale bloccato senza download', async () => {
  for (const inline of [url(key).replace('archivio.invalid', 'altro.invalid'), url(key.replace(user, id)),
    url(key).replace('https:', 'http:'), url(key).replace('/preventivi/', '/altri/'), url(key) + '?download',
    url(key.replace('/foto/', '/../foto/')), url(key.replace('/foto/', '/%2e%2e/foto/')),
    url(folder + 'thumb-1.png'), url(folder + id + '.mini.jpg')]) {
    const p = prova({ inline })
    await a.rejects(p.leggi({ immagine_base64: url(key) }))
    a.deepEqual(p.eventi, ['riga'])
  }
})
test('Storico, URL nella riga con sessione cambiata, errore Storage o interruzione', async () => {
  const cambio = prova({ inline: url(key), scambio: 2 })
  await a.rejects(cambio.leggi({}), /Sessione/)
  a.deepEqual(cambio.eventi, ['riga'])
  for (const stato of [{ manca: true }, { annulla: true }, { scambio: 3 }]) {
    const p = prova({ inline: url(key), ...stato })
    await a.rejects(p.leggi({}), stato.annulla ? { name: 'AbortError' } : stato.manca ? /non disponibile/ : /Sessione/)
    a.deepEqual(p.eventi, ['riga', key])
  }
})
test('Storico, non sostituisce un originale mancante con una miniatura o con la riga', async () => {
  const p = prova({ manca: true })
  await a.rejects(p.leggi({ file_path: key }), /non disponibile/)
  a.deepEqual(p.eventi, [key])
})
test('Storico, V1 verifica identità e tripla senza leggere il bucket pubblico', async () => {
  const p = prova()
  await originale(await p.leggi({ ...v1, file_path: key, file_url: url(key) }))
  a.deepEqual(p.eventi, ['verifica', '/api/desktop/foto?rapportino_id=' + rapporto,
    '/api/desktop/foto/download?allegato_id=' + allegato])
  for (const opts of [{ errato: true }, { incoerente: true }, { negato: true }]) {
    const altro = prova(opts)
    await a.rejects(altro.leggi({ ...v1, file_path: key }))
    a.deepEqual(altro.eventi, p.eventi.slice(0, opts.errato ? 1 : 2))
  }
})
test('Storico, origine ignota, protocollo estraneo, sessione diversa o invalidata e annullamento', async () => {
  const p = prova()
  for (const caso of [{ allegato_v1_id: undefined }, { allegato_v1_id: '' }, { storage_provider: 'altro' }, { ...v1, rapportino_id: null }]) {
    await a.rejects(p.leggi({ ...caso, file_path: key }))
  }
  p.c.abort()
  await a.rejects(p.leggi({}), { name: 'AbortError' })
  a.deepEqual(p.eventi, [])
  for (const scambio of [1, 2]) await a.rejects(prova({ scambio }).leggi({ file_path: key }), /Sessione/)
  await a.rejects(prova({ annulla: true }).leggi({ file_path: key }), { name: 'AbortError' })
})
