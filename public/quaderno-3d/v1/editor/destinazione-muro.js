import {latoInterno} from './lati-finitura.js'
import {lengthText} from '../units.js'
import {nomiParti,zonaDi} from './linea-faccia.js'

const fianchi=['side+','side-']
const nomi={'side+':'Destra','side-':'Sinistra',top:'Sommità',a:'Testata A',b:'Testata B',reveal:'Spallette dei vani'}
const opposto=k=>k==='side+'?'side-':'side+'

// La scelta resta fisica nel file. «Interno» dipende dal contesto in cui
// si applica il rivestimento, non ricalcola i materiali dopo una modifica.
export function destinazione(scene,walls,click,scelta={}){
  const lati=new Map(walls.map(w=>[w.id,{interno:latoInterno(scene,w),clic:click.get(w.id),wall:w}]))
  return {wall:walls[0],lati,scope:scelta.scope||'picked',manual:scelta.manual||'',band:scelta.band||'lower'}
}
export function facceMuro(d,id){
  const {interno,clic}=d.lati.get(id)||{}
  if(d.scope==='all')return ['all']
  if(d.scope==='both')return fianchi
  if(d.scope==='inside'||d.scope==='outside'){
    const k=interno||d.manual
    if(!k)return []
    return [d.scope==='inside'?k:opposto(k)]
  }
  if(nomi[d.scope])return [d.scope]
  return [nomi[clic]?clic:interno||'side+']
}
export function finituraLato(w,d){
  const coat=w.coatings?.[facceMuro(d,w.id)[0]]
  return coat&&zonaDi(coat,d.band)||coat||w
}
function aggiorna(target,value){
  target.color=value.color
  if(value.material){
    if(target.material!==value.material)delete target.finish
    target.material=value.material
  }
  if(value.finish)target.finish={...value.finish}
}
export function rivestiMuro(w,d,value){
  const faces=facceMuro(d,w.id)
  if(!faces.length)throw Error('Indica quale lato è interno per i muri senza una stanza riconoscibile.')
  if(faces[0]==='all'){
    aggiorna(w,value)
    delete w.coatings
    return
  }
  w.coatings??={}
  for(const key of faces){
    const src=w.coatings[key]||w
    if(src.band){
      if(d.band==='both'){
        for(const region of [src,src.band.upper,...(src.band.cuts||[]).map(t=>t.upper)])aggiorna(region,value)
      }else{
        const region=zonaDi(src,d.band)
        if(!region)throw Error('La zona scelta non esiste su questa faccia.')
        aggiorna(region,value)
      }
      continue
    }
    const dst={color:src.color}
    if(src.material)dst.material=src.material
    if(src.finish)dst.finish={...src.finish}
    aggiorna(dst,value)
    w.coatings[key]=dst
  }
}

function schema(d){
  const w=d.wall,faces=facceMuro(d,w.id)
  const on=k=>faces.includes('all')||faces.includes(k)
  const col=k=>on(k)?'#e56b10':'#ccd9e5'
  const t=Math.atan2(w.b.y-w.a.y,w.b.x-w.a.x)
  const c=Math.cos(t),s=Math.sin(t),x=54*c,y=54*s
  const label=(k,sign)=>'<text x="'+(80+sign*x)+'" y="'+(69+sign*y)+'" text-anchor="middle" fill="#163658" font-size="13" font-weight="700">'+k+'</text>'
  return '<svg viewBox="0 0 160 130" aria-hidden="true"><g transform="translate(80 65) rotate('+(t*180/Math.PI)+')">'+
    '<rect x="-42" y="-10" width="84" height="20" fill="'+col('top')+'" stroke="#8da7bd"/>'+
    '<path d="M-42 -10H42" stroke="'+col('side-')+'" stroke-width="5"/><path d="M-42 10H42" stroke="'+col('side+')+'" stroke-width="5"/>'+
    '<path d="M-42 -10V10" stroke="'+col('a')+'" stroke-width="5"/><path d="M42 -10V10" stroke="'+col('b')+'" stroke-width="5"/>'+
    (on('reveal')&&w.openings?.length?'<path d="M-8 -13V13M8 -13V13" stroke="#fff" stroke-width="5"/>':'')+
    '</g>'+label('A',-1)+label('B',1)+'</svg>'
}

