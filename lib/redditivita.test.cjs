/* eslint-disable @typescript-eslint/no-require-imports -- Esecuzione isolata con node:test. */
const test=require('node:test')
const assert=require('node:assert/strict')
const {runInNewContext}=require('node:vm')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const ts=require('typescript')
function carica(file,moduli={}){
  const api={}
  runInNewContext(ts.transpileModule(readFileSync(join(__dirname,file+'.ts'),'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText,{exports:api,require:x=>moduli[x]??require(x)})
  return api
}
const r=carica('redditivita')
const p=carica('abbonamenti')
const {pianoEsempio,ipotesiIniziali:h,simula}=carica('simulazioneRedditivita',{'./abbonamenti':p,'./redditivita':r})
const c=r.costiIniziali
const vicino=(a,b)=>assert.ok(Math.abs(a-b)<.000001,a+' ≠ '+b)
const chiave='p:aaaa1111-2222-4333-8444-555555555555'
const riga={chiave,nome:'Prova',titolare:false,account:2,ordini:0,pacchetti:0,dati:0,file:0,traffico:null,dal:null,ai:[],abbonamento:null}
const piani=p.codiciPiano.map(codice=>({codice,versione:1,attivo:false,mensile:null,annuale:null,moduli:[],spazio:null,traffico:null}))
const piano={...piani[1],dal:'2026-07-01',scadenza:'2027-07-01',centesimi:59000,periodicita:'annuale',scaduto:false}
const q={al:'2026-12-30T12:00:00Z',dal:'2026-12-29T13:00:00Z',mese:'2026-12',piani,imprese:[riga],nonAttribuiti:0,versione:0,parametri:null}
const modello={modello:'gpt-4.1-mini',richieste:10,ingresso:1000000,cache:400000,uscita:1000000,secondi:0,web:0,incomplete:0}

test('Redditività · nessun contratto, prove e offerte in bozza non generano ricavi',()=>{
  const t=r.calcolaRedditivita(q)
  assert.equal(t.totali.ricavi,0)
  assert.equal(t.imprese[0].costi,0)
  vicino(t.nonRipartiti,60/c.cambio)
  vicino(t.totali.margine,-60/c.cambio)
})
test('Redditività · contratto annuale, accrediti in centesimi e account del titolare',()=>{
  const t=r.calcolaRedditivita({...q,imprese:[
    {...riga,abbonamento:piano,ordini:2,pacchetti:1100},
    {...riga,abbonamento:piano,titolare:true},
    {...riga,abbonamento:{...piano,scaduto:true}}]})
  vicino(t.totali.ricavi,590/12+11)
  vicino(t.imprese[0].fissi,60/c.cambio)
  vicino(t.imprese[1].fissi+t.imprese[2].fissi,0)
  const dopo=r.ricalcola(t,{...c,cambio:1})
  vicino(dopo.totali.ricavi,t.totali.ricavi)
  vicino(dopo.totali.margine,590/12+11-60)
})
test('Redditività · cache compresa nei token, web, modelli distinti e minuti effettivi',()=>{
  vicino(r.costoModello(modello,c),(.6*.4+.4*.1+1.6)/c.cambio)
  vicino(r.costoModello({...modello,web:1},c),(.6*.4+.4*.1+1.6+.01+.0032)/c.cambio)
  vicino(r.costoModello({...modello,modello:'gpt-6.1-sol'},c),(1.2+.04+10)/c.cambio)
  vicino(r.costoModello({...modello,modello:'whisper-1',secondi:90},c),.009/c.cambio)
  const t=r.calcolaRedditivita({...q,imprese:[{...riga,ai:[{...modello,modello:'altro',incomplete:10}]}]})
  assert.equal(t.totali.incomplete,10)
  assert.equal(t.totali.costoAI,0)
})
test('Redditività · franchigie condivise una sola volta, archivio non associato compreso',()=>{
  const t=r.calcolaRedditivita({...q,nonAttribuiti:50e9,imprese:[
    {...riga,abbonamento:piano,file:100e9,dati:10e9,traffico:100e9},
    {...riga,abbonamento:piano,file:50e9,dati:0,traffico:200e9}]})
  vicino(t.totali.costi,(60+50*.09+100*.0213+2*.125)/c.cambio)
  vicino(t.nonRipartiti,25*.0213/c.cambio)
  vicino(t.imprese[0].costoTraffico*2,t.imprese[1].costoTraffico)
  vicino(t.imprese[0].costi+t.imprese[1].costi+t.nonRipartiti,t.totali.costi)
})
test('Simulazione · esempio 4/4/2, margine per piano e 12 mesi di costo su annuali',()=>{
  const v=simula(pianoEsempio(piani),c,h)
  assert.equal(v.n,10)
  vicino(v.ricavo,550)
  vicino(v.costi,87.9/1.0662)
  vicino(v.margine,467.55768148565)
  vicino(v.margineAnno,4510.6921778278)
  assert.deepEqual(Array.from(v.righe,a=>a.margine.toFixed(2)),['22.63','50.86','86.81'])
  assert.deepEqual(Array.from(v.righe,a=>a.margineAnno.toFixed(2)),['213.51','492.29','843.75'])
})
test('Simulazione · usa bozze e prezzi zero senza modificare il listino',()=>{
  const prova=piani.map(a=>Object.freeze({...a,mensile:0,annuale:12000}))
  const v=pianoEsempio(prova)
  v[0].mensile=32
  const t=simula(v,c,{...h,assistenza:10,usoAI:0})
  assert.equal(t.ricavo,128)
  assert.equal(t.annuo,1200)
  assert.equal(t.ai,0)
  assert.equal(prova[0].mensile,0)
  assert.equal(prova[0].attivo,false)
})
test('Simulazione · zero clienti, un cliente, fino a 1000 imprese e consumi diversi',()=>{
  for(const n of [0,1,3,7,10,50,100,1000])for(const uso of [0,50,100,250]){
    const p=pianoEsempio(piani)
    p[0].numero=n
    p[1].numero=Math.floor(n/3)
    p[2].numero=Math.floor(n/5)
    const v=simula(p,c,{...h,usoAI:uso,usoSpazio:uso,usoTraffico:uso,assistenza:5})
    if(!n){vicino(v.margine,-60/c.cambio);continue}
    vicino(v.righe.reduce((s,a)=>s+a.numero*a.margine,0),v.margine)
    vicino(v.righe.reduce((s,a)=>s+a.numero*a.margineAnno,0),v.margineAnno)
  }
})
test('Redditività · nessuna tariffa mancante, extra o non numerica',()=>{
  assert.equal(r.costiValidi(c),true)
  for(const v of [{...c,miniIn:-1},{...c,cambio:0},{...c,chiave:'x'},{...c,vercel:Infinity},{...c,miniOut:'2'},{},null]){
    assert.equal(r.costiValidi(v),false)
  }
})
