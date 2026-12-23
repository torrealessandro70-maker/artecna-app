// Rampa rettilinea. Il pavimento superiore coincide con l'ultima alzata.
// Confronti in cm prima di arrotondare. DM 236/1989, 8.1.10: solo 2A+P e P.
export function calcoloRampa(h:number,l:number,comune:boolean){
  if(!(h>0 && l>0 && Number.isFinite(h+l)))return
  const minimo=comune?30:25
  const candidati=Array.from({length:100},(_,i)=>{
    const pedate=i+1,alzate=pedate+1
    const a=h/alzate,p=l/pedate,rapporto=2*a+p
    const da=Math.max(minimo,62-2*a)*pedate,fino=(64-2*a)*pedate
    const scarto=Math.max(da-l,l-fino,0)
    return {pedate,alzate,a,p,rapporto,da,fino,scarto,ammesso:scarto<=1e-7}
  }).filter(c=>c.da<=c.fino+1e-7)
  return candidati.sort((a,b)=>a.ammesso!==b.ammesso?Number(b.ammesso)-Number(a.ammesso):
    a.ammesso?Math.abs(a.rapporto-63)-Math.abs(b.rapporto-63):a.scarto-b.scarto)[0]
}
