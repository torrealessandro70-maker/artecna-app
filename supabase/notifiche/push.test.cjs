/* eslint-disable @typescript-eslint/no-require-imports -- node:test su PostgreSQL in memoria. */
// node --test supabase/notifiche/push.test.cjs
// Solo identità, cantieri e dispositivi sintetici. Nessun accesso alla rete.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createECDH, createHash, randomBytes, randomUUID } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { PGlite } = require('@electric-sql/pglite')
const { setTimeout: pausa } = require('node:timers/promises')

const ddl = readFileSync(join(__dirname, 'push.sql'), 'utf8')
const titolare = randomUUID(), collega = randomUUID(), cantiere = randomUUID(), altro = randomUUID()
const attivazione = 'Email verificata e dispositivo attivato · Apparecchio di prova'
function dispositivo(utente) {
  const endpoint = 'https://fcm.googleapis.com/fcm/send/' + randomUUID()
  const keys = { auth: randomBytes(16).toString('base64url'), p256dh: createECDH('prime256v1').generateKeys().toString('base64url') }
  return { utente, impronta: createHash('sha256').update(endpoint).digest('hex'), iscrizione: { endpoint, keys } }
}

// Le autorizzazioni al cantiere possono cambiare dopo l'iscrizione.
const schema = `
  create role anon;
  create role authenticated;
  create role service_role bypassrls;
  create schema auth;
  create table auth.users(id uuid primary key);
  insert into auth.users values ('${titolare}'), ('${collega}');
  create schema artecna_licenze;
  create table artecna_licenze.titolare(utente uuid primary key);
  insert into artecna_licenze.titolare values ('${titolare}');
  create table artecna_licenze.storico(licenza uuid default gen_random_uuid(), data timestamptz default clock_timestamp(), evento text);
  create schema artecna_notifiche;
  create table artecna_notifiche.preferenze_notifiche(user_id uuid primary key, generali boolean not null default true);
  create table avvisi(id uuid primary key default gen_random_uuid(), utente uuid, modulo text,
    record_id uuid default gen_random_uuid(), published_at timestamptz default clock_timestamp(),
    attiva boolean default true, read_at timestamptz, rinviato boolean default false);
  create function artecna_notifiche.visibili(p_user uuid)
    returns table(id uuid, modulo text, record_id uuid, published_at timestamptz, attiva bool, read_at timestamptz)
    language sql stable as $$
      select id, modulo, record_id, published_at, attiva, read_at from public.avvisi where utente=p_user
    $$;
  create function artecna_notifiche.rinvio_attivo(p_id uuid) returns boolean language sql stable as $$
    select rinviato from public.avvisi where id=p_id
  $$;
  create table public.foto_cantiere(id uuid primary key default gen_random_uuid(), created_at timestamptz default clock_timestamp(), cantiere_id uuid);
  create table public.rapportini(id uuid primary key default gen_random_uuid(), created_at timestamptz default clock_timestamp(),
    cantiere_id uuid, compilato_da_operaio_id uuid);
  create table public.utenti_cantiere(user_id uuid, cantiere_id uuid, ruolo text, abilitato bool default true);
  create schema artecna_guardie;
  create function artecna_guardie.utente_puo_modificare_cantiere(u uuid,c uuid) returns boolean language sql stable as $$
    select exists(select from public.utenti_cantiere where user_id=u and cantiere_id=c and ruolo='owner' and abilitato)
  $$;
  create function artecna_guardie.utente_puo_operare_impresa(u uuid) returns boolean language sql stable as $$
    select u='${titolare}'::uuid
  $$;
  alter default privileges grant all on tables to anon, authenticated, service_role;
  alter default privileges grant execute on functions to anon, authenticated, service_role;
`

