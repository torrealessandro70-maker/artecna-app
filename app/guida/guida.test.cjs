/* eslint-disable @typescript-eslint/no-require-imports -- Contratto offline della guida. */
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
const vm=require('node:vm')
const leggi=p=>fs.readFileSync('app/'+p,'utf8')
function modulo(nome,importati={}){
  const exports={}
  vm.runInNewContext(ts.transpileModule(leggi('guida/'+nome+'.ts'),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
  }}).outputText,{exports,require:key=>importati[key]})
  return exports
}
const moduli=['agenda','rapportini','sopralluoghi','quaderno','preventivi','cantieri','varianti','sal','home','pianiSicurezza','fattureFornitori']
const {aiuti,passi,areaAmbito,sezioni,percorsoMenu}=modulo('percorsi',
  Object.fromEntries(moduli.map(nome=>['./'+nome,modulo(nome)])))
const cartelle=['components','components/agenda','components/quaderno','schedule','field-workspace','quotes','cantieri','home']
const ui=leggi('page.tsx')+' '+cartelle.flatMap(d=>fs.readdirSync('app/'+d).filter(f=>f.endsWith('.tsx')).map(f=>leggi(d+'/'+f))).join(' ')
const riferimenti=[...ui.matchAll(/(?:data-guida=|guida:)(?:"([a-z0-9-]+)"|'([a-z0-9-]+)'|\{([^}]+)\})/g)]
  .flatMap(m=>m[1]??m[2]??Array.from(m[3].matchAll(/'((?:ag|at|ra|so|qu|pr|ca|va|sa|ho|ff)-[a-z0-9-]+)'/g),key=>key[1]))
// Le due schede condividono il componente, ma mostrano gruppi e campi diversi.
// Ricaviamo i comandi attesi dalle definizioni dell'editor, indipendenti dalla guida.
const {schede,fase}=modulo('../engines/piani-sicurezza/piano')
const pannelli=leggi('components/PianiSicurezza.tsx')
for(const [tipo,prefisso] of [['pos','po-'],['pimus','pi-']]){
  for(const [,nome] of ui.matchAll(/data-guida=\{guida \+ '([a-z0-9-]+)'\}/g))riferimenti.push(prefisso+nome)
  for(const s of schede[tipo]){
    riferimenti.push(prefisso+'gruppo-'+s.campi[0][0])
    for(const [k] of s.campi)riferimenti.push(prefisso+(k==='cantiere'?'nome-cantiere':k))
  }
}
riferimenti.push('po-gruppo-fase',...fase.campi.map(([k])=>'po-fase-'+k))

test('Le due guide dei piani riconoscono i moduli e i rispettivi campi',()=>{
  assert.match(pannelli,/data-guida-scope=\{tipo\}/)
  assert.match(pannelli,/'data-guida': guida \+/)
  assert.match(pannelli,/data-guida=\{guida \+ 'gruppo-' \+ gruppo\}/)
  for(const [tipo,prefisso,nome] of [['pos','po-','POS'],['pimus','pi-','PiMUS']]){
    assert.equal(percorsoMenu(tipo),'Strumenti → Crea '+nome)
    assert.equal(areaAmbito({dataset:{guidaScope:tipo}}),tipo)
    assert.equal(passi[tipo][0],prefisso+'cantiere')
    assert.equal(new Set(passi[tipo]).size,passi[tipo].length)
    for(const k of passi[tipo])assert.ok(k.startsWith(prefisso) && aiuti[k],k)
    assert.ok(passi[tipo].includes(prefisso+'salva'))
  }
  assert.ok(passi.pos.includes('po-fase-attivita'))
  assert.ok(passi.pimus.includes('pi-disegno'))
})

