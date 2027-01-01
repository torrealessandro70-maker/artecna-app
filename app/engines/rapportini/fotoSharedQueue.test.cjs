/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test'),assert=require('node:assert/strict')
const {indexedDBFixture,loader,hookHarness,nodes,text,flush,id,webcrypto}=require('./fotoQueueHarness.cjs')
const load=loader(),{factoryFotoIdentita,nomeLockFoto,lockFotoIdentita}=load('identitaCodaFoto.ts')
const {RepositoryCodaFotoIndexedDB}=load('codaFotoIndexedDB.ts'),{CodaFotoRapportinoV1}=load('fotoRapportinoV1.ts'),{FotoRapportinoQueue}=load('fotoRapportinoQueue.ts'),{creaTrasportoHttpFotoV1}=load('trasportoHttpFotoV1.ts')
const ctx={cantiere_id:id(1),data:'2026-11-09',rapportino_id:null},saved={...ctx,rapportino_id:id(2)},desktop={canale:'desktop',soggettoId:id(3)},portale={canale:'portale',soggettoId:id(3)},blob=()=>new Blob(['photo-fixture'],{type:'image/jpeg'}),lock=fn=>fn()
const finalized=f=>({versione_contratto:1,rapportino_id:f.contesto.rapportino_id,allegato:{allegato_id:id(7),chiave_client_allegato:f.chiave_client_allegato,mime_type:f.mime_type,byte_size:f.byte_size,stato:'finalizzato'}})
async function setup(db,identity=desktop,transport={ritentaFoto:async f=>finalized(f)}){const repo=await RepositoryCodaFotoIndexedDB.apri(factoryFotoIdentita(db.factory,identity)),core=new CodaFotoRapportinoV1(repo,webcrypto);return{repo,core,queue:new FotoRapportinoQueue(core,lock,transport)}}
for(const [a,b]of [[portale,{...portale,soggettoId:id(4)}],[desktop,{...desktop,soggettoId:id(4)}],[desktop,portale]])test('Queue identity isolation '+a.canale+'/'+a.soggettoId+' vs '+b.canale+'/'+b.soggettoId,async()=>{const db=indexedDBFixture(),x=await setup(db,a),y=await setup(db,b);await x.queue.aggiungi(blob(),ctx);assert.equal((await y.queue.inizializza(ctx)).length,0);assert.equal(new Set(db.opened).size,2)})
test('Same Desktop scope is stable; different site/date/Rapportino stay isolated',async()=>{const db=indexedDBFixture(),a=await setup(db),b=await setup(db);const f=await a.queue.aggiungi(blob(),saved);assert.equal((await b.queue.inizializza(saved))[0].chiave_client_allegato,f.chiave_client_allegato);for(const c of [{...saved,cantiere_id:id(9)},{...saved,data:'2026-11-10'},{...saved,rapportino_id:id(8)}])assert.equal((await b.queue.elenca(c)).length,0);assert.equal(nomeLockFoto(desktop,ctx),nomeLockFoto(desktop,saved));assert.notEqual(nomeLockFoto(desktop,ctx),nomeLockFoto(desktop,{...ctx,data:'2026-11-10'}));assert.notEqual(nomeLockFoto(desktop,ctx),nomeLockFoto(desktop,{...ctx,cantiere_id:id(9)}))})
test('Historical Mobile database v1 and lock remain byte-identical; records reused without migration',async()=>{const db=indexedDBFixture(),old=await RepositoryCodaFotoIndexedDB.apri(load('fotoMobileQueue.ts').factoryFotoOperaio(db.factory,id(3))),core=new CodaFotoRapportinoV1(old,webcrypto),f=await core.aggiungi(blob(),saved);old.chiudi();const next=await setup(db,portale);assert.equal((await next.queue.inizializza(saved))[0].chiave_client_allegato,f.chiave_client_allegato);assert.equal(await(await next.queue.elenca(saved))[0].blob.text(),'photo-fixture');assert(db.opened.every(n=>n==='artecna-rapportino-foto-v1-operaio-'+id(3)));assert.equal(nomeLockFoto(portale,ctx),'artecna-foto-mobile-'+id(3));assert(!JSON.stringify(db.opened).includes('Bearer'))})
test('IndexedDB reload, association and interrupted upload preserve key/hash/Blob without automatic retry',async()=>{const db=indexedDBFixture(),a=await setup(db),f=await a.queue.aggiungi(blob(),ctx);await a.queue.inizializza(saved);await a.core.cambiaStato(f.chiave_client_allegato,'caricamento');a.queue.disattiva();await a.queue.quandoInattiva();a.repo.chiudi();let sent=0;const b=await setup(db,desktop,{ritentaFoto:async()=>{sent++;throw Error('network')}}),rows=await b.queue.inizializza(saved);assert.equal(sent,0);assert.equal(rows[0].stato,'errore');assert.equal(rows[0].sha256,f.sha256);assert.equal(await rows[0].blob.text(),await f.blob.text());await assert.rejects(()=>b.queue.invia(f.chiave_client_allegato,saved));assert.equal((await b.queue.elenca(saved))[0].stato,'errore');assert.equal(sent,1)})
test('Queue keeps bytes until confirmed finalization; cleanup only after completion',async()=>{const db=indexedDBFixture();let fail=true;const a=await setup(db,desktop,{ritentaFoto:async f=>{if(fail)throw Error('ambiguous');return finalized(f)}}),f=await a.queue.aggiungi(blob(),saved);await assert.rejects(()=>a.queue.invia(f.chiave_client_allegato,saved));await a.core.pulisciCompletate();assert.equal((await a.queue.elenca(saved)).length,1);fail=false;await a.queue.invia(f.chiave_client_allegato,saved);assert.equal((await a.queue.elenca(saved))[0].stato,'completata');await assert.rejects(()=>a.queue.invia(f.chiave_client_allegato,saved));await a.core.pulisciCompletate();assert.equal((await a.queue.elenca(saved)).length,0)})
test('Deactivate during upload drains in-flight persistence before DB close',async()=>{const db=indexedDBFixture();let release;const a=await setup(db,desktop,{ritentaFoto:f=>new Promise(r=>{release=()=>r(finalized(f))})}),f=await a.queue.aggiungi(blob(),saved),send=a.queue.invia(f.chiave_client_allegato,saved);await attendi('inizio invio',()=>release);a.queue.disattiva();let closed=false;const drained=a.queue.quandoInattiva().then(()=>{a.repo.chiudi();closed=true});assert.equal(closed,false);await assert.rejects(()=>a.queue.aggiungi(blob(),saved));release();await send;await drained;const b=await setup(db);assert.equal((await b.queue.elenca(saved))[0].stato,'completata')})
test('Desktop Web Lock contention fails closed; other user/context has a distinct lock',async()=>{const calls=[],load=loader({globals:{navigator:{locks:{request:async(n,o,fn)=>{calls.push(n);assert(o.ifAvailable);return fn(null)}}}}}),lockIdentity=load('identitaCodaFoto.ts').lockFotoIdentita;let ran=false;await assert.rejects(()=>lockIdentity(desktop,saved)(async()=>{ran=true}));assert.equal(ran,false);assert.equal(calls[0],nomeLockFoto(desktop,saved));assert.notEqual(calls[0],nomeLockFoto({...desktop,soggettoId:id(4)},saved));assert.notEqual(calls[0],nomeLockFoto(portale,saved));assert.equal(typeof lockFotoIdentita,'function')})
for(const status of [401,403,503])test('Desktop HTTP '+status+' never falls back to Mobile or loses queue',async()=>{const requests=[],transport=creaTrasportoHttpFotoV1('/api/rapportino/foto',async(u,o)=>{requests.push(o);return Response.json({codice:'identita'},{status})},async()=> 'desktop-token'),a=await setup(indexedDBFixture(),desktop,transport),f=await a.queue.aggiungi(blob(),saved);await assert.rejects(()=>a.queue.invia(f.chiave_client_allegato,saved),e=>e.status===status);assert.equal(requests[0].headers.Authorization,'Bearer desktop-token');assert.equal(requests[0].credentials,'omit');assert(!('Cookie'in requests[0].headers));assert(!/pin|sessione|operaio/i.test(requests[0].headers['x-artecna-foto']));assert.equal((await a.queue.elenca(saved))[0].stato,'errore')})
test('Desktop upload network error then explicit retry preserves exact metadata/body; empty token never sends',async()=>{const sent=[];let fail=true;const transport=creaTrasportoHttpFotoV1('/api/rapportino/foto',async(u,o)=>{sent.push(o);if(fail)throw Error('network');const p=JSON.parse(o.headers['x-artecna-foto']);return Response.json(finalized({contesto:{rapportino_id:p.rapportino_id},...p}))},async()=> 'token'),a=await setup(indexedDBFixture(),desktop,transport),f=await a.queue.aggiungi(blob(),saved);await assert.rejects(()=>a.queue.invia(f.chiave_client_allegato,saved));fail=false;await a.queue.invia(f.chiave_client_allegato,saved);assert.equal(sent[0].headers['x-artecna-foto'],sent[1].headers['x-artecna-foto']);assert.equal(await sent[0].body.text(),await sent[1].body.text());let calls=0;const empty=creaTrasportoHttpFotoV1('/api/rapportino/foto',async()=>{calls++;throw Error('must not send')},async()=> '');await assert.rejects(()=>empty.caricaFoto(f),e=>e.status===401);assert.equal(calls,0)})
test('Desktop HTTP existing list and private image reuse certified routes with Bearer only',async()=>{const requests=[],row={allegato_id:id(7),foto_cantiere_id:id(8),rapportino_id:id(2),mime_type:'image/jpeg',byte_size:blob().size},t=creaTrasportoHttpFotoV1('/api/rapportino/foto',async(u,o)=>{requests.push({u,o});assert.equal(o.headers.Authorization,'Bearer token');assert(!('cookie'in o.headers));return u.includes('/download?')?new Response(blob()):Response.json({versione_contratto:1,rapportino_id:id(2),allegati:[row]})},async()=> 'token'),signal=new AbortController().signal;const list=await t.elencaFoto(id(2),signal);assert.equal(list[0].allegato_id,id(7));assert.equal(await(await t.leggiFoto(list[0],signal)).text(),'photo-fixture');assert.equal(requests.length,3);assert(requests.every(r=>r.o.signal===signal&&r.o.credentials==='omit'));assert(requests.at(-1).u.startsWith('/api/desktop/foto/download?'));assert.equal(creaTrasportoHttpFotoV1('/api/rapportino/foto').elencaFoto,undefined)})

