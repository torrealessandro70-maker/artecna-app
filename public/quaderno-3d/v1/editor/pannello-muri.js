import {dist,along,openingCenter,wallCorners} from './geometry.js'
import {gridValue} from './scatto.js'
import {lengthText,formatLength} from '../units.js'
import {q,esc} from '../ui.js'
import {analizzaPareti,creaPareti,vicino,trattoIndicato,applicaPareti,vanoSotto} from './trasforma-muro.js'

const span=w=>dist(w.a,w.b)
function centroVano(w,request,width){
  const at=gridValue(vicino([w],request.pos).at,request.step)
  return openingCenter(w,at,width)
}
function misure(w){
  return lengthText(span(w))+' × '+lengthText(w.t)+' · altezza '+lengthText(w.h)+(w.z?' · base '+lengthText(w.z):'')
}
function riepilogo(walls){
  const count=walls.length===1?'1 muro':walls.length+' muri'
  const openings=walls.flatMap(w=>w.openings)
  const doors=openings.filter(o=>o.kind==='door').length,windows=openings.length-doors
  const lines=walls.map(w=>'<li>'+misure(w)+'</li>')
  return '<strong>'+count+'</strong> · '+lengthText(walls.reduce((sum,w)=>sum+span(w),0))+' totali'+
    (walls.length===1?'<p>'+misure(walls[0])+'</p>':'<details><summary>Misure dei tratti</summary><ol>'+lines.join('')+'</ol></details>')+
    (openings.length?'<p>Fori riconosciuti · '+doors+' '+(doors===1?'porta':'porte')+' e '+windows+' '+(windows===1?'finestra':'finestre')+'</p>':'')
}

// Pianta della sola selezione. Il marcatore A corrisponde all'origine
// della distanza editabile, indipendentemente da come fu tracciato il solido.
function anteprima(canvas,walls,index,vano,plan){
  const ctx=canvas.getContext('2d'),width=canvas.width,height=canvas.height
  ctx.clearRect(0,0,width,height)
  let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity
  for(const w of [...walls,...plan.existing])for(const p of wallCorners(w)){
    x=Math.min(x,p.x);X=Math.max(X,p.x)
    y=Math.min(y,p.y);Y=Math.max(Y,p.y)
  }
  const traces=plan.pending.map(({source})=>source.vertices||source.points)
  for(const ps of traces)for(const p of ps){
    x=Math.min(x,p.x);X=Math.max(X,p.x);y=Math.min(y,p.y);Y=Math.max(Y,p.y)
  }
  const scale=Math.min((width-86)/Math.max(X-x,.01),(height-60)/Math.max(Y-y,.01))
  const xy=p=>[width/2+(p.x-(x+X)/2)*scale,height/2+(p.y-(y+Y)/2)*scale]
  function stroke(a,b,color,size){
    ctx.beginPath();ctx.moveTo(...xy(a));ctx.lineTo(...xy(b));ctx.lineWidth=Math.max(2,size*scale)
    ctx.strokeStyle=color;ctx.stroke()
  }
  function drawWall(w,color){
    if(!('cutA'in w))return stroke(w.a,w.b,color,w.t)
    const [a,...rest]=wallCorners(w)
    ctx.beginPath();ctx.moveTo(...xy(a))
    for(const p of rest)ctx.lineTo(...xy(p))
    ctx.closePath();ctx.fillStyle=color;ctx.fill()
  }
  for(const w of plan.existing)drawWall(w,'#536479')
  const colors=plan.ready.flatMap(e=>e.tratti.map(()=>e.rettifica?'#ae6400':'#008065'))
  for(const [j,w] of walls.entries()){
    drawWall(w,index===j?'#115caa':colors[j])
    for(const o of w.openings)stroke(along(w,o.at-o.w/2),along(w,o.at+o.w/2),'#9fdcfe',w.t)
  }
  for(const [n,ps] of traces.entries()){
    const source=plan.pending[n].source
    const outlines=source.faces?source.faces.map(face=>face.map(k=>ps[k])):[ps]
    ctx.beginPath()
    for(const points of outlines){
      ctx.moveTo(...xy(points[0]))
      for(const p of points.slice(1))ctx.lineTo(...xy(p))
      if(source.kind!=='path')ctx.closePath()
    }
    ctx.strokeStyle='#c73b32';ctx.lineWidth=3;ctx.stroke()
    const [u,v]=xy(ps[0])
    ctx.fillStyle='#aa3327';ctx.beginPath();ctx.arc(u,v,16,0,Math.PI*2);ctx.fill()
    ctx.fillStyle='#fff';ctx.font='bold 20px Arial';ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillText(String(n+1),u,v)
  }
  if(vano){
    const w=walls[index]
    stroke(along(w,vano.at-vano.w/2),along(w,vano.at+vano.w/2),'#e77619',w.t)
    const [u,v]=xy(w.a)
    ctx.beginPath();ctx.arc(u,v,18,0,Math.PI*2);ctx.fillStyle='#153249';ctx.fill()
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 22px Arial';ctx.fillStyle='#fff';ctx.fillText('A',u,v+1)
  }
}

