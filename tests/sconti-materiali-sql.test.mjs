import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { postgresLocale } from './support/postgresLocale.mjs'

const leggi = file => readFileSync(new URL('../supabase/' + file, import.meta.url), 'utf8').replaceAll('\r\n', '\n')
const base = leggi('validators/cantiere-prerequisiti/baseline.sql')
const sql = leggi('migrations/20270101002500_sconti_materiali.sql')
function estrai(da, a) {
  const inizio = base.indexOf(da), fine = base.indexOf(a, inizio + da.length)
  assert.ok(inizio >= 0 && fine > inizio, 'Definizione SQL mancante: ' + da)
  return base.slice(inizio, fine + a.length)
}
const tabella = nome => estrai('CREATE TABLE "public"."' + nome + '"(', ');')
const funzione = nome => estrai('CREATE OR REPLACE FUNCTION ' + nome + '(', '$function$\n;')
const titolare = randomUUID()
const visibili = ['fatture_fornitori','fatture_fornitori_righe','materiali_cantiere']
const schema = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA extensions; CREATE FUNCTION extensions.uuid_generate_v4() RETURNS uuid LANGUAGE sql AS $$ SELECT gen_random_uuid() $$;
  CREATE SCHEMA artecna_guardie;
  ${[...visibili,'utenti_impresa','utenti_cantiere','materiali_impresa','spese_impresa',
    'economia_righe','economia_raccolte','fornitori_rettifiche'].map(tabella).join('\n')}
  ${['utente_jwt_corrente','utente_puo_modificare_cantiere','utente_puo_operare_impresa','nc_testo',
    'nc_tipo','nc_quote','nc_accesso'].map(nome => funzione('artecna_guardie.' + nome)).join('\n')}
  ${funzione('public.leggi_costi_fornitori_rettificati')}
  REVOKE ALL ON FUNCTION public.leggi_costi_fornitori_rettificati(uuid,date,date) FROM PUBLIC;
  GRANT EXECUTE ON FUNCTION public.leggi_costi_fornitori_rettificati(uuid,date,date) TO authenticated;
  ${visibili.map(nome => `
    ALTER TABLE public.${nome} ENABLE ROW LEVEL SECURITY;
    GRANT SELECT ON public.${nome} TO authenticated;
    CREATE POLICY lettura ON public.${nome} FOR SELECT TO authenticated
      USING (current_setting('request.jwt.claim.sub',true)='${titolare}' AND
        id::text IS DISTINCT FROM current_setting('prova.escluso',true));`).join('\n')}
