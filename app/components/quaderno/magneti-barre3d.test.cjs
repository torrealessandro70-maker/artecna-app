/* eslint-disable @typescript-eslint/no-require-imports -- Geometria pura senza browser. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let aggancia,posiziona,areaGruppo
before(async()=>{
  ;({aggancia,posiziona,areaGruppo}=await import('../../../public/quaderno-3d/v1/editor/magneti-barre.js'))
})
const area={x:10,y:50,w:800,h:500}
const barra=(x,y)=>({x,y,w:90,h:60})
const base={id:'strumenti',x:300,y:200,w:180,h:140}

test('Barre · tutti i lati dell’area e gli angoli rispettano lo spazio disponibile',()=>{
  for(const [x,y,lato,delta,px,py] of [
    [16,250,'left',200,10,250],[710,250,'right',200,720,250],
    [190,58,'top',180,190,50],[190,493,'bottom',180,190,490],
    [14,56,'left',0,10,50],[980,800,'right',440,720,490]
  ]){
    const r=barra(x,y)
    const esito=aggancia(r,[],area)
    assert.deepEqual(esito,{x:px,y:py,vincolo:{id:'',lato,delta}})
    assert.deepEqual(posiziona(r,esito.vincolo,[],area),{x:px,y:py})
  }
})

test('Barre · quattro lati esterni, allineamento agli estremi e scarto lungo il bordo',()=>{
  for(const [x,y,lato,delta,px,py] of [
    [210,193,'left',0,206,200],[481,275,'right',80,484,280],
    [387,145,'top',90,390,136],[310,343,'bottom',0,300,344],
    [490,235,'right',35,484,235],[278,331,'bottom',-22,278,344]
  ]){
    const r=barra(x,y)
    const esito=aggancia(r,[base],area)
    assert.deepEqual(esito,{x:px,y:py,vincolo:{id:base.id,lato,delta}})
    assert.deepEqual(posiziona(r,esito.vincolo,[base],area),{x:px,y:py})
  }
})

test('Barre · vicino al bordo prevale la finestra, gli elementi collegati seguono il movimento',()=>{
  const prima={...base,x:area.x}
  const seconda=barra(10,350)
  const {vincolo}=aggancia(seconda,[prima],area)
  assert.deepEqual(vincolo,{id:prima.id,lato:'bottom',delta:0})
  assert.deepEqual(posiziona(seconda,vincolo,[{...base,y:125,h:95}],area),{x:300,y:224})
  assert.deepEqual(posiziona(seconda,vincolo,[],area),{x:10,y:350})
})

test('Barre · soglia inclusiva, nessun aggancio a barre lontane o senza spazio libero',()=>{
  assert.equal(aggancia(barra(500,230),[base],area).vincolo.lato,'right')
  assert.equal(aggancia(barra(500,230),[base],area,15).vincolo,null)
  assert.equal(aggancia(barra(479,410),[base],area).vincolo,null)
  const ingombro={...barra(530,210),id:'altra'}
  assert.equal(aggancia(barra(489,217),[base,ingombro],area).vincolo,null)
  const stretta={...base,x:90}
  assert.deepEqual(aggancia(barra(10,210),[stretta],area).vincolo,{id:'',lato:'left',delta:160})
})

test('Barre · ridimensionamento, vincoli rimossi e area più piccola della barra',()=>{
  const r=barra(710,400)
  const ridotta={x:10,y:50,w:420,h:210}
  const {vincolo}=aggancia(r,[],area)
  assert.deepEqual(posiziona(r,vincolo,[],ridotta),{x:340,y:200})
  assert.deepEqual(posiziona({...r,w:175},vincolo,[],ridotta),{x:255,y:200})
  for(const v of [null,{id:'',lato:'errato',delta:0},{id:'',lato:'left',delta:NaN}]){
    assert.deepEqual(posiziona(r,v,[],ridotta),{x:340,y:200})
  }
  const minuscola={x:10,y:50,w:55,h:20}
  assert.deepEqual(aggancia(r,[base],minuscola),{x:10,y:50,vincolo:null})
  assert.deepEqual(posiziona(r,vincolo,[],minuscola),{x:10,y:50})
})

test('Barre · la catena resta intera sul bordo destro e dopo un ridimensionamento',()=>{
  const figlia={...barra(0,0),id:'zoom',vincolo:{id:base.id,lato:'right',delta:0}}
  const terza={...barra(0,0),id:'vista',vincolo:{id:'zoom',lato:'right',delta:0}}
  for(const w of [800,460]){
    const spazio={...area,w}
    const limite=areaGruppo(base,[base,figlia,terza],spazio)
    const p=aggancia({...base,x:900},[],limite)
    assert.equal(p.vincolo.lato,'right')
    const uno={...base,...posiziona(base,p.vincolo,[],limite)}
    const due={...figlia,...posiziona(figlia,figlia.vincolo,[uno],spazio)}
    const tre={...terza,...posiziona(terza,terza.vincolo,[due],spazio)}
    assert.equal(due.x-uno.x-uno.w,4)
    assert.equal(tre.x-due.x-due.w,4)
    assert.equal(tre.x+tre.w,spazio.x+spazio.w)
  }
})

test('Barre · riserva a sinistra e sopra, se manca larghezza affianca in verticale',()=>{
  const sx={...barra(0,0),id:'zoom',vincolo:{id:base.id,lato:'left',delta:-30}}
  const su={...barra(0,0),id:'vista',vincolo:{id:base.id,lato:'top',delta:20}}
  assert.deepEqual(areaGruppo(base,[sx,su],area),{x:104,y:114,w:706,h:436})
  const piccola={x:10,y:50,w:245,h:500}
  const sotto=posiziona(sx,sx.vincolo,[{...base,x:20}],piccola)
  assert.deepEqual(sotto,{x:20,y:344})
})

test('Barre · disposizione memorizzata, agganci danneggiati e riferimenti circolari',async()=>{
  globalThis.window={addEventListener(){}}
  let leggiDisposizione
  try{({leggiDisposizione}=await import('../../../public/quaderno-3d/v1/editor/barre.js'))}
  finally{delete globalThis.window}
  const ids=new Set(['zoom','vista','file','strumenti'])
  const crea=(id,padre)=>({id,x:10,y:50,vincolo:{id:padre,lato:'right',delta:0}})
  const leggi=v=>leggiDisposizione(JSON.stringify(v),ids)
  assert.equal(leggiDisposizione('formato errato',ids).size,0)
  const valido=leggi([null,crea('vista',''),crea('zoom','vista'),crea('scartata',''),{id:'file',x:'0',y:0}])
  assert.equal(valido.size,2)
  assert.equal(valido.get('zoom').vincolo.id,'vista')
  assert.equal(valido.get('vista').vincolo.id,'')
  const ciclo=leggi([crea('vista','zoom'),crea('zoom','vista'),crea('file','strumenti')])
  assert.equal(ciclo.get('file').vincolo,null)
  assert.ok(!ciclo.get('zoom').vincolo||!ciclo.get('vista').vincolo)
})
