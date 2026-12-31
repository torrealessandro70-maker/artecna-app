import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID, createHash } from 'node:crypto'
import { buildSync } from 'esbuild'
import { createRequire } from 'node:module'
import sharp from 'sharp'
import { postgresLocale } from './support/postgresLocale.mjs'

const esegui = (path, fetch) => {
  const bundle = buildSync({ entryPoints:[path], write:false, bundle:true, platform:'node', format:'cjs', packages:'external' })
  const modulo = {exports:{}}
  new Function('module','require','fetch',bundle.outputFiles[0].text)(modulo, createRequire(import.meta.url), fetch)
  return modulo.exports
}
const foto=randomUUID(),scheda=randomUUID(),utente=randomUUID(),impresa=randomUUID()
const token='Bearer aaaaaaaa.aaaaaaaa.aaaaaaaa'
const headers={Authorization:token,'Content-Type':'application/json'}
const body=JSON.stringify({fotoId:foto,sopralluogoId:scheda})
const richiesta=(h=headers,corpo=body)=>new Request('https://esempio.invalid/api/sopralluoghi/anteprima',{method:'POST',headers:h,body:corpo})
const route=(fetch)=>esegui('app/api/sopralluoghi/anteprima/route.ts',fetch).POST

test('Una richiesta senza sessione, id o formato JSON valido non legge alcuna foto',async()=>{
  let n=0
  const post=route(async()=>{n++;throw Error()})
  for(const [req,status] of [[richiesta({}),401],[richiesta({Authorization:token}),415],[richiesta(headers,'{}'),400],
    [richiesta(headers,'x'.repeat(513)),413],[richiesta(headers,'{}!'),400]])assert.equal((await post(req)).status,status)
  assert.equal(n,0)
})
test('Il server rifiuta dati inattesi, revoche e conflitti, senza restituire originali o dettagli interni', async()=>{
  const originale='data:image/png;base64,'+(await sharp({create:{width:50,height:42,channels:3,background:'red'}}).png().toBuffer()).toString('base64')
  for(const [esito,stato] of [[null,404],[{webp:'abc'},422],[{originale:'test',versione:'b'.repeat(64)},422],
    [{originale,versione:'b'.repeat(64)},409],[403,403]]){
    const post=route(async url=>esito===403?new Response('errore privato',{status:403}):Response.json(url.includes('salva_')?false:esito))
    const r=await post(richiesta())
    assert.equal(r.status,stato)
    assert.equal(await r.text(),'')
  }
})
test('PostgreSQL 17 e API reale locale: foto, webp privato, revisione, revoca e rimozione',async t=>{
  const connetti=await postgresLocale(t), db=await connetti(), client=await connetti()
  await db.query("create role anon;create role authenticated;create role service_role;create schema auth;create schema artecna_guardie;"+
    "create function auth.uid() returns uuid language sql stable as $$ select current_setting('fixture.uid',true)::uuid $$;"+
    "grant usage on schema auth to authenticated;"+
    "create function artecna_guardie.impresa_spese_personali() returns uuid language plpgsql stable security definer as $$ "+
    "begin if auth.uid() is distinct from '"+utente+"'::uuid then raise exception 'Accesso negato' using errcode='42501';end if;return '"+impresa+"'::uuid;end $$;"+
    "create table public.foto_sopralluogo(id uuid primary key,sopralluogo_id uuid,immagine_base64 text);grant select on public.foto_sopralluogo to authenticated")
  await db.query(readFileSync('supabase/migrations/20261231000600_anteprime_sopralluoghi.sql','utf8'))
  const originale='data:image/jpeg;base64,'+(await sharp({create:{width:1800,height:1200,channels:3,background:'#237fc2'}})
    .withMetadata({orientation:6}).jpeg().toBuffer()).toString('base64')
  const versione=createHash('sha256').update(originale).digest('hex')
  await db.query('insert into public.foto_sopralluogo values ($1,$2,$3)',[foto,scheda,originale])
  await client.query('set role authenticated')
  const account=id=>client.query("select set_config('fixture.uid',$1,false)",[id])
  const leggi=(id=foto,s=scheda)=>client.query('select public.leggi_anteprima_sopralluogo($1,$2) esito',[id,s]).then(r=>r.rows[0].esito)
  const salva=(v,w)=>client.query('select public.salva_anteprima_sopralluogo($1,$2,$3,$4) esito',[foto,scheda,v,w]).then(r=>r.rows[0].esito)
  await account(utente)
  assert.equal(await leggi(foto,randomUUID()),null)
  assert.equal(await leggi(randomUUID()),null)
  await assert.rejects(salva(versione,'YQ=='),{code:'23514'})
  await assert.rejects(salva(versione,'A'.repeat(65537)),{code:'22023'})
  let originali=0, scritture=0
  const post=route(async(url,init)=>{
    assert.equal(init.headers.Authorization,token)
    assert.equal(init.cache,'no-store')
    const p=JSON.parse(init.body)
    assert.equal(p.p_foto,foto)
    assert.equal(p.p_sopralluogo,scheda)
    if(url.endsWith('/leggi_anteprima_sopralluogo')){
      const lettura=await leggi()
      if(lettura.originale)originali++
      return Response.json(lettura)
    }
    assert.ok(url.endsWith('/salva_anteprima_sopralluogo'))
    assert.equal(p.p_versione,versione)
    scritture++
    return Response.json(await salva(p.p_versione,p.p_webp))
  })
  for(let n=0;n<2;n++){
    const r=await post(richiesta())
    assert.equal(r.status,200)
    assert.equal(r.headers.get('content-type'),'image/webp')
    assert.equal(r.headers.get('cache-control'),'private, no-store')
    const bytes=Buffer.from(await r.arrayBuffer())
    assert.ok(bytes.length>0&&bytes.length<=49152)
    const info=await sharp(bytes).metadata()
    assert.equal(info.height,320)
    assert.ok(info.width<320)
    assert.equal(info.exif,undefined)
  }
  assert.equal(originali,1)
  assert.equal(scritture,1)
  const cache=await leggi()
  assert.deepEqual(Object.keys(cache),['webp'])
  assert.equal((await db.query('select immagine_base64 from public.foto_sopralluogo')).rows[0].immagine_base64,originale)
  await account(randomUUID())
  await assert.rejects(leggi(),{code:'42501'})
  await assert.rejects(salva(versione,cache.webp),{code:'42501'})
  await account(utente)
  await db.query("update public.foto_sopralluogo set immagine_base64='nuova'")
  assert.equal((await leggi()).originale,'nuova')
  assert.equal(await salva(versione,cache.webp),false)
  await db.query('delete from public.foto_sopralluogo')
  assert.equal(await leggi(),null)
  await client.query('set role anon')
  await assert.rejects(leggi(),{code:'42501'})
  await assert.rejects(salva(versione,cache.webp),{code:'42501'})
})

