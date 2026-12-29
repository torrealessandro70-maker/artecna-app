/* eslint-disable @typescript-eslint/no-require-imports -- Test PostgreSQL isolato, senza collegamenti alla produzione. */
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {randomUUID} = require('node:crypto')
const {readFileSync} = require('node:fs')
const {resolve} = require('node:path')
const {PGlite} = require('@electric-sql/pglite')

// Come nel banco di richiamoProtocollo, si simulano solo le tabelle di contorno.
// La tabella delle note, le policy e il controllo della versione sono quelli delle migrazioni.
async function prepara(db, proprietario, altro, sopralluogo) {
  await db.exec(`
    create schema auth;
    create schema storage;
    create role authenticated;
    create role anon;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create function storage.foldername(text) returns text[] language sql immutable as $$
      select (string_to_array($1, '/'))[1:array_length(string_to_array($1, '/'), 1)-1]
    $$;
    create table storage.buckets(id text primary key, name text, public boolean);
    create table storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text, owner_id text);
    alter table storage.objects enable row level security;
    grant usage on schema auth, storage, public to authenticated, anon;
    create table public.sopralluoghi(id uuid primary key);
    grant select on public.sopralluoghi to authenticated;
  `)
  await db.query('insert into auth.users values ($1), ($2)', [proprietario, altro])
  await db.query('insert into public.sopralluoghi values ($1)', [sopralluogo])
  for (const migration of ['20260618_note_sopralluogo.sql', '20261022_quaderno_progetti.sql', '20261023_quaderno_richiamo_sopralluogo.sql']) {
    const sql = readFileSync(resolve(__dirname, '../../../supabase/migrations', migration), 'utf8')
    await db.exec(sql.replace('create extension if not exists pgcrypto;', ''))
  }
  await db.exec('grant select,insert,update,delete on note_sopralluogo,note_allegati to authenticated,anon')
}

function dispositivo(db, utente, sopralluogo) {
  const esegui = (sql, parametri) => db.transaction(async tx => {
    await tx.exec('set local role authenticated')
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [utente])
    return (await tx.query(sql, parametri)).rows
  })
  return {
    // Leggiamo il timestamp come parte del JSON per conservare i microsecondi della RPC.
    async apri() {
      const righe = await esegui('select to_jsonb(n) as nota from note_sopralluogo n where sopralluogo_id=$1', [sopralluogo])
      assert.ok(righe.length <= 1)
      return righe[0]?.nota
    },
    async salva(documento, versione) {
      const [riga] = await esegui('select public.salva_nota_quaderno($1,$2::jsonb,$3::timestamptz) as nota',
        [sopralluogo, JSON.stringify(documento), versione])
      return riga.nota
    },
  }
}

function modello(nome) {
  const scene = {name:nome, items:[{id:'m1',kind:'wall',a:{x:0,y:0},b:{x:4,y:0},h:2.8,t:.15,color:'#efede4',openings:[]}]}
  return {versione:1, revisione:randomUUID(), json:JSON.stringify({formato:'ARTECNA-MODELLO-3',scene})}
}

test('Sopralluogo 3D · PC, tablet e telefono condividono la nota con controllo versione e isolamento utente', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  const utente = randomUUID(), altro = randomUUID(), sopralluogo = randomUUID()
  await prepara(db,utente,altro,sopralluogo)
  const pc = dispositivo(db,utente,sopralluogo), tablet = dispositivo(db,utente,sopralluogo)
  const telefono = dispositivo(db,utente,sopralluogo), estraneo = dispositivo(db,altro,sopralluogo)
  const originale = {
    titolo:'Rilievo bagno', testo:'Conservare la porta', checklist:[{id:'c',testo:'Misurare'}], analisi_ai:null,
    disegni:[
      {id:'p1',titolo:'Pianta',disegni:[{id:'l1',strumento:'linea',punti:[{x:0,y:0},{x:20,y:10}]}]},
      {id:'p2',titolo:'Dettaglio',disegni:[],workspaceY:1200},
    ],
  }
  const nota = await pc.salva(originale,null)
  const vecchia = await tablet.apri()
  assert.equal(vecchia.updated_at,nota.updated_at)
  const rilievo = modello('Parete esistente')
  const aggiornato = structuredClone(originale)
  aggiornato.disegni[0].quaderno3D = rilievo
  const salvato = await pc.salva(aggiornato,nota.updated_at)
  assert.equal(salvato.id,nota.id)
  assert.notEqual(salvato.updated_at,nota.updated_at)

  await assert.rejects(tablet.salva({...originale,testo:'Modifica 2D obsoleta'},vecchia.updated_at),{code:'40001'})
  const riaperta = await tablet.apri()
  assert.deepEqual(riaperta,salvato)
  assert.deepEqual(riaperta.disegni,aggiornato.disegni)
  assert.equal(riaperta.testo,originale.testo)
  assert.deepEqual(riaperta.checklist,originale.checklist)
  assert.equal(await estraneo.apri(),undefined)

  const daTelefono = await telefono.apri()
  const nota2D = await tablet.salva({...aggiornato,testo:'Misure ricontrollate'},riaperta.updated_at)
  const nuovo = modello('Progetto')
  daTelefono.disegni[0].quaderno3D = nuovo
  await assert.rejects(telefono.salva(daTelefono,daTelefono.updated_at),{code:'40001'})
  const ultima = await telefono.apri()
  assert.deepEqual(ultima,nota2D)
  assert.deepEqual(ultima.disegni[0].quaderno3D,rilievo)
  ultima.disegni[0].quaderno3D = nuovo
  await telefono.salva(ultima,ultima.updated_at)
  const finale = await pc.apri()
  assert.equal(finale.id,nota.id)
  assert.equal(finale.testo,'Misure ricontrollate')
  assert.deepEqual(finale.disegni[0].quaderno3D,nuovo)
  assert.deepEqual(finale.disegni[0].disegni,originale.disegni[0].disegni)
  assert.deepEqual(finale.disegni[1],originale.disegni[1])
  assert.equal(await estraneo.apri(),undefined)
})

