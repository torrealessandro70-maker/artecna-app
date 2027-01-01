/* eslint-disable @typescript-eslint/no-require-imports -- Test isolati con node:test. */
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const {NextRequest}=require('next/server')
const ts=require('typescript')
const codice=ts.transpileModule(readFileSync(join(__dirname,'route.ts'),'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText
const origin='https://esempio.invalid'
const account='11111111-1111-4111-8111-111111111111'
const id='22222222-2222-4222-8222-222222222222'
const iscrizione={endpoint:'https://iscrizione.invalid',keys:{auth:'segreto',p256dh:'browser'}}
const headers={origin,authorization:'Bearer sessione-sintetica-di-prova'}
function ambiente(){
  const api={},rpc=[],consegne=[]
  const esiti={stato:{ok:true,titolare:true,attivo:false,iscrizione},salva:{ok:true,attivo:true},
    prova:{ok:true,attivo:true,numero:2},ritira:{ok:true,invii:[{id,iscrizione,categoria:'foto',numero:4}]}}
  const env={SUPABASE_SERVICE_ROLE_KEY:'server-di-prova',VERCEL_ENV:'production'}
  const fetch=async (url,init)=>{
    assert.equal(init.redirect,'error')
    if(url.endsWith('/auth/v1/user'))return Response.json({id:account,user_metadata:{id}})
    assert(url.endsWith('/rest/v1/rpc/artecna_push_v1'))
    const {p}=JSON.parse(init.body)
    rpc.push(p)
    return Response.json(esiti[p.azione]||{ok:true})
  }
  const trasporto={chiavePubblica:()=> 'pubblica',validaIscrizione:s=>s?.endpoint===iscrizione.endpoint,
    inviaPush:async (s,dati)=>{consegne.push({s,dati});return esiti.invio||'ok'}}
  runInNewContext(codice,{exports:api,require:x=>x==='server-only'?{}:x==='./trasporto'?trasporto:require(x),fetch,process:{env},AbortSignal,Buffer})
  async function invia(body,h=headers){
    const r=await api.POST(new NextRequest(origin+'/api/notifiche',{method:'POST',
      headers:{'content-type':'application/json',...h},body:JSON.stringify(body)}))
    assert.match(r.headers.get('cache-control'),/no-store/)
    return [r.status,await r.json()]
  }
  async function pianifica(secret){
    const r=await api.GET(new NextRequest(origin+'/api/notifiche',{headers:{authorization:'Bearer '+secret}}))
    return r.status
  }
  return {env,rpc,consegne,invia,esiti,pianifica}
}
test('Richiede origine, sessione e ambiente corretto',async()=>{
  const {env,rpc,invia}=ambiente()
  assert.equal((await invia({azione:'salva'},{origin}))[0],401)
  assert.equal((await invia({azione:'stato'},{...headers,origin:'https://altro.invalid'}))[0],403)
  assert.equal((await invia({azione:'ritira',id}))[0],400)
  env.VERCEL_ENV='preview'
  assert.equal((await invia({azione:'stato'}))[0],503)
  env.VERCEL_ENV='production'
  env.NEXT_PUBLIC_ARTECNA_LAB_MODE='true'
  assert.equal((await invia({azione:'stato'}))[0],503)
  assert.equal(rpc.length,0)
})
test('Il server sceglie identità e campi restituiti',async()=>{
  const {rpc,invia}=ambiente()
  const [status,r]=await invia({azione:'stato',utente:id,impronta:'arbitraria'})
  assert.equal(status,200)
  assert.deepEqual(rpc,[{azione:'stato',utente:account}])
  assert.deepEqual(r,{ok:true,titolare:true,attivo:false,chiave:'pubblica'})
  assert.equal((await invia({azione:'salva',utente:id,categorie:['agenda'],iscrizione:{...iscrizione,cliente:id}}))[0],200)
  assert.equal(rpc[1].utente,account)
  assert.match(rpc[1].impronta,/^[0-9a-f]{64}$/)
  assert.deepEqual(rpc[1].iscrizione,iscrizione)
})
test('Accetta solo categorie note, destinatari validati e letture con data',async()=>{
  const {rpc,invia}=ambiente()
  for(const dati of [{azione:'salva',categorie:['tutte']},{azione:'salva',categorie:[]},{azione:'lette',fino:'xyz'},
    {azione:'prova',iscrizione:null},{azione:'disattiva',iscrizione:{}}]){
    assert.equal((await invia({iscrizione,...dati}))[0],400)
  }
  assert.equal(rpc.length,0)
})
test('La prova usa il dispositivo registrato e ignora testo e contatore dal client',async()=>{
  const {consegne,esiti,invia,rpc}=ambiente()
  const body={azione:'prova',iscrizione,numero:88,testo:'testo riservato'}
  assert.equal((await invia(body))[0],200)
  assert.equal(consegne[0].dati.numero,2)
  assert.equal(consegne[0].dati.categoria,'prova')
  assert.equal(consegne[0].dati.testo,undefined)
  esiti.invio='scaduta'
  assert.equal((await invia(body))[0],410)
  assert.equal(rpc.at(-1).azione,'disattiva')
  esiti.prova={ok:false,errore:'frequenza'}
  assert.equal((await invia(body))[0],429)
  assert.equal(consegne.length,2)
})
test('Il processo automatico richiede la chiave di produzione e usa solo i dispositivi selezionati dal registro',async()=>{
  const {consegne,env,invia,rpc,pianifica}=ambiente()
  assert.equal((await invia({azione:'distribuisci',id}))[0],400)
  const segreto='s'.repeat(48)
  assert.equal(await pianifica(segreto),403)
  env.CRON_SECRET=segreto
  assert.equal(await pianifica('x'.repeat(48)),403)
  env.VERCEL_ENV='preview'
  assert.equal(await pianifica(segreto),403)
  assert.equal(rpc.length,0)
  env.VERCEL_ENV='production'
  assert.equal(await pianifica(segreto),200)
  assert.equal(rpc[0].azione,'ritira')
  assert.match(rpc[0].id,/^[a-f0-9-]{36}$/)
  assert.deepEqual(rpc[1],{azione:'esiti',esiti:[{id,esito:'ok'}]})
  assert.deepEqual(consegne[0].s,iscrizione)
  assert.equal(consegne[0].dati.categoria,'foto')
  assert.equal(consegne.length,1)
  const config=JSON.parse(readFileSync(join(__dirname,'../../../vercel.json'),'utf8'))
  assert.deepEqual(config.schedules['artecna-push'],{path:'/api/notifiche',requestMethod:'GET',schedule:'*/15 * * * *'})
})
test('Registri · selezione separata sul dispositivo, disponibilità e conteggi solo dal servizio',async()=>{
  const {rpc,invia,esiti}=ambiente()
  for (const canali of [['interventi'],['manutenzioni'],['agenda','interventi','manutenzioni']]) {
    const extra={interventi:canali.includes('interventi')?1:0,manutenzioni:canali.includes('manutenzioni')?2:0}
    esiti.salva={ok:true,attivo:true,registri:true,titolare:false,categorie:canali,extra,numero:extra.interventi+extra.manutenzioni}
    const [stato,dati]=await invia({azione:'salva',iscrizione,categorie:[...canali,canali[0]],registri:false,extra:{interventi:50}})
    assert.equal(stato,200)
    assert.deepEqual(dati,{...esiti.salva,chiave:'pubblica'})
    assert.deepEqual(rpc.at(-1).categorie,canali)
    assert.equal(rpc.at(-1).utente,account)
    assert.equal(rpc.at(-1).registri,undefined)
    assert.equal(rpc.at(-1).extra,undefined)
  }
  esiti.salva={ok:false,errore:'negato'}
  assert.equal((await invia({azione:'salva',iscrizione,registri:true,categorie:['manutenzioni']}))[0],403)
  esiti.stato={ok:true,attivo:true,registri:false,categorie:['agenda']}
  assert.equal((await invia({azione:'stato',iscrizione,registri:true}))[1].registri,false)
})

test('Registri · alla consegna passano solo categoria, id tecnico e contatore',async()=>{
  const {pianifica,esiti,env,consegne}=ambiente()
  env.CRON_SECRET='z'.repeat(48)
  for(const categoria of ['interventi','manutenzioni','riepilogo']){
    esiti.ritira={ok:true,invii:[{id,iscrizione,categoria,numero:2,cliente:'Prova',telefono:'0000',lavoro:'Manutenzione'}]}
    assert.equal(await pianifica(env.CRON_SECRET),200)
    assert.deepEqual({...consegne.at(-1).dati},{id,categoria,numero:2})
  }
})
