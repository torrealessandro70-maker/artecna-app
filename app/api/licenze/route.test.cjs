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

const email='mario.rossi@example.invalid'
const persona={nome:'Mario',cognome:'Rossi',email}
const richiesta={azione:'richiediOtp',nome:'PC',codice:'AR-'+'7'.repeat(32),email}
const browser={cookie:'__Host-artecna-licenza='+'1'.repeat(64)}
const idPersona='33333333-3333-4333-8333-333333333333'
const prova={azione:'provaEmail',id:idPersona,email}
const contratti={}
const costi={}
runInNewContext(ts.transpileModule(readFileSync(join(__dirname,'../../../lib/redditivita.ts'),'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText,{exports:costi})
runInNewContext(ts.transpileModule(readFileSync(join(__dirname,'../../../lib/abbonamenti.ts'),'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText,{exports:contratti})
function ambiente({servizio='ok',destinatario=email,identita=account,ora=Date.now(),erroreConsumi}={}){
  const api={},chiamate=[],posta=[]
  const env={ARTECNA_LICENZE_GMAIL_KEY:'a'.repeat(64),ARTECNA_LICENZE_GMAIL_ID:'x'.repeat(60),SUPABASE_SERVICE_ROLE_KEY:'server-di-prova',VERCEL_ENV:'production'}
  const fetch=async(url,params)=>{
    const percorso=new URL(url).pathname
    if(new URL(url).hostname==='script.google.com'){
      assert.equal(params.redirect,'manual')
      assert.equal(params.method,'POST')
      assert.equal(percorso,'/macros/s/'+env.ARTECNA_LICENZE_GMAIL_ID+'/exec')
      const p=JSON.parse(params.body)
      posta.push(p)
      if(servizio==='errore')throw Error('posta')
      return Response.redirect(servizio==='devia'?'https://altro.invalid/':'https://script.googleusercontent.com/res',302)
    }
    if(new URL(url).hostname==='script.googleusercontent.com'){
      assert.equal(params.method,'GET')
      assert.equal(params.body,undefined)
      assert.equal(params.headers,undefined)
      return Response.json({ok:true,id:servizio==='idErrato'?utente:posta.at(-1).id})
    }
    chiamate.push(percorso)
    assert.equal(params.headers.apikey,env.SUPABASE_SERVICE_ROLE_KEY)
    if(percorso==='/auth/v1/user'){
      if(params.headers.Authorization!==auth.authorization)return Response.json({}, {status:401})
      return Response.json({id:identita,user_metadata:{id:utente}})
    }
    if(percorso==='/rest/v1/rpc/artecna_redditivita_v1'){
      const {p}=JSON.parse(params.body)
      chiamate.push(p)
      assert.equal(params.headers.Authorization,'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY)
      return Response.json(erroreConsumi?{ok:false,errore:erroreConsumi}:
        p.azione==='salvaCosti'?{ok:true,versione:p.versione+1}:{ok:true,redditivita:{mese:'2026-12'}})
    }
    if(percorso==='/rest/v1/rpc/artecna_consumi_v2'){
      assert.equal(params.headers.Authorization,'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY)
      const {p}=JSON.parse(params.body)
      chiamate.push(p)
      if(erroreConsumi)return Response.json({ok:false,errore:erroreConsumi})
      const quota={chiave:'a:'+p.utente,stato:'blocco'}
      if(['traffico','quotaTraffico'].includes(p.azione))return Response.json({ok:true,quota})
      if(p.azione==='offerteTraffico')return Response.json({ok:true,quota,pacchetti:[],ordini:[]})
      if(p.azione==='ordinaTraffico')return Response.json({ok:true,id:p.id})
      return Response.json(p.utente===account?{ok:true}:{ok:false,errore:'negato'})
    }
    assert.equal(percorso,'/rest/v1/rpc/artecna_licenze_v2')
    assert.equal(params.headers.Authorization,'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY)
    const {p}=JSON.parse(params.body)
    chiamate.push(p)
    if(p.azione==='elenco')return Response.json(p.utente===account?
      {ok:true,persone:[{...persona,id:idPersona,email:destinatario,verificataIl:null}],licenze:[],richieste:[]}:
      {ok:false,errore:'negato'})
    if(p.azione==='richiediOtp')return Response.json({ok:true,id:p.id,scadenza:'2027-01-01',email:destinatario,pronta:true})
    if(p.azione==='titolare')return Response.json({ok:true,titolare:p.utente===account})
    return Response.json({ok:true,scadenza:null})
  }
  runInNewContext(codice,{exports:api,require:x=>x==='server-only'?{}:x==='../../../lib/abbonamenti'?contratti:x==='../../../lib/redditivita'?costi:require(x),fetch,process:{env},AbortSignal,URL,Date:{now:()=>ora}})
  const invia=async(corpo,headers={})=>{
    const risposta=await api.POST(new NextRequest(origin+'/api/licenze',{
      method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(corpo),
    }))
    assert.match(risposta.headers.get('cache-control'),/no-store/)
    const testo=await risposta.text()
    assert(!testo.includes('server-di-prova'))
    return {status:risposta.status,dati:JSON.parse(testo),cookie:risposta.headers.get('set-cookie')}
  }
  return {invia,env,chiamate,posta}
}

test('Licenze · azioni amministrative con identità verificata e origine vincolata',async()=>{
  const {invia,chiamate}=ambiente()
  for(const azione of ['titolare','elenco','crea','statoLicenza','statoDispositivo','rinnova','sostituisci','salvaPersona','associa','provaEmail']){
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

test('Redditività · lettura e tariffe solo al titolare verificato, mai conteggi dal browser',async()=>{
  const salva={azione:'salvaCosti',utente:account,versione:0,parametri:{...costi.costiIniziali}}
  for(const corpo of [salva,{azione:'redditivita',utente:account}]){
    const {invia,chiamate}=ambiente({identita:utente})
    assert.equal((await invia(corpo)).status,401)
    assert.equal((await invia(corpo,{...auth,origin:'https://altro.invalid'})).status,403)
    assert.equal((await invia(corpo,auth)).status,403)
    assert.deepEqual(chiamate.at(-1),{azione:'titolare',utente})
    assert(!chiamate.includes('/rest/v1/rpc/artecna_redditivita_v1'))
  }
  const {invia,chiamate,env}=ambiente()
  assert.equal((await invia({azione:'registraAi'},auth)).status,400)
  assert.equal((await invia({azione:'redditivita',utente,chiave:'falsa'},auth)).status,200)
  assert.deepEqual(chiamate.at(-1),{azione:'redditivita',utente:account})
  assert.equal((await invia({...salva,utente,extra:1},auth)).status,200)
  assert.deepEqual(chiamate.at(-1),salva)
  for(const modifica of [{cambio:0},{fileGB:-1},{webMille:1e10},{vercel:'2'},{chiave:'falsa'},{solIn:null},{discoGB:0.0000001}]){
    assert.equal((await invia({...salva,parametri:{...salva.parametri,...modifica}},auth)).status,400)
  }
  assert.equal((await invia({...salva,versione:-1},auth)).status,400)
  assert.equal((await ambiente({erroreConsumi:'conflittoConsumi'}).invia(salva,auth)).status,409)
  env.VERCEL_ENV='preview'
  assert.equal((await invia(salva,auth)).status,503)
})

test('Licenze · attivazione legata al cookie sicuro, solo impronte in archivio',async()=>{
  const {invia,chiamate,posta,env}=ambiente()
  const avvio=await invia({azione:'verifica',utente:account})
  assert.equal(avvio.dati.errore,'attivazione')
  for(const flag of ['Secure','HttpOnly','SameSite=strict','Path=/'])assert(avvio.cookie.includes(flag))
  const cookie=avvio.cookie.split(';')[0]
  assert.match(cookie,/^__Host-artecna-licenza=[0-9a-f]{64}$/)
  assert.equal((await invia({azione:'attiva'},{cookie})).dati.errore,'aggiorna')
  assert.equal((await invia(richiesta)).dati.errore,'cookie')
  assert.equal(chiamate.length,0)
  const nuova={azione:'crea',persona,giorni:15,limite:1}
  const a=await invia(nuova,auth)
  const b=await invia(nuova,auth)
  assert.notEqual(a.dati.codice,b.dati.codice)
  const origine=chiamate.at(-1)
  assert.match(origine.hashCodice,/^[a-f0-9]{64}$/)
  assert.equal(origine.codice,undefined)
  const r=await invia({...richiesta,codice:b.dati.codice.toLowerCase(),utente:account},{cookie})
  assert.equal(r.status,200)
  const attiva=chiamate.at(-1)
  assert.deepEqual(Object.keys(r.dati).sort(),['id','ok','scadenza'])
  assert.equal(posta.length,1)
  assert.equal(posta[0].email,email)
  assert.equal(posta[0].prova,undefined)
  assert.equal(posta[0].chiave,env.ARTECNA_LICENZE_GMAIL_KEY)
  assert.match(posta[0].otp,/^[0-9]{8}$/)
  assert.equal(attiva.otp,undefined)
  assert.equal(attiva.utente,undefined)
  assert.match(attiva.hashOtp,/^[a-f0-9]{64}$/)
  const conferma={azione:'confermaOtp',otp:posta[0].otp,id:r.dati.id}
  assert.equal((await invia(conferma,{cookie})).status,200)
  assert.equal(chiamate.at(-1).hashOtp,attiva.hashOtp)
  await invia(conferma,browser)
  assert.notEqual(chiamate.at(-1).hashOtp,attiva.hashOtp)
  assert.equal((await invia({...conferma,otp:'abc'},{cookie})).status,400)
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

test('Licenze · anagrafica obbligatoria e singolo destinatario, senza privilegi dal client',async()=>{
  const {invia,chiamate,posta}=ambiente()
  for(const x of ['','ar@a.it,al@b.it','a@b.it\nCc: c@d.it','a@b..it','Mario Rossi <a@b.it>']){
    assert.equal((await invia({azione:'salvaPersona',persona:{...persona,email:x}},auth)).status,400)
    assert.equal((await invia({...richiesta,email:x},browser)).status,400)
  }
  assert.equal((await invia({azione:'crea',giorni:365,limite:1},auth)).status,400)
  assert.equal((await invia({azione:'salvaPersona',persona:{...persona,cognome:'  '}},auth)).status,400)
  assert.equal((await invia({azione:'salvaPersona',persona:{...persona,verificata:true,email:email.toUpperCase()}},auth)).status,200)
  assert.equal(chiamate.at(-1).persona.email,email)
  assert.equal(chiamate.at(-1).persona.verificata,undefined)
  assert.equal(posta.length,0)
})

test('Licenze · errore consegna, risposta di altri o destinatario diverso annullano la richiesta',async()=>{
  for(const servizio of ['errore','devia','idErrato','emailErrata']){
    const {invia,chiamate,posta}=ambiente({servizio,destinatario:servizio==='emailErrata'?'altro@example.invalid':email})
    assert.equal((await invia(richiesta,browser)).dati.errore,'posta')
    assert.equal(chiamate.at(-1).azione,'annullaOtp')
    assert.equal(chiamate.at(-1).id,chiamate.at(-3).id)
    assert.equal(posta.length,servizio==='emailErrata'?0:1)
  }
  const {invia,env,chiamate}=ambiente()
  delete env.ARTECNA_LICENZE_GMAIL_KEY
  assert.equal((await invia(richiesta,browser)).dati.errore,'posta')
  assert.equal(chiamate.length,0)
  assert.equal((await invia({azione:'annullaOtp'},browser)).status,400)
})

test('Prova email · solo anagrafica, senza licenza, codice di verifica o scritture',async()=>{
  const {invia,posta,chiamate}=ambiente()
  const esito=await invia({...prova,email:email.toUpperCase(),prova:false,otp:'12345678',utente,
    cc:'terzi@example.invalid',testo:'altro',nome:'esempio'},auth)
  assert.equal(esito.status,200)
  assert.deepEqual(esito.dati,{ok:true})
  assert.equal(esito.cookie,null)
  assert.deepEqual(chiamate.filter(x=>typeof x==='object'),[{azione:'elenco',utente:account}])
  assert.equal(posta.length,1)
  assert.deepEqual(Object.keys(posta[0]).sort(),['chiave','email','id','istante','otp','prova'])
  assert.equal(posta[0].prova,true)
  assert.equal(posta[0].otp,'00000000')
  assert.equal(posta[0].email,email)
  assert.match(posta[0].id,/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/)
})

test('Prova email · destinatario obsoleto o sconosciuto, sessione non titolare e configurazione assente',async()=>{
  const altro=ambiente({identita:utente})
  assert.equal((await altro.invia({...prova,utente:account},auth)).status,403)
  assert.equal(altro.posta.length,0)
  const {invia,posta,env}=ambiente()
  assert.equal((await invia({...prova,id:utente},auth)).status,404)
  assert.equal((await invia({...prova,id:'x'},auth)).status,400)
  assert.equal((await invia({...prova,email:email+',dest@example.invalid'},auth)).status,400)
  assert.equal((await invia({...prova,email:'nuova@example.invalid'},auth)).dati.errore,'emailCambiata')
  env.VERCEL_ENV='preview'
  assert.equal((await invia(prova,auth)).status,503)
  env.VERCEL_ENV='production'
  delete env.ARTECNA_LICENZE_GMAIL_KEY
  assert.equal((await invia(prova,auth)).dati.errore,'mittente')
  assert.equal(posta.length,0)
})

test('Prova email · risposta incerta senza secondo tentativo o richiesta di attivazione',async()=>{
  for(const servizio of ['errore','devia','idErrato']){
    const {invia,posta,chiamate}=ambiente({servizio})
    const esito=await invia(prova,auth)
    assert.equal(esito.status,503)
    assert.deepEqual(esito.dati,{ok:false,errore:'provaIncerta'})
    assert.equal(posta.length,1)
    assert.deepEqual(chiamate.filter(x=>typeof x==='object'),[{azione:'elenco',utente:account}])
  }
})

test('Prova email · stessa chiave di deduplicazione nel minuto, distinta per email e finestra',async()=>{
  async function chiave(ora,destinatario=email){
    const {invia,posta}=ambiente({ora,destinatario})
    await invia({...prova,email:destinatario},auth)
    return posta[0].id
  }
  assert.equal(await chiave(61000),await chiave(119999))
  assert.notEqual(await chiave(61000),await chiave(120000))
  assert.notEqual(await chiave(61000),await chiave(61000,'seconda@example.invalid'))
})

test('Consumi · identità dal server e parametri ammessi, nessuna scrittura anonima',async()=>{
  const {invia,chiamate}=ambiente({identita:utente})
  const misura={azione:'traffico',id:idPersona,byte:450}
  for(const azione of ['consumi','limitiConsumi','associaConsumi','traffico','quotaTraffico','offerteTraffico',
    'ordinaTraffico','creaPacchetto','statoPacchetto','esitoOrdine']){
    assert.equal((await invia({azione})).status,401)
    assert.equal((await invia({azione},{...auth,origin:'https://altro.invalid'})).status,403)
  }
  assert.equal((await invia({azione:'consumi',utente:account},auth)).status,403)
  const risposta=await invia({...misura,utente:account,mese:'2020-01',account},auth)
  assert.equal(risposta.status,200)
  assert.equal(risposta.dati.quota.chiave,'a:'+utente)
  assert.equal(chiamate.at(-2),'/rest/v1/rpc/artecna_consumi_v2')
  assert.deepEqual(chiamate.at(-1),{...misura,utente})
  for(const byte of [null,0,1.1,-1,2**30+1,'17'])
    assert.equal((await invia({...misura,byte},auth)).status,400)
  assert.equal((await invia({...misura,id:'abc'},auth)).status,400)
})

test('Consumi · limiti facoltativi, versioni e collegamenti espliciti del titolare',async()=>{
  const {invia,chiamate}=ambiente()
  const limiti={azione:'limitiConsumi',chiave:'p:'+idPersona,traffico:1500,spazio:null,versione:0}
  assert.equal((await invia({...limiti,utente,attiva:true},auth)).status,200)
  assert.deepEqual(chiamate.at(-1),{...limiti,utente:account})
  for(const invalido of [{traffico:0},{spazio:-1},{spazio:1e15+1},{spazio:'35'},{versione:-1},{chiave:'z:'+account},{traffico:undefined}]){
    assert.equal((await invia({...limiti,...invalido},auth)).status,400)
  }
  const link={azione:'associaConsumi',account:utente,persona:idPersona,precedente:null}
  assert.equal((await invia(link,auth)).status,200)
  assert.deepEqual(chiamate.at(-1),{...link,utente:account})
  for(const invalido of [{persona:null},{account:'test'},{precedente:idPersona},{precedente:undefined}])
    assert.equal((await invia({...link,...invalido},auth)).status,400)
  assert.equal((await invia({...link,persona:null,precedente:idPersona},auth)).status,200)
})

test('Traffico · modalità restrittive solo con limite, compatibilità con il client precedente',async()=>{
  const {invia,chiamate}=ambiente()
  const limiti={azione:'limitiConsumi',chiave:'a:'+utente,spazio:null,traffico:5e9,versione:0}
  for(const modalita of ['avviso','parziale','blocco']){
    const r=await invia({...limiti,modalita,extra:4e9,limiteEffettivo:9e9,utente},auth)
    assert.equal(r.status,200)
    assert.deepEqual(chiamate.at(-1),{...limiti,modalita,utente:account})
    assert.equal((await invia({...limiti,modalita,traffico:null},auth)).status,modalita==='avviso'?200:400)
  }
  for(const modalita of ['',null,false,'BLOCCO',['parziale'],'altro'])
    assert.equal((await invia({...limiti,modalita},auth)).status,400)
  assert.equal((await invia(limiti,auth)).status,200)
  assert.deepEqual(chiamate.at(-1),{...limiti,utente:account})
})

const ordine={azione:'ordinaTraffico',id:account,pacchetto:idPersona,versione:1,chiave:'a:'+utente}
const pacchetto={azione:'creaPacchetto',id:idPersona,byte:10**12,centesimi:100000000}
const statoPacchetto={azione:'statoPacchetto',id:idPersona,attivo:false,versione:1}
const esitoOrdine={azione:'esitoOrdine',id:account,chiave:'p:'+idPersona,stato:'accreditato'}

test('Traffico · l’impresa vede la propria quota e può ordinare anche sotto blocco',async()=>{
  const {invia,chiamate,posta}=ambiente({identita:utente})
  const ignorati={utente:account,richiedente:account,persona:idPersona,titolare:true,stato:'accreditato',byte:5000,centesimi:1}
  for(const azione of ['quotaTraffico','offerteTraffico']){
    const r=await invia({...ignorati,azione,chiave:'p:'+idPersona},auth)
    assert.equal(r.status,200)
    assert.deepEqual(chiamate.at(-1),{azione,utente})
    assert.deepEqual(r.dati.quota,{chiave:'a:'+utente,stato:'blocco'})
    if(azione==='offerteTraffico'){
      assert.deepEqual(r.dati.pacchetti,[])
      assert.deepEqual(r.dati.ordini,[])
    }
  }
  for(let n=0;n<2;n++){
    const r=await invia({...ignorati,...ordine},auth)
    assert.equal(r.status,200)
    assert.deepEqual(chiamate.at(-1),{...ordine,utente})
    assert.deepEqual(r.dati,{ok:true,id:ordine.id})
  }
  for(const richiesta of [pacchetto,statoPacchetto,esitoOrdine]){
    const r=await invia({...richiesta,utente:account,titolare:true},auth)
    assert.equal(r.status,403)
    assert.deepEqual(chiamate.at(-1),{...richiesta,utente})
  }
  assert.equal(posta.length,0)
})

test('Traffico · il titolare gestisce il catalogo e l’esito senza poter alterare un ordine esistente',async()=>{
  const {invia,chiamate}=ambiente()
  for(const richiesta of [pacchetto,{...pacchetto,byte:1,centesimi:1},statoPacchetto,
    {...statoPacchetto,attivo:true},esitoOrdine,{...esitoOrdine,stato:'annullato'}]){
    const r=await invia({byte:99,centesimi:12,mese:'2026-01',richiedente:utente,...richiesta},auth)
    assert.equal(r.status,200)
    assert.deepEqual(chiamate.at(-1),{...richiesta,utente:account})
  }
})

test('Traffico · con dati invalidi la richiesta si ferma prima della RPC',async()=>{
  const {invia,chiamate}=ambiente()
  const casi=[
    [ordine,[{chiave:'a:12'},{pacchetto:'a'},{versione:0},{versione:1.5},{versione:2147483648}]],
    [pacchetto,[{byte:'1'},{byte:0},{byte:1e12+1},{centesimi:0},{centesimi:100000001},{centesimi:2.5}]],
    [statoPacchetto,[{versione:0},{versione:2147483647},{attivo:1},{attivo:undefined}]],
    [esitoOrdine,[{chiave:'x:'+idPersona},{stato:'attesa'},{stato:null}]],
  ]
  for(const [dati,errori] of casi){
    for(const invalido of [...errori,{id:'abc'},{id:null}]){
      assert.equal((await invia({...dati,...invalido},auth)).status,400)
      assert.equal(chiamate.at(-1),'/auth/v1/user')
    }
  }
  assert.ok(chiamate.every(x=>x==='/auth/v1/user'))
})

test('Traffico · errori operativi distinti, nessuna ripetizione automatica dell’ordine',async()=>{
  for(const errore of ['ordineAperto','limiteAssente','extraAttivo','conflittoConsumi']){
    const {invia,chiamate}=ambiente({erroreConsumi:errore})
    const r=await invia(ordine,auth)
    assert.equal(r.status,409)
    assert.deepEqual(r.dati,{ok:false,errore})
    assert.equal(chiamate.filter(x=>typeof x==='object').length,1)
  }
})

const piano={azione:'salvaPiano',codice:'base',versione:1,attivo:true,mensile:2999,annuale:null,
  spazio:1e9,traffico:2e9,moduli:['creaPreventivo','agenda']}
const assegnazione={azione:'assegnaPiano',chiave:'p:'+idPersona,versione:0,codice:'professional',
  versionePiano:2,periodicita:'annuale',modalita:'parziale',rinnovo:false}
const rimozione={azione:'rimuoviPiano',chiave:'a:'+utente,versione:3}
test('Abbonamenti · sessione obbligatoria e attore verificato sul server per tutte le modifiche',async()=>{
  for(const dati of [piano,assegnazione,rimozione]){
    const {invia,chiamate}=ambiente({identita:utente})
    assert.equal((await invia(dati)).status,401)
    assert.equal((await invia({...dati,utente:account,titolare:true},auth)).status,403)
    assert.deepEqual(chiamate.at(-1),{...dati,utente})
  }
})
test('Abbonamenti · listino, rinnovo e rimozione senza prezzi o scadenze suggerite dal chiamante',async()=>{
  const {invia,chiamate,posta}=ambiente()
  for(const dati of [piano,{...piano,attivo:false,mensile:null,moduli:[]},{...piano,codice:'premium',mensile:0,annuale:1e8},
    assegnazione,{...assegnazione,rinnovo:true,versione:3,periodicita:'mensile'},rimozione]){
    const r=await invia({scadenza:'2099-12-31',utente,centesimi:1,moduli:[],traffico:8,spazio:42,...dati},auth)
    assert.equal(r.status,200)
    assert.deepEqual(chiamate.at(-1),{...dati,utente:account})
  }
  assert.equal(posta.length,0)
})
test('Abbonamenti · scarta listini ambigui e variazioni non valide prima di contattare il registro',async()=>{
  const {invia,chiamate}=ambiente()
  for(const [dati,errori] of [
    [piano,[{moduli:['creaPos','creaPos']},{moduli:['toString']},{moduli:['__proto__']},{moduli:[null]},
      {codice:'altro'},{attivo:1},{mensile:null},{annuale:1e8+1},{mensile:123.45},{mensile:-1},
      {moduli:undefined},{versione:0},{spazio:0},{traffico:1e15+1},{traffico:'5'},{annuale:undefined}]],
    [assegnazione,[{rinnovo:'false'},{modalita:'si'},{codice:'Base'},{versionePiano:0},{periodicita:'illimitato'},{chiave:'a:12'}]],
    [rimozione,[{versione:0},{chiave:'x:'+idPersona}]],
  ]){
    for(const invalido of [...errori,{versione:null},{versione:1.5}]){
      assert.equal((await invia({...dati,...invalido},auth)).status,400)
      assert.equal(chiamate.at(-1),'/auth/v1/user')
    }
  }
})