function uiFixture(transport){const db=indexedDBFixture(),events=[],Image=class{naturalWidth=10;naturalHeight=10;set src(v){queueMicrotask(()=>this.onload())}},globals={indexedDB:db.factory,Image,navigator:{locks:{request:async(n,o,fn)=>fn({name:n})}},window:{addEventListener(){},removeEventListener(){}}};const props={identita:desktop,contesto:saved,disabled:false,trasporto:transport,onBusyChange:b=>events.push(b)};const h=hookHarness('../../components/FotoRapportinoQueueV1.tsx',props,{globals});return{h,db,events}}
const button=(h,label)=>nodes(h.render()).find(n=>n.type==='button'&&text(n)===label)
test('Photo list validates IDs in their separate table namespaces without inventing cross-table uniqueness',async()=>{const row={allegato_id:id(7),foto_cantiere_id:id(8),rapportino_id:id(2),mime_type:'image/jpeg',byte_size:5},other={...row,allegato_id:id(8),foto_cantiere_id:id(9)};let rows=[row,other];const t=creaTrasportoHttpFotoV1('/api/rapportino/foto',async()=>Response.json({versione_contratto:1,rapportino_id:id(2),allegati:rows}),async()=> 'token'),signal=new AbortController().signal;assert.equal((await t.elencaFoto(id(2),signal)).length,2);for(const duplicate of [{...other,allegato_id:row.allegato_id},{...other,foto_cantiere_id:row.foto_cantiere_id}]){rows=[row,duplicate];await assert.rejects(()=>t.elencaFoto(id(2),signal),/incoerente/)}})
// La durata delle transazioni IndexedDB e della lettura del Blob varia con il carico.
// Attendi lo stato osservabile richiesto, senza ripetere alcuna azione utente.
async function attendi(fase, osserva) {
  const fine = Date.now() + 5000
  for (;;) {
    const valore = osserva()
    if (valore) return valore
    assert(Date.now() < fine, 'Stato non raggiunto: ' + fase)
    await flush()
  }
}
function inputPronto(h) {
  return attendi('selezione foto disponibile', () => nodes(h.render()).find(n => n.type === 'input' && n.props.disabled === false))
}
function azionePronta(h, label) {
  return attendi(label, () => {
    const b = button(h, label)
    return b && !b.props.disabled && b
  })
}

