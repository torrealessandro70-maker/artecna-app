import {icons} from './icons.js'
export const q=(s,r=document)=>r.querySelector(s)
export const qa=(s,r=document)=>Array.from(r.querySelectorAll(s))
export const esc=t=>String(t??'').replace(/[<>"'&]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
export const icon=(name,size=20)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>'
export const btn=(id,ic,title,cls='')=>'<button id="'+id+'" class="iconbtn '+cls+'" aria-label="'+esc(title)+'" title="'+esc(title)+'">'+icon(ic)+'</button>'
export const euroNum=(v,n=2)=>Number(v).toLocaleString('it-IT',{minimumFractionDigits:n,maximumFractionDigits:n})
export function save(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),20000)}
let timer
export function toast(text){const t=q('#toast');t.hidden=false;t.textContent=text;clearTimeout(timer);timer=setTimeout(()=>{t.hidden=true},4500)}
export function modal(title,html,action='',onok=null){
 const el=q('#modal')
 el.innerHTML='<header><h2>'+esc(title)+'</h2>'+btn('chiudiModal','x','Chiudi')+'</header><div class="modalBody">'+html+'</div>'+(action?'<footer><button class="plain" id="annullaModal">Annulla</button><button id="modalAction" class="primary">'+esc(action)+'</button></footer>':'')
 q('#chiudiModal').onclick=()=>el.close()
 if(action){q('#annullaModal').onclick=()=>el.close();q('#modalAction').onclick=async()=>{if(await onok?.()!==false) el.close()}}
 if(!el.open)el.showModal()
 return el
}
export const dirty=new Set()
window.addEventListener('beforeunload',e=>{if(dirty.size){e.preventDefault();e.returnValue=''}})
