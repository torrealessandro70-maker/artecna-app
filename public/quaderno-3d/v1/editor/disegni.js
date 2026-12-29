import {q,esc,modal} from '../ui.js'
import {leggiPacchetto} from './archivio.js'

export const chiaveNome=s=>s.trim().normalize('NFC').toLocaleLowerCase('it-IT')

export function elencoIniziale(modello){
  if(modello===undefined)return []
  if(modello?.versione===1&&modello.revisione)
    return [{...modello,id:'originale',nome:leggiPacchetto(modello.json).name.trim(),aggiornato:''}]
  const indice=modello?.versione==='indice'
  if((!indice&&modello?.versione!==2)||modello.bloccato||!Array.isArray(modello.disegni)||
    modello.disegni.some(d=>!d?.id||!d.revisione||typeof d.nome!=='string'||(!indice&&typeof d.json!=='string')))
    throw Error('Raccolta non leggibile.')
  return modello.disegni.map(d=>({...d}))
}

// Conserviamo in memoria solo le scene già aperte. Una lettura fallita si può
// ritentare senza toccare né la scena corrente né le altre voci dell'elenco.
export async function leggiVoce(voce,{utente,nota},richiesta){
  const json=voce.json??await richiesta({azione:'apri3d',utente,nota,disegno:voce.id,base:voce.revisione})
  const scena=leggiPacchetto(json)
  if(scena.name.trim()!==voce.nome)throw Error('Nome del disegno non corrispondente. Riapri il sopralluogo.')
  voce.json=json
  return scena
}

export function nomeDisponibile(nome,disegni,id){
  const valore=nome.trim()
  if(!valore||valore.length>90)throw Error('Indica un nome di massimo 90 caratteri.')
  if(disegni.some(d=>d.id!==id&&chiaveNome(d.nome)===chiaveNome(valore)))
    throw Error('Esiste già un disegno con questo nome. Scegli un altro nome.')
  return valore
}
export function suggerisciNome(nome,disegni){
  const usati=new Set(disegni.map(d=>chiaveNome(d.nome)))
  const base=nome.trim()||'Disegno'
  let n=1,proposta=base.slice(0,90)
  while(usati.has(chiaveNome(proposta))){
    const suffisso=' ('+(++n)+')'
    proposta=base.slice(0,90-suffisso.length).trimEnd()+suffisso
  }
  return proposta
}
const data=d=>d.aggiornato?new Date(d.aggiornato).toLocaleString('it-IT',{dateStyle:'short',timeStyle:'short'}):'Modello originale'
const errore='<p id="erroreDisegni" role="alert"></p>'

// Durante il cambio si attende la conferma prima di lasciare il disegno attivo.
async function esegui(el,fn){
  if(el.getAttribute('aria-busy')==='true')return false
  const msg=q('#erroreDisegni',el),pulsanti=el.querySelectorAll('button,input')
  const ferma=e=>e.preventDefault()
  el.addEventListener('cancel',ferma)
  el.setAttribute('aria-busy','true')
  pulsanti.forEach(b=>b.disabled=true)
  msg.textContent='Attendi la conferma del sopralluogo…'
  try{await fn();return true}
  catch(e){msg.textContent=e.message||'Operazione non riuscita.';return false}
  finally{
    el.removeEventListener('cancel',ferma)
    el.removeAttribute('aria-busy')
    pulsanti.forEach(b=>b.disabled=false)
  }
}

export function finestraDisegni({lista,attivo,leggi,apri,crea,importa}){
  function nuovo(tipo='nuovo',modello){
    const copia=tipo==='copia',file=tipo==='importa'
    const partenza=copia?leggi():file?modello:null
    const suggerito=copia?partenza.name+' – copia':file?partenza.name:'Nuovo disegno'
    const titolo=copia?'Salva con nome':file?'Importa come nuovo disegno':'Nuovo disegno'
    const el=modal(titolo,
      '<p>'+(copia?'Crea una copia indipendente di <strong>'+esc(partenza.name)+'</strong>.':
        file?'Aggiungi il modello ai disegni di questo sopralluogo.':'Inizia con una pianta vuota.')+
      ' Gli altri disegni restano invariati.</p>'+
      '<label>Nome del disegno<input id="cadNewName" maxlength="90" autocomplete="off" placeholder="Es. Stato di fatto" value="'+esc(suggerisciNome(suggerito,lista()))+'"></label>'+errore,
      copia?'Salva copia':file?'Importa e salva':'Crea disegno',()=>esegui(el,async()=>{
        const name=nomeDisponibile(q('#cadNewName',el).value,lista())
        await crea(partenza?{...partenza,name}:{name,items:[]},!partenza)
      }))
    const campo=q('#cadNewName',el)
    campo.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();q('#modalAction',el).click()}}
    campo.select()
  }
  function mostra(){
    const disegni=[...lista()].sort((a,b)=>b.aggiornato.localeCompare(a.aggiornato))
    const el=modal('Disegni 3D del sopralluogo',
      '<div class="qDisegni"><div class="qAzioni"><button class="primary" id="creaDisegno">Nuovo disegno</button>'+
      '<button class="soft" id="importaDisegno">Importa da file</button>'+
      (attivo()?'<button class="soft" id="copiaDisegno">Salva con nome</button>':'')+
      '<button class="soft" id="daStanza">Da pianta 2D</button></div>'+
      (disegni.length?'<p>Apri un disegno. Le modifiche si salvano solo in quello aperto.</p>':
        '<p>Qui ritroverai i tuoi disegni anche da tablet e telefono.</p>')+
      '<div class="qElenco">'+disegni.map((d,i)=>'<button data-apri-disegno="'+i+'"'+(attivo()===d.id?' aria-current="true"':'')+'>'+
        '<span><strong>'+esc(d.nome)+'</strong><small>'+esc(data(d))+'</small></span><b>'+(attivo()===d.id?'Continua':'Apri')+'</b></button>').join('')+
      '</div>'+errore+'</div>')
    q('#creaDisegno',el).onclick=()=>nuovo()
    q('#importaDisegno',el).onclick=()=>{el.close();importa()}
    q('#daStanza',el).onclick=()=>{el.close();q('#pagina').click()}
    const copia=q('#copiaDisegno',el)
    if(copia)copia.onclick=()=>nuovo('copia')
    for(const b of el.querySelectorAll('[data-apri-disegno]'))b.onclick=async()=>{
      const d=disegni[Number(b.dataset.apriDisegno)]
      if(attivo()===d.id||await esegui(el,()=>apri(d.id)))el.close()
    }
  }
  return {mostra,nuovo,validaNome:nome=>nomeDisponibile(nome,lista(),attivo())}
}
