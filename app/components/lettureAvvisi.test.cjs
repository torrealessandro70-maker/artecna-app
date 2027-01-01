/* eslint-disable @typescript-eslint/no-require-imports -- Componenti eseguiti da Node con eventi e rete simulati. */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

const svuota = () => new Promise(resolve => setImmediate(resolve))

function dispositivo() {
  const window = Object.assign(new EventTarget(), {
    location: {href: 'https://localhost/'}, isSecureContext: true, Notification: {}, PushManager: {},
  })
  const document = Object.assign(new EventTarget(), {hidden:false})
  const serviceWorker = Object.assign(new EventTarget(), {
    getRegistration: async () => ({pushManager:{getSubscription:async () => ({})}}),
  })
  const navigator = {serviceWorker, userAgent:'Test'}
  const effetti = [], timer = new Map(), letture = [], contatori = [], extra = []
  const utente = 'prova'
  let adesso = 0, id = 0
  window.setTimeout = (fn, ms) => {timer.set(++id, {fn, fine:adesso+ms});return id}
  window.clearTimeout = n => timer.delete(n)
  async function trascorri(ms) {
    await svuota()
    const fine = adesso + ms
    for (;;) {
      const t = Array.from(timer).sort((a,b) => a[1].fine-b[1].fine)[0]
      if (!t || t[1].fine > fine) break
      timer.delete(t[0]); adesso = t[1].fine; t[1].fn(); await svuota()
    }
    adesso = fine
  }
  const db = {
    auth:{
      getSession:async () => ({data:{session:{user:{id:utente},access_token:'prova'}}}),
      onAuthStateChange:() => ({data:{subscription:{unsubscribe(){}}}}),
    },
    rpc:async nome => {letture.push(nome);return {data:{totale:1}}},
  }
  const fetch = async (url, init) => {
    letture.push([url, JSON.parse(init.body).azione].join('/'))
    return {ok:true,json:async()=>({ok:true,attivo:true,categorie:[],numero:1,extra:{interventi:1}})}
  }
  const dipendenze = {
    react:{
      createContext:()=>({}), useCallback:fn=>fn, useMemo:fn=>fn, useRef:current=>({current}),
      useEffect:fn=>effetti.push(fn), useState:x=>[x,()=>{}],
    },
    'react/jsx-runtime':{jsx:()=>null, jsxs:()=>null},
    '../../lib/supabaseClient':{supabase:db},
    './registro':{
      leggiRegistro:async (client, impresa, versione) => {
        letture.push('modello/'+(versione??'iniziale'))
        return {versione:7}
      },
      intestazione:()=>({}), propria:()=>true,
    },
  }
  function carica(file) {
    const testo = fs.readFileSync(path.join(__dirname,file),'utf8')
    const codice = ts.transpileModule(testo,{fileName:file,compilerOptions:{
      target:ts.ScriptTarget.ES2022, esModuleInterop:true, module:ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.ReactJSX,
    }}).outputText
    const api = {}
    vm.runInNewContext(codice, {window,document,navigator,queueMicrotask,URL,Event,AbortSignal,fetch,
      process:{env:{}},exports:api,require:key=>dipendenze[key]??{}})
    return api
  }
  dipendenze['../hooks/rientro'] = carica('../hooks/rientro.ts')
  function monta(file) {
    carica(file).default({utente,client:db,db,account:utente,chiave:'a:'+utente,titolare:true,
      vista:null,rilettura:0,onContatori:c=>contatori.push(c.totale),onExtra:n=>extra.push(n)})
    const chiusure = effetti.splice(0).map(e => e()).filter(Boolean)
    return () => {for (const chiudi of chiusure) chiudi()}
  }
  function visibile(si) {
    document.hidden = !si
    document.dispatchEvent(new Event('visibilitychange'))
  }
  function push() {
    serviceWorker.dispatchEvent(Object.assign(new Event('message'),{data:{tipo:'aggiorna-avvisi'}}))
  }
  return {window,serviceWorker,db,monta,visibile,push,trascorri,letture,contatori,extra}
}

test('Rientro sul telefono: un solo controllo per contatori, dispositivo e versione del modello', async () => {
  const p = dispositivo()
  const chiusure = ['CentroNotifiche.tsx','NotificheDispositivo.tsx','../modello/Contesto.tsx'].map(p.monta)
  await p.trascorri(500)
  assert.deepEqual(p.letture.sort(),['/api/notifiche/stato','contatori_notifiche','modello/iniziale'])
  p.letture.length = 0
  p.visibile(false)
  await p.trascorri(130_000)
  assert.equal(p.letture.length,0)
  p.visibile(true)
  p.window.dispatchEvent(new Event('online'))
  p.window.dispatchEvent(new Event('focus'))
  await p.trascorri(500)
  assert.deepEqual(p.letture.sort(),['/api/notifiche/stato','contatori_notifiche','modello/7'])
  p.letture.length = 0
  await p.trascorri(120_000)
  assert.deepEqual(p.letture.sort(),['/api/notifiche/stato','contatori_notifiche','contatori_notifiche','modello/7'])
  for (const chiudi of chiusure) chiudi()
  p.letture.length = 0
  p.window.dispatchEvent(new Event('focus'))
  p.push()
  await p.trascorri(130_000)
  assert.equal(p.letture.length,0)
})

test('Un push aggiorna subito entrambi i conteggi e prevale sulle risposte precedenti', async () => {
  const p = dispositivo()
  let consegna
  const primo = new Promise(resolve => {consegna=resolve})
  let n = 0
  p.db.rpc = () => ++n === 1 ? primo : Promise.resolve({data:{totale:3}})
  const chiudi = p.monta('CentroNotifiche.tsx')
  const chiudiDispositivo = p.monta('NotificheDispositivo.tsx')
  await p.trascorri(500)
  p.window.dispatchEvent(new Event('focus'))
  p.push()
  await svuota()
  assert.deepEqual(p.contatori,[3])
  assert.deepEqual(p.extra,[1,1])
  consegna({data:{totale:2}})
  await p.trascorri(1000)
  assert.deepEqual(p.contatori,[3])
  assert.equal(n,2)
  p.window.dispatchEvent(new Event('artecna:scadenze-registri'))
  await svuota()
  assert.deepEqual(p.extra,[1,1,1])
  chiudi(); chiudiDispositivo()
})

test('Una schermata chiusa durante la lettura locale della sottoscrizione non avvia il download', async () => {
  const p = dispositivo()
  let consegna
  p.serviceWorker.getRegistration = () => new Promise(resolve => {consegna=resolve})
  const chiudi = p.monta('NotificheDispositivo.tsx')
  await p.trascorri(500)
  chiudi()
  consegna({pushManager:{getSubscription:async()=>({})}})
  await svuota()
  assert.equal(p.letture.length,0)
})
