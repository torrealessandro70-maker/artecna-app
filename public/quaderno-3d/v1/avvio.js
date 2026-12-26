import {q,icon,esc,modal,dirty,toast} from './ui.js'
import {defaultRoom,showRoom,currentRoom,scegliStanza,validRoom} from './room.js'
import {stanzeDaFogli} from './import-stanza.js'
import {studio} from './editor/studio.js'

const integrato=window.parent!==window
const avvisa=tipo=>{if(integrato)window.parent.postMessage({tipo},location.origin)}
const termina=()=>{dirty.clear();avvisa('quaderno3d:chiuso')}
function esci(){
  if(q('#modal').open){q('#modal').close();return}
  if(q('#lab').classList.contains('expanded')){q('#expand').click();return}
  if(!dirty.size)return termina()
  modal('Chiudere il 3D?','<p>Ci sono modifiche non salvate. Usa <strong>Salva</strong> per conservare il progetto sul dispositivo prima di uscire. Il Quaderno originale resterà invariato.</p>','Esci senza salvare',termina)
}
q('#esci').hidden=!integrato
q('#esci').innerHTML=icon('x',17)+'Chiudi 3D'
q('#esci').onclick=esci
q('#help').innerHTML=icon('circle-question-mark')
q('#help').onclick=()=>modal('Quaderno 3D · Strumenti',
  '<h3>Inizia dalla pianta</h3><p>Scegli Nuovo, poi Stanza. Indica un angolo e quello opposto, oppure digita 4,20 × 3,50 e premi Invio. Sono misure interne in metri. Muro traccia invece l’asse della parete. Termina con Esc. Con Aggancio i punti si allineano a vertici e griglia da 5 cm. Tieni premuto Alt per liberare il puntatore, Maiusc per gli assi.</p>'+
  '<h3>Modella</h3><p>Porta e Finestra aprono la pianta. Tocca il muro per inserire il vano e trascinalo per spostarlo. Con Forma disegna il perimetro di un solido e chiudilo toccando il primo vertice. Con Estrudi trascina il muro o il solido in verticale, oppure selezionalo e digita l’altezza. Sposta accetta anche due distanze, ad esempio 1 × -0,5.</p>'+
  '<h3>Esplora</h3><p>Usa Orbita e Sposta vista, la rotella o due dita. Misura legge le distanze sul piano orizzontale. Sezione abbassa le pareti davanti a te. La vista arredata riguarda una singola stanza rettangolare.</p>'+
  '<h3>Apri e salva</h3><p>Apri un modello JSON o un Quaderno .artecna con una pianta rettangolare chiusa e calibrata. Salva scarica il modello sul dispositivo. PNG esporta la vista. Le modifiche restano separate dal Quaderno originale. Ctrl+Z annulla, Ctrl+Y ripete.</p>')
let original=null,hasPage=false,loading=false
function choose(data){
  scegliStanza(data,r=>{
    try{editor.importRoom(r)}
    catch(e){q('#importError').textContent=e.message;return false}
  })
}
async function preview(r){
  if(loading)return
  loading=true
  original=JSON.stringify(r)
  q('#pagina').hidden=true
  q('#studio').hidden=true
  q('#lab').hidden=false
  try{
    await showRoom(r);q('#torna').hidden=false;window.scrollTo(0,0)
  }catch{
    back();toast('Vista arredata non disponibile.')
  }finally{loading=false}
}
function back(){
  q('#torna').hidden=true
  q('#pagina').hidden=!hasPage
  q('#lab').hidden=true
  if(q('#lab').classList.contains('expanded'))q('#expand').click()
  dirty.delete('room')
  editor.resume();window.scrollTo(0,0)
}
q('#torna').onclick=()=>{
  const r=currentRoom()
  if(r&&JSON.stringify(r)===original){back();return}
  if(!r){
    modal('Controlla le misure','<p>Le misure nella vista arredata non sono valide. Correggile oppure torna al disegno precedente.</p>','Torna senza modifiche',back)
    return
  }
  modal('Torna al disegno','<p>Vuoi riportare la stanza modificata nel disegno? Verranno ricreati muri, aperture e pavimento. Gli arredi di esempio restano nella vista arredata. Puoi annullare l’operazione dal disegno.</p><button id="discardRoom" class="plain">Torna senza modifiche</button>','Applica e torna',()=>{
    try{editor.applyRoom(r);back()}catch(e){toast(e.message);return false}
  })
  q('#discardRoom').onclick=()=>{q('#modal').close();back()}
}
const editor=studio({initial:defaultRoom(),preview,choose,validRoom})
let ricevuto=false
if(integrato)window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==window.parent)return
  const {tipo,fogli}=event.data||{}
  if(tipo==='quaderno3d:esci')return esci()
  if(tipo!=='quaderno3d:apri'||ricevuto)return
  ricevuto=true;avvisa('quaderno3d:pronto')
  if(!Array.isArray(fogli))return
  const mostra=()=>{
    try{choose(stanzeDaFogli(fogli))}
    catch(e){modal('Verifica il disegno','<p>'+esc(e.message)+'</p>')}
  }
  hasPage=true
  q('#pagina').hidden=false
  q('#pagina').onclick=mostra
  mostra()
})
