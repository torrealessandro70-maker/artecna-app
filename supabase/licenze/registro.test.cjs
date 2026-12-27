// node --test supabase/licenze/registro.test.cjs
// Solo PostgreSQL in memoria, con identità sintetiche e senza credenziali esterne.
const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { PGlite } = require('@electric-sql/pglite')

const ddl = readFileSync(join(__dirname, 'registro.sql'), 'utf8')
const titolare = '11111111-1111-4111-8111-111111111111'
const esterno = '22222222-2222-4222-8222-222222222222'
const codice = 'a'.repeat(64), nuovo = 'b'.repeat(64), altro = 'c'.repeat(64)
const pc = '0'.repeat(64), ipad = '1'.repeat(64), telefono = '2'.repeat(64)
const giorno = 86400000
const no = errore => ({ ok: false, errore })
const ok = { ok: true }

test('Registro licenze isolato', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  const query = async (q, args) => (await db.query(q, args)).rows
  const rpc = async p => (await query('select public.artecna_licenze_v1($1::jsonb) as esito', [JSON.stringify(p)]))[0].esito
  const admin = (azione, dati = {}) => rpc({ azione, utente: titolare, ...dati })
  const elenco = async () => (await admin('elenco')).licenze
  const leggi = async id => (await elenco()).find(l => l.id === id)
  const verifica = (hashDispositivo = pc) => rpc({ azione: 'verifica', hashDispositivo })
  const attiva = (hashDispositivo = pc, hashCodice = codice, nome = 'Dispositivo di prova') =>
    rpc({ azione: 'attiva', hashDispositivo, hashCodice, nome })
  const dati = { nome: 'Impresa test', limite: 2, giorni: 15, hashCodice: codice }
  const installazione = `
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${titolare}'), ('${esterno}');
    alter default privileges grant all on tables to anon,authenticated,service_role;
    alter default privileges grant execute on functions to anon,authenticated,service_role;
  `
  await db.exec(installazione)
  await db.exec(ddl)

  await t.test('Transazione unica, una seconda installazione si arresta senza sovrascrivere', async () => {
    await assert.rejects(db.exec(ddl), { code: '42P06' })
    await db.exec('rollback')
    const rls = await query("select relname from pg_class where relnamespace='artecna_licenze'::regnamespace and relrowsecurity order by 1")
    assert.deepEqual(rls.map(r => r.relname), ['dispositivi', 'licenze', 'titolare'])
  })

  await t.test('Nessuna concessione implicita ad anon o authenticated, neppure con UUID noto', async () => {
    for (const role of ['anon', 'authenticated']) {
      await db.exec('set role ' + role)
      await assert.rejects(admin('elenco'), { code: '42501' })
      await assert.rejects(db.exec('select * from artecna_licenze.licenze'), { code: '42501' })
      const privilegi = await query(`select
        has_schema_privilege(current_user, 'artecna_licenze', 'USAGE') as schema,
        has_function_privilege(current_user,'public.artecna_licenze_v1(jsonb)','EXECUTE') as funzione`)
      assert.deepEqual(privilegi, [{ schema: false, funzione: false }])
      await db.exec('reset role')
    }
    assert.deepEqual(await admin('elenco'), no('negato'))
  })

  await t.test('Titolare unico e preassegnato, impossibile autoassegnarsi il controllo', async () => {
    await db.exec('set role service_role')
    assert.deepEqual(await admin('titolare'), { ...ok, titolare: false })
    assert.deepEqual(await admin('crea', dati), no('negato'))
    await assert.rejects(db.exec(`insert into artecna_licenze.titolare values ('${titolare}')`), { code: '42501' })
    await db.exec('reset role')
    await assert.rejects(db.exec('insert into artecna_licenze.titolare values (gen_random_uuid())'), { code: '23503' })
    await db.exec(`insert into artecna_licenze.titolare values ('${titolare}')`)
    await assert.rejects(db.exec(`insert into artecna_licenze.titolare values ('${esterno}')`), { code: '23505' })
    await db.exec('set role service_role')
    assert.deepEqual(await admin('titolare'), { ...ok, titolare: true })
    assert.deepEqual(await admin('titolare', { utente: esterno }), { ...ok, titolare: false })
    assert.deepEqual(await admin('elenco'), { ...ok, licenze: [] })
    for (const azione of ['elenco', 'crea', 'statoLicenza', 'statoDispositivo', 'sostituisci', 'rinnova']) {
      for (const utente of [undefined, esterno]) assert.deepEqual(await rpc({ azione, utente, ...dati }), no('negato'))
    }
  })

  await t.test('Convalida dei parametri senza scritture parziali', async () => {
    for (const opzione of [
      { limite: 0 }, { limite: 21 }, { limite: '2' }, { giorni: 7 }, { giorni: null }, { giorni: '30' },
      { nome: '   ' }, { nome: 'x'.repeat(81) }, { nome: 3 }, { hashCodice: 'errato' }
    ]) assert.deepEqual(await admin('crea', { ...dati, ...opzione }), no('dati'))
    assert.deepEqual(await admin('rinnova', { id: esterno, giorni: 15 }), no('assente'))
    assert.deepEqual(await admin('statoLicenza', { id: esterno, attiva: 'false' }), no('dati'))
    assert.deepEqual(await attiva('hash non valido'), no('dati'))
    assert.deepEqual(await attiva(pc, codice, ''), no('dati'))
    assert.deepEqual(await verifica(), no('attivazione'))
    assert.deepEqual(await attiva(), no('codice'))
    assert.deepEqual(await elenco(), [])
  })

  const { id } = await admin('crea', dati)
  const licenza = await leggi(id)
  const valida = { ...ok, scadenza: licenza.scadenza }
  await t.test('Durata dal rilascio, attivazione idempotente e tetto inderogabile', async () => {
    assert.equal(Date.parse(licenza.scadenza) - Date.parse(licenza.creata), 15 * giorno)
    assert.deepEqual(licenza.dispositivi, [])
    assert.deepEqual(await attiva(), valida)
    assert.deepEqual(await attiva(ipad), valida)
    assert.deepEqual(await attiva(), valida)
    assert.deepEqual(await attiva(telefono), no('limite'))
    assert.deepEqual(await verifica(), valida)
    assert.deepEqual(await verifica(telefono), no('attivazione'))
    const elencoPrima = await leggi(id)
    assert.equal(elencoPrima.dispositivi.length, 2)
    assert.equal(JSON.stringify(elencoPrima).includes(codice), false)
    assert.equal(JSON.stringify(elencoPrima).includes(pc), false)
    assert.deepEqual(await verifica(), valida)
    assert.deepEqual(await leggi(id), elencoPrima)
    await query("update artecna_licenze.dispositivi set ultima=clock_timestamp()-interval '10 minutes' where impronta=$1", [pc])
    const ultimaPrima = (await leggi(id)).dispositivi[1].ultima
    assert.deepEqual(await verifica(), valida)
    assert.ok(Date.parse((await leggi(id)).dispositivi[0].ultima) > Date.parse(ultimaPrima))
  })

  await t.test('Revoca individuale e complessiva, ripristino e rotazione atomica', async () => {
    const dispositivo = (await query('select id from artecna_licenze.dispositivi where impronta=$1', [pc]))[0]
    const cambia = attiva => admin('statoDispositivo', { id: dispositivo.id, attiva })
    assert.deepEqual(await cambia(false), ok)
    assert.deepEqual(await verifica(), no('bloccata'))
    assert.deepEqual(await attiva(), no('bloccata'))
    assert.deepEqual(await attiva(telefono), no('limite'))
    assert.deepEqual(await verifica(ipad), valida)
    assert.deepEqual(await cambia(true), ok)
    assert.deepEqual(await verifica(), valida)
    assert.deepEqual(await admin('statoLicenza', { id, attiva: false }), ok)
    assert.deepEqual(await verifica(), no('bloccata'))
    assert.deepEqual(await verifica(ipad), no('bloccata'))
    assert.deepEqual(await attiva(telefono), no('bloccata'))
    assert.deepEqual(await admin('statoLicenza', { id, attiva: true }), ok)
    assert.deepEqual(await cambia(false), ok)
    assert.deepEqual(await admin('sostituisci', { id, hashCodice: nuovo }), ok)
    assert.deepEqual(await verifica(), no('attivazione'))
    assert.deepEqual(await verifica(ipad), valida)
    assert.deepEqual(await attiva(), no('codice'))
    assert.deepEqual(await attiva(telefono, nuovo), valida)
    assert.equal((await leggi(id)).dispositivi.length, 2)
  })

  await t.test('Rinnovo senza perdita dei giorni residui, scadenza controllata sul server', async () => {
    assert.deepEqual(await admin('rinnova', { id, giorni: 30 }), ok)
    assert.equal(Date.parse((await leggi(id)).scadenza) - Date.parse(licenza.scadenza), 30 * giorno)
    await query("update artecna_licenze.licenze set scadenza=clock_timestamp()-interval '1 day' where id=$1", [id])
    assert.equal((await leggi(id)).scaduta, true)
    assert.deepEqual(await verifica(ipad), no('scaduta'))
    assert.deepEqual(await attiva(pc, nuovo), no('scaduta'))
    const ora = Date.now()
    assert.deepEqual(await admin('rinnova', { id, giorni: 15 }), ok)
    const rinnovata = await verifica(ipad)
    assert.ok(Math.abs(Date.parse(rinnovata.scadenza) - ora - 15 * giorno) < 5000)
    assert.deepEqual(await admin('rinnova', { id, giorni: 0 }), ok)
    assert.deepEqual(await verifica(ipad), { ...ok, scadenza: null })
  })

  await t.test('Un solo codice corrente, nessun ritorno implicito a una vecchia licenza', async () => {
    const secondaria = await admin('crea', { ...dati, hashCodice: altro, giorni: 0, limite: 1 })
    assert.deepEqual(await attiva(ipad, altro), { ...ok, scadenza: null })
    assert.equal((await leggi(secondaria.id)).dispositivi[0].corrente,true)
    assert.equal((await leggi(id)).dispositivi.find(d=>!d.corrente).corrente,false)
    assert.deepEqual(await attiva(ipad, codice), no('codice'))
    assert.deepEqual(await admin('statoLicenza', { id: secondaria.id, attiva: false }), ok)
    assert.deepEqual(await verifica(ipad), no('bloccata'))
    const [d] = (await leggi(secondaria.id)).dispositivi
    assert.deepEqual(await admin('statoDispositivo', { id: d.id, attiva: false }), ok)
    assert.deepEqual(await admin('sostituisci', { id: secondaria.id, hashCodice: 'd'.repeat(64) }), ok)
    assert.deepEqual(await verifica(ipad), no('attivazione'))
    assert.deepEqual(await attiva(ipad, nuovo), { ...ok, scadenza: null })
    assert.deepEqual(await verifica(ipad), { ...ok, scadenza: null })
  })
})
