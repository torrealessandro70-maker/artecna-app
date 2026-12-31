import { campiOnline } from './online'
import { modelloValido, type Modello } from '../../modello/tipi'

export const etichette: Record<string,string> = {
  cantieri:'Cantieri', sopralluoghi:'Sopralluoghi', rapportini:'Rapportini',
  agenda_attivita:'Agenda', quaderno_progetti:'Quaderno', operai:'Operai',
  preventivi_cantiere:'Preventivi di cantiere', preventivo_lavorazioni:'Lavorazioni a preventivo',
  sal_lavorazioni:'Lavorazioni SAL', note_sopralluogo:'Appunti di sopralluogo',
  timbrature:'Timbrature', materiali_cantiere:'Materiali', attrezzi_cantiere:'Attrezzature',
  fatture_emesse:'Fatture emesse', fatture_fornitori:'Fatture ricevute',
  acconti_cantiere:'Acconti', incassi_non_fatturati:'Incassi extra fatture',
  pagamenti_operai:'Pagamenti operai', pagamenti_fornitori:'Pagamenti fornitori',
  spese_impresa:'Spese impresa', memoria_prezzi:'Memoria prezzi',
}
export const registri = Object.keys(etichette)
export const profiloVuoto = {nome:'',partitaIva:'',indirizzo:'',telefono:'',email:'',logo:''}
export type Profilo = typeof profiloVuoto
export type Riga = Record<string,unknown>
export type Azienda = {
  formato: 'ARTECNA-AZIENDA-1'
  salvata: string
  origine: 'online' | 'locale'
  profilo: Profilo
  modello?: Modello
  dati: Record<string,Riga[]>
}
export function nuova(profilo: Profilo, dati?: Azienda['dati']): Azienda {
  return valida({
    formato:'ARTECNA-AZIENDA-1', salvata:new Date().toISOString(),
    origine:dati ? 'online' : 'locale', profilo,
    dati:dati ?? Object.fromEntries(registri.map(k=>[k,[]])),
  })
}

function oggetto(x: unknown): x is Riga {
  return !!x && typeof x==='object' && !Array.isArray(x)
}
function esatto(x: Riga,chiavi: string[]) {
  return Object.keys(x).length===chiavi.length && chiavi.every(k=>Object.hasOwn(x,k))
}
function valore(x:unknown,profondita=0):boolean {
  if(profondita>12)return false
  if(x===null || typeof x==='boolean' || typeof x==='string' || (typeof x==='number' && Number.isFinite(x)))return true
  if(Array.isArray(x))return x.every(v=>valore(v,profondita+1))
  return oggetto(x) && Object.entries(x).every(([k,v])=>!['__proto__','constructor','prototype'].includes(k) && valore(v,profondita+1))
}

function verificaProfilo(p:unknown):p is Profilo {
  return oggetto(p) && esatto(p,Object.keys(profiloVuoto)) &&
    Object.entries(p).every(([k,v])=>typeof v==='string' && v.length <= (k==='logo'?750000:256)) &&
    typeof p.nome==='string' && !!p.nome.trim() && p.nome.length<=100 &&
    typeof p.logo==='string' && (!p.logo || /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(p.logo))
}

// Prima di ogni salvataggio, anche se il file è stato decifrato correttamente.
// Un registro mancante è diverso da un registro vuoto.
export function valida(v:unknown):Azienda {
  const campiAzienda=['formato','salvata','origine','profilo','dati']
  if(oggetto(v) && Object.hasOwn(v,'modello')){
    if(!modelloValido(v.modello))throw new Error('Modello aziendale non valido nel backup.')
    campiAzienda.push('modello')
  }
  if(!oggetto(v) || !esatto(v,campiAzienda) ||
    v.formato!=='ARTECNA-AZIENDA-1' || (v.origine!=='online' && v.origine!=='locale') || typeof v.salvata!=='string' || !Number.isFinite(Date.parse(v.salvata)) ||
    new Date(v.salvata).toISOString()!==v.salvata || !verificaProfilo(v.profilo) ||
    !oggetto(v.dati) || !esatto(v.dati,registri)) {
    throw new Error('Backup aziendale incompleto o di una versione non compatibile.')
  }
  for(const k of registri) {
    const righe=v.dati[k], campi=new Set(campiOnline[k])
    const ids=new Set<string>()
    const errore='Dati non validi o duplicati nel registro «'+etichette[k]+'».'
    if(!Array.isArray(righe) || !campi.has('id'))throw new Error(errore)
    for(const r of righe){
      if(!oggetto(r) || (typeof r.id!=='string' && !Number.isSafeInteger(r.id)) ||
        !String(r.id).trim() || ids.has(String(r.id)) ||
        !Object.keys(r).some(c=>c!=='id') || !Object.entries(r).every(([c,x])=>campi.has(c) &&
          (x===null || typeof x!=='object' || ['checklist','collegamento','json_voci_ai','accordo_contrattuale'].includes(c))) ||
        !valore(r))throw new Error(errore)
      ids.add(String(r.id))
    }
  }
  return v as Azienda
}
export function conta(a:Azienda){
  return registri.reduce((n,k)=>n+a.dati[k].length,0)
}
export function dataOra(iso:string){
  return new Date(iso).toLocaleString('it-IT',{dateStyle:'short',timeStyle:'short'})
}
export function descrivi(e:unknown) {
  return e instanceof Error ? e.message : 'Operazione non riuscita. Riprova.'
}

export function scarica(testo:string, tipo='application/octet-stream', nome='ARTECNA-'+new Date().toISOString().slice(0,16).replace('T','-').replace(':','')+'.artecna-backup'){
  const url=URL.createObjectURL(new Blob([testo],{type:tipo}))
  const link=document.createElement('a')
  link.href=url
  link.download=nome
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(()=>URL.revokeObjectURL(url),60000)
}

export async function leggiLogo(file:File){
  if(file.size>5*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type)){
    throw new Error('Scegli un logo PNG, JPG o WebP fino a 5 MB.')
  }
  const url=URL.createObjectURL(file)
  try {
    const img=new Image()
    img.src=url
    await img.decode()
    if(!img.naturalHeight || !img.naturalWidth || img.naturalHeight*img.naturalWidth>24000000)throw new Error()
    const canvas=document.createElement('canvas')
    const scala=Math.min(1,560/img.naturalWidth,220/img.naturalHeight)
    canvas.width=Math.max(1,Math.round(img.naturalWidth*scala))
    canvas.height=Math.max(1,Math.round(img.naturalHeight*scala))
    const ctx=canvas.getContext('2d')
    if(!ctx)throw new Error()
    ctx.drawImage(img,0,0,canvas.width,canvas.height)
    return canvas.toDataURL('image/png')
  }catch{throw new Error('Immagine non leggibile. Scegli un logo più piccolo.')}
  finally{URL.revokeObjectURL(url)}
}