export function controlloMuro(root,d,onChange,preview=false){
  const wrap=document.createElement('div')
  wrap.className='q3lato'
  const w=d.wall,first=d.lati.get(w?.id),many=d.lati.size>1
  const picked=first?.clic
  const title=k=>nomi[k]+(first?.interno&&fianchi.includes(k)?' · '+(k===first.interno?'interno':'esterno'):'')
  const label=!w||many?'Solo faccia cliccata':picked?'Faccia cliccata · '+title(picked):'Un lato · '+title(first.interno||'side+')
  const labels={picked:label,inside:'Interno',outside:'Esterno',both:'Entrambi i lati',all:'Tutto il muro',
    'side-':'Sinistra da A verso B','side+':'Destra da A verso B',top:'Sommità',a:'Testata A',b:'Testata B'}
  if(!w||many||w.openings?.length)labels.reveal='Spallette dei vani'
  const options=Object.entries(labels).map(([v,name])=>'<option value="'+v+'">'+name+'</option>').join('')
  wrap.innerHTML='<label>Applica sul muro<select data-wall-scope>'+options+'</select></label>'+
    '<label hidden>Interno sui muri senza stanza<select data-wall-inside><option value="">Indica il lato…</option><option value="side-">Sinistra da A verso B</option><option value="side+">Destra da A verso B</option></select></label>'+
    '<label hidden>Parte da rivestire<select data-wall-band></select></label>'+
    '<div class="q3latoNota"></div>'
  const band=wrap.querySelector('[data-wall-band]')
  const scope=wrap.querySelector('[data-wall-scope]'),manual=wrap.querySelector('[data-wall-inside]'),note=wrap.querySelector('.q3latoNota')
  scope.value=labels[d.scope]?d.scope:'picked'
  manual.value=d.manual
  function aggiornaScelta(){
    d.scope=scope.value
    d.manual=manual.value
    const ambigua=[...d.lati.values()].some(v=>!v.interno)
    const relativa=['inside','outside'].includes(d.scope)
    manual.parentElement.hidden=!(ambigua&&relativa)
    const incompleta=ambigua&&relativa&&!d.manual
    const bands=[]
    for(const {wall} of d.lati.values())for(const key of facceMuro(d,wall.id)){
      const b=wall.coatings?.[key]?.band
      if(b)bands.push(b)
    }
    band.parentElement.hidden=!bands.length
    if(bands.length){
      const b=bands[0],limit=bands.every(t=>t.height===b.height)&&b.height?lengthText(b.height):''
      const [prima,seconda]=nomiParti(b)
      band.innerHTML='<option value="lower">'+prima+(limit?' · fino a '+limit:'')+'</option>'+
        '<option value="upper">'+seconda+(limit?' · da '+limit:'')+'</option><option value="both">Entrambe le parti</option>'
      const multiple=bands.find(t=>t.cuts)
      if(multiple){
        band.innerHTML=['lower','upper',...multiple.cuts.map((_,j)=>'r'+j)].map((key,j)=>
          '<option value="'+key+'">Zona '+(j+1)+'</option>').join('')+'<option value="both">Tutte le zone</option>'
      }else if(/^r/.test(d.band))d.band='lower'
      band.value=d.band
    }
    let help=''
    if(incompleta)help='Indica il lato interno per procedere.'
    else if(d.scope==='all')help='Elimina le divisioni e sostituisce le finiture su tutte le facce.'
    else if(d.scope==='both')help='Solo le due facce lunghe.'
    else if(!w)help='In pianta tocca il bordo desiderato.'
    else if(many&&d.scope==='picked')help='Una faccia per muro. Senza clic vale l’interno riconosciuto, altrimenti il lato destro.'
    else if(w&&!many){
      const k=facceMuro(d,w.id)[0]
      if(fianchi.includes(k))help=nomi[k]+' da A verso B'+(first.interno?' · '+(first.interno===k?'interno':'esterno'):'')
      else help=nomi[k]
    }
    note.innerHTML=(w&&!many&&preview?schema(d):'')+'<span>'+help+'</span>'
    return !incompleta
  }
  scope.onchange=manual.onchange=()=>{aggiornaScelta();onChange(d)}
  band.onchange=()=>{d.band=band.value;onChange(d)}
  aggiornaScelta()
  root.append(wrap)
  return aggiornaScelta
}