test('Shared UI: select file, persisted preview, error, explicit retry and completed status',async()=>{
  let fail=true
  const {h,events}=uiFixture({ritentaFoto:async f=>{if(fail)throw Error('network');return finalized(f)}})
  const input=await inputPronto(h), event={target:{files:[blob()],value:'file.jpg'}}
  input.props.onChange(event)
  assert.equal(event.target.value,'')
  assert(text(h.render()).includes('Conservazione in coda'))
  const invia=await azionePronta(h,'Invia foto')
  assert(text(h.render()).includes('In attesa'))
  assert(nodes(h.render()).some(n=>typeof n.type==='function'&&n.props.blob instanceof Blob))
  invia.props.onClick()
  const retry=await azionePronta(h,'Riprova invio')
  assert(text(h.render()).includes('Errore'))
  fail=false
  retry.props.onClick()
  await attendi('invio completato',()=>text(h.render()).includes('Completata'))
  assert.deepEqual(events,[true,false,true,false,true,false])
  h.unmount()
})
test('Shared UI reload recovers persisted queue; existing finalized list and list retry render',async()=>{
  const row={allegato_id:id(7),foto_cantiere_id:id(8),rapportino_id:id(2),mime_type:'image/jpeg',byte_size:5}
  let fail=true
  const transport={ritentaFoto:async f=>finalized(f),elencaFoto:async()=>{if(fail)throw Error('read');return[row]},leggiFoto:async()=>blob()}
  const {h,db}=uiFixture(transport)
  const input=await inputPronto(h)
  input.props.onChange({target:{files:[blob()],value:'x'}})
  await azionePronta(h,'Invia foto')
  const retry=await azionePronta(h,'Riprova elenco foto')
  fail=false
  retry.props.onClick()
  await attendi('lettura elenco completata',()=>text(h.render()).includes('Foto salvata'))
  h.unmount()
  await attendi('archivio chiuso',()=>db.closed.length)
  const q=await setup(db)
  assert.equal((await q.queue.inizializza(saved)).length,1)
  assert.equal((await q.queue.elenca(saved))[0].stato,'pronta')
})
test('Shared UI unmount while upload pending preserves finalization and releases busy state safely',async()=>{
  let release
  const {h,db,events}=uiFixture({ritentaFoto:f=>new Promise(r=>{release=()=>r(finalized(f))})})
  const input=await inputPronto(h)
  input.props.onChange({target:{files:[blob()],value:'x'}})
  const invia=await azionePronta(h,'Invia foto')
  invia.props.onClick()
  await attendi('inizio invio',()=>release)
  const closes=db.closed.length
  h.unmount()
  assert.equal(db.closed.length,closes)
  release()
  await attendi('chiusura dopo finalizzazione',()=>db.closed.length>closes)
  assert.equal(events.at(-1),false)
  const q=await setup(db)
  assert.equal((await q.queue.inizializza(saved))[0].stato,'completata')
})

