import {compute} from './computo.js'
import {riconosciAmbienti} from './ambienti.js'
import {meta,visible} from './project.js'
import {fontiQuantita,lavorazioni,preventivoValido} from './preventivo-dati.js'

const round=n=>Math.round(n*1e4)/1e4
const euros=cents=>cents/100
const cents=n=>Math.round((n+Number.EPSILON)*100)
const flags=['demolizione','intonaco','rasatura','fissativo','pittura','rivestimento']
const sum=(list,field)=>list.reduce((s,x)=>s+x[field],0)

// Le misure del locale e quelle generali sono letture alternative. Non
// sommiamo, ad esempio, gli stessi pavimenti e i battiscopa due volte.
export function basiPreventivo(scene,scope){
  if(!Object.hasOwn(fontiQuantita,scope))throw Error('Scegli una fonte per le quantità.')
  const [origin,phaseView]=scope.split(':')
  if(origin==='ambienti'){
    return riconosciAmbienti(scene,phaseView).flatMap(room=>room.rows.map(r=>{
      const context=room.levelName+' · '+room.name
      const surface=r.key.startsWith('wall:')||r.key==='ceiling'
      return {key:room.key+'|'+r.key,unit:r.unit,quantity:round(r.quantity),price:r.price,
        tasks:surface?flags:r.key==='skirting'?['battiscopa']:['rivestimento'],
        description:[context,r.description,r.finish].filter(Boolean).join(' · '),
        finish:r.finish,context:context+' · '+r.description+(r.finish?' · '+r.finish:'')}
    })).filter(r=>r.quantity>0)
  }
  const data=compute(visible(scene,true),scene.meta?.prices||{},{phaseView})
  return data.rows.map(r=>{
    const code=r.id.replace(/^(demo|new)_/,'')
    const tasks=code.startsWith('battiscopa')?['battiscopa']:
      r.unit!=='m²'?[]:/^(pareti|faccia|spallette|architravi|rivestimento|superficie)/.test(code)?flags:['rivestimento']
    return {...r,key:r.id,context:r.description,tasks,finish:''}
  })
}

export function creaVoce(base,task='base'){
  if(task!=='base'&&!base.tasks.includes(task))throw Error('Lavorazione incompatibile con questa misura.')
  const original=task==='base'
  const price=original||task==='battiscopa'?base.price:null
  const material=task==='rivestimento'||task==='battiscopa'||original?base.finish:''
  return {key:base.key,task,description:(original?base.description:lavorazioni[task]+' · '+base.context).slice(0,650),
    unit:base.unit,quantity:base.quantity,price,source:price===null?'Manuale':'Modello',code:'',
    material:material.slice(0,140),mu:base.unit,usage:material||task==='rivestimento'||task==='battiscopa'?1:0,
    waste:0,cost:0,hours:0,rate:0}
}

export function aggiungiVoci(estimate,bases,task){
  const next={...estimate,rows:[...estimate.rows]}
  for(const b of bases){
    if(task!=='base'&&!b.tasks.includes(task))continue
    if(next.rows.some(r=>r.key===b.key&&(task==='base'||r.task===task||r.task==='base')))continue
    next.rows.push(creaVoce(b,task))
  }
  if(next.rows.length===estimate.rows.length)throw Error('Voce già inserita. Per usare lavorazioni separate elimina prima la voce originale corrispondente.')
  if(!preventivoValido(next))throw Error('Troppe voci in questa bozza. Restringi le quantità con Livelli.')
  return next
}

export function confrontoPreventivo(estimate,bases){
  const byKey=new Map(bases.map(b=>[b.key,b]))
  const rows=[],changes=[]
  for(const r of estimate.rows){
    const base=byKey.get(r.key)
    if(!base||r.unit!==base.unit||r.task!=='base'&&!base.tasks.includes(r.task)){
      changes.push({old:r,next:null})
      continue
    }
    const next={...r,quantity:base.quantity}
    rows.push(next)
    if(next.quantity!==r.quantity)changes.push({old:r,next})
  }
  return {changes,next:{...estimate,rows}}
}

export function analisiPreventivo(estimate){
  if(!preventivoValido(estimate))throw Error('Verifica descrizioni, prezzi, consumi, ore e sfrido tra 0 e 100%.')
  const materials=new Map()
  let total=0,labor=0,supplies=0,unpriced=0
  const rows=estimate.rows.map(r=>{
    const quantity=round(r.quantity)
    const amount=r.price===null?null:Math.round(Math.round(quantity*10000)*cents(r.price)/10000)
    if(amount===null)unpriced++
    else total+=amount
    // Lo sfrido incrementa il fabbisogno, mai la quantità a carico del cliente.
    const need=round(quantity*r.usage*(1+r.waste/100)),hours=round(quantity*r.hours)
    const materialCost=cents(need*r.cost),laborCost=cents(hours*r.rate)
    supplies+=materialCost
    labor+=laborCost
    if(need){
      const label=r.material.trim()||r.description
      const key=JSON.stringify([label.toLowerCase(),r.mu,r.cost])
      if(!materials.has(key))materials.set(key,{name:label,unit:r.mu,quantity:0,cost:r.cost,amount:0})
      const entry=materials.get(key)
      entry.quantity=round(entry.quantity+need)
      entry.amount=euros(cents(entry.amount)+materialCost)
    }
    return {...r,amount:amount===null?null:euros(amount),need,laborHours:hours,
      expenses:euros(laborCost+materialCost)}
  })
  return {...estimate,rows,total:euros(total),unpriced,materials:[...materials.values()],
    hours:round(sum(rows,'laborHours')),labor:euros(labor),supplies:euros(supplies),
    expenses:euros(labor+supplies),balance:unpriced?null:euros(total-labor-supplies)}
}

export function applicaPreventivo(scene,estimate){
  if(!preventivoValido(estimate))throw Error('Dati del preventivo non validi.')
  const next={...scene}
  next.meta={...meta(next),estimate:structuredClone(estimate)}
  return next
}

function unita(u){
  const code=String(u||'').trim().toLowerCase().replaceAll('.','').replaceAll(' ','')
  const map=new Map([['mq','m²'],['m2','m²'],['mc','m³'],['m3','m³'],['ml','m'],['pz','cad'],['n','cad'],['cadauno','cad']])
  return map.get(code)||code
}

export function voceDaListino(row,entry,source,extra=false){
  if(!['SIC24','ARTECNA'].includes(source))throw Error('Listino non riconosciuto.')
  if(unita(entry.unita_misura)!==row.unit)throw Error('L’unità di misura non corrisponde. Scegli una voce in '+row.unit+'.')
  const raw=entry.prezzo_unitario
  const unitPrice=typeof raw==='number'?raw:typeof raw==='string'&&/^\d+([.,]\d+)?$/.test(raw)?Number(raw.replace(',','.')):NaN
  const rate=extra&&source==='SIC24'?1.25:1
  const price=euros(cents(unitPrice*rate))
  if(!Number.isFinite(price)||unitPrice<0||price>9999999.99)throw Error('Prezzo non disponibile o fuori limite.')
  return {...row,source,code:(String(entry.codice||'').slice(0,110)+(rate>1?' +25%':'')),price}
}
