// Nel JSON restano soltanto le scelte dell'utente. Le misure si ricavano dai muri.
const record=(o,fields)=>o&&typeof o==='object'&&!Array.isArray(o)&&
  Object.keys(o).length===fields.length&&fields.every(k=>Object.hasOwn(o,k))
const testo=(s,n)=>typeof s==='string'&&s.length<=n&&[...s].every(c=>c.charCodeAt(0)>=32)
const elenco=(rows,n,valid)=>Array.isArray(rows)&&rows.length<=n&&rows.every(valid)&&
  new Set(rows.map(r=>r.key)).size===rows.length

export function ambientiValidi(rooms){
  let bytes=0
  return elenco(rooms,1000,r=>record(r,['key','name','height','work'])&&
    testo(r.key,280000)&&/^[a-zA-Z0-9_:/.+-]+$/.test(r.key)&&(bytes+=r.key.length)<2000000&&
    testo(r.name,70)&&r.name.trim()!==''&&
    (r.height===null||Number.isFinite(r.height)&&r.height>=.1&&r.height<=20)&&
    elenco(r.work,1000,j=>record(j,['key','finish','price'])&&testo(j.key,180)&&
      /^[a-zA-Z0-9_:.#-]+$/.test(j.key)&&testo(j.finish,90)&&
      (j.price===null||Number.isFinite(j.price)&&j.price>=0&&j.price<=9999999.99)))
}