`
const cantiere = randomUUID(), fattura = randomUUID()
const righe = Array.from({length: 3}, () => randomUUID())
const materiali = Array.from({length: 3}, () => randomUUID())
const sconto = '<ScontoMaggiorazione><Tipo>SC</Tipo><Percentuale>10.00</Percentuale><Importo>0.99000000</Importo></ScontoMaggiorazione>'
const linea = (n, q, prezzo, netto, rettifica = '') => `
  <DettaglioLinee><NumeroLinea>${n}</NumeroLinea><Quantita>${q}</Quantita>
  <PrezzoUnitario>${prezzo}</PrezzoUnitario>${rettifica}
  <PrezzoTotale>${netto}</PrezzoTotale><AliquotaIVA>22.00</AliquotaIVA></DettaglioLinee>`
const documento = (prima = linea(1,1,9.90,8.91,sconto)) => `
  <p:FatturaElettronica xmlns:p="urn:prova"><FatturaElettronicaBody>
  <DatiGenerali><DatiGeneraliDocumento><TipoDocumento>TD01</TipoDocumento><Divisa>EUR</Divisa>
  <Data>2026-12-10</Data><Numero>001/A</Numero></DatiGeneraliDocumento></DatiGenerali>
  <DatiBeniServizi>${prima}${linea(2,1,9.90,8.91,sconto)}${linea(3,12,6.59,79.08)}
  </DatiBeniServizi></FatturaElettronicaBody></p:FatturaElettronica>`
const attese = [0,1].map(n => ({ materiale_id: materiali[n], riga_id: righe[n], fattura_id: fattura,
  originale: 9.90, corretto: 8.91, unitario: 8.91 }))
const leggiSconti = async db => (await db.query('SELECT public.leggi_sconti_materiali() AS dati')).rows[0].dati

test('PostgreSQL 17 · sconti documentati su materiali di cantiere', async t => {
  const connetti = await postgresLocale(t), db = await connetti()
  await db.query(schema)
  await db.query('INSERT INTO public.utenti_impresa(user_id,ruolo) VALUES ($1,\'titolare\')',[titolare])
  await db.query('INSERT INTO public.utenti_cantiere(user_id,cantiere_id,ruolo) VALUES ($1,$2,\'owner\')',[titolare,cantiere])
  await db.query(`INSERT INTO public.fatture_fornitori(id,numero_fattura,data_fattura,tipo_documento,xml_testo)
    VALUES ($1,'001/A','2026-12-10','TD01',$2)`,[fattura,documento()])
  for (const [j, id] of righe.entries()) {
    const [q, prezzo, finale] = j === 2 ? [12,6.59,79.08] : [1,9.90,8.91]
    await db.query(`INSERT INTO public.fatture_fornitori_righe
      (id,fattura_id,numero_riga,quantita,prezzo_unitario,totale_riga,categoria_economica,aliquota_iva)
      VALUES ($1,$2,$3,$4,$5,$6::numeric*1.22,'materiale_cantiere',22)`, [id,fattura,j+1,q,prezzo,finale])
    await db.query(`INSERT INTO public.materiali_cantiere(id,cantiere,cantiere_id,fattura_riga_id,quantita,prezzo_unitario,totale)
      VALUES ($1,'Esempio',$2,$3,$4,$5,$4::numeric*$5::numeric)`, [materiali[j],cantiere,id,q,prezzo])
  }
  await db.query(sql)
  const app = await connetti()
  await app.query('SET ROLE authenticated')
  await app.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[titolare])
  await t.test('RPC stabile in sola lettura, permessi ristretti e RLS rispettata su tutte le fonti', async () => {
    const { rows } = await db.query(`SELECT p.prosecdef, p.provolatile, p.proconfig,
      has_function_privilege('anon',p.oid,'execute') anon,
      has_function_privilege('service_role',p.oid,'execute') servizio,
      has_function_privilege('authenticated',p.oid,'execute') app
      FROM pg_proc p WHERE oid='public.leggi_sconti_materiali()'::regprocedure`)
    assert.deepEqual(rows,[{prosecdef:false,provolatile:'s',proconfig:['search_path=pg_catalog, pg_temp'],
      anon:false,servizio:false,app:true}])
    for (const [id, atteso] of [[materiali[0],attese.slice(1)],[righe[1],attese.slice(0,1)],[fattura,[]]]) {
      await app.query("SELECT set_config('prova.escluso',$1,false)",[id])
      assert.deepEqual(await leggiSconti(app), atteso)
    }
    await app.query("SELECT set_config('prova.escluso','',false)")
  })
  await t.test('due sconti di 0,99 su 9,90 per un pezzo, nessuna variazione per 12 × 6,59', async () => {
    await app.query('BEGIN READ ONLY')
    try {
      assert.deepEqual(await leggiSconti(app),attese)
      assert.deepEqual(await leggiSconti(app),attese)
      const { rows } = await app.query('SELECT sum(totale) AS totale FROM public.materiali_cantiere')
      assert.equal(Number(rows[0].totale),98.88)
    } finally { await app.query('ROLLBACK') }
  })
  async function verifica(cambia, atteso = attese.slice(1)) {
    await db.query('BEGIN')
    try {
      await cambia()
      await db.query('SET LOCAL ROLE authenticated')
      await db.query("SELECT set_config('request.jwt.claim.sub',$1,true)",[titolare])
      assert.deepEqual(await leggiSconti(db), atteso)
    } finally { await db.query('ROLLBACK') }
  }
  const sostituisci = xml => db.query('UPDATE public.fatture_fornitori SET xml_testo=$1',[xml])

  await t.test('rifiuta XML non attendibili, note di credito e riferimenti diversi dalla testata', async () => {
    for (const xml of [null, '<FatturaElettronica>', '<!DOCTYPE p:FatturaElettronica>' + documento(),
      '<!DOCTYPE p:FatturaElettronica [<!ENTITY voce "10">]>' + documento(),
      documento().replace('TD01','TD04'), documento().replace('001/A','001/B'),
      documento().replace('2026-12-10','2026-12-12'), documento().replace('EUR','USD'),
      documento().replace('</p:FatturaElettronica>','<FatturaElettronicaBody/></p:FatturaElettronica>')]) {
      await verifica(() => sostituisci(xml), [])
    }
  })
  await t.test('scarta la sola linea con sconto, importi, aliquota o associazione non verificabili', async () => {
    for (const prima of [linea(1,1,9.90,8.91), linea(1,1,9.90,8.91,sconto+sconto),
      linea(1,1,9.90,8.91,sconto.replace('SC','MG')), linea(1,1,9.90,8.91,sconto.replace('0.99000000','1')),
      linea(1,1,9.90,8.91,sconto.replace('10.00','-10')), linea(1,1,9.90,8.91,sconto.replace('10.00','NaN')),
      linea(1,1,9.90,0,sconto), linea(1,1,9.90,9.9,sconto), linea(1,1,9.90,11,sconto),
      linea(1,1,9.90,8.91,sconto).replace('22.00','10'), linea(1,2,9.9,8.91,sconto),
      linea(1,1,9.90,8.91,sconto)+linea('001',1,9.90,8.91,sconto),
      linea(1,1,9.90,8.91,sconto).replace('<Quantita>','<Quantita>1</Quantita><Quantita>')]) {
      await verifica(() => sostituisci(documento(prima)))
    }
  })
  await t.test('nessuno sconto ripetuto, costo manuale, associazione duplicata o quantità parziale', async () => {
    for (const modifica of ['totale=8.91','totale=9.89','prezzo_unitario=10,totale=10','quantita=0.5,totale=4.95']) {
      await verifica(() => db.query('UPDATE public.materiali_cantiere SET '+modifica+' WHERE id=$1',[materiali[0]]))
    }
    await verifica(() => db.query("INSERT INTO public.materiali_cantiere(cantiere,fattura_riga_id) VALUES ('Secondo',$1)",[righe[0]]))
    await verifica(() => db.query('INSERT INTO public.fatture_fornitori_righe(fattura_id,numero_riga) VALUES ($1,1)',[fattura]))
    await verifica(() => db.query('UPDATE public.fatture_fornitori_righe SET totale_riga=8.93 WHERE id=$1',[righe[0]]))
    await verifica(() => db.query("UPDATE public.fatture_fornitori_righe SET categoria_economica='storno_escluso' WHERE id=$1",[righe[0]]))
  })
  await t.test('non presume assenza di quote d’impresa o di rettifiche dalle tabelle non accessibili', async () => {
    await assert.rejects(app.query('SELECT * FROM public.fornitori_rettifiche'), { code:'42501' })
    await verifica(() => db.query(`INSERT INTO public.materiali_impresa
      (fattura_riga_id,categoria,quantita,unita_misura,prezzo_unitario,totale,created_by,richiesta_id)
      VALUES ($1,'magazzino',1,'Pz',9.90,9.90,$2,gen_random_uuid())`,[righe[0],titolare]))
    await verifica(() => db.query(`INSERT INTO public.fornitori_rettifiche
      (nota_id,nota_riga_id,origine_id,origine_riga_id,materiale_cantiere_id,cantiere_id,categoria,
       quantita,importo_netto,importo_costo,data_nota,richiesta_id,richiesta,fotografia,created_by)
      VALUES (gen_random_uuid(),gen_random_uuid(),$1,$2,$3,$4,'materiali',
       1,9.90,-9.90,'2026-12-20',gen_random_uuid(),'{}','{}',$5)`, [fattura,righe[0],materiali[0],cantiere,titolare]))
  })
  await t.test('accetta netto o lordo e una quantità frazionaria se comprende tutta la riga', async () => {
    for (const valore of [8.91,8.92,10.87,10.8702]) {
      await verifica(() => db.query('UPDATE public.fatture_fornitori_righe SET totale_riga=$1 WHERE id=$2',
        [valore,righe[0]]), attese)
    }
    for (const sc of [sconto.replace(/<Importo>.*<\/Importo>/,''),sconto.replace(/<Percentuale>.*<\/Percentuale>/,'')]) {
      await verifica(() => sostituisci(documento(linea(1,1,9.90,8.91,sc))),attese)
    }
    await verifica(async () => {
      await db.query('UPDATE public.materiali_cantiere SET quantita=1.5,prezzo_unitario=10,totale=15 WHERE id=$1',[materiali[0]])
      await db.query('UPDATE public.fatture_fornitori_righe SET quantita=1.5,prezzo_unitario=10,totale_riga=13.50 WHERE id=$1',[righe[0]])
      await sostituisci(documento(linea(1,1.5,10,13.50,sconto.replace('0.99000000','1.00'))))
    }, [{...attese[0],originale:15,corretto:13.50,unitario:9},attese[1]])
  })
})