test('Nuova foto: il dispositivo produce solo la miniatura, senza rileggere il file',async t=>{
  const {preparaAnteprimeSopralluogo}=esegui('app/components/preparaAnteprimeSopralluogo.ts',()=>assert.fail())
  const {Image,document}=globalThis
  t.after(()=>{globalThis.Image=Image;globalThis.document=document})
  globalThis.Image=class{
    naturalHeight=1200
    naturalWidth=1600
    async decode(){}
  }
  const canvas={
    getContext:()=>({drawImage(){}}),
    toDataURL:tipo=>'data:'+tipo+';base64,QUJD',
  }
  globalThis.document={createElement:nome=>{assert.equal(nome,'canvas');return canvas}}
  const nuova={id:foto,sopralluogo_id:scheda,immagine_base64:'data:image/png;base64,ZWZnaA=='}
  const memorizzate=[]
  const client={auth:{getSession:async()=>({data:{session:{user:{id:utente}}}})},rpc:async(...a)=>memorizzate.push(a)}
  await preparaAnteprimeSopralluogo(client,[nuova],utente)
  assert.equal(canvas.width,320)
  assert.equal(canvas.height,240)
  assert.deepEqual(memorizzate,[['salva_anteprima_sopralluogo',{p_webp:'QUJD',p_foto:foto,p_sopralluogo:scheda,
    p_versione:createHash('sha256').update(nuova.immagine_base64).digest('hex')}]])
  await preparaAnteprimeSopralluogo(client,[nuova],randomUUID())
  canvas.toDataURL=()=> 'data:image/png;base64,QUJD'
  await preparaAnteprimeSopralluogo(client,[nuova],utente)
  assert.equal(memorizzate.length,1)
})
