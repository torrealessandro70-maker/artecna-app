// node --test supabase/validators/revisione-bozza/revisione-bozza.test.mjs
// PostgreSQL in memoria, solo schema e dati sintetici. Nessuna connessione esterna.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'

const schema = new URL('../cantiere-prerequisiti/baseline.sql', import.meta.url)
const revisione = new URL('../../migrations/20261225_revisione_bozza.sql', import.meta.url)

async function una(conn, sql, args = []) {
  const { rows } = await conn.query(sql, args)
  assert.equal(rows.length, 1)
  return rows[0]
}

// L'identità simulata dura una sola transazione. Tutte le RPC sono chiamate da authenticated.
async function come(db, utente, sql, args) {
  return db.transaction(async tx => {
    await tx.exec('set local role authenticated')
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [utente])
    return una(tx, sql, args)
  })
}

async function prepara(db, conRiferimento = false) {
  const titolare = randomUUID(), altro = randomUUID(), cantiere = randomUUID()
  const contratto = randomUUID(), documento = randomUUID()
  await db.query('insert into auth.users(id) values ($1), ($2)', [titolare, altro])
  await db.query("insert into public.utenti_impresa(user_id,ruolo) values ($1,'titolare')", [titolare])
  await db.query("insert into public.cantieri(id,nome,preventivo) values ($1,'Laboratorio',1000)", [cantiere])
  await db.query("insert into public.utenti_cantiere(cantiere_id,user_id,ruolo) values ($1,$2,'owner')", [cantiere,titolare])
  await db.query(`insert into public.preventivi_cantiere(id,cantiere_id,cantiere,natura,approvato,importo_totale,stato_preventivo)
    values ($1,$2,'Laboratorio','contrattuale',true,1000,'approvato')`, [contratto,cantiere])
  await db.query(`insert into public.preventivo_lavorazioni(cantiere_id,cantiere,preventivo_id,descrizione,unita_misura,quantita,prezzo_unitario,importo_previsto)
    values ($1,'Laboratorio',$2,'Sottofondo','m²',50,20,1000)`, [cantiere,contratto])
  await db.query('update public.cantieri set preventivo_contrattuale_id=$1 where id=$2', [contratto,cantiere])
  const rpc = (sql, args) => come(db, titolare, sql, args)
  const { id } = await rpc("select id from public.crea_bozza_variante($1,'Opere extra','Finiture')", [cantiere])
  const { ctx } = await rpc("select public.leggi_contesto_preventivo_integrativo($1) ctx", [id])
  assert.equal(ctx.contratto.id, contratto)
  assert.equal(ctx.contratto.voci.length, 1)
  const voci = ['Fondo', 'Pittura', 'Verniciatura'].map((descrizione, i) => ({
    descrizione, unita_misura: 'm²', quantita: i+1, prezzo_unitario: 10,
    origine_documento: 'manuale', operazione: 'nuova', riferimento_preventivo_lavorazione_id: null,
    revisione_confermata: true, da_verificare: false, note: '', fonte_prezzo: 'Prezzo manuale',
  }))
  if (conRiferimento) Object.assign(voci[1], {
    operazione: 'aumento', descrizione: 'Sottofondo',
    riferimento_preventivo_lavorazione_id: ctx.contratto.voci[0].id,
    quantita: 1, prezzo_unitario: 20,
  })
  const meta = { cliente: 'Cliente di prova', titolo: 'Preventivo extra', data: '2026-01-21' }
  const { esito } = await rpc(`select public.salva_preventivo_integrativo_manuale(
    $1,$2,$3,'Finiture',$4::jsonb,$5::jsonb) esito`,
    [id,documento,ctx.firma,JSON.stringify(voci),JSON.stringify(meta)])
  assert.equal(esito.preventivo_id, documento)
  assert.equal(esito.variante_id, id)
  assert.equal(Number(esito.delta_totale), 60)
  return { id, titolare, altro, contratto, documento, cantiere, meta, rpc }
}