test('Desktop wrapper uses real subject, refreshes Bearer and rejects cross-user token reuse/logout',async()=>{let session={user:{id:id(3)},access_token:'jwt-A'},authChanged,unsubscribed=false;const requests=[],client={auth:{onAuthStateChange(fn){authChanged=fn;return{data:{subscription:{unsubscribe(){unsubscribed=true}}}}},async getSession(){return{data:{session},error:null}}}},h=hookHarness('../../components/FotoRapportinoDesktopV1.tsx',{contesto:saved,disabled:false,onBusyChange(){}},{stubs:{'../../lib/supabaseClient':{supabase:client},'./FotoRapportinoQueueV1':{default:'queue-view'}},globals:{fetch:async(u,o)=>{requests.push(o);return Response.json(finalized({contesto:saved,...JSON.parse(o.headers['x-artecna-foto'])}))}}});h.render();await flush();const view=h.render();assert.equal(view.type,'queue-view');assert.deepEqual(JSON.parse(JSON.stringify(view.props.identita)),desktop);const transport=view.props.trasporto,a=await setup(indexedDBFixture()),f=await a.queue.aggiungi(blob(),saved);session={...session,access_token:'jwt-refreshed'};authChanged('TOKEN_REFRESHED',session);await transport.caricaFoto(f);assert.equal(requests[0].headers.Authorization,'Bearer jwt-refreshed');session={user:{id:id(4)},access_token:'jwt-B'};await assert.rejects(()=>transport.caricaFoto(f),e=>e.status===401);assert.equal(requests.length,1);authChanged('SIGNED_OUT',null);assert(text(h.render()).includes('sessione Desktop autenticata necessaria'));h.unmount();assert(unsubscribed)})
test('Mobile wrapper retains portal identity, cookie transport and no Desktop Bearer provider',async()=>{const requests=[],h=hookHarness('../../components/FotoRapportinoMobileV1.tsx',{operaioId:id(3),contesto:saved,disabled:false},{stubs:{'./FotoRapportinoQueueV1':{default:'queue-view'}},globals:{fetch:async(u,o)=>{requests.push(o);return Response.json(finalized({contesto:saved,...JSON.parse(o.headers['x-artecna-foto'])}))}}}),view=h.render();assert.deepEqual(JSON.parse(JSON.stringify(view.props.identita)),portale);assert.equal(view.props.trasporto.elencaFoto,undefined);const q=await setup(indexedDBFixture()),f=await q.queue.aggiungi(blob(),saved);await view.props.trasporto.caricaFoto(f);assert.equal(requests[0].credentials,'same-origin');assert.equal(requests[0].headers.Authorization,undefined)})
test('Desktop editor blocks close while photo busy, preserves writer and resumes close afterwards',async()=>{let closed=0;const calls=[],client={auth:{getSession:async()=>({data:{session:{access_token:'jwt'}}})},rpc:async(name,args)=>{calls.push({name,args});return{error:null,data:{versione_lettura:2,...ctx,presente:false,versione_prestazioni:null,dettaglio:null}}}},h=hookHarness('../../components/RapportinoDesktopEditorV1.tsx',{cantiereId:id(1),data:ctx.data,operai:[],onClose(){closed++},onSaved(){},onLegacy(){}},{stubs:{'../../lib/supabaseClient':{supabase:client},'../design/IconaApp':{IconaApp:'icona'},'./FotoRapportinoDesktopV1':{default:'photo-view'}}});h.render();await flush();let tree=h.render(),photo=nodes(tree).find(n=>n.type==='photo-view');assert(photo);assert.equal(calls[0].name,'leggi_rapportino_desktop');assert.equal(calls[0].args.p_versione_lettura,2);photo.props.onBusyChange(true);tree=h.render();const close=nodes(tree).find(n=>n.type==='button'&&text(n)==='Chiudi');assert(close.props.disabled);close.props.onClick();assert.equal(closed,0);photo.props.onBusyChange(false);nodes(h.render()).find(n=>n.type==='button'&&text(n)==='Chiudi').props.onClick();assert.equal(closed,1);assert.equal(calls.length,1);h.unmount()})
