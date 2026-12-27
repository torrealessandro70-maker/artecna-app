/* eslint-disable @typescript-eslint/no-require-imports -- Collaudo locale senza accesso a Gmail. */
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {runInNewContext}=require('node:vm')
const {createHash,randomBytes,randomUUID}=require('node:crypto')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const modello=readFileSync(join(__dirname,'VerificaEmail.gs'),'utf8')
function prova(quota=5){
  const chiave=randomBytes(32).toString('hex')
  const dati={email:'prova@example.invalid',otp:'00345678',chiave,istante:Date.now(),id:randomUUID()}
  const cache=new Map(), posta=[]
  const codice=modello.replace('__IMPRONTA_MITTENTE__',createHash('sha256').update(chiave).digest('hex'))
  const invia=runInNewContext(codice+'\ndoPost',{
    Utilities:{DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},
      computeDigest:(algoritmo,x,formato)=>Array.from(new Int8Array(createHash(algoritmo).update(x,formato).digest()))},
    ContentService:{MimeType:{JSON:'json'},createTextOutput:t=>({setMimeType:()=>t})},
    CacheService:{getScriptCache:()=>({get:k=>cache.get(k),put:(k,v)=>cache.set(k,v)})},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock:()=>{}})},
    MailApp:{sendEmail:m=>posta.push(m),getRemainingDailyQuota:()=>quota},
  })
  const richiesta=p=>JSON.parse(invia({postData:{contents:JSON.stringify({...dati,...p})}}))
  return {dati,richiesta,posta}
}
test('Mittente · un solo messaggio a contenuto fisso per richiesta valida',()=>{
  const {dati,richiesta,posta}=prova()
  const esito={ok:true,id:dati.id}
  assert.deepEqual(richiesta({subject:'altro',body:'altro',cc:'altro'}),esito)
  assert.deepEqual(richiesta(),esito)
  assert.equal(posta.length,1)
  assert.deepEqual(Object.keys(posta[0]).sort(),['body','name','subject','to'])
  assert.equal(posta[0].to,dati.email)
  assert.ok(posta[0].body.includes(dati.otp))
  assert.ok(!JSON.stringify(posta).includes('altro'))
  assert.ok(!JSON.stringify(posta).includes(dati.chiave))
})
test('Mittente · credenziale assente o errata, richiesta vecchia, destinatari multipli e quota esaurita',()=>{
  const {richiesta,posta}=prova()
  for(const p of [{chiave:null},{chiave:'e'.repeat(64)},{otp:12345678},{otp:'99'},{id:'test'},
    {istante:Date.now()-130000},{email:'x@a.it,y@a.it'},{email:'x@a.it\nbcc: y@a.it'}]){
    assert.deepEqual(richiesta(p),{ok:false})
  }
  assert.equal(posta.length,0)
  assert.deepEqual(prova(0).richiesta(),{ok:false})
})
test('Mittente · prova senza codice di attivazione',()=>{
  const {dati,richiesta,posta}=prova()
  assert.equal(richiesta({prova:true}).ok,true)
  assert.equal(posta.length,1)
  assert.match(posta[0].subject,/Prova di invio/)
  assert.ok(!posta[0].body.includes(dati.otp))
})
