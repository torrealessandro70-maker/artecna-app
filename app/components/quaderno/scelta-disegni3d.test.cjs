/* eslint-disable @typescript-eslint/no-require-imports -- Usa i moduli dell'editor e il collegamento reale. */
const {test}=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript')
const fs=require('node:fs')
global.window={addEventListener(){}}
const lib=import('../../../public/quaderno-3d/v1/editor/disegni.js')
const archivio=import('../../../public/quaderno-3d/v1/editor/archivio.js')

test('Scelta disegni · la prima apertura di una nota non scrive e mostra anche il modello precedente',async()=>{
  const {elencoIniziale}=await lib
  const {pacchetto}=await archivio
  const modello=Object.freeze({versione:1,revisione:'v1',json:pacchetto({name:'Rilievo',items:[]})})
  assert.deepEqual(elencoIniziale(undefined),[])
  const [unico]=elencoIniziale(modello)
  assert.equal(unico.id,'originale')
  assert.equal(unico.nome,'Rilievo')
  assert.equal(unico.json,modello.json)
  const dati=Object.freeze({versione:2,disegni:Object.freeze([unico])})
  const elenco=elencoIniziale(dati)
  elenco.push({...unico,id:'nuovo'})
  assert.equal(dati.disegni.length,1)
  assert.throws(()=>elencoIniziale({versione:3,disegni:[]}))
})

test('Scelta disegni · nome unico anche con spazi, accenti e maiuscole, suggerimento per importazione e copia',async()=>{
  const {nomeDisponibile,suggerisciNome}=await lib
  const dati=[{id:'a',nome:'Caffè'},{id:'b',nome:'Caffè (2)'}]
  assert.throws(()=>nomeDisponibile('  CAFFE\u0300  ',dati),/già/)
  assert.equal(nomeDisponibile(' CAFFÈ ',dati,'a'),'CAFFÈ')
  assert.throws(()=>nomeDisponibile(' ',dati))
  assert.equal(suggerisciNome('Caffè',dati),'Caffè (3)')
  const lungo='a'.repeat(90)
  assert.equal(suggerisciNome(lungo,[{nome:lungo}]).length,90)
})

test('Scelta disegni · bozze separate anche nello stesso sopralluogo, cronologia originale recuperabile',async()=>{
  const {ambito,apriVersione,pacchetto}=await archivio
  const nota={utente:'u',nota:'n'}
  const prima=ambito(nota), copia=ambito({...nota,disegno:'secondo'})
  assert.equal(prima,ambito({...nota,disegno:'originale'}))
  assert.notEqual(prima,copia)
  assert.notEqual(copia,ambito({...nota,utente:'altro',disegno:'secondo'}))
  const r={ambito:prima,json:pacchetto({name:'Rilievo',items:[]})}
  assert.throws(()=>apriVersione(r,copia))
})

test('Scelta disegni · il canale inoltra ID e revisione e blocca un ID non testuale',async()=>{
  const src=fs.readFileSync(__dirname+'/collegamento3d.ts','utf8')
  const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  const out={}
  new Function('exports','require',js)(out,()=>({}))
  const ricevute=[]
  const c={utente:'u',nota:'n',db:{auth:{getUser:async()=>({data:{user:{id:'u'}}})}},salvaModello:(...args)=>ricevute.push(args)}
  const dati={utente:'u',nota:'n',azione:'salva3d',base:'v1',disegno:'originale',json:'modello'}
  await out.eseguiRichiesta(c,dati,()=>true)
  await assert.rejects(out.eseguiRichiesta(c,{...dati,disegno:3},()=>true))
  assert.deepEqual(ricevute,[['modello','v1','originale']])
})

test('Scelta disegni · scarica solo la variante aperta, riutilizza la stessa revisione e ritenta dopo un errore',async()=>{
  const {elencoIniziale,leggiVoce}=await lib
  const {pacchetto}=await archivio
  const indice={versione:'indice',disegni:['Rilievo','Progetto','Variante'].map((nome,i)=>({
    versione:1,id:String(i),nome,revisione:'v'+i,aggiornato:'',
  }))}
  const lista=elencoIniziale(indice), c={utente:'u',nota:'n'}, richieste=[]
  const richiesta=async r=>{
    richieste.push(r)
    if(r.disegno==='0')throw Error('Rete assente')
    return pacchetto({name:lista[Number(r.disegno)].nome,items:[]})
  }
  assert.equal((await leggiVoce(lista[2],c,richiesta)).name,'Variante')
  assert.equal((await leggiVoce(lista[2],c,richiesta)).name,'Variante')
  assert.deepEqual(richieste,[{...c,azione:'apri3d',disegno:'2',base:'v2'}])
  assert.equal(indice.disegni[2].json,undefined)
  await assert.rejects(leggiVoce(lista[0],c,richiesta),/Rete assente/)
  assert.equal(lista[0].json,undefined)
  assert.equal((await leggiVoce(lista[0],c,async()=>pacchetto({name:'Rilievo',items:[]}))).name,'Rilievo')
  assert.equal(lista[1].json,undefined)
  assert.throws(()=>elencoIniziale({...indice,bloccato:true}))
})