async function leggi(db, id) {
  const variante = await una(db, 'select * from public.varianti_cantiere where id = $1', [id])
  const { rows } = await db.query(
    'select *, id::text as chiave from public.variante_lavorazioni where variante_id=$1 order by numero_riga', [id])
  const documenti = await db.query('select * from public.preventivi_cantiere where variante_id=$1', [id])
  assert.ok(documenti.rows.length <= 1, 'Un solo documento integrativo per variante')
  const documento = documenti.rows[0]
  const righe = rows.map(r => ({
    id: r.chiave, descrizione: r.descrizione, unita_misura: r.unita_misura,
    quantita_delta: r.quantita_delta, prezzo_unitario: r.prezzo_unitario,
  }))
  return { variante, documento, rows, righe }
}

async function modifica(db, variante, precedenti, righe, utente = variante.titolare, documento) {
  const args = [variante.id, JSON.stringify(precedenti), JSON.stringify(righe)]
  if (documento !== undefined) args.push(documento === null ? null : JSON.stringify(documento))
  const { risposta } = await come(db, utente, documento === undefined
    ? 'select public.revisiona_bozza_variante($1,$2::jsonb,$3::jsonb) risposta'
    : 'select public.revisiona_bozza_variante($1,$2::jsonb,$3::jsonb,$4::jsonb) risposta', args)
  return risposta
}

async function rifiuta(db, variante, precedenti, righe, code, utente, documento) {
  const prima = await leggi(db, variante.id)
  await assert.rejects(modifica(db, variante, precedenti, righe, utente, documento), { code })
  assert.deepEqual(await leggi(db, variante.id), prima, 'Rifiuto senza scritture parziali')
}

async function verifica(db, caso, precedenti, proposte, importi) {
  const prima = await leggi(db, caso.id)
  const esito = await modifica(db, caso, precedenti, proposte)
  const { variante, documento, rows, righe } = await leggi(db, caso.id)
  // Verifica anche la lettura delle lavorazioni usata dall'app dopo il salvataggio.
  const { elenco } = await caso.rpc(`select jsonb_agg(l.id::text order by l.numero_riga) elenco
    from public.leggi_lavorazioni_variante($1) l`, [caso.id])
  assert.deepEqual(elenco, righe.map(r => r.id))
  const totale = importi.reduce((a,b) => a+b, 0) / 100
  assert.equal(esito.variante_id, caso.id)
  assert.equal(esito.preventivo_id, caso.documento)
  assert.equal(Number(esito.totale), totale)
  assert.equal(esito.numero_righe, proposte.length)
  assert.equal(variante.stato, 'bozza')
  assert.deepEqual(variante, prima.variante, 'Nessun cambio alla testata')
  assert.equal(variante.importo_delta_approvato, null)
  assert.equal(variante.numero, null)
  assert.equal(documento.id, caso.documento)
  assert.equal(documento.preventivo_contrattuale_id, caso.contratto)
  assert.equal(documento.cantiere_id, caso.cantiere)
  assert.equal(documento.approvato, false)
  assert.equal(documento.origine_ai, false)
  assert.equal(documento.natura, 'integrativo')
  assert.equal(documento.stato_preventivo, 'integrativo_confermato')
  assert.equal(documento.cliente_ai, caso.meta.cliente)
  assert.equal(documento.nome_file, caso.meta.titolo)
  assert.deepEqual(documento.provenienza_generazione.metadati_manuali, caso.meta)
  assert.equal(documento.provenienza_generazione.origine, 'manuale')
  assert.deepEqual(documento.provenienza_generazione.lavorazioni_variante_id, righe.map(r => r.id))
  assert.equal(Number(documento.importo_totale), totale)
  assert.equal(documento.json_voci_ai.length, proposte.length)
  const versione = prima.documento.json_voci_ai[0].revisione_artecna ?? 0
  assert.equal(documento.json_voci_ai[0].revisione_artecna, versione+1)
  assert.ok(documento.json_voci_ai.slice(1).every(row => !('revisione_artecna' in row)))
  assert.equal(righe.length, proposte.length)
  for (const [i, attesa] of proposte.entries()) {
    const r = rows[i], voce = documento.json_voci_ai[i]
    if (attesa.id !== null) assert.equal(r.chiave, attesa.id)
    else assert.ok(!precedenti.some(p => p.id === r.chiave))
    assert.equal(r.numero_riga, i+1)
    assert.equal(Number(r.delta_contratto), importi[i]/100)
    for (const x of [r,voce]) {
      assert.equal(x.operazione, 'nuova')
      assert.equal(x.descrizione, attesa.descrizione)
      assert.equal(x.unita_misura, attesa.unita_misura)
      assert.equal(Number(x.prezzo_unitario), Number(attesa.prezzo_unitario))
    }
    assert.equal(Number(r.quantita_delta), Number(attesa.quantita_delta))
    assert.equal(voce.quantita, Number(attesa.quantita_delta))
    assert.equal(voce.prezzo_unitario, Number(attesa.prezzo_unitario))
    assert.equal(voce.origine_documento, 'manuale')
    assert.equal(voce.riferimento_preventivo_lavorazione_id, null)
    assert.equal(r.riferimento_preventivo_lavorazione_id, null)
    assert.equal(r.riferimento_variante_lavorazione_id, null)
  }
  return righe
}

