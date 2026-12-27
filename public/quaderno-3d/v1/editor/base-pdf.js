// La pagina è un riferimento sul piano XY, separato da oggetti, selezione e computo.
// a e b sono pixel della pagina, l'origine e la distanza reale sono in metri.
const pictures = new WeakMap()
const validated = new WeakSet()
const between = (n,low,high) => Number.isFinite(n) && n>=low && n<=high
const fields = (o,keys) => o && typeof o==='object' && !Array.isArray(o) &&
  Object.keys(o).length===keys.length && keys.every(k=>Object.hasOwn(o,k))
const point = (p,w,h) => fields(p,['x','y']) && between(p.x,0,w) && between(p.y,0,h)

export function pageBox({source,a,b,metres,x,y}) {
  const scale=metres/Math.hypot(b.x-a.x,b.y-a.y)
  return {x:x-a.x*scale,y:y-a.y*scale,w:source.width*scale,h:source.height*scale,scale}
}
export function pageCorners(base) {
  if(!base || base.hidden)return []
  const {x,y,w,h}=pageBox(base)
  return [{x,y,z:0},{x:x+w,y,z:0},{x:x+w,y:y+h,z:0},{x,y:y+h,z:0}]
}

// Solo JPEG generati dal canvas, senza URL esterni. Controlla le dimensioni
// dichiarate dal JPEG prima di affidare la decodifica al browser.
function sourceOK(src) {
  if(validated.has(src))return true
  if(!fields(src,['width','height','jpeg','page']))return false
  const {width:w,height:h,jpeg,page}=src
  if(![w,h,page].every(Number.isInteger)||!between(w,1,4096)||!between(h,1,4096)||w*h>10500000||
    !between(page,1,1e6)||typeof jpeg!=='string'||jpeg.length>8e6||!jpeg.startsWith('data:image/jpeg;base64,/9j/')||
    !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(jpeg)||(jpeg.length-23)%4)return false
  try{
    const head=atob(jpeg.slice(23,23+16384)),word=i=>head.charCodeAt(i)*256+head.charCodeAt(i+1)
    for(let i=2;i+9<head.length;){
      const marker=word(i),size=word(i+2)
      if(marker<0xff00||size<2||marker===0xffda)return false
      if(marker===0xffc0||marker===0xffc1||marker===0xffc2){
        if(word(i+5)!==h||word(i+7)!==w)return false
        validated.add(Object.freeze(src))
        return true
      }
      i+=2+size
    }
  }catch{return false}
  return false
}
export function checkBase(base) {
  const keys=['source','a','b','metres','x','y','opacity','hidden']
  for(const key of ['storey','tag']){
    if(!base||!Object.hasOwn(base,key))continue
    if(typeof base[key]!=='string'||!base[key]||base[key].length>96)return 'Livello della pianta PDF non valido.'
    keys.push(key)
  }
  if(!fields(base,keys) || !sourceOK(base.source))
    return 'Immagine della pianta non valida.'
  const {source:{width,height},a,b,metres,x,y,opacity,hidden}=base
  if(!point(a,width,height)||!point(b,width,height)||Math.hypot(b.x-a.x,b.y-a.y)<2)
    return 'Indica due punti distinti della pagina.'
  if(!between(metres,.001,600)||!between(x,-200,200)||!between(y,-200,200)||
    !between(opacity,.1,1)||typeof hidden!=='boolean')return 'Misura o posizione della pianta non valida.'
  const box=pageBox(base)
  if(Math.max(box.w,box.h)>400||Math.max(box.w,box.h)<.01)
    return 'Scala fuori intervallo. Verifica gli estremi e l’unità di misura (pagina fino a 400 m).'
  return ''
}
export async function pageImage(src) {
  if(!sourceOK(src))throw Error('Immagine della pianta non valida.')
  if(pictures.has(src))return pictures.get(src)
  const image=new Image()
  image.src=src.jpeg
  try{await image.decode()}catch{throw Error('Immagine della pianta illeggibile.')}
  if(image.naturalWidth!==src.width||image.naturalHeight!==src.height)throw Error('Dimensioni della pianta non valide.')
  pictures.set(src,image)
  return image
}

export function paintBase(ctx,cam,base) {
  if(!base||base.hidden)return
  const img=pictures.get(base.source)
  if(!img)return
  const {x,y,w,h}=pageBox(base)
  const o=cam.project(x,y),u=cam.project(x+w,y),v=cam.project(x,y+h)
  ctx.save()
  ctx.globalAlpha=base.opacity
  ctx.transform((u.x-o.x)/img.width,(u.y-o.y)/img.width,(v.x-o.x)/img.height,(v.y-o.y)/img.height,o.x,o.y)
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(img,0,0)
  ctx.restore()
}
