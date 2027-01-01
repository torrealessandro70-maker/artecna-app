/* eslint-disable @typescript-eslint/no-require-imports -- Banco di prova locale CommonJS, senza collegamenti alla produzione. */
const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { runInNewContext } = require('node:vm')
const ts = require('typescript')
const { PGlite } = require('@electric-sql/pglite')

const sorgente = file => readFileSync(join(__dirname, file), 'utf8')
const js = ts.transpileModule(sorgente('catalogo.ts'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText

test('la versione SQL segue le scritture e le policy RLS, accesso anonimo escluso', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  const id = 'eeeeeeee-1234-4321-8899-aaaaaaaaaaaa'
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select '${id}'::uuid $$;
    grant usage on schema auth to authenticated;
    create table public.prezzi_lavorazioni(id uuid primary key default gen_random_uuid(), autore uuid, prezzo numeric);
    insert into public.prezzi_lavorazioni(autore,prezzo) values(auth.uid(),50),(gen_random_uuid(),35);
    alter table public.prezzi_lavorazioni enable row level security;
    grant select on public.prezzi_lavorazioni to authenticated;
    create policy lettura on public.prezzi_lavorazioni for select to authenticated using (autore = auth.uid());
  `)
  await db.exec(sorgente('../../../supabase/traffico/prezzi.sql'))
  const versione = async () => (await db.query('select public.versione_prezzi_artecna() as v')).rows[0].v
  await db.exec('set role anon')
  await assert.rejects(versione, { code: '42501' })
  await db.exec('set role authenticated')
  const prima = await versione()
  assert.equal(prima.utente, id)
  assert.equal(prima.totale, 1)
  assert.match(prima.versione, /^[a-f0-9]{32}$/)
  await db.exec('reset role; update public.prezzi_lavorazioni set prezzo = 101 where autore <> auth.uid(); set role authenticated')
  assert.deepEqual(await versione(), prima)
  await db.exec('reset role; update public.prezzi_lavorazioni set prezzo = 99 where autore = auth.uid(); set role authenticated')
  assert.notEqual((await versione()).versione, prima.versione)
  await db.exec('reset role; delete from public.prezzi_lavorazioni where autore = auth.uid(); set role authenticated')
  assert.equal((await versione()).totale, 0)
})

function dispositivo(archivio = new Map()) {
  const api = {}
  const indexedDB = archivio && {
    open() {
      const richiesta = { result: {
        transaction() {
          const tx = { objectStore() { return {
            get(key) { return { result: structuredClone(archivio.get(key)) } },
            put(value, key) { archivio.set(key, structuredClone(value)) },
            delete(key) { archivio.delete(key) },
          } } }
          queueMicrotask(() => tx.oncomplete())
          return tx
        },
        close() {},
      } }
      queueMicrotask(() => richiesta.onsuccess())
      return richiesta
    },
  }
  runInNewContext(js, { exports: api, indexedDB, process: { env: {} } })
  return api
}

function server(totale = 5) {
  const db = {
    utente: 'alice', versione: 'a', pagine: [], verifiche: 0,
    righe: Array.from({ length: totale }, (_, i) => ({
      id: String(i), codice: 'SIC24_' + String(i).padStart(6, '0'),
      descrizione: String(totale - i).padStart(6, '0'), prezzo_unitario: 100,
      fonte: 'Regione Sicilia', tipo_prezzo: 'regional_price_list', versione: 'SIC24',
    })),
    auth: { getSession: async () => ({ data: { session: { user: { id: db.utente } } } }) },
    rpc: async nome => {
      assert.equal(nome, 'versione_prezzi_artecna')
      db.verifiche++
      return { data: { utente: db.utente, totale: db.righe.length, versione: db.versione.repeat(32) } }
    },
    from: tabella => ({
      select(colonne) {
        assert.equal(tabella, 'prezzi_lavorazioni')
        assert.notEqual(colonne, '*')
        const ordine = []
        return {
          order(campo) { ordine.push(campo); return this },
          async range(da, a) {
            assert.equal(ordine[1], 'id')
            db.pagine.push(colonne)
            const righe = ordine[0] === 'codice' ? db.righe : db.righe.slice().reverse()
            const data = righe.slice(da, a + 1).map(r => colonne === 'id' ? { id: r.id } : { ...r })
            await db.duranteLettura?.(data)
            return { data, count: righe.length }
          },
        }
      },
    }),
  }
  return db
}

test('la home non avvia il catalogo o lo storico utilizzo AI, preventivi e listino usano la cache', () => {
  const pagina = sorgente('../../page.tsx')
  assert.doesNotMatch(pagina, /caricaPrezziarioSicilia|caricaUtilizzoAi|\.from\('utilizzo_ai'\)/)
  assert.equal(pagina.match(/await leggiCatalogo\(supabase, 'descrizione', utente.id\)/g)?.length, 2)
  assert.match(pagina, /onSaved=\{async \(\) => \{\s+await invalidaCatalogo\(supabase, utente.id\)\s+setVersioneCatalogo\(/)
  assert.match(pagina, /versioneCatalogo=\{versioneCatalogo\}/)
  const registro = sorgente('../../components/RegistroPanel.tsx')
  assert.match(registro, /versione=\{p.versioneCatalogo\}/)
  assert.match(registro, /\[tentativo, versione\]/)
  assert.match(registro, /disabled=\{inAttesa \|\| p.preventivoOccupato \|\| bloccato\}/)
  for (const nome of ['RegistroPanel', 'PreventivoManualePanel', 'VariantePreventivoIntegrativoPanel', 'PrezzarioSic24Panel']) {
    assert.match(sorgente('../../components/' + nome + '.tsx'), /leggi(Catalogo|Regionale)\(/)
  }
})

test('12.768 voci, doppia richiesta concorrente, riapertura app e ordine alternativo', async () => {
  const archivio = new Map()
  const db = server(12768)
  const app = dispositivo(archivio)
  const [a, b] = await Promise.all([app.leggiCatalogo(db, 'codice'), app.leggiCatalogo(db, 'codice')])
  assert.equal(a.length, 12768)
  assert.equal(a, b)
  assert.equal(db.pagine.length, 13)
  assert.equal(db.verifiche, 2)
  const riaperta = dispositivo(archivio)
  assert.equal((await riaperta.leggiCatalogo(db, 'codice'))[0].id, '0')
  assert.equal(db.verifiche, 3)
  assert.equal(db.pagine.length, 13)
  const ordinati = await riaperta.leggiCatalogo(db, 'descrizione')
  assert.equal(ordinati[0].id, '12767')
  assert.equal(ordinati[0].prezzo_unitario, 100)
  assert.deepEqual(db.pagine.slice(13), Array(13).fill('id'))
  await dispositivo(archivio).leggiCatalogo(db, 'descrizione')
  assert.equal(db.pagine.length, 26)
})

test('Quaderno 3D · le ricerche SIC24 riusano il prezzario verificato del solo utente corrente', async () => {
  const app = dispositivo()
  const db = server(1001)
  db.auth.getUser = async () => ({ data: { user: { id: db.utente } } })
  Object.assign(db.righe[0], { descrizione: 'Pittura pareti', unita_misura: 'm²' })
  const ponte = {}
  const codice = ts.transpileModule(sorgente('../../components/quaderno/collegamento3d.ts'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText
  runInNewContext(codice, {
    exports: ponte,
    require: nome => nome === '../../engines/price-resolution/catalogo' ? app : {},
  })
  const cerca = (utente, testo = 'pittura') => ponte.eseguiRichiesta(
    { utente, db }, { azione: 'prezzi', fonte: 'SIC24', testo }, () => true,
  )

  const prima = await cerca('alice', 'PARETI pitt')
  assert.deepEqual(Array.from(prima, voce => ({ ...voce })), [{
    codice: 'SIC24_000000', descrizione: 'Pittura pareti', unita_misura: 'm²', prezzo_unitario: 100,
  }])
  assert.equal(db.pagine.length, 2)
  assert.equal((await cerca('alice', 'SIC24_001000'))[0].codice, 'SIC24_001000')
  assert.equal(db.verifiche, 3)
  assert.equal(db.pagine.length, 2)

  db.utente = 'bob'
  db.righe[0].prezzo_unitario = 79
  await assert.rejects(cerca('alice'), /Riapri/)
  assert.equal(db.verifiche, 3)
  assert.equal((await cerca('bob'))[0].prezzo_unitario, 79)
  assert.equal(db.pagine.length, 4)

  // La sessione locale è ancora disponibile, ma il server non conferma l'utente.
  db.auth.getUser = async () => ({ data: { user: null }, error: Error('rete') })
  await assert.rejects(cerca('bob'), /Riapri/)
  assert.equal(db.verifiche, 5)
  assert.equal(db.pagine.length, 4)

  // L'account cambia dopo getUser. Non consegnare al vecchio editor le voci del nuovo.
  db.auth.getUser = async () => {
    db.utente = 'alice'
    return { data: { user: { id: 'bob' } } }
  }
  await assert.rejects(cerca('bob'), /Riapri/)
  assert.equal(db.pagine.length, 4)
})

test('modifiche, invalidazione dopo salvataggio, isolamento tra utenti e filtri SIC24', async () => {
  const app = dispositivo()
  const db = server()
  db.righe[1].codice = 'SIC241'
  db.righe[2].tipo_prezzo = 'altro'
  db.righe[3].fonte = 'ARTECNA'
  db.righe[4].versione = 'SIC25'
  assert.deepEqual(Array.from(await app.leggiRegionale(db), r => r.id), ['0'])
  db.versione = 'b'
  db.righe[0].prezzo_unitario = 79
  assert.equal((await app.leggiRegionale(db))[0].prezzo_unitario, 79)
  await app.invalidaCatalogo(db, 'alice')
  await app.leggiRegionale(db)
  db.utente = 'bob'
  await assert.rejects(app.leggiCatalogo(db, 'codice', 'alice'))
  await app.leggiRegionale(db)
  db.utente = 'alice'
  await app.leggiRegionale(db)
  assert.equal(db.pagine.length, 4)
})

test('senza versione RPC o IndexedDB, si legge il dato dal server', async () => {
  const app = dispositivo()
  const db = server()
  await app.leggiRegionale(db)
  db.righe[0].prezzo_unitario = 81
  db.rpc = async () => ({ error: { code: 'PGRST202' } })
  assert.equal((await app.leggiRegionale(db))[0].prezzo_unitario, 81)
  db.rpc = async () => { throw Error('rete') }
  await app.leggiRegionale(db)
  assert.equal(db.pagine.length, 3)
  const senzaArchivio = dispositivo(null)
  const altro = server()
  await senzaArchivio.leggiRegionale(altro)
  await senzaArchivio.leggiRegionale(altro)
  assert.equal(altro.pagine.length, 2)
})

test('nessuna copia se cambiano sessione o versione, ci sono doppioni o mancano pagine', async () => {
  for (const guasto of ['utente', 'versione', 'duplicati', 'troncato']) {
    const db = server()
    const archivio = new Map()
    const app = dispositivo(archivio)
    db.duranteLettura = righe => {
      if (guasto === 'utente') db.utente = 'bob'
      if (guasto === 'versione') db.versione = 'b'
      if (guasto === 'duplicati') righe[1].id = righe[0].id
      if (guasto === 'troncato') righe.length = 0
    }
    await assert.rejects(app.leggiRegionale(db), /cambiato/)
    assert.equal(archivio.size, 0)
    db.duranteLettura = undefined
    assert.equal((await app.leggiRegionale(db)).length, 5)
  }
})

test('un salvataggio durante uno scaricamento condiviso invalida tutti i lettori', async () => {
  const app = dispositivo()
  const db = server()
  db.duranteLettura = () => app.invalidaCatalogo(db, db.utente)
  const esiti = await Promise.allSettled([app.leggiRegionale(db), app.leggiRegionale(db)])
  assert.deepEqual(esiti.map(e => e.status), ['rejected', 'rejected'])
  assert.equal(db.pagine.length, 1)
})

test('la Home affiancata riceve una sola notifica per scrittura del registro fornitori e nessuna all’avvio', async () => {
  const pagina = sorgente('../../page.tsx')
  const funzione = pagina.slice(pagina.indexOf('const richiediStoricoFatture ='), pagina.indexOf('const caricaFattureEmesse ='))
  const eventi = []
  const contesto = {
    Event, EVENTO_FATTURE_AGGIORNATE: 'fatture-aggiornate',
    window: { dispatchEvent: evento => eventi.push(evento.type) },
    aggiornaRegistroFornitori: async () => true,
    storicoConsultato: { current: { materiali: false, attrezzature: false } },
    caricaRigheMaterialiFatture: async () => letture.push('materiali'),
    caricaRigheAttrezzatureFatture: async () => letture.push('attrezzature'),
  }
  const letture = []
  const { caricaFattureFornitori: carica, richiediStoricoFatture: apri } = runInNewContext(ts.transpileModule(funzione + '\n;({caricaFattureFornitori, richiediStoricoFatture})', {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText, contesto)
  await carica('avvio')
  assert.deepEqual(eventi, [])
  await carica()
  assert.deepEqual(eventi, ['fatture-aggiornate'])
  await apri('rapportini')
  assert.deepEqual(letture, [])
  await apri('materiali')
  await carica('classificazione')
  assert.deepEqual(letture, ['materiali', 'materiali'])
  await apri('attrezzature')
  await carica()
  assert.deepEqual(letture.slice(2), ['attrezzature', 'materiali', 'attrezzature'])
})
