import {fileModello} from './archivio.js'
import {esc,modal,q,save,toast} from '../ui.js'

const formati=[
  ['json','Quaderno 3D','Per continuare in ARTECNA. Conserva modello, quote, materiali, prezzi e l’eventuale pianta di sfondo.'],
  ['skp','SketchUp','Crea una copia con gruppi, categorie e materiali. Conserva l’originale per quote, annotazioni e scene di SketchUp.'],
  ['dae','COLLADA per SketchUp','In SketchUp scegli Importa e seleziona il file COLLADA. Geometria in metri con colori di base.'],
  ['dxf','CAD 3D','Per programmi CAD e SketchUp con importazione DXF. Scegli i metri per mantenere la scala.'],
  ['ifc','BIM · IFC4','Per lo scambio BIM con piani, muri, aperture e infissi. Verifica le geometrie nel programma di destinazione.']
]
const suffissi=/(\.(json|skp|dae|dxf|ifc))+$/i
export function nomeEsportazione(valore){
  const nome=valore.trim().replace(suffissi,'').trim()
  if(!nome||nome.length>90||nome.endsWith('.')||/[<>:"/\\|?*]/.test(nome)||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(nome)||/\p{Cc}/u.test(nome))
    throw Error('Scegli un nome valido fino a 90 caratteri, senza barre, virgolette o caratteri riservati.')
  return nome
}

export function salvaConNome(scene,sopralluogo,confermaLocale){
  const suggerito=scene.name.replace(suffissi,'').replace(/[<>:"/\\|?*]/g,'-').trim()
  const scelte=formati.map(([ext,titolo],i)=>
    '<label><input type="radio" name="cadFormato" value="'+ext+'"'+(i?'':' checked')+'>'+
    '<span>'+titolo+'</span><b>.'+ext+'</b></label>').join('')
  const el=modal('Salva con nome',
    '<div class="cadSaveAs"><label for="cadNomeFile">Nome del file</label>'+
    '<div class="cadFileName"><input id="cadNomeFile" maxlength="95" autocomplete="off" value="'+esc(suggerito)+'"><b id="cadEstensione"></b></div>'+
    '<fieldset><legend>Formato di esportazione</legend>'+scelte+'</fieldset>'+
    '<div class="cadFileNote" aria-live="polite"></div>'+
    (sopralluogo?'<small>Scarichi una copia sul dispositivo. Il disegno nel sopralluogo resta invariato.</small>':'')+
    '<div id="cadEsitoFile" role="alert"></div></div>',
    'Salva sul dispositivo',async()=>{
      if(inCorso)return false
      inCorso=true
      const formato=selezione()
      const blocca=e=>e.preventDefault()
      const controlli=el.querySelectorAll('button,input')
      try{
        const name=nomeEsportazione(campo.value)
        const copia={...scene,name}
        el.addEventListener('cancel',blocca)
        controlli.forEach(b=>b.disabled=true)
        azione.textContent='Preparazione…'
        esito.textContent=''
        const file=await fileModello(copia,formato)
        if(!el.open||!campo.isConnected)return false
        const nome=name+'.'+formato
        save(file,nome)
        if(formato==='json'&&!sopralluogo)confermaLocale(copia,nome)
        toast('Download avviato · '+nome)
        return true
      }catch(e){
        esito.textContent=e instanceof TypeError?'Impossibile preparare il file. Verifica la connessione e riprova.':e.message||'Esportazione non riuscita.'
        return false
      }finally{
        el.removeEventListener('cancel',blocca)
        controlli.forEach(b=>b.disabled=false)
        azione.textContent='Salva sul dispositivo'
        inCorso=false
      }
    })
  let inCorso=false
  const campo=q('#cadNomeFile',el),azione=q('#modalAction',el),esito=q('#cadEsitoFile',el)
  const selezione=()=>q('input[name="cadFormato"]:checked',el).value
  function aggiorna(){
    const ext=selezione()
    q('#cadEstensione',el).textContent='.'+ext
    q('.cadFileNote',el).textContent=formati.find(f=>f[0]===ext)[2]+
      (ext==='json'?'':' Esporta tutti i piani e le fasi. Conserva il JSON per le modifiche in ARTECNA.')
    esito.textContent=''
  }
  q('fieldset',el).onchange=aggiorna
  campo.oninput=()=>{esito.textContent=''}
  campo.onblur=()=>{campo.value=campo.value.trim().replace(suffissi,'')}
  campo.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();azione.click()}}
  aggiorna()
  if(!window.matchMedia('(pointer:coarse)').matches){
    campo.focus()
    campo.select()
  }
}
