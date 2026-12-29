import {fontiQuantita} from './preventivo-dati.js'

export const euro=n=>n===null?'Da prezzare':n.toLocaleString('it-IT',{style:'currency',currency:'EUR'})
export const misura=n=>n.toLocaleString('it-IT',{useGrouping:false,maximumFractionDigits:4})
export const titolo=data=>data.type==='variante'?'Variante di cantiere':'Preventivo'
export const totale=data=>(data.unpriced?'Parziale delle voci prezzate':'Totale')+' IVA esclusa'
const ref=r=>r.code?r.source+' '+r.code:r.source

// I costi di acquisto e le tariffe della squadra rimangono nella distinta interna.
export function testoPreventivo(name,data){
  const righe=[titolo(data)+' · '+name,'Quaderno 3D · '+fontiQuantita[data.scope]]
  for(const [i,r] of data.rows.entries()){
    righe.push((i+1)+'. '+r.description+' | '+misura(r.quantity)+' '+r.unit+
      (r.price===null?' | Da prezzare':' | '+euro(r.price)+'/'+r.unit+' | '+euro(r.amount))+' | '+ref(r))
  }
  righe.push(totale(data)+' '+euro(data.total))
  if(data.unpriced)righe.push('Voci da prezzare '+data.unpriced)
  return righe.join('\n')
}

function tabella(data){
  return [['Fonte','Lavorazione','UM','Quantità','Prezzo unitario €','Importo €'],
    ...data.rows.map(r=>[ref(r),r.description,r.unit,r.quantity,r.price,r.amount]),
    ['',totale(data),'','','',data.total]]
}

export function csvPreventivo(data,interno=false){
  const rows=interno?[
    ['Distinta interna','Materiali','UM','Fabbisogno con sfrido','Costo unitario €','Costo €'],
    ...data.materials.map(m=>['',m.name,m.unit,m.quantity,m.cost,m.amount]),
    [],['Lavorazione','Quantità','UM','Ore/UM','Ore','€/h','Materiale','Consumo/UM','Sfrido %','Fabbisogno','UM materiale','Costo complessivo €'],
    ...data.rows.map(r=>[r.description,r.quantity,r.unit,r.hours,r.laborHours,r.rate,r.material,r.usage,r.waste,r.need,r.mu,r.expenses]),
    [],['Ore totali',data.hours],['Manodopera €',data.labor],['Materiali €',data.supplies],['Costi inseriti €',data.expenses]
  ]:tabella(data)
  const field=s=>typeof s==='number'?String(s).replace('.',','):'"'+String(s??'').replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"'
  return '\ufeff'+rows.map(row=>row.map(field).join(';')).join('\r\n')
}

export function stampaPreventivo(name,data){
  const out=document.createElement('article')
  out.className='q3print'
  function tag(name,content){
    const t=document.createElement(name)
    t.textContent=content
    out.append(t)
    return t
  }
  tag('h2','ARTECNA · '+titolo(data))
  tag('h1',name)
  tag('p',fontiQuantita[data.scope]+' · '+new Date().toLocaleDateString('it-IT'))
  const table=tag('table',''),head=table.createTHead(),body=table.createTBody()
  for(const [i,row] of tabella(data).entries()){
    const tr=(i?body:head).insertRow()
    for(const [j,x] of row.entries())tr.insertCell().textContent=x===null?(j===4?'Da prezzare':'—'):
      typeof x==='number'?(j>3?euro(x):misura(x)):x
  }
  if(data.unpriced)tag('p','Voci ancora da prezzare · '+data.unpriced)
  document.body.append(out)
  document.body.classList.add('q3printing')
  try{window.print()}finally{out.remove();document.body.classList.remove('q3printing')}
}
