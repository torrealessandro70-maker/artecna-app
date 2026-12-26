/* eslint-disable @typescript-eslint/no-require-imports -- PostgreSQL locale in memoria, dati sintetici. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { PGlite } = require('@electric-sql/pglite')

const sorgente = file => readFileSync(resolve(__dirname, '../../../supabase', file), 'utf8')
const migrazione = sorgente('migrations/20261226_appunti_variante_bozza.sql')

test('Appunti della variante, PostgreSQL in memoria', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec(sorgente('validators/cantiere-prerequisiti/baseline.sql'))
  await db.exec(sorgente('migrations/20261225_revisione_bozza.sql'))
  const utente = randomUUID(), altro = randomUUID(), cantiere = randomUUID(), base = randomUUID()
  const documento = randomUUID()
  const prima = 'Rasatura 12 m²'
  const dopo = '  Rasatura 15 m²\nUmidità e tinteggiatura.  '
  await db.query('insert into auth.users(id) values ($1), ($2)', [utente, altro])
  await db.query("insert into public.utenti_impresa(user_id,ruolo) values ($1,'titolare')", [utente])
  await db.query("insert into public.cantieri(id,nome,preventivo) values ($1,'Prova',1000)", [cantiere])
  await db.query("insert into public.utenti_cantiere(cantiere_id,user_id,ruolo) values ($1,$2,'owner')", [cantiere,utente])
  await db.query(`insert into public.preventivi_cantiere(id,cantiere_id,cantiere,natura,approvato,importo_totale,stato_preventivo)
    values ($1,$2,'Prova','contrattuale',true,1000,'approvato')`, [base,cantiere])
  await db.query('update public.cantieri set preventivo_contrattuale_id=$1 where id=$2', [base,cantiere])
  const rpc = (sql, args, uid = utente) => db.transaction(async tx => {
    await tx.exec('set local role authenticated')
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [uid])
    return (await tx.query(sql, args)).rows[0].esito
  })
  const crea = nota => rpc("select id as esito from public.crea_bozza_variante($1,'Opere extra',$2)", [cantiere,nota])
  const id = await crea(prima)
  const contesto = () => rpc('select public.leggi_contesto_preventivo_integrativo($1) as esito', [id])
  const aggiorna = (vecchia, nuova, uid, variante = id) =>
    rpc('select public.modifica_appunti_variante_bozza($1,$2,$3) as esito', [variante, vecchia, nuova], uid)
  const snapshot = async () => (await db.query(`select
    (select to_jsonb(v) from public.varianti_cantiere v where id=$1) variante,
    (select jsonb_agg(r order by r.numero_riga) from public.variante_lavorazioni r where variante_id=$1) righe,
    (select jsonb_agg(p order by p.id) from public.preventivi_cantiere p where cantiere_id=$2) preventivi`,
  [id,cantiere])).rows[0]
  const voce = { descrizione: 'Rasatura', unita_misura: 'm²', quantita: 12, prezzo_unitario: 10,
    origine_documento: 'manuale', operazione: 'nuova', riferimento_preventivo_lavorazione_id: null,
    revisione_confermata: true, da_verificare: false, note: '', fonte_prezzo: 'Prezzo manuale' }
  const iniziale = await contesto()
  await rpc(`select public.salva_preventivo_integrativo_manuale($1,$2,$3,'Rasatura',$4::jsonb) as esito`,
    [id,documento,iniziale.firma,JSON.stringify([voce])])
  const salvato = await snapshot()
  assert.equal(salvato.preventivi.length, 2)
  assert.equal(salvato.righe.length, 1)
  await t.test('installazione ripetibile, senza riscritture né permessi di esecuzione pubblici', async () => {
    await db.exec(migrazione)
    await db.exec(migrazione)
    assert.deepEqual(await snapshot(), salvato)
    const acl = await db.query(`select has_function_privilege(r, 'public.modifica_appunti_variante_bozza(uuid,text,text)', 'execute') ok
      from unnest(array['anon','service_role','authenticated']) r`)
    assert.deepEqual(acl.rows.map(x => x.ok), [false,false,true])
  })
  await t.test('rifiuta identità estranee, valori vuoti e testo oltre il limite', async () => {
    for (const uid of [altro,'']) await assert.rejects(aggiorna(prima,dopo,uid), { code: '42501' })
    for (const nota of [null,'',' \t\r\n ','a'.repeat(100001)]) {
      await assert.rejects(aggiorna(prima,nota), { code: '22023' })
    }
    assert.deepEqual(await snapshot(), salvato)
  })
  await t.test('conserva spazi e a capo. Cambiano solo gli appunti e la firma delle fonti', async () => {
    const esito = { id, stato:'bozza', descrizione:dopo }
    assert.deepEqual(await aggiorna(prima,dopo), esito)
    assert.deepEqual(await aggiorna(dopo,dopo), esito)
    assert.deepEqual(await snapshot(), { ...salvato, variante: { ...salvato.variante, descrizione:dopo } })
    const ctx = await contesto()
    assert.equal(ctx.lettura.fonti.variante.descrizione,dopo)
    assert.notEqual(ctx.firma,iniziale.firma)
    assert.equal(ctx.documento_confermato,documento)
    assert.equal(ctx.lavorazioni_presenti,1)
  })
  await t.test('seconda scheda e vecchia proposta AI respinte anche se il totale non cambia', async () => {
    const attuale = await snapshot()
    for (const vecchia of [prima, dopo.trim(), null]) {
      await assert.rejects(aggiorna(vecchia,'Altro testo'), { code:'40001' })
    }
    const righe = JSON.stringify(attuale.righe)
    const richiesta = { id:documento, descrizione_precedente:'Rasatura', descrizione:'Testo AI', firma:iniziale.firma }
    await assert.rejects(rpc('select public.revisiona_bozza_variante($1,$2::jsonb,$2::jsonb,$3::jsonb) as esito',
      [id,righe,JSON.stringify(richiesta)]), { code:'40001' })
    assert.deepEqual(await snapshot(), attuale)
  })
  await t.test('accetta una bozza vuota e il testo di lunghezza massima', async () => {
    const vuota = await crea(null)
    const testo = 'x'.repeat(100000)
    assert.equal((await aggiorna(null,testo,utente,vuota)).descrizione, testo)
  })
  await t.test('le varianti proposte restano in sola lettura', async () => {
    await rpc('select public.proponi_variante($1) as esito', [id])
    const proposta = await snapshot()
    assert.equal(proposta.variante.stato, 'proposta')
    await assert.rejects(aggiorna(dopo,'Non consentito'), { code:'22023' })
    assert.deepEqual(await snapshot(), proposta)
  })
})
