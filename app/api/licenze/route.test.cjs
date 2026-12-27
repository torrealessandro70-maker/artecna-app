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
const origin='https://app.example.invalid'
const account='11111111-1111-4111-8111-111111111111'
const utente='22222222-2222-4222-8222-222222222222'
const auth={authorization:'Bearer sessione-sintetica-di-prova'}

function ambiente(){
  const api={},chiamate=[]
  const env={SUPABASE_SERVICE_ROLE_KEY:'server-di-prova',VERCEL_ENV:'production'}
  const fetch=async(url,params)=>{
    const percorso=new URL(url).pathname
    chiamate.push(percorso)
    assert.equal(params.headers.apikey,env.SUPABASE_SERVICE_ROLE_KEY)
    if(percorso==='/auth/v1/user'){
      if(params.headers.Authorization!==auth.authorization)return Response.json({}, {status:401})
      return Response.json({id:account,user_metadata:{id:utente}})
    }
    assert.equal(percorso,'/rest/v1/rpc/artecna_licenze_v1')
    assert.equal(params.headers.Authorization,'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY)
    const {p}=JSON.parse(params.body)
    chiamate.push(p)
    if(p.azione==='titolare')return Response.json({ok:true,titolare:p.utente===account})
    return Response.json({ok:true,scadenza:null})
  }
  runInNewContext(codice,{exports:api,require:x=>x==='server-only'?{}:require(x),fetch,process:{env},AbortSignal})
  const invia=async(corpo,headers={})=>{
    const risposta=await api.POST(new NextRequest(origin+'/api/licenze',{
      method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(corpo),
    }))
    assert.match(risposta.headers.get('cache-control'),/no-store/)
    const testo=await risposta.text()
    assert(!testo.includes('server-di-prova'))
    return {status:risposta.status,dati:JSON.parse(testo),cookie:risposta.headers.get('set-cookie')}
  }
  return {invia,env,chiamate}
}

test('Licenze · azioni amministrative con identità verificata e origine vincolata',async()=>{
  const {invia,chiamate}=ambiente()
  for(const azione of ['titolare','elenco','crea','statoLicenza','statoDispositivo','rinnova','sostituisci']){
    assert.equal((await invia({azione,utente:account})).status,401)
    assert.equal((await invia({azione},{...auth,origin:'https://altro.invalid'})).status,403)
    assert.equal((await invia({azione},{...auth,'content-type':'text/plain'})).status,400)
  }
  assert.equal(chiamate.length,0)
  assert.equal((await invia({azione:'elenco'},{authorization:'Bearer sessione-di-prova-scaduta'})).status,401)
  const r=await invia({azione:'elenco',utente,id:utente,altro:'campo ignorato'},auth)
  assert.equal(r.status,200)
  assert.deepEqual(chiamate.at(-1),{azione:'elenco',utente:account})
})

test('Licenze · attivazione legata al cookie sicuro, solo impronte in archivio',async()=>{
  const {invia,chiamate}=ambiente()
  const avvio=await invia({azione:'verifica',utente:account})
  assert.equal(avvio.dati.errore,'attivazione')
  for(const flag of ['Secure','HttpOnly','SameSite=strict','Path=/'])assert(avvio.cookie.includes(flag))
  const cookie=avvio.cookie.split(';')[0]
  assert.match(cookie,/^__Host-artecna-licenza=[0-9a-f]{64}$/)
  assert.equal((await invia({azione:'attiva'})).dati.errore,'cookie')
  assert.equal(chiamate.length,0)
  const nuova={azione:'crea',nome:'Prova',giorni:15,limite:1}
  const a=await invia(nuova,auth)
  const b=await invia(nuova,auth)
  assert.notEqual(a.dati.codice,b.dati.codice)
  const origine=chiamate.at(-1)
  assert.match(origine.hashCodice,/^[a-f0-9]{64}$/)
  assert.equal(origine.codice,undefined)
  const r=await invia({azione:'attiva',nome:'PC',codice:b.dati.codice.toLowerCase(),utente:account},{cookie})
  assert.equal(r.status,200)
  const attiva=chiamate.at(-1)
  assert.equal(attiva.utente,undefined)
  assert.equal(attiva.hashCodice,origine.hashCodice)
  assert(!JSON.stringify(chiamate).includes(cookie.split('=')[1]))
  await invia({azione:'verifica',hashDispositivo:account},{cookie})
  assert.deepEqual(chiamate.at(-1),{azione:'verifica',hashDispositivo:attiva.hashDispositivo})
})

test('Licenze · il titolare verificato non occupa posti, ambiente mancante o di anteprima non autorizza',async()=>{
  const {invia,env,chiamate}=ambiente()
  assert.equal((await invia({azione:'verifica'},auth)).dati.titolare,true)
  assert.deepEqual(chiamate.at(-1),{azione:'titolare',utente:account})
  env.VERCEL_ENV='preview'
  assert.equal((await invia({azione:'verifica'},auth)).status,503)
  env.VERCEL_ENV='production'
  delete env.SUPABASE_SERVICE_ROLE_KEY
  assert.equal((await invia({azione:'verifica'})).status,503)
})
