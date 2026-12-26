// Prove interamente in memoria, incluse cartella di destinazione e registrazione.
;(async () => {
  const { test } = await import('node:test')
  const { default: a } = await import('node:assert/strict')
  const { readFile } = await import('node:fs/promises')
  const { default: ts } = await import('typescript')
  const { default: { archivioDiProva } } = await import('./galleria.fixture.cjs')
  const uid = crypto.randomUUID(), altro = crypto.randomUUID()
  const sito = { cantiere_id: crypto.randomUUID(), cantiere: 'Prova', categoria: 'prima', data_foto: '2026-12-26', nota: '' }
  const png = s => new Blob([Buffer.from(s, 'base64')], { type: 'image/png' })
  const prima = png('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWNgYPgPAAEDAQBdlO9aAAAAAElFTkSuQmCC')
  const seconda = png('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR00AAAAASUVORK5CYII=')
  const copia = new Blob([prima], { type: prima.type })

  async function compila(nome) {
    const codice = ts.transpileModule(await readFile(__dirname + '/' + nome + '.ts', 'utf8'),
      { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
    const factory = new Function('exports', 'require', 'navigator', codice)
    return (dipendenze = {}) => {
      const modulo = {}
      factory(modulo, id => dipendenze[id], { locks: { request: async (_, azione) => azione() } })
      return modulo
    }
  }
  const selezione = await compila('selezione')
  const disco = (await compila('copiaLocale'))()
  const improntaPrima = await disco.sha256(await prima.arrayBuffer())

  function prova(conf = {}) {
    const privato = archivioDiProva(uid, conf)
    const eventi = [], righe = [], gruppi = []
    let attuale = uid
    const client = {
      auth: {
        getUser: async () => ({ data: { user: { id: conf.scambio ? altro : uid } } }),
        getSession: async () => ({ data: { session: { user: { id: attuale } } } }),
      },
      storage: { from: () => ({
        upload: async () => ({ error: conf.erroreInvio }),
        remove: async paths => { eventi.push('pulizia'); return { data: paths } },
      }) },
      from: () => ({
        async insert(foto) {
          eventi.push('registrazione')
          if (conf.rete) throw Error('Rete interrotta')
          if (conf.rifiuto) return { error: true, status: 403 }
          if (conf.cambioDopo) attuale = altro
          righe.push(...foto)
          return { error: null, status: 201 }
        },
      }),
    }
    const { salvaFotoGalleria } = selezione({
      './privato': privato,
      './lettura': { leggiIndiceFoto: async () => [{}] },
      './copiaLocale': {
        ...disco,
        doppioniArchivio: async () => new Set(conf.giaSalvata ? [improntaPrima] : []),
      },
    })
    function registra(elenco) {
      eventi.push('ricevute')
      gruppi.push(elenco)
      if (conf.erroreCallback) throw Error('Ricevuta non gestita')
    }
    const salva = (foto, atteso = uid) => salvaFotoGalleria(client, sito, foto, sito.cantiere, undefined, registra, atteso)
    return { privato, righe, eventi, gruppi, salva }
  }

  test('Una sola consegna dopo la registrazione, con gli stessi blob e la radice della copia verificata', async () => {
    const p = prova()
    a.equal(await p.salva([prima, copia, seconda]), 2)
    a.deepEqual(p.eventi, ['registrazione', 'ricevute'])
    a.equal(p.gruppi[0].length, 2)
    const root = await disco.radiceArchivio(await p.privato.controllaDestinazione(uid), uid, false)
    for (const [i, ricevuta] of p.gruppi[0].entries()) {
      a.equal(ricevuta.id, p.righe[i].id)
      a.equal(ricevuta.utente, uid)
      a.equal(ricevuta.archivio, root)
      a.equal(ricevuta.blob, [prima, seconda][i])
      a.equal(ricevuta.blob, p.privato.copie.get(ricevuta.id).dato)
      a.ok(!('blob' in p.righe[i]) && !('archivio' in p.righe[i]))
    }
  })
  test('I doppioni in archivio non ricevono alcuna ricevuta, anche se il gruppo è misto', async () => {
    const p = prova({ giaSalvata: true })
    a.equal(await p.salva([prima, copia]), 0)
    a.deepEqual(p.eventi, [])
    a.equal(await p.salva([prima, seconda, copia]), 1)
    a.equal(p.gruppi[0].length, 1)
    a.equal(p.gruppi[0][0].blob, seconda)
  })
  test('Un cambio utente prima o durante il salvataggio impedisce la copia e la consegna', async () => {
    for (const scambio of [false, true]) {
      const p = prova({ scambio })
      await a.rejects(p.salva([prima], scambio ? uid : altro), /Accesso cambiato/)
      a.deepEqual(p.privato.azioni, [])
      a.deepEqual(p.eventi, [])
    }
  })
  test('Nessuna ricevuta dopo errore locale, di invio, di registrazione o di rete', async () => {
    for (const conf of [{ discoPieno: true }, { erroreInvio: true }, { rifiuto: true }, { rete: true }]) {
      const p = prova(conf)
      await a.rejects(p.salva([prima, seconda]))
      a.deepEqual(p.gruppi, [])
      a.equal(p.eventi.includes('pulizia'), !!conf.rifiuto)
    }
  })
  test('Una sessione cambiata dopo la registrazione blocca le ricevute e preserva le anteprime', async () => {
    const p = prova({ cambioDopo: true })
    await a.rejects(p.salva([prima]), /Foto salvate/)
    a.deepEqual(p.eventi, ['registrazione'])
    a.equal(p.righe.length, 1)
  })
  test('Un errore della callback non innesca la pulizia dopo la registrazione', async () => {
    const p = prova({ erroreCallback: true })
    await a.rejects(p.salva([prima]), /Ricevuta non gestita/)
    a.deepEqual(p.eventi, ['registrazione', 'ricevute'])
    a.equal(p.righe.length, 1)
  })
})()
