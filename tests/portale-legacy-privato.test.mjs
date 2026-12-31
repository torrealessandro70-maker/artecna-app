import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { postgresLocale } from './support/postgresLocale.mjs'

const leggi = file => readFileSync(new URL('../supabase/'+file,import.meta.url),'utf8').replaceAll('\r\n','\n')
const base = leggi('validators/cantiere-prerequisiti/baseline.sql')
const sql = leggi('migrations/20270101000200_portale_legacy_privato.sql')
function estrai(da,a) {
  const pos = base.indexOf(da), fine = base.indexOf(a,pos+da.length)
  assert.ok(pos>=0 && fine>pos,da)
  return base.slice(pos,fine+a.length)
}
const tabella = nome => estrai('CREATE TABLE "' + nome.replace('.', '"."') + '"(', ');')
const funzione = nome => estrai('CREATE OR REPLACE FUNCTION ' + nome + '(', '$function$\n;')
const tabelle = ['cantieri','operai','rapportini','timbrature','foto_cantiere']
const schema = `
  CREATE ROLE artecna_rapportini_backend NOINHERIT;
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA extensions; CREATE FUNCTION extensions.uuid_generate_v4() RETURNS uuid LANGUAGE sql AS $$ SELECT gen_random_uuid() $$;
  CREATE SCHEMA artecna_rapportini; CREATE SCHEMA artecna_guardie;
  CREATE SCHEMA artecna_contabilita;
  CREATE TABLE artecna_contabilita.imprese_contabili(id uuid PRIMARY KEY,attiva boolean);
  ${tabelle.map(t=>tabella('public.'+t)+' ALTER TABLE public.'+t+' ADD PRIMARY KEY(id); ALTER TABLE public.'+t+' ENABLE ROW LEVEL SECURITY;').join('\n')}
  ALTER TABLE public.cantieri ADD COLUMN contabilita_impresa_id uuid NOT NULL;
  ${tabella('artecna_rapportini.sessioni_portale')}
  ${tabella('public.utenti_cantiere')}
  ${funzione('artecna_guardie.utente_puo_modificare_cantiere')}
  ${funzione('artecna_rapportini.autorizza')}
  ${funzione('public.verifica_sessione_rapportino')}
  ${funzione('public.crea_sessione_rapportino')}
  ${funzione('artecna_rapportini.proteggi_strutturato')}
  CREATE TRIGGER protezione BEFORE INSERT OR DELETE OR UPDATE ON public.timbrature
    FOR EACH ROW EXECUTE FUNCTION artecna_rapportini.proteggi_strutturato();
  REVOKE ALL ON FUNCTION public.verifica_sessione_rapportino(text,uuid) FROM PUBLIC;
  GRANT EXECUTE ON FUNCTION public.verifica_sessione_rapportino(text,uuid) TO artecna_rapportini_backend;
`
const interroga = async (client,q,args) => (await client.query(q,args)).rows
const nega = (richiesta,code='42501') => assert.rejects(richiesta,{code})