test('Push · registro, visibilità e coda', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec(schema)
  await db.exec(ddl)
  const query = async (q, args) => (await db.query(q, args)).rows
  const chiama = async p => (await query('select public.artecna_push_v1($1::jsonb) as r', [JSON.stringify(p)]))[0].r
  async function rpc(p) {
    await db.exec('set role service_role')
    try { return await chiama(p) } finally { await db.exec('reset role') }
  }
  const azione = (d, nome, dati = {}) => rpc({ azione: nome, ...d, ...dati })
  const stato = d => azione(d, 'stato')
  const salva = (d, categorie) => azione(d, 'salva', { iscrizione: d.iscrizione, categorie })
  const segnale = async () => (await query('insert into artecna_push.segnali(id) values(gen_random_uuid()) returning id'))[0].id
  async function ritira(id) {
    const r = await rpc({ azione: 'ritira', id: id ?? await segnale() })
    assert.equal(r.ok, true)
    return r.invii
  }
  async function esito(invii, valore = 'ok') {
    const r = await rpc({ azione: 'esiti', esiti: invii.map(({ id }) => ({ id, esito: valore })) })
    assert.equal(r.ok, true)
  }
  // PGlite usa il clock JavaScript al millisecondo. Separiamo le operazioni
  // che rappresentano eventi avvenuti prima e dopo l'attivazione.
  const attiva = async () => { await pausa(5); return query('insert into artecna_licenze.storico(evento) values ($1)', [attivazione]) }
  const foto = async (id = cantiere) => { await pausa(5); return query('insert into public.foto_cantiere(cantiere_id) values ($1)', [id]) }
  const avviso = (utente, modulo) => query('insert into avvisi(utente,modulo) values ($1,$2)', [utente, modulo])

  await t.test('La RPC è riservata al server, le tabelle sono private anche con privilegi predefiniti permissivi', async () => {
    const d = dispositivo(titolare)
    for (const role of ['anon', 'authenticated', 'service_role']) {
      await db.exec('set role ' + role)
      try {
        if (role !== 'service_role') {
          await assert.rejects(chiama({ azione: 'stato', ...d }), { code: '42501' })
          await assert.rejects(chiama({ azione: 'ritira', id: randomUUID() }), { code: '42501' })
        }
        await assert.rejects(segnale(), { code: '42501' })
        assert.deepEqual(await query(`select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
          where n.nspname='artecna_push' and c.relkind='r' and (not c.relrowsecurity or
            has_table_privilege(current_user, c.oid, 'SELECT,INSERT,UPDATE,DELETE'))`), [])
      } finally { await db.exec('reset role') }
    }
  })

  // Ogni scenario crea una nuova iscrizione. Il tempo del server deve poter avanzare
  // tra la registrazione e l'evento, quindi niente transazione avvolgente con now() fisso.
  async function scenario(nome, verifica) {
    await t.test(nome, async () => {
      const tabelle = (await query(`select quote_ident(schemaname)||'.'||quote_ident(tablename) as nome
        from pg_tables where schemaname='artecna_push'`)).map(r => r.nome)
      await db.exec(`truncate ${tabelle.join(',')}, avvisi, foto_cantiere, rapportini, utenti_cantiere,
        artecna_notifiche.preferenze_notifiche, artecna_licenze.storico;
        insert into utenti_cantiere(user_id,cantiere_id,ruolo) values
          ('${titolare}','${cantiere}','owner'), ('${collega}','${altro}','owner');`)
      await verifica(dispositivo(titolare), dispositivo(collega))
    })
  }

  await scenario('Solo il titolare può scegliere le licenze. Un altro account non può leggere o cancellare l’iscrizione', async (pc, tel) => {
    assert.equal((await stato(pc)).titolare, true)
    assert.equal((await stato(tel)).titolare, false)
    assert.equal((await salva(tel, ['licenze'])).ok, false)
    assert.equal((await salva(pc, ['inesistente'])).ok, false)
    assert.equal((await salva(pc, ['licenze'])).attivo, true)
    const altroUtente = { ...pc, utente: collega }
    assert.ok(!(await stato(altroUtente)).attivo)
    await azione(altroUtente, 'disattiva')
    const r = await stato(pc)
    assert.equal(r.attivo, true)
    assert.deepEqual(r.categorie, ['licenze'])
    assert.ok(!JSON.stringify(r).includes(pc.iscrizione.endpoint))
  })

  await scenario('Non si spediscono attivazioni vecchie, rinnovi, foto di altri cantieri o rapportini interni', async (pc, tel) => {
    await attiva()
    await foto()
    await db.exec(`insert into public.rapportini(cantiere_id,compilato_da_operaio_id) values ('${cantiere}',gen_random_uuid())`)
    assert.equal((await salva(pc, ['licenze', 'foto', 'consegne'])).numero, 0)
    assert.equal((await salva(tel, ['foto', 'consegne'])).numero, 0)
    await db.exec(`insert into artecna_licenze.storico(evento) values ('Rinnovo');
      insert into public.rapportini(cantiere_id) values ('${cantiere}'), ('${altro}')`)
    assert.deepEqual(await ritira(), [])
    await foto()
    await attiva()
    await db.exec(`insert into public.rapportini(cantiere_id,compilato_da_operaio_id)
      values ('${cantiere}',gen_random_uuid()), ('${altro}',gen_random_uuid())`)
    assert.deepEqual((await stato(pc)).extra, { licenze: 1, foto: 1, consegne: 1 })
    assert.deepEqual((await stato(tel)).extra, { licenze: 0, foto: 0, consegne: 1 })
    const invii = await ritira()
    assert.equal(invii.length, 2)
    assert.equal(invii.find(i => i.iscrizione.endpoint === pc.iscrizione.endpoint).numero, 3)
    assert.equal(invii.find(i => i.iscrizione.endpoint === tel.iscrizione.endpoint).numero, 1)
    assert.ok(!JSON.stringify(invii).includes(attivazione))
    assert.ok(!JSON.stringify(invii).includes(cantiere))
    await esito(invii)
    assert.deepEqual(await ritira(), [])
  })

  await scenario('Le voci lette, rinviate, inattive o di un altro utente non generano avvisi', async (pc, tel) => {
    await salva(pc, ['agenda'])
    await salva(tel, ['scadenziario'])
    await db.exec(`insert into avvisi(utente,modulo,attiva,read_at,rinviato) values
      ('${titolare}','agenda',false,null,false),
      ('${titolare}','agenda',true,now(),false),
      ('${titolare}','agenda',true,null,true)`)
    await avviso(titolare, 'scadenziario')
    await avviso(collega, 'agenda')
    assert.deepEqual(await ritira(), [])
    await avviso(titolare, 'agenda')
    const [invio] = await ritira()
    assert.equal(invio.iscrizione.endpoint, pc.iscrizione.endpoint)
    assert.equal(invio.categoria, 'agenda')
    assert.equal(invio.numero, 1)
    await esito([invio])
    assert.deepEqual(await ritira(), [])
    await db.exec('update avvisi set read_at=now()')
    assert.equal((await stato(pc)).numero, 0)
    await avviso(collega, 'scadenziario')
    const altre = await ritira()
    assert.equal(altre.length, 1)
    assert.equal(altre[0].iscrizione.endpoint, tel.iscrizione.endpoint)
    assert.equal(altre[0].categoria, 'scadenziario')
  })

  await scenario('La conferma di lettura non cancella le foto ricevute nel frattempo né modifica i registri aziendali', async pc => {
    await salva(pc, ['foto'])
    await foto()
    const prima = await stato(pc)
    assert.equal(prima.numero, 1)
    await foto()
    assert.equal((await stato(pc)).numero, 2)
    assert.equal((await azione(pc, 'lette', { fino: prima.fino })).numero, 1)
    const dopo = await stato(pc)
    assert.equal((await azione(pc, 'lette', { fino: dopo.fino })).numero, 0)
    assert.deepEqual(await ritira(), [])
    assert.deepEqual(await query('select count(*)::int as n from foto_cantiere'), [{ n: 2 }])
  })

  await scenario('Un segnale viene consumato una volta sola. Il ritiro sospeso non duplica gli invii e gli esiti tardivi sono innocui', async pc => {
    await salva(pc, ['foto'])
    await foto()
    const id = await segnale()
    const lotto = await ritira(id)
    assert.equal(lotto.length, 1)
    assert.equal((await rpc({ azione: 'ritira', id })).ok, false)
    assert.equal((await rpc({ azione: 'ritira', id: randomUUID() })).ok, false)
    assert.deepEqual(await ritira(), [])
    await salva(pc, ['foto'])
    assert.deepEqual(await ritira(), [])
    await esito(lotto, 'riprova')
    const nuovo = await ritira()
    assert.equal(nuovo.length, 1)
    assert.notEqual(nuovo[0].id, lotto[0].id)
    await esito(lotto, 'scaduta')
    assert.equal((await stato(pc)).attivo, true)
    await esito(nuovo)
    assert.deepEqual(await ritira(), [])
    await foto()
    await esito(await ritira(), 'scaduta')
    assert.equal((await stato(pc)).attivo, false)
    assert.deepEqual(await ritira(), [])
  })

  await scenario('Preferenze del dispositivo, disattivazione e riattivazione senza recupero retroattivo', async pc => {
    const ipad = dispositivo(titolare)
    await salva(pc, ['foto'])
    await salva(ipad, ['licenze'])
    await attiva()
    await foto()
    const primo = await ritira()
    assert.equal(primo.length, 2)
    assert.equal(primo.find(i => i.iscrizione.endpoint === pc.iscrizione.endpoint).categoria, 'foto')
    assert.equal(primo.find(i => i.iscrizione.endpoint === ipad.iscrizione.endpoint).categoria, 'licenze')
    await esito(primo)
    assert.equal((await salva(pc, ['foto', 'licenze'])).numero, 1)
    assert.deepEqual(await ritira(), [])
    await azione(ipad, 'disattiva')
    assert.equal((await stato(ipad)).attivo, false)
    await attiva()
    const nuovi = await ritira()
    assert.equal(nuovi.length, 1)
    assert.equal(nuovi[0].iscrizione.endpoint, pc.iscrizione.endpoint)
    assert.equal(nuovi[0].numero, 2)
    await esito(nuovi)
    assert.equal((await salva(ipad, ['licenze'])).numero, 0)
    assert.deepEqual(await ritira(), [])
  })

  await scenario('Il ritiro ricontrolla i permessi del cantiere, il titolare e l’interruttore generale', async pc => {
    await salva(pc, ['foto', 'consegne', 'licenze'])
    await foto()
    await attiva()
    await db.exec(`insert into public.rapportini(cantiere_id,compilato_da_operaio_id) values ('${cantiere}',gen_random_uuid())`)
    assert.equal((await stato(pc)).numero, 3)
    await db.exec(`insert into artecna_notifiche.preferenze_notifiche values ('${titolare}',false)`)
    assert.deepEqual(await ritira(), [])
    await db.exec('delete from artecna_notifiche.preferenze_notifiche; update utenti_cantiere set abilitato=false')
    assert.equal((await stato(pc)).numero, 1)
    await db.exec('delete from artecna_licenze.titolare')
    try {
      assert.deepEqual(await ritira(), [])
      assert.equal((await stato(pc)).numero, 0)
    } finally { await query('insert into artecna_licenze.titolare values ($1)', [titolare]) }
  })

  await scenario('La prova richiede un’iscrizione valida e applica il limite di frequenza per account', async (pc, tel) => {
    const ipad = dispositivo(titolare)
    assert.equal((await azione(pc, 'prova')).ok, false)
    await salva(pc, ['foto'])
    await salva(ipad, ['foto'])
    await salva(tel, ['foto'])
    const falso = { ...pc, iscrizione: tel.iscrizione }
    assert.equal((await azione(falso, 'prova')).ok, false)
    assert.equal((await azione(pc, 'prova')).ok, true)
    assert.equal((await azione(ipad, 'prova')).errore, 'frequenza')
    assert.equal((await azione(tel, 'prova')).ok, true)
    assert.deepEqual(await ritira(), [])
    assert.equal((await stato(pc)).numero, 0)
  })

  await scenario('Un segnale scaduto è rifiutato e una consegna abbandonata può essere recuperata', async pc => {
    await salva(pc, ['foto'])
    await foto()
    const vecchio = await segnale()
    await db.exec("update artecna_push.segnali set creato=now()-interval '3 minutes'")
    assert.equal((await rpc({ azione: 'ritira', id: vecchio })).ok, false)
    const interrotto = await ritira()
    assert.equal(interrotto.length, 1)
    await db.exec("update artecna_push.dispositivi set tentativo=now()-interval '4 minutes'")
    const recuperato = await ritira()
    assert.equal(recuperato.length, 1)
    assert.notEqual(interrotto[0].id, recuperato[0].id)
    await esito(recuperato)
    await esito(interrotto, 'scaduta')
    assert.equal((await stato(pc)).attivo, true)
    assert.deepEqual(await ritira(), [])
  })

  await scenario('Chiavi distinte per modulo e record, data di attivazione rispettata per ogni categoria', async pc => {
    const id = randomUUID()
    await avviso(titolare, 'agenda')
    await pausa(5)
    await salva(pc, ['agenda'])
    await avviso(titolare, 'pagamenti_fornitori')
    await pausa(5)
    const categorie = ['agenda','pagamenti_fornitori','sopralluoghi','fatture_da_emettere','rapportini']
    assert.equal((await salva(pc, categorie)).numero, 0)
    assert.deepEqual(await ritira(), [])
    for (const modulo of [...categorie, 'agenda']) {
      await query('insert into avvisi(utente,modulo,record_id) values ($1,$2,$3)', [titolare, modulo, id])
    }
    const invii = await ritira()
    assert.equal(invii.length, 1)
    assert.equal(invii[0].numero, categorie.length)
    assert.equal(invii[0].categoria, 'riepilogo')
    await esito(invii)
    assert.deepEqual(await ritira(), [])
    await db.exec("update avvisi set read_at=now() where modulo='agenda'")
    assert.equal((await stato(pc)).numero, categorie.length - 1)
    assert.deepEqual(await ritira(), [])
  })

  await scenario('Il limite per account non impedisce un aggiornamento. I lotti raggiungono tutti i dispositivi', async (pc, tel) => {
    const schermi = Array.from({ length: 15 }, () => dispositivo(titolare))
    for (const d of schermi) assert.equal((await salva(d, ['foto'])).ok, true)
    assert.equal((await salva(pc, ['foto'])).errore, 'limite')
    assert.equal((await salva(schermi[0], ['foto'])).ok, true)
    assert.equal((await salva(tel, ['foto'])).ok, true)
    await foto()
    const primo = await ritira()
    assert.equal(primo.length, 10)
    await esito(primo)
    const secondo = await ritira()
    assert.equal(secondo.length, 5)
    assert.deepEqual(new Set([...primo, ...secondo].map(i => i.iscrizione.endpoint)),
      new Set(schermi.map(d => d.iscrizione.endpoint)))
    await esito(secondo)
    assert.deepEqual(await ritira(), [])
    await azione(schermi[0], 'disattiva')
    assert.equal((await salva(pc, ['foto'])).ok, true)
  })

  await scenario('Un secondo tentativo di installazione non sovrascrive i dispositivi registrati', async pc => {
    await salva(pc, ['agenda'])
    await assert.rejects(db.exec(ddl), { code: '42P06' })
    await db.exec('rollback')
    assert.equal((await stato(pc)).attivo, true)
  })

  await scenario('Pianificazione simulata tramite pg_net e pg_cron in memoria', async pc => {
    await db.exec(`create schema cron;
      create table cron.job(jobname text unique, schedule text, command text);
      create function cron.schedule(text,text,text) returns bigint language sql as $$
        insert into cron.job values ($1,$2,$3) returning 1::bigint
      $$;`)
    const file = readFileSync(join(__dirname, 'pianificazione.sql'), 'utf8')
    // L'estensione simulata scrive solo in memoria, non contatta il server.
    const mock = `create schema net;
      create table net.chiamate(id bigserial, url text, body jsonb, timeout_ms integer);
      create function net.http_post(url text, body jsonb, timeout_milliseconds integer)
        returns bigint language sql as $$
          insert into net.chiamate(url, body, timeout_ms) values ($1,$2,$3) returning id
        $$;`
    const installazione = file.replace('create extension pg_net with schema extensions;', () => mock)
    assert.notEqual(installazione, file)
    await db.exec(installazione)
    const jobs = await query('select * from cron.job')
    assert.deepEqual(jobs, [{ jobname: 'artecna-push', schedule:'*/5 * * * *', command:'select artecna_push.controlla();' }])
    const tick = () => query(jobs[0].command)
    await tick()
    assert.deepEqual(await query('select * from net.chiamate'), [])
    await query('select artecna_push.controlla(true)')
    const [prova] = await query('select * from net.chiamate')
    assert.equal(prova.url, 'https://artecna-app.vercel.app/api/notifiche')
    assert.deepEqual(prova.body, { azione: 'distribuisci', id: prova.body.id })
    assert.deepEqual(await ritira(prova.body.id), [])
    await salva(pc, ['foto'])
    await foto()
    await db.exec("insert into artecna_push.segnali(creato) values (now()-interval '10 minutes')")
    await tick()
    const [{ body }] = await query('select body from net.chiamate order by id desc limit 1')
    assert.notEqual(body.id, prova.body.id)
    assert.deepEqual(await query('select id from artecna_push.segnali'), [{ id: body.id }])
    assert.equal((await ritira(body.id)).length, 1)
    for (const role of ['anon', 'authenticated', 'service_role']) {
      await db.exec('set role ' + role)
      try {
        await assert.rejects(tick(), { code: '42501' })
        await assert.rejects(query('select * from net.chiamate'), { code: '42501' })
      } finally { await db.exec('reset role') }
    }
    await assert.rejects(db.exec(installazione), { code: 'P0001' })
    await db.exec('rollback')
    assert.deepEqual(await query('select * from cron.job'), jobs)
  })
})