test('Revisione variante in bozza su PostgreSQL in memoria', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec(await readFile(schema,'utf8'))
  // Il primo documento è precedente alla migrazione, il secondo è successivo.
  const caso = await prepara(db)
  const iniziale = await leggi(db, caso.id)
  const base = await una(db, 'select * from public.preventivi_cantiere where id=$1', [caso.contratto])
  await db.exec('set check_function_bodies=on')
  const sql = await readFile(revisione,'utf8')
  await db.exec(sql)
  await t.test('Installazione ripetibile, senza riscrivere il documento o la variante', async () => {
    assert.deepEqual(await leggi(db, caso.id), iniziale)
    await db.exec(sql)
    assert.deepEqual(await leggi(db, caso.id), iniziale)
  })
  const altra = await prepara(db)
  const { righe: a } = await leggi(db, caso.id)
  const { righe: b } = await leggi(db, altra.id)
  const cambiaTesto = [{...a[0],descrizione:'Fondo isolante'}, ...a.slice(1)]

  await t.test('Solo il titolare del cantiere può scrivere', async () => {
    await rifiuta(db, caso, a, cambiaTesto, '42501', '')
    await rifiuta(db, caso, a, cambiaTesto, '42501', caso.altro)
    await rifiuta(db, caso, a, cambiaTesto, '42501', altra.titolare)
    const { anon, utente } = await una(db, `select
      has_function_privilege('anon','public.revisiona_bozza_variante(uuid,jsonb,jsonb,jsonb)','execute') anon,
      has_function_privilege('authenticated','public.revisiona_bozza_variante(uuid,jsonb,jsonb,jsonb)','execute') utente`)
    assert.equal(anon, false)
    assert.equal(utente, true)
  })

  await t.test('Rifiuto di importi e righe non validi senza modifiche alla bozza o al Registro', async () => {
    for (const errata of [
      {quantita_delta:'0'}, {prezzo_unitario:'0'}, {quantita_delta:'-1'}, {prezzo_unitario:'-2'},
      {quantita_delta:'NaN'}, {prezzo_unitario:'Infinity'}, {quantita_delta:'1.1234567'},
      {descrizione:'   '}, {unita_misura:''}, {id:a[0].id}, {id:b[0].id}, {operazione:'aumento'},
    ]) {
      await rifiuta(db, caso, a, [cambiaTesto[0], a[1], {...a[2],...errata}], '22023')
    }
    await rifiuta(db, caso, a, [], '22023')
  })

  await t.test('Testo a totale invariato, conflitto della seconda scheda e mancata sovrascrittura', async () => {
    const prima = await verifica(db, caso, a, cambiaTesto, [1000,2000,3000])
    const obsoleta = [a[0], {...a[1],prezzo_unitario:'12.5'}, a[2]]
    await rifiuta(db, caso, a, obsoleta, '40001')
    // Anche una differenza nella sola quantità invalida il confronto.
    await rifiuta(db, caso, [{...prima[0],quantita_delta:'2'}, ...prima.slice(1)], obsoleta, '40001')
    await rifiuta(db, caso, prima.slice(0,2), obsoleta, '40001')
  })

  await t.test('Quantità e prezzi aggiornati, centesimi arrotondati per riga prima della somma', async () => {
    const { righe } = await leggi(db, altra.id)
    const nuove = [
      {...righe[0], unita_misura:'m', quantita_delta:'1.005', prezzo_unitario:'1'},
      {...righe[1], quantita_delta:'0.5', prezzo_unitario:'2.01'},
      {...righe[2], quantita_delta:'1.25', prezzo_unitario:'10.5'},
    ]
    await verifica(db, altra, righe, nuove, [101,101,1313])
  })

  await t.test('Eliminazione centrale, rinumerazione, aggiunta e riallineamento del documento', async () => {
    const { righe } = await leggi(db, caso.id)
    const due = await verifica(db, caso, righe, [righe[0],righe[2]], [1000,3000])
    const extra = {id:null, descrizione:'Carteggiatura', unita_misura:'m²', quantita_delta:'3', prezzo_unitario:'1.50'}
    await verifica(db, caso, due, [...due, extra], [1000,3000,450])
    // Una richiesta ripetuta non deve duplicare la nuova lavorazione.
    await rifiuta(db, caso, due, [...due, extra], '40001')
  })

  await t.test('Riordino con ID stabili e righe Excel nella nuova sequenza', async () => {
    const { righe } = await leggi(db, caso.id)
    await verifica(db, caso, righe, [righe[2],righe[0],righe[1]], [450,1000,3000])
    await rifiuta(db, caso, righe, righe, '40001')
  })

  await t.test('Descrizione del Registro aggiornata con le righe. Concorrenza sulla sola descrizione e documento estraneo', async () => {
    const prova = await prepara(db)
    const {righe,documento} = await leggi(db,prova.id)
    const richiesta = {id:prova.documento,descrizione_precedente:documento.descrizione_ai,descrizione:'Finiture aggiornate'}
    await rifiuta(db,prova,righe,righe,'42501',prova.altro,richiesta)
    for (const errata of [{id:caso.documento},{id:null},{descrizione_precedente:'Altra versione'}]) {
      await rifiuta(db,prova,righe,righe,'40001',undefined,{...richiesta,...errata})
    }
    for (const errata of [{descrizione:''},{descrizione:'x'.repeat(100001)},{descrizione:null},{firma:[]},{id:undefined}]) {
      await rifiuta(db,prova,righe,righe,'22023',undefined,{...richiesta,...errata})
    }
    await modifica(db,prova,righe,righe,undefined,richiesta)
    assert.equal((await leggi(db,prova.id)).documento.descrizione_ai,richiesta.descrizione)
    await rifiuta(db,prova,righe,righe,'40001',undefined,richiesta)
    const proposte = [{...righe[0],quantita_delta:'2'},...righe.slice(1)]
    await modifica(db,prova,righe,proposte,undefined,null)
    const dopo = await leggi(db,prova.id)
    assert.equal(dopo.documento.descrizione_ai,richiesta.descrizione)
    assert.equal(Number(dopo.documento.importo_totale),70)
  })

  await t.test('Metadati della lavorazione rivista, aggiunta, intatta e riscritta senza ereditare note obsolete', async () => {
    const prova = await prepara(db)
    const {righe,documento} = await leggi(db,prova.id)
    const proposte = [
      {...righe[0], quantita_delta:'4', fonte_prezzo:'Listino ARTECNA', note:'Solo soffitto'},
      {...righe[1], fonte_prezzo:'Da ignorare', note:'Da ignorare'},
      {...righe[2],id:null, descrizione:'Smalto', fonte_prezzo:'Prezzo indicato nel Quaderno',note:'Infissi'},
    ]
    await rifiuta(db,prova,righe,[{...proposte[0],note:{}}],'22023')
    await rifiuta(db,prova,righe,[{...proposte[0],fonte_prezzo:[]}],'22023')
    await modifica(db,prova,righe,proposte)
    const dopo = await leggi(db,prova.id)
    assert.deepEqual(dopo.documento.json_voci_ai[1],documento.json_voci_ai[1])
    for(const i of [0,2]) {
      assert.equal(dopo.documento.json_voci_ai[i].fonte_prezzo,proposte[i].fonte_prezzo)
      assert.equal(dopo.documento.json_voci_ai[i].note,proposte[i].note)
      assert.equal(dopo.rows[i].note,proposte[i].note)
    }
    const quantita = [{...dopo.righe[0], quantita_delta:'8',note:''}, ...dopo.righe.slice(1)]
    await modifica(db,prova,dopo.righe,quantita)
    const stessa = await leggi(db,prova.id)
    assert.equal(stessa.rows[0].note,proposte[0].note)
    assert.equal(stessa.documento.json_voci_ai[0].note,proposte[0].note)
    const riviste = [{...stessa.righe[0],descrizione:'Rasatura pareti'},...stessa.righe.slice(1)]
    await modifica(db,prova,stessa.righe,riviste)
    const ultima = await leggi(db,prova.id)
    assert.equal(ultima.documento.json_voci_ai[0].note,'')
    assert.equal(ultima.rows[0].note,'')
    assert.equal(ultima.rows[2].note,'Infissi')
    assert.deepEqual(ultima.documento.json_voci_ai[2],dopo.documento.json_voci_ai[2])
  })

  await t.test('Documento generato in precedenza, revisione di una sola voce e diagnostica intatta sulle altre', async () => {
    const {id} = await caso.rpc("select id from public.crea_bozza_variante($1,'Pitture','Extra')",[caso.cantiere])
    const {ctx} = await caso.rpc('select public.leggi_contesto_preventivo_integrativo($1) ctx',[id])
    const documento = randomUUID()
    const originali = ['Pittura', 'Rasatura'].map(descrizione => ({
      descrizione, quantita:10, prezzo_unitario:8, unita_misura:'m²', operazione:'nuova',
      revisione_confermata:true, da_verificare:false, riferimento_preventivo_lavorazione_id:null,
      fonte_prezzo:'Listino ARTECNA', note:'Lavorazione precedente', priceResolution:{status:'resolved'}
    }))
    await caso.rpc('select public.salva_preventivo_integrativo_generato($1,$2,$3,$4,$5::jsonb)',
      [id,documento,ctx.firma,'Pitture iniziali',JSON.stringify(originali)])
    const {righe} = await leggi(db,id)
    const proposte = [{...righe[0],descrizione:'Lavabile',quantita_delta:'100.000103',
      prezzo_unitario:'113.592233',fonte_prezzo:'Prezzo indicato nella variante'},righe[1]]
    const esito = await modifica(db,{...caso,id},righe,proposte,undefined,
      {id:documento,descrizione_precedente:'Pitture iniziali',descrizione:'Finiture',firma:ctx.firma})
    assert.equal(Number(esito.totale),11439.23)
    const dopo = await leggi(db,id)
    assert.equal(dopo.documento.origine_ai,true)
    assert.equal(dopo.documento.descrizione_ai,'Finiture')
    assert.deepEqual(dopo.documento.json_voci_ai[1],originali[1])
    assert.equal(dopo.documento.json_voci_ai[0].note,'')
    assert.equal(dopo.documento.json_voci_ai[0].priceResolution,undefined)
    assert.equal(dopo.documento.json_voci_ai[0].fonte_prezzo,proposte[0].fonte_prezzo)
  })

  await t.test('La firma dei suggerimenti rifiuta un Quaderno cambiato, le modifiche manuali restano possibili', async () => {
    const prova = await prepara(db)
    const {righe,documento} = await leggi(db,prova.id)
    const q = await una(db, `insert into public.quaderno_progetti(user_id,titolo,testo)
      values ($1,'Finiture','Soffitto') returning id,updated_at::text as versione`,[prova.titolare])
    await prova.rpc("select public.modifica_fonte_memory_variante($1,$2,'collega',$3)",[prova.id,q.id,q.versione])
    const {ctx} = await prova.rpc('select public.leggi_contesto_preventivo_integrativo($1) ctx',[prova.id])
    const richiesta = {id:prova.documento,descrizione_precedente:documento.descrizione_ai,descrizione:'Nuova descrizione',firma:ctx.firma}
    await db.query("update public.quaderno_progetti set testo='Pareti e soffitto' where id=$1",[q.id])
    await rifiuta(db,prova,righe,righe,'40001',undefined,richiesta)
    const {attuale} = await prova.rpc('select public.leggi_contesto_preventivo_integrativo($1) attuale',[prova.id])
    assert.notEqual(ctx.firma,attuale.firma)
    await modifica(db,prova,righe,righe,undefined,{...richiesta,firma:attuale.firma})
    assert.equal((await leggi(db,prova.id)).documento.descrizione_ai,richiesta.descrizione)
    // Altro responsabile del cantiere, senza accesso al Quaderno personale del primo.
    await db.query("insert into public.utenti_cantiere(cantiere_id,user_id,ruolo) values ($1,$2,'owner')",[prova.cantiere,prova.altro])
    await rifiuta(db,prova,righe,righe,'42501',prova.altro,{...richiesta,descrizione_precedente:richiesta.descrizione,firma:attuale.firma})
    await modifica(db,prova,righe,[{...righe[0],quantita_delta:'3'},...righe.slice(1)],prova.altro,null)
    assert.equal(Number((await leggi(db,prova.id)).documento.importo_totale),80)
  })

  await t.test('Revisione di una variante senza documento, senza crearne uno implicito', async () => {
    const { id } = await caso.rpc("select id from public.crea_bozza_variante($1,'Opere isolate')", [caso.cantiere])
    await caso.rpc("select id from public.aggiungi_lavorazione_variante($1,'Parete','m²',3,4)", [id])
    const { righe } = await leggi(db, id)
    const senza = {id:null, descrizione_precedente:null, descrizione:''}
    await rifiuta(db, {...caso,id}, righe, righe,'40001',undefined,{...senza,id:caso.documento})
    const esito = await modifica(db, {...caso,id}, righe, [{...righe[0], prezzo_unitario:'4.75',note:'Parete interna'}],undefined,senza)
    const esitoDb = await leggi(db, id)
    assert.equal(esito.variante_id, id)
    assert.equal(esito.preventivo_id, null)
    assert.equal(esito.numero_righe, 1)
    assert.equal(Number(esito.totale), 14.25)
    assert.equal(esitoDb.documento, undefined)
    assert.equal(esitoDb.rows[0].note,'Parete interna')
    assert.equal(Number(esitoDb.rows[0].delta_contratto), 14.25)
    assert.equal(esitoDb.righe[0].id, righe[0].id)
    await modifica(db, {...caso,id}, esitoDb.righe, [{...esitoDb.righe[0], prezzo_unitario:'4.90'}])
    assert.equal((await leggi(db,id)).rows[0].note,'Parete interna')
  })

  await t.test('Riferimento al contratto protetto anche quando si tenta di rimuoverlo o modificare altre righe', async () => {
    const protetta = await prepara(db, true)
    const { rows, righe } = await leggi(db, protetta.id)
    assert.equal(rows[1].operazione, 'aumento')
    assert.ok(rows[1].riferimento_preventivo_lavorazione_id)
    await rifiuta(db, protetta, righe, [righe[0],righe[2]], '22023')
    await rifiuta(db, protetta, righe, [{...righe[0], descrizione:'Altro'}, ...righe.slice(1)], '22023')
  })

  await t.test('Proposta bloccata dalla RPC di revisione, contratto originario e SAL intatti', async () => {
    const proposta = await caso.rpc('select * from public.proponi_variante($1)', [caso.id])
    assert.equal(proposta.stato, 'proposta')
    const { righe } = await leggi(db, caso.id)
    await rifiuta(db, caso, righe, [{...righe[0], descrizione:'Modifica tardiva'}, ...righe.slice(1)], '22023')
    assert.deepEqual(await una(db, 'select * from public.preventivi_cantiere where id=$1', [caso.contratto]), base)
    assert.equal((await db.query('select 1 from public.sal_lavorazioni')).rows.length, 0)
  })
})
