// Archivi in memoria. Nessuna credenziale, rete o scrittura su disco.
;(async () => {
  const { test } = await import('node:test')
  const { default: a } = await import('node:assert/strict')
  const { default: { archivioDiProva } } = await import('./galleria.fixture.cjs')
  const uid = crypto.randomUUID(), sito = crypto.randomUUID()
  const contesto = { cantiere_id: sito, cantiere: 'Cantiere Alfa', nota: '', categoria: 'prima', data_foto: '2026-12-25' }
  const png = new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWNgYPgPAAEDAQBdlO9aAAAAAElFTkSuQmCC', 'base64')], { type: 'image/png' })
  const signal = new AbortController().signal
  function prova(conf = {}) {
    const archivio = archivioDiProva(uid, conf)
    const { azioni, jpeg } = archivio
    const file = [], righe = [], filtri = {}
    let sessioni = 0
    const client = {
      auth: {
        getUser: async () => ({ data: { user: conf.negato ? null : { id: uid } } }),
        getSession: async () => ({ data: { session: { user: { id: ++sessioni === conf.scambio ? sito : uid } } } }),
      },
      storage: { from(bucket) {
        a.equal(bucket, 'foto-cantieri-private')
        return {
          async upload(path, blob, opts) {
            a.ok(path.endsWith('.mini.jpg'))
            a.equal(blob, jpeg)
            a.deepEqual(opts, { upsert: false, cacheControl: '0', contentType: 'image/jpeg' })
            azioni.push('mini')
            if (conf.interruzione === file.length + 1) return { error: true }
            file.push(path)
            return { data: { path } }
          },
          async download(path, _, opzioni) {
            a.deepEqual(opzioni, { signal, cache: 'no-store' })
            azioni.push(['leggi', path])
            return conf.negato ? { error: true } : { data: conf.blob ?? (path.endsWith('.mini.jpg') ? jpeg : png) }
          },
          async remove(paths) { azioni.push(['rimuovi', ...paths]); return { data: conf.residuo ? [] : paths } },
        }
      } },
      from(tabella) {
        a.equal(tabella, 'foto_cantiere')
        return {
          async insert(rows) {
            azioni.push('inserisci')
            if (conf.rete) throw Error('Rete non disponibile')
            if (conf.status != null) return { error: true, status: conf.status }
            righe.push(...rows)
            return { status: 201 }
          },
          delete() { azioni.push('scollega'); return this },
          eq(k, v) { filtri[k] = v; return this },
          is(k, v) { filtri[k] = v; return this },
          select(k) { a.equal(k, 'id'); return this },
          async single() { return conf.negatoDb ? { error: true } : { data: { id: filtri.id } } },
        }
      },
    }
    return { ...archivio, client, file, righe, filtri }
  }

  const esempio = prova()
  const n = await esempio.salvaPrivate(esempio.client, contesto, [png, png])
  const foto = { ...esempio.righe[0], allegato_v1_id: null }
  const uri = foto.thumbnail_url, mini = esempio.file[0]
  test('Originali solo sul PC, URI autenticato esclusivo della miniatura e indice senza byte', async () => {
    a.equal(n, 2)
    a.deepEqual(esempio.azioni, ['copia', 'mini', 'copia', 'mini', 'inserisci'])
    a.equal(new Set(esempio.file).size, 2)
    a.equal(esempio.copie.size, 2)
    a.equal(mini, 'utenti/' + uid + '/cantieri/' + sito + '/foto/' + foto.id + '.mini.jpg')
    a.equal(esempio.percorsoPrivato(foto), mini)
    a.equal(new URL(uri).pathname, '/storage/v1/object/authenticated/foto-cantieri-private/' + mini)
    a.deepEqual([foto.immagine_base64, foto.file_path, foto.file_url], ['', null, null])
    a.equal(await esempio.leggiPrivata(esempio.client, foto, signal, true), esempio.jpeg)
    a.deepEqual(esempio.azioni.at(-1), ['leggi', mini])
    a.equal(await esempio.leggiPrivata(esempio.client, foto, signal), png)
    a.equal(esempio.azioni.at(-1), 'lettura locale')
  })
  test('Non invia una miniatura oltre 100 KB o in formato errato, anche dopo la copia sul PC', async () => {
    for (const anteprima of [png, new Blob([new Uint8Array(100001)], { type: 'image/jpeg' })]) {
      const p = prova({ anteprima })
      await a.rejects(p.salvaPrivate(p.client, contesto, [png]))
      a.equal(p.copie.size, 1)
      a.deepEqual(p.azioni, ['copia'])
      a.equal(p.righe.length, 0)
    }
  })
  test('Senza PC non carica e non scambia mai una miniatura per un originale', async () => {
    for (const conf of [{ senzaPc: true }, { negata: true }, { cambiata: true }, { discoPieno: true }, { erroreMiniatura: true }]) {
      const p = prova(conf)
      await a.rejects(p.salvaPrivate(p.client, contesto, [png]))
      await a.rejects(p.leggiPrivata(p.client, foto, signal))
      a.deepEqual(p.azioni, [])
      a.equal(await p.leggiPrivata(p.client, foto, signal, true), p.jpeg)
      a.deepEqual(p.azioni, [['leggi', mini]])
    }
  })
  test('Miniatura assente, corrotta, negata o troppo grande, nessuna richiesta dell’originale', async () => {
    const p = prova()
    await a.rejects(p.leggiPrivata(p.client, { ...foto, thumbnail_url: null }, signal, true))
    a.deepEqual(p.azioni, [])
    for (const conf of [{ negato: true }, { blob: png }, { blob: new Blob([new Uint8Array(100001)]) }]) {
      const q = prova(conf)
      await a.rejects(q.leggiPrivata(q.client, foto, signal, true))
      a.deepEqual(q.azioni, [['leggi', mini]])
    }
  })
  test('Rifiuta host, percorsi o ID alterati, URL pubblici, riferimenti misti e allegati V1', async () => {
    const p = prova()
    const url = [uri.replace(new URL(uri).host, 'altro.invalid'), uri.replace('authenticated', 'public'),
      uri.replace('/foto/', '/../foto/'), uri.replace('/foto/', '/%2e%2e/'), uri + '?x', uri + '#a', uri + '/altro',
      uri.replace('.mini.jpg', '.png'), uri.replace(uid, sito)]
    for (const extra of [...url.map(thumbnail_url => ({ thumbnail_url })), { id: sito }, { cantiere_id: uid },
      { file_path: mini }, { file_url: uri.replace('.mini.jpg', '.png') }, { allegato_v1_id: uid }, { allegato_v1_id: undefined }]) {
      await a.rejects(p.leggiPrivata(p.client, { ...foto, ...extra }, signal, true))
      await a.rejects(p.eliminaPrivata(p.client, { ...foto, ...extra }))
    }
    a.deepEqual(p.azioni, [])
  })
  test('Permessi mancanti, sessione cambiata o annullamento', async () => {
    const p = prova({ negato: true })
    await a.rejects(p.salvaPrivate(p.client, contesto, [png]))
    await a.rejects(p.eliminaPrivata(p.client, foto))
    await a.rejects(p.leggiPrivata(p.client, foto, AbortSignal.abort()), { name: 'AbortError' })
    a.deepEqual(p.azioni, [])
    for (const scambio of [1, 2]) {
      const q = prova({ scambio })
      await a.rejects(q.leggiPrivata(q.client, foto, signal, true))
      a.equal(q.azioni.length, scambio === 1 ? 0 : 1)
    }
    const cambiata = prova({ scambio: 1 })
    await a.rejects(cambiata.salvaPrivate(cambiata.client, contesto, [png]))
    a.deepEqual(cambiata.azioni, [])
  })
  test('Interruzione del batch o rifiuto esplicito, rimuove solo le miniature riuscite', async () => {
    for (const conf of [{ interruzione: 2 }, { status: 403 }]) {
      const p = prova(conf)
      await a.rejects(p.salvaPrivate(p.client, contesto, [png, png]))
      a.equal(p.copie.size, 2)
      a.equal(p.file.length, conf.interruzione ? 1 : 2)
      a.equal(p.azioni.includes('inserisci'), conf.status === 403)
      a.deepEqual(p.azioni.at(-1), ['rimuovi', ...p.file])
    }
  })
  test('Esito incerto della registrazione, conserva le immagini per la verifica', async () => {
    for (const conf of [{ rete: true }, { status: 0 }, { status: 408 }, { status: 503 }]) {
      const p = prova(conf)
      await a.rejects(p.salvaPrivate(p.client, contesto, [png]), /verific/i)
      a.deepEqual(p.azioni, ['copia', 'mini', 'inserisci'])
      a.equal(p.copie.size, 1)
    }
  })
  test('Rimuove soltanto la miniatura dopo lo scollegamento confermato della riga esatta', async () => {
    for (const conf of [{}, { negatoDb: true }, { residuo: true }]) {
      const p = prova(conf), op = p.eliminaPrivata(p.client, foto)
      if (conf.negatoDb || conf.residuo) await a.rejects(op)
      else await op
      a.deepEqual(p.filtri, { id: foto.id, file_url: null, thumbnail_url: uri, allegato_v1_id: null })
      a.deepEqual(p.azioni, conf.negatoDb ? ['scollega'] : ['scollega', ['rimuovi', mini]])
    }
  })
})()
