export const fontiQuantita={
  'ambienti:after':'Ambienti · Progetto','ambienti:before':'Ambienti · Stato di fatto',
  'computo:work':'Computo · Interventi','computo:before':'Computo · Stato di fatto',
  'computo:after':'Computo · Progetto','computo:demo':'Computo · Demolizioni','computo:new':'Computo · Nuovo'
}
export const lavorazioni={
  base:'Voce originale',demolizione:'Demolizione intonaco',intonaco:'Rifacimento intonaco',
  rasatura:'Rasatura',fissativo:'Fissativo',pittura:'Pittura',rivestimento:'Rivestimento',battiscopa:'Battiscopa'
}
export const unitaMateriali=['m²','m','m³','kg','l','cad','sacchi','confezioni']
const valid=(n,max=9999999.99)=>Number.isFinite(n)&&n>=0&&n<=max
const exact=(v,keys)=>v&&typeof v==='object'&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k))
const string=(s,n)=>typeof s==='string'&&s.length<=n&&[...s].every(c=>c.charCodeAt(0)>=32)
const fields=['key','task','description','unit','quantity','price','source','code','material','mu','usage','waste','cost','hours','rate']

// Nessun totale viene letto dal file. Si conservano solo quantità confermate
// e dati di analisi per poter confrontare una revisione con il modello.
export function preventivoValido(p){
  if(!exact(p,['type','scope','rows'])||!['preventivo','variante'].includes(p.type)||
    typeof p.scope!=='string'||!Object.hasOwn(fontiQuantita,p.scope)||
    !Array.isArray(p.rows)||p.rows.length>1500)return false
  let size=0
  const bases=new Map()
  for(const r of p.rows){
    if(!exact(r,fields)||!string(r.key,281000)||!r.key.length||(size+=r.key.length)>2500000||
       typeof r.task!=='string'||!Object.hasOwn(lavorazioni,r.task)||!string(r.description,650)||!r.description.trim()||
       !['m²','m³','m','cad'].includes(r.unit)||!valid(r.quantity,1e9)||r.quantity===0||
       !(r.price===null||valid(r.price))||!['ARTECNA','SIC24','Manuale','Modello'].includes(r.source)||
       !string(r.code,120)||!string(r.material,140)||!unitaMateriali.includes(r.mu)||
       !valid(r.usage,100000)||!valid(r.waste,100)||!valid(r.cost)||!valid(r.hours,1000)||!valid(r.rate))return false
    const tasks=bases.get(r.key)||new Set()
    if(tasks.has('base')||tasks.has(r.task)||(r.task==='base'&&tasks.size))return false
    tasks.add(r.task)
    bases.set(r.key,tasks)
  }
  return true
}