export function pannelloMuri({scene,keys,request,defaults,side,field,val,askForm,apply}){
  if(!keys.length)throw Error('Seleziona prima una o più linee, facce o pareti disegnate come solidi.')
  const plan=analizzaPareti(scene,keys,request?.architrave,{adatta:true})
  const {ready,skipped,altezza,spessore,existing,pending,rettifiche}=plan
  const skippedTarget=request&&skipped.find(e=>e.source.id===request.targetId)
  if((!ready.length||skippedTarget)&&request?.fallback)return null
  if(skippedTarget)throw Error(skippedTarget.reason)
  if(!ready.length&&(request||keys.length===1))throw Error(skipped[0]?.reason||'Scegli una parete visibile sul piano attivo.')
  const walls=creaPareti(plan,{...defaults,side})
  const sources=ready.filter(e=>e.source.kind!=='wall').length
  const created=walls.length-(ready.length-sources)
  const unchanged=skipped.filter(e=>e.source.kind!=='wall'&&!pending.includes(e))
  const report={created,remaining:pending.map(e=>e.source.id)}
  const options=Object.entries({left:'Sinistra',center:'Centro',right:'Destra'})
  const vani=walls.some(w=>w.openings.length)
  const kind=request?.kind,door=kind==='door',label=door?'porta':'finestra'
  const hit=request?trattoIndicato(plan,walls,request.targetId,request.pos):null
  if(request&&!hit)throw Error('Indica una delle pareti trasformabili della selezione.')
  const opening=request&&defaults[kind]
  const target=hit&&walls[hit.index]
  const entry=request&&ready.find(e=>e.source.id===request.targetId)
  const arch=target&&entry.tratti.length===1&&entry.tratti[0].t&&entry.h&&vanoSotto(target,opening)
  const selected=!request?.architrave&&target?.openings.find(o=>Math.abs(o.at-hit.at)<=o.w/2+1e-7)
  const at=target&&centroVano(target,request,opening.w)
  const original=selected||{...opening,at}
  const fields=(altezza?field('convertHeight','Altezza da creare',defaults.h):'')+
    (spessore?field('convertThickness','Spessore da creare',defaults.t)+
      '<label>Lato rispetto alla traccia<select id="convertSide">'+options.map(([k,t])=>'<option value="'+k+'" '+(k===side?'selected':'')+'>'+t+'</option>').join('')+'</select></label>':'')
  const notices=[]
  if(plan.linked.size)notices.push('I gruppi trasformati saranno scollegati dal componente. Le altre copie resteranno invariate.')
  if(plan.stili)notices.push('I muri manterranno la finitura di base. Gli stili riservati ai solidi verranno rimossi.')
  if(vani)notices.push('I fori passanti che partono dalla base diventano porte, quelli rialzati diventano finestre.')
  if(selected)notices.push('In questo punto c’è già un foro. Verifica tipo e misure del vano da inserire.')
  const multiple=keys.length>1
  const counts='<div id="convertCounts">'+[
    '<b>'+keys.length+' selezionati</b>',
    sources>rettifiche?'<span class="q3ready">'+(sources-rettifiche)+' da trasformare</span>':'',
    rettifiche?'<span class="q3adjust">'+rettifiche+' da rettificare</span>':'',
    existing.length?'<span class="q3existing">'+existing.length+' già '+(existing.length===1?'muro':'muri')+'</span>':'',
    pending.length?'<span class="q3pending">'+pending.length+' da verificare</span>':'',
    unchanged.length?'<span>'+unchanged.length+(unchanged.length===1?' invariato':' invariati')+'</span>':''
  ].filter(Boolean).join('')+'</div>'
  const html='<div class="q3wallConvert"><p>'+(arch?'Questo tratto è rialzato di '+lengthText(target.z)+'. Scegli dove inserire la '+label+'.':
    multiple?(request?'La selezione sarà trasformata insieme. La '+label+' verrà inserita solo sul tratto blu.':
      sources?'Trasforma insieme le pareti riconosciute. I muri esistenti restano invariati.':'Nessuna nuova parete riconosciuta. Il disegno resta invariato.'):
    request?'La parete selezionata deve diventare un muro per inserire la '+label+'.':'I muri sostituiranno le geometrie riconosciute. Potrai inserirvi porte e finestre.')+'</p>'+
    (multiple?counts:'')+
    '<canvas width="840" height="'+(multiple?360:208)+'" aria-label="Anteprima in pianta"></canvas>'+
    '<div id="convertSummary" aria-live="polite"></div>'+
    (rettifiche?'<p class="q3attention">Con la conferma rettifichi '+rettifiche+' '+(rettifiche===1?'profilo':'profili')+'. Ogni vertice si sposta al massimo di 5 mm e l’area varia al massimo del 2%.</p>':'')+
    (pending.length?'<details class="q3skipped q3pending" open><summary>In rosso · '+pending.length+' da verificare</summary><p>Le forme in rosso resteranno invariate.</p><ol>'+pending.map(s=>'<li>'+esc(s.name)+' · '+esc(s.reason)+'</li>').join('')+'</ol></details>':'')+
    (unchanged.length?'<details class="q3skipped"><summary>Altri elementi lasciati invariati · '+unchanged.length+'</summary><ul>'+unchanged.map(s=>'<li>'+esc(s.name)+' · '+esc(s.reason)+'</li>').join('')+'</ul></details>':'')+
    notices.map(t=>'<p class="q3attention">'+t+'</p>').join('')+
    (arch?'<label>Posizione del vano<select id="convertLintel"><option value="within">Nella parete rialzata</option><option value="below">Sotto l’architrave</option></select></label>'+
      '<p class="q3attention" id="lintelNote" hidden>Il muro verrà esteso fino al piano. Fuori dal vano verrà aggiunta muratura. Verifica che lo spazio sotto sia libero.</p>':'')+
    (fields?'<div class="measure">'+fields+'</div>':'')+
    (request?'<h3>'+(door?'Porta':'Finestra')+' sul tratto blu</h3><div class="measure">'+
      field('convertWidth','Larghezza',selected?.w??opening.w)+field('convertOpeningHeight','Altezza vano',selected?.h??opening.h)+
      (door?'':field('convertSill','Davanzale',selected?.sill??opening.sill))+field('convertAt','Centro da A',selected?.at??at)+'</div>':'')+
    '<p class="muted">Dopo la conferma, Ctrl+Z ripristina gli originali in un solo passo.</p></div>'
  const confirm=rettifiche?(request?'Rettifica e inserisci':'Rettifica e trasforma'):
    request?'Trasforma e inserisci':pending.length?'Trasforma solo '+sources:'Trasforma'
  const dialog=askForm(request?'Trasforma e inserisci '+label:'Trasforma in muro',html,()=>{
    const result=preview()
    if(!result)return false
    return apply({...result,report})
  },confirm)
  const canvas=q('.q3wallConvert canvas',dialog)
  if(!ready.length){
    anteprima(canvas,[],null,null,plan)
    q('#modalAction').disabled=true
    return dialog
  }
  let initial=original,manual=false
  function preview(){
    q('#workError').textContent=''
    try{
      const current=creaPareti(plan,{h:altezza?val('convertHeight',.1,20):defaults.h,
        t:spessore?val('convertThickness',.04,.8):defaults.t,side:spessore?q('#convertSide').value:side})
      let vano=null
      if(request){
        const w=current[hit.index]
        if(arch){
          const below=q('#convertLintel').value==='below'
          q('#lintelNote').hidden=!below
          const values=below?arch:original
          if(initial!==values){
            initial=values
            manual=false
            q('#convertWidth').value=formatLength(values.w)
            q('#convertOpeningHeight').value=formatLength(values.h)
            q('#convertAt').value=formatLength(values.at)
            if(!door)q('#convertSill').value=formatLength(values.sill)
          }
          if(below){w.h+=w.z;delete w.z}
        }
        // Se l'utente punta un vano già scavato, sostituisci solo quel vano.
        if(selected)w.openings.splice(target.openings.indexOf(selected),1)
        const exact=(key,initial,min=0)=>q('#'+key).value===formatLength(initial)?initial:val(key,min)
        const width=exact('convertWidth',initial.w,.1)
        // Il raccordo di due assi cambia l'origine A quando cambiano lato
        // e spessore. Mantieni il clic finché il centro non è scritto a mano.
        if(!manual&&!selected&&initial===original){
          initial.at=centroVano(w,request,width)
          q('#convertAt').value=formatLength(initial.at)
        }
        vano={wallId:w.id,kind,w:width,
          h:exact('convertOpeningHeight',initial.h,.1),
          sill:door?0:exact('convertSill',initial.sill),at:manual?val('convertAt',0):initial.at}
        if(door&&opening.glazing)vano.glazing=opening.glazing
        for(const k of ['windowType','doorType','panels','depth','frameColor','frameFinish','paneTone'])
          if(k in opening)vano[k]=opening[k]
      }
      q('#convertSummary').innerHTML=riepilogo(current)
      anteprima(canvas,current,hit?.index,vano,plan)
      return applicaPareti(scene,plan,current,vano)
    }catch(error){q('#workError').textContent=error.message;return null}
  }
  q('.q3wallConvert',dialog).oninput=event=>{
    if(event.target.id==='convertAt')manual=true
    preview()
  }
  preview()
  return dialog
}