test('PostgreSQL 17 · portale V0 dopo la chiusura delle tabelle',async t=>{
  const connetti = await postgresLocale(t), db = await connetti()
  const utente = randomUUID(), altro = randomUUID(), cantiere = randomUUID(), secondo = randomUUID()
  const sessione = randomBytes(32).toString('hex'), giorno='2026-12-01'
  const contesto = {cantiere_id:cantiere,data:giorno}
  const turno = {id:utente,nome:'Ignorato',ora_inizio:'08:00',ora_fine:'14:30',pausa_minuti:30,ore:33}
  const scheda = {...contesto,operai:[turno],note:'Prova',compilato_da_operaio_id:altro,materiali:'Prova',foto:[]}
  await db.query(schema)
  await db.query(sql)
  await db.query('INSERT INTO artecna_contabilita.imprese_contabili VALUES($1,true)',[cantiere])
  await db.query("INSERT INTO public.cantieri(id,nome,contabilita_impresa_id) VALUES($1,'A',$1),($2,'B',$1)",[cantiere,secondo])
  await db.query("INSERT INTO public.operai(id,nome,pin,accesso_portale,costo_orario) VALUES($1,'Mario','1001',true,20),($2,'Luigi','1002',true,30)",[utente,altro])
  await db.query("SELECT public.crea_sessione_rapportino('1001',$1)",[sessione])
  const backend = await connetti()
  await backend.query('SET SESSION AUTHORIZATION artecna_rapportini_backend')
  const chiama = async (azione,payload,token=sessione,client=backend) =>
    (await interroga(client,'SELECT artecna_portale_v0.rapportino($1,$2,$3) AS risultato',[token,azione,payload]))[0].risultato
  const istantanea = async () => interroga(db,`SELECT
    (SELECT jsonb_agg(r ORDER BY r.id) FROM public.rapportini r) rapportini,
    (SELECT jsonb_agg(t ORDER BY t.id) FROM public.timbrature t) timbrature,
    (SELECT jsonb_agg(f ORDER BY f.id) FROM public.foto_cantiere f) foto`)
  await t.test('Solo il backend con sessione attiva può chiamare la funzione, senza accessi diretti',async()=>{
    for(const ruolo of ['anon','authenticated','service_role']){
      const client=await connetti()
      await client.query('SET SESSION AUTHORIZATION '+ruolo)
      await nega(chiama('salva',scheda,sessione,client))
    }
    for(const nome of tabelle) await nega(backend.query('SELECT * FROM public.'+nome))
    await nega(chiama('salva',scheda,sessione,db))
    for(const token of [null,randomBytes(32).toString('hex')]) await nega(chiama('salva',scheda,token))
    await nega(chiama('altro',scheda),'22023')
  })
  const file=await chiama('prepara_foto',contesto)
  const percorso='rapportini/'+file.id+'/photo-12345-abc.jpg'
  const foto={file_path:percorso,file_url:'https://test.invalid/storage/v1/object/public/preventivi/'+percorso}
  const creato=await chiama('salva',{...scheda,nuovo_id:file.id,foto:[foto]})
  const aggiornamento={...scheda,rapportino_id:creato.id}
  await t.test('Ore, nomi, autore e costi derivano dal server. Il portale non riceve importi o dati di accesso',async()=>{
    assert.deepEqual(creato,{id:file.id,cantiere:'A',data:giorno})
    const [prima]=await istantanea()
    const [r]=prima.rapportini
    assert.deepEqual([r.compilato_da_operaio_id,r.ore,r.costo_manodopera,r.operai],[utente,'6',120,'Mario (08:00 / 14:30 - 6h)'])
    assert.equal(prima.foto[0].rapportino_id,creato.id)
    assert.equal(prima.foto[0].cantiere_id,cantiere)
    assert.equal(prima.timbrature[0].pausa_minuti,30)
    const lettura=await chiama('leggi',aggiornamento)
    assert.equal(lettura.rapportino.id,creato.id)
    assert.equal(lettura.timbrature[0].operaio_nome,'Mario')
    assert.doesNotMatch(JSON.stringify(lettura),/costo|pin|compilato_da|token/)
    await nega(chiama('salva',scheda),'PR409')
  })
  await t.test('Esclude schede di altri cantieri o date e versioni strutturate',async()=>{
    const [v1]=await interroga(db,"INSERT INTO public.rapportini(cantiere_id,data,versione_prestazioni) VALUES ($1,'2026-12-02',1) RETURNING id",[cantiere])
    const prima=await istantanea()
    for(const azione of ['leggi','salva','prepara_foto']){
      await nega(chiama(azione,{...aggiornamento,cantiere_id:secondo}),'PR409')
      await nega(chiama(azione,{...aggiornamento,data:'2026-12-02'}),azione==='leggi'?'PR409':'PR412')
      await nega(chiama(azione,{...aggiornamento,data:'2026-12-02',rapportino_id:v1.id}),'PR409')
    }
    assert.deepEqual(await istantanea(),prima)
  })
  await t.test('Rifiuta orari, squadra o foto non valide senza lasciare scritture parziali',async()=>{
    const prima=await istantanea()
    for(const operai of [[],[turno,turno],[{...turno,id:randomUUID()}],[{...turno,ora_fine:'05:20'}],[{...turno,pausa_minuti:-5}]]){
      await nega(chiama('salva',{...aggiornamento,operai}),'22023')
    }
    await nega(chiama('salva',{...aggiornamento,note:'Non salvare',foto:[{...foto,file_path:'altro'}]}),'22023')
    assert.deepEqual(await istantanea(),prima)
    await chiama('salva',{...aggiornamento,note:'Modificato',operai:[{...turno,id:altro}]})
    const [dopo]=await istantanea()
    assert.equal(dopo.timbrature.length,1)
    assert.equal(dopo.timbrature[0].operaio_nome,'Luigi')
    assert.equal((await chiama('leggi',aggiornamento)).rapportino.note,'Modificato')
  })
  await t.test('Un solo salvataggio per due tentativi concorrenti di creazione',async()=>{
    const altroBackend=await connetti()
    await altroBackend.query('SET SESSION AUTHORIZATION artecna_rapportini_backend')
    const nuova={...scheda,data:'2026-12-03'}
    const esiti=await Promise.allSettled([chiama('salva',nuova),chiama('salva',nuova,sessione,altroBackend)])
    assert.equal(esiti.filter(e=>e.status==='fulfilled').length,1)
    assert.equal(esiti.find(e=>e.status==='rejected').reason.code,'PR409')
  })
  await t.test('La revoca vale anche tra preparazione foto e scrittura',async()=>{
    await chiama('prepara_foto',aggiornamento)
    const prima=await istantanea()
    await db.query('UPDATE artecna_rapportini.sessioni_portale SET revocata_at=now()')
    await nega(chiama('salva',aggiornamento))
    await nega(chiama('leggi',aggiornamento))
    assert.deepEqual(await istantanea(),prima)
  })
})
