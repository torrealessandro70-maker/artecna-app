// Le annotazioni collegate vengono ricalcolate nel modello. Le unità del
// testo restano metri e metri quadrati anche cambiando l'unità dell'editor.
const numero=new Intl.NumberFormat('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2})
export function valore(n){
  // Elimina il residuo binario dei raccordi prima dell'arrotondamento a due decimali.
  const misura=Number(Number(n).toFixed(10))
  return n>0&&misura<.005?'< 0,01':numero.format(misura)
}
export function formatoMisura({area,grossArea,perimeter}){
  const superficie=grossArea>area?
    'Area netta '+valore(area)+' m²\nVuoto per pieno '+valore(grossArea)+' m²':
    'Area '+valore(area)+' m²'
  return superficie+'\nPerimetro '+valore(perimeter)+' m'
}

// L'ingombro in pixel è lo stesso per selezione, anteprima e stampa.
export function dimensioniMisura(mark){
  const lines=formatoMisura(mark).split('\n')
  const area=lines[0],perimeter=lines.at(-1),grossArea=lines.length===3?lines[1]:null
  const width=Math.max(136+8*Math.max(0,area.length-16,perimeter.length-17),
    grossArea?180+8*Math.max(0,grossArea.length-24):0)
  return {width,height:grossArea?62:44,area,grossArea,perimeter}
}

function posizione(cam,mark){
  const [point]=mark.points
  let {x,y}=cam.project(point.x,point.y,point.z)
  const size=dimensioniMisura(mark)
  // In una stampa su più fogli, tenere insieme tutte le righe sul foglio
  // che contiene il punto di posa, anche se cade sul bordo di due pagine.
  const tile=cam.printTile
  if(tile){
    if(x<tile.x||x>=tile.x+tile.w||y<tile.y||y>=tile.y+tile.h)return null
    const dx=size.width/2+3,dy=size.height/2+3
    x=Math.max(tile.x+dx,Math.min(x,tile.x+tile.w-dx))
    y=Math.max(tile.y+dy,Math.min(y,tile.y+tile.h-dy))
  }
  return {x,y,...size}
}

export function disegnaMisura(ctx,cam,mark,preview=false,active=false){
  const box=posizione(cam,mark)
  if(!box)return
  const {x,y,width,height,area,grossArea,perimeter}=box
  if(x+width/2<0||x-width/2>cam.w||y+height/2<0||y-height/2>cam.h)return
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x-width/2,y-height/2,width,height,5)
  ctx.fillStyle=preview?'#e7f4ffe6':'#fffffffa'
  ctx.fill()
  ctx.strokeStyle=preview?'#095bb5':active?'#d35b08':'#007c77'
  ctx.lineWidth=active?2:1.2
  ctx.setLineDash(preview?[5,3]:[])
  ctx.stroke()
  ctx.fillStyle='#102e4f'
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.font='700 13px Inter, Arial'
  ctx.fillText(area,x,y-(grossArea?17:8),width-12)
  if(grossArea){
    ctx.font='600 12.5px Inter, Arial'
    ctx.fillText(grossArea,x,y,width-12)
  }
  ctx.font='550 12px Inter, Arial'
  ctx.fillText(perimeter,x,y+(grossArea?17:9),width-12)
  ctx.restore()
}

export function trovaMisura(scene,cam,p){
  const marks=scene.meta?.marks||[]
  for(let i=marks.length-1;i>=0;i--){
    const mark=marks[i]
    if(mark.type!=='surface')continue
    const box=posizione(cam,mark)
    if(box&&Math.abs(p.x-box.x)<=box.width/2&&Math.abs(p.y-box.y)<=box.height/2)return mark
  }
  return null
}