test('Fatture fornitori apre la guida sulle righe e accompagna fino al controllo della categoria',()=>{
  assert.equal(areaAmbito({dataset:{guidaScope:'ff-righe'}}),'fattureFornitori')
  assert.match(percorsoMenu('fattureFornitori'),/Registro.*Fatture fornitori.*Apri/)
  const pannello=leggi('components/RegistroFattureFornitoriPanel.tsx')
  assert.match(pannello,/data-guida-scope="ff-righe"[\s\S]+Righe fattura aperta[\s\S]+PulsanteGuida area="fattureFornitori"/)
  const tappe=passi['ff-righe']
  assert.deepEqual(tappe.filter(k=>['ff-seleziona','ff-cantiere','ff-raccolta','ff-applica','ff-categoria','ff-salva-assegna'].includes(k)).join(','),
    'ff-seleziona,ff-cantiere,ff-raccolta,ff-applica,ff-categoria,ff-salva-assegna')
  assert.match(aiuti['ff-errore'][1],/Categoria mancante/)
  assert.match(aiuti['ff-applica'][1],/selezionate/)
})

test('Ogni comando della guida ha una spiegazione e ogni testo ha un comando',()=>{
  assert.deepEqual([...new Set(riferimenti)].sort(),Object.keys(aiuti).sort())
  for(const [titolo,descrizione] of Object.values(aiuti)){
    assert.ok(titolo.trim() && descrizione.length>15)
  }
})
test('I percorsi coprono le tre sezioni e le quattro finestre',()=>{
  for(const area of ['agenda','attivita','rapportini','ag-form','at-form','ra-scelta','ra-editor']){
    assert.ok(ui.includes('data-guida-scope="'+area+'"'))
    assert.ok(passi[area].length>=3)
    for(const k of passi[area])assert.ok(aiuti[k],k)
  }
  assert.ok(passi.agenda.includes('ag-apri'))
  assert.ok(passi['at-form'].includes('at-rapportino'))
  assert.ok(passi['ra-editor'].includes('ra-pausa'))
})
test('La guida identifica tutte le schede e i passaggi tra moduli',()=>{
  const chiavi=[...ui.matchAll(/data-guida-scope=(?:"([a-z0-9-]+)"|\{([^}]+)\})/g)]
    .flatMap(m=>m[1]??Array.from(m[2].matchAll(/'([a-z0-9-]+)'/g),key=>key[1]))
  if(pannelli.includes('data-guida-scope={tipo}'))chiavi.push(...Object.keys(schede))
  assert.deepEqual([...new Set(chiavi)].sort(),Object.keys(passi).sort())
  for(const scope of chiavi){
    assert.ok(areaAmbito({dataset:{guidaScope:scope}}) in sezioni,scope)
    assert.ok(passi[scope].length>0,scope)
    for(const k of passi[scope])assert.ok(aiuti[k],k)
  }
  for(const [scope,area] of Object.entries({'qu-editor':'quaderno','so-form':'sopralluoghi','pr-manuale':'preventivi','pr-registro':'preventivi'}))
    assert.equal(areaAmbito({dataset:{guidaScope:scope}}),area)
  assert.equal(percorsoMenu('preventivi'),'Strumenti → Crea preventivo')
  assert.equal(percorsoMenu('quaderno'),'Strumenti → Quaderno')
})
test('Gli esempi G3 coprono inserimento, verifica e salvataggio simulato',()=>{
  const {esempiG3}=modulo('esempiG3')
  for(const [area,fine] of Object.entries({sopralluoghi:'Salva sopralluogo',quaderno:'Salva',preventivi:'Salva revisione'})){
    const esempio=esempiG3[area]
    assert.ok(esempio.length>=4)
    for(const p of esempio){
      assert.ok(p.schermata && p.titolo && p.comando && p.testo)
      if(p.campo)assert.ok(p.risposta)
    }
    assert.equal(esempio.at(-1).comando,fine)
  }
  assert.equal(esempiG3.preventivi.find(p=>p.campo==='prezzo').risposta,'25')
  assert.ok(esempiG3.preventivi.at(-1).dati.some(([,v])=>v.includes('600,00')))
})
test('G4 distingue cantieri, varianti e SAL anche dentro una finestra della scheda',()=>{
  for(const [scope,area] of Object.entries({'ca-scheda':'cantieri','ca-fascicolo':'cantieri','va-nuova':'varianti','va-revisione':'varianti','sa-tabella':'sal','sa-preparazione':'sal'})){
    assert.equal(areaAmbito({dataset:{guidaScope:scope}}),area)
    assert.ok(passi[scope]?.length,scope)
  }
  assert.equal(percorsoMenu('cantieri'),'Cantieri → Elenco')
  for (const scheda of ['ca-scheda','ca-fascicolo','sal']) assert.ok(passi[scheda].includes('sa-gestisci-acconti'))
  assert.ok(percorsoMenu('varianti').endsWith('→ Varianti'))
  assert.ok(percorsoMenu('sal').endsWith('→ SAL'))
  assert.ok(aiuti['va-conferma'] && aiuti['pr-salva'])
  assert.notEqual(aiuti['va-conferma'][1],aiuti['pr-salva'][1])
})
test('Gli esempi G4 separano la variante in bozza e calcolano il maturato sulla sola voce importata',()=>{
  const {esempiG4,maturatoEsempio,previsto,avanzamento}=modulo('esempiG4')
  assert.equal(esempiG4.cantieri.at(-1).comando,'Apri scheda')
  assert.equal(esempiG4.varianti.at(-1).comando,'Salva bozza')
  assert.equal(esempiG4.sal.at(-1).risposta,String(avanzamento))
  assert.equal(previsto,600)
  for(const [p,importo] of [[-1,'—'],[0,'0,00 €'],[12.5,'75,00 €'],[50,'300,00 €'],[100,'600,00 €'],[101,'—']])
    assert.equal(maturatoEsempio(p).replace(/\s/g,' '),importo)
  for(const percorso of Object.values(esempiG4)){
    assert.ok(percorso.length>=4)
    for(const p of percorso){
      assert.ok(p.schermata && p.titolo && p.comando && p.testo)
      if(p.campo)assert.ok(p.risposta)
    }
  }
})
test('La guida non invia richieste, non simula clic reali e non legge dati del gestionale',()=>{
  for(const f of fs.readdirSync('app/guida').filter(f=>/\.tsx?$/.test(f))){
    const codice=leggi('guida/'+f)
    assert.doesNotMatch(codice,/\b(fetch|supabase|localStorage|sessionStorage|indexedDB|XMLHttpRequest|FormData)\b|\.(click|requestSubmit|submit)\s*\(/,f)
    assert.doesNotMatch(codice,/from ['"]\.\.\//,f)
  }
})
test('Spiegami copre tutte le voci del menu e la Home senza ricavare il testo dai dati',()=>{
  const {aiutiMenu}=modulo('menu')
  const voci=[...leggi('page.tsx').matchAll(/data-nav-item="([^"]+)"/g)].map(m=>'menu-'+m[1])
  assert.match(leggi('navigation/PersonalizzaVoci.tsx'),/data-nav-item=\{menu \? 'personalizza'/)
  voci.push('menu-personalizza')
  voci.push('menu-creaPos','menu-creaPimus')
  assert.deepEqual([...new Set(voci)].sort(),Object.keys(aiutiMenu).sort())
  for(const [titolo,corpo] of Object.values(aiutiMenu))assert.ok(titolo && corpo.length>15)
  for(const k of ['ho-anno','ho-aggiorna','ho-personalizza','ho-box-economia'])assert.ok(aiuti[k])
  assert.doesNotMatch(leggi('guida/Spiegami.tsx'),/\.(innerText|textContent|innerHTML|outerHTML)\b/)
})
test('Il fumetto si posiziona vicino al comando, anche sui bordi e con la barra spostata',()=>{
  const {posizioneAiuto}=modulo('posizioneAiuto')
  for(const [width,height] of [[320,640],[390,824],[768,460],[1366,768]]){
    const w=Math.min(340,width-20),h=150
    for(const x of [1,width/2,width-1])for(const y of [2,height/2,height-2]){
      const r={left:Math.max(0,Math.min(x-22,width-44)),top:Math.max(0,Math.min(y-22,height-44)),width:44,height:44}
      for(const alto of [true,false]){
        const barra={left:Math.max(10,width-440),top:alto?10:height-100,width:Math.min(width-20,430),height:90}
        const p=posizioneAiuto(r,{width:w,height:h},{width,height},barra,{x,y})
        assert.ok(p.left>=10 && p.top>=10 && p.left+w<=width-10 && p.top+h<=height-10)
        assert.ok(x<p.left || x>p.left+w || y<p.top || y>p.top+h)
        assert.ok(p.freccia>=20)
      }
    }
  }
})
test('Fine rimane raggiungibile con Salva bozza sul bordo di uno schermo da 320 px',()=>{
  const {posizioneAiuto,spostaBarraSeCoperta}=modulo('posizioneAiuto')
  const schermo={width:320,height:640}, finestra={width:300,height:165}
  const barra={left:12,width:296,height:90,top:538}
  const target={left:140,top:612,width:100,height:28}
  const punto={x:180,y:635}
  const iniziale=posizioneAiuto(target,finestra,schermo,barra,punto)
  assert.equal(spostaBarraSeCoperta({...iniziale,...finestra},barra,640,false),true)
  const spostata={...barra,top:12}
  const pos=posizioneAiuto(target,finestra,schermo,spostata,punto)
  assert.equal(spostaBarraSeCoperta({...pos,...finestra},spostata,640,true),false)
  assert.ok(pos.top>spostata.top+spostata.height && pos.top+finestra.height<target.top)
})
test('Spiegami lascia al browser lo scorrimento e la navigazione reale',()=>{
  const codice=leggi('guida/Spiegami.tsx')
  assert.doesNotMatch(codice,/showModal\(|g-vetro|onWheel=|\.scrollBy\(|\.focus\(/)
  assert.match(codice,/document\.elementFromPoint\(/)
  assert.match(codice,/mantieniBozzaSal\(e\)/)
  assert.match(leggi('guida/Guida.tsx'),/Clic e tocchi brevi eseguono azioni reali/)
})
function simulaTocco(){
  const ev=new Map(),timers=new Set(),target={isConnected:true}
  let letture=0
  const window={
    addEventListener:(k,fn)=>ev.set(k,fn), removeEventListener:(k,fn)=>{if(ev.get(k)===fn)ev.delete(k)},
    setTimeout:fn=>{timers.add(fn);return fn},clearTimeout:fn=>timers.delete(fn),
  }
  const exports={}
  vm.runInNewContext(ts.transpileModule(leggi('guida/pressioneGuida.ts'),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
  }}).outputText,{exports,window})
  const fine=exports.ascoltaPressione(n=>n===target?target:null,()=>letture++,()=>{})
  const invia=(tipo,timeStamp=0,x=15,n=1)=>{
    let bloccato=false
    const blocca=()=>{bloccato=true}
    ev.get(tipo)?.({timeStamp,target,detail:1,cancelable:true,clientX:x,clientY:30,
      touches:Array.from({length:n},()=>({clientX:x,clientY:30})),
      preventDefault:blocca,stopPropagation:blocca,stopImmediatePropagation:blocca})
    return bloccato
  }
  const attendi=()=>{for(const t of timers)t();timers.clear()}
  return {invia,attendi,letture:()=>letture,fine,ev,timers}
}
test('La pressione prolungata spiega una volta sola e non aziona il comando al rilascio',()=>{
  const {invia,attendi,letture,fine,ev,timers}=simulaTocco()
  invia('touchstart');attendi()
  assert.equal(letture(),1)
  assert.equal(invia('contextmenu',520),true)
  assert.equal(invia('touchend',700),true)
  assert.equal(invia('click',715),true)
  assert.equal(letture(),1)
  invia('pointerdown',730);invia('touchstart',730)
  assert.equal(invia('touchend',800),false)
  assert.equal(invia('click',810),false)
  fine()
  assert.equal(ev.size+timers.size,0)
})
test('Il tocco breve, il trascinamento, lo zoom e le pressioni interrotte restano nativi',()=>{
  for(const [tipo,x,n] of [['touchend',15,1],['touchmove',50,1],['touchmove',15,2],['touchcancel',15,1],['blur',15,1]]){
    const {invia,attendi,letture,fine}=simulaTocco()
    assert.equal(invia('touchstart'),false)
    assert.equal(invia(tipo,80,x,n),false)
    attendi()
    assert.equal(letture(),0)
    assert.equal(invia('click',900),false)
    fine()
  }
})
test('Guidami esclude valori incompleti e accetta zero e i decimali del preventivo',()=>{
  const {compilato}=modulo('compilazione')
  const campo=(value,validity={valid:true})=>({value,validity,matches:()=>false,hasAttribute:()=>false})
  assert.equal(compilato(campo('   '),'ag-titolo'),false)
  assert.equal(compilato(campo('0'),'ra-pausa'),true)
  assert.equal(compilato(campo('0.5',{stepMismatch:true}),'pr-quantita'),true)
  assert.equal(compilato(campo('-1',{rangeUnderflow:true,stepMismatch:true}),'pr-quantita'),false)
  for(const s of ['-2','101','abc','20,1'])assert.equal(compilato(campo(s),'sa-percentuale'),false)
  assert.equal(compilato(campo('50.4'),'sa-percentuale'),true)
  assert.equal(compilato({...campo('on'),type:'checkbox',checked:false},'sa-acconto-conferma'),false)
})
test('Il suggerimento salta i campi bloccati, si ferma prima di un salvataggio disabilitato e non esegue azioni',()=>{
  const {seguente}=modulo('compilazione')
  const nodo=(campo,bloccato=false)=>({matches:s=>s.includes('input')?campo:bloccato})
  const testo=nodo(true),salva=nodo(false,true),comando=nodo(false)
  assert.equal(seguente([testo,nodo(true,true),testo],0),2)
  assert.equal(seguente([testo,salva,comando],0),0)
  assert.equal(seguente([testo,comando],0),1)
  assert.equal(seguente([testo],0),0)
  assert.doesNotMatch(leggi('guida/compilazione.ts'),/\.(?:focus|blur|scrollIntoView|submit|checkValidity)\(/)
})
test('Guidami attende la fine della scrittura e annulla i suggerimenti superati',()=>{
  const eventi=new Map(),tempi=new Map(),esiti=[]
  const window={
    addEventListener:(k,fn)=>eventi.set(k,fn), removeEventListener:k=>eventi.delete(k),
    setTimeout:(fn,ms)=>{tempi.set(fn,ms);return fn},clearTimeout:fn=>tempi.delete(fn),
  }
  class Input{
    constructor(){this.isConnected=true;this.value='voce';this.dataset={guida:'ag-titolo'};this.validity={valid:true}}
    matches(s){return s==='input,select,textarea,label'}
    contains(x){return this===x}
    closest(){return this}
  }
  const exports={}
  vm.runInNewContext(ts.transpileModule(leggi('guida/compilazione.ts'),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
  }}).outputText,{exports,window,HTMLInputElement:Input})
  const target=new Input(), invia=k=>eventi.get(k)({type:k,target})
  const fine=exports.ascoltaCompilazione((n,avanti)=>{if(avanti)esiti.push(n)})
  const attendi=()=>{for(const t of tempi.keys())t();tempi.clear()}
  invia('compositionstart');invia('input');attendi()
  assert.equal(esiti.length,0)
  invia('compositionend');invia('input');invia('input')
  assert.deepEqual([...tempi.values()],[650])
  attendi();assert.deepEqual(esiti,[target])
  for(const e of ['pointerdown','blur','focusout']){
    invia('input');invia(e);attendi()
  }
  invia('input');target.isConnected=false;attendi()
  assert.equal(esiti.length,1)
  invia('input');fine()
  assert.equal(tempi.size+eventi.size,0)
})
test('Dopo il raggruppamento per operaio Guidami segue il numero della prestazione',()=>{
  const {ritrova}=modulo('compilazione')
  const selettore=guidaRiga=>({dataset:{guida:'ra-operaio',guidaRiga}})
  const secondo=selettore('1')
  const ambito={querySelectorAll:()=>[selettore('2'),secondo,selettore('0')]}
  assert.equal(ritrova(ambito,selettore('1')),secondo)
  assert.equal(ritrova(ambito,selettore('3')),undefined)
  assert.equal(ritrova(ambito,{dataset:{guida:'ra-inizio',guidaRiga:'1'}}),undefined)
  assert.match(leggi('components/RapportinoPrestazioniEditorV1.tsx'),/data-guida="ra-operaio" data-guida-riga=\{index\}/)
})

const {valoriMostra}=modulo('valoriMostra')
const {testoAnimato,posizionePannello,salvaPosizioni}=modulo('dimostrazione',
  {'./percorsi':{aiuti},'./valoriMostra':{valoriMostra}})
test('Mostrami usa esempi espliciti e non legge né modifica i valori del modulo',()=>{
  for(const [k,v] of Object.entries(valoriMostra))assert.ok(aiuti[k] && v.trim(),k)
  for(const k of ['ag-titolo','at-titolo','ra-inizio','so-cliente','qu-titolo','pr-quantita','ca-nome','va-titolo','sa-percentuale']){
    assert.ok(valoriMostra[k],k)
  }
  for(const f of ['MostraPagina.tsx','dimostrazione.ts','valoriMostra.ts']){
    assert.doesNotMatch(leggi('guida/'+f),/\.(?:value|checked|selectedIndex|innerHTML|innerText|textContent|dispatchEvent|focus|blur|click|submit|requestSubmit|setAttribute|removeAttribute)\b/,f)
  }
})
test('Il cursore raggiunge il campo prima della digitazione e la scelta appare in un unico passo',()=>{
  const v=valoriMostra['ag-titolo']
  assert.equal(testoAnimato(v,690,false),'')
  assert.equal(testoAnimato(v,700,false),v[0])
  assert.ok(testoAnimato(v,910,false).length>1)
  for(const valore of Object.values(valoriMostra)){
    assert.equal(testoAnimato(valore,700,true),valore)
    assert.equal(testoAnimato(valore,2100,false),valore)
  }
})
test('Il pannello di Mostrami lascia scoperti i campi ai bordi',()=>{
  for(const h of [320,640,820]){
    assert.equal(posizionePannello({top:12,height:44},h*.46,h),false)
    assert.equal(posizionePannello({top:h-60,height:44},h*.46,h),true)
  }
})
test('La dimostrazione ripristina una sola volta le posizioni iniziali anche nelle tabelle',()=>{
  const crea=(x,y,padre=null)=>({scrollTop:y,scrollLeft:x,scrollHeight:900,clientHeight:100,scrollWidth:800,clientWidth:400,
    isConnected:true,parentElement:padre,scrollTo(p){this.scrollTop=p.top;this.scrollLeft=p.left}})
  const pagina=crea(0,480),tabella=crea(310,52,pagina)
  const {centra,ripristina}=salvaPosizioni()
  for(const n of [10,77,132]){
    centra({parentElement:tabella,scrollIntoView(){pagina.scrollTop=n;tabella.scrollTop=n;tabella.scrollLeft=n}})
  }
  ripristina()
  assert.deepEqual([pagina.scrollTop,tabella.scrollTop,tabella.scrollLeft],[480,52,310])
  pagina.scrollTop=5;ripristina();assert.equal(pagina.scrollTop,5)
})
