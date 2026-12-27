const storageKey='artecna.quaderno3d.agganci.v1'
export function preferences(storage){
  const defaults={snap:true,gridSnap:false,step:.05}
  try{
    const data=JSON.parse((storage??globalThis.localStorage).getItem(storageKey))
    for(const k of ['snap','gridSnap'])if(typeof data?.[k]==='boolean')defaults[k]=data[k]
    if(Number.isFinite(data?.step)&&data.step>=.001&&data.step<=10)defaults.step=data.step
  }catch{ /* Senza memoria locale valgono le impostazioni iniziali. */ }
  return defaults
}
export function savePreferences({snap,gridSnap,step},storage){
  try{(storage??globalThis.localStorage).setItem(storageKey,JSON.stringify({snap,gridSnap,step}));return true}
  catch{return false}
}
// Senza scatto il puntatore conserva anche le frazioni di millimetro.
export const gridValue=(x,step)=>step>0?Math.round(Math.round(x/step)*step*1e8)/1e8:x