test('Sopralluogo 3D · il rilievo esistente e la variante restano indipendenti tra dispositivi', async t => {
  const ts = require('typescript')
  const sorgente = readFileSync(resolve(__dirname,'modelloSopralluogo3d.ts'),'utf8')
  const js = ts.transpileModule(sorgente,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  const api = {}
  new Function('exports','require',js)(api,require)
  const {leggiModello,conModello,aggiornaRaccolta,verificaRaccolta} = api
  const db = new PGlite()
  t.after(() => db.close())
  const utente = randomUUID(), altro = randomUUID(), sopralluogo = randomUUID()
  await prepara(db,utente,altro,sopralluogo)
  const pc = dispositivo(db,utente,sopralluogo), tablet = dispositivo(db,utente,sopralluogo)
  const telefono = dispositivo(db,utente,sopralluogo), estraneo = dispositivo(db,altro,sopralluogo)
  const pagine = [
    {id:'p1',titolo:'Pianta',disegni:[],backgroundTransform:{x:10,y:15,width:500,height:300,rotation:0,locked:true}},
    {id:'p2',titolo:'Dettaglio',disegni:[],workspaceY:1200},
  ]
  const rilievo = modello('Stato di fatto')
  const originale = await pc.salva({
    titolo:'Rilievo',testo:'Verificare il vano',checklist:[{id:'a',testo:'Porta'}],analisi_ai:null,
    disegni:conModello(pagine,rilievo),
  },null)
  const copia = await tablet.apri()
  const id = randomUUID(), variante = modello('Proposta A')
  const raccolta = aggiornaRaccolta(leggiModello(copia.disegni),variante.json,id)
  const salvata = await tablet.salva({...copia,disegni:conModello(copia.disegni,raccolta)},copia.updated_at)
  verificaRaccolta(salvata,utente,sopralluogo,raccolta)
  const daTelefono = await telefono.apri(), daPc = await pc.apri()
  const elenco = leggiModello(daTelefono.disegni)
  assert.equal(elenco.versione,2)
  assert.equal(elenco.disegni.length,2)
  const primo = elenco.disegni.find(d => d.id==='originale')
  const secondo = elenco.disegni.find(d => d.id===id)
  assert.equal(primo.json,rilievo.json)
  assert.equal(primo.revisione,rilievo.revisione)
  assert.equal(secondo.json,variante.json)

  const modifica = JSON.parse(secondo.json)
  modifica.scene.items[0].b.x = 5
  const aggiornata = aggiornaRaccolta(elenco,JSON.stringify(modifica),id,secondo.revisione)
  await telefono.salva({...daTelefono,disegni:conModello(daTelefono.disegni,aggiornata)},daTelefono.updated_at)
  const obsoleta = aggiornaRaccolta(leggiModello(daPc.disegni),modello('Proposta precedente').json,id,secondo.revisione)
  await assert.rejects(pc.salva({...daPc,disegni:conModello(daPc.disegni,obsoleta)},daPc.updated_at),{code:'40001'})
  const finale = await tablet.apri()
  verificaRaccolta(finale,utente,sopralluogo,aggiornata)
  const disegni = leggiModello(finale.disegni).disegni
  assert.equal(disegni.length,2)
  assert.deepEqual(disegni.find(d => d.id==='originale'),primo)
  const modificato = disegni.find(d => d.id===id)
  assert.equal(modificato.nome,'Proposta A')
  assert.notEqual(modificato.revisione,secondo.revisione)
  assert.deepEqual(JSON.parse(modificato.json),modifica)
  for (const campo of ['id','titolo','testo','checklist','analisi_ai'])
    assert.deepEqual(finale[campo],originale[campo])
  assert.deepEqual(conModello(finale.disegni,undefined),pagine)
  assert.equal(await estraneo.apri(),undefined)
})
