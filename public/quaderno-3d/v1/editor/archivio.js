import {check} from './project.js'
import {esc,save,toast,modal,q} from '../ui.js'

export function ambito(c){
  if(!c?.utente||!c.nota)return 'questo-browser'
  const chiave=['nota',c.utente,c.nota]
  // La cronologia precedente appartiene al disegno originale.
  if(c.disegno&&c.disegno!=='originale')chiave.push(c.disegno)
  return JSON.stringify(chiave)
}
const chiaveLocale='artecna.archivio3d.locale.v1'
const locale=()=>{try{return localStorage.getItem(chiaveLocale)==='si'}catch{return false}}
const errore='Archivio locale non disponibile. Usa Modello JSON per una copia.'
let connessione
function database(){
  if(!connessione)connessione=new Promise((ok,no)=>{
    const req=indexedDB.open('artecna-archivio-3d',1)
    req.onupgradeneeded=()=>{
      const store=req.result.createObjectStore('versioni',{keyPath:'id'})
      store.createIndex('ambito','ambito')
    }
    req.onerror=req.onblocked=()=>no(Error(errore))
    req.onsuccess=()=>ok(req.result)
  })
  return connessione
}

export function daScartare(lista,limite=20){
  return lista.filter(r=>!r.titolo).sort((a,b)=>b.data-a.data).slice(limite).map(r=>r.id)
}

async function operazione(scope,nuova=null){
  const db=await database()
  return new Promise((ok,no)=>{
    const tx=db.transaction('versioni',nuova?'readwrite':'readonly')
    const store=tx.objectStore('versioni')
    const req=store.index('ambito').getAll(scope)
    let rows
    req.onsuccess=()=>{
      rows=req.result.sort((a,b)=>b.data-a.data)
      if(!nuova)return
      if(!nuova.titolo && rows[0]?.json===nuova.json)return
      const record={...nuova,ambito:scope,id:crypto.randomUUID(),data:Date.now()}
      store.add(record);rows.unshift(record)
      const vecchie=daScartare(rows)
      for(const id of vecchie)store.delete(id)
      rows=rows.filter(v=>!vecchie.includes(v.id))
    }
    tx.oncomplete=()=>ok(rows)
    tx.onabort=tx.onerror=()=>no(Error(errore))
  })
}
export function pacchetto(scene){
  const issue=check(scene)
  if(issue)throw Error(issue)
  const json=JSON.stringify({formato:'ARTECNA-MODELLO-3',scene})
  if(new Blob([json]).size>16e6)throw Error('Modello oltre 16 MB. Riduci il progetto per archiviare.')
  return json
}
// Anche dal sopralluogo si esporta solo la scena già aperta, sul dispositivo.
export async function fileModello(scene,formato){
  if(formato==='json')return new Blob([pacchetto(scene)],{type:'application/json'})
  if(formato==='skp'){
    const [{esportaSKP},{create}]=await Promise.all([import('./esporta-skp.js'),import('../vendor/lettori/skp.js')])
    return esportaSKP(scene,create)
  }
  const {esportaDXF,esportaIFC,esportaDAE}=await import('./esporta-cad.js')
  if(formato==='dae')return esportaDAE(scene)
  if(formato==='dxf')return esportaDXF(scene)
  if(formato==='ifc')return esportaIFC(scene)
  throw Error('Scegli un formato di esportazione.')
}
export function apriVersione(r,scope){
  if(r.ambito!==scope)throw Error('Versione di un altro sopralluogo.')
  return leggiPacchetto(r.json)
}
export function leggiPacchetto(json){
  if(typeof json!=='string'||new Blob([json]).size>16e6)throw Error('Modello 3D non leggibile.')
  const dati=JSON.parse(json)
  if(dati?.formato!=='ARTECNA-MODELLO-3'||!dati.scene)throw Error('Versione non valida.')
  const msg=check(dati.scene)
  if(msg)throw Error(msg)
  return dati.scene
}
const data=r=>new Date(r.data).toLocaleString('it-IT')
const nomeFile=s=>(s.name??s.nome).replace(/[^\p{L}0-9._ -]/gu,'_').trim()||'Modello'
export function archivio({leggi,ripristina,comeNuovo}){
  let contesto=null,attivo=locale(),timer=null,precedente=null,attesa=null,stato='',avvisato=false
  const aggiorna=msg=>{
    stato=msg
    const node=q('#cadState')
    if(node&&!contesto?.sincronizza){node.title=msg;node.textContent=msg}
  }
  async function scrivi(s,titolo=''){
    const scope=ambito(contesto)
    return operazione(scope,{json:pacchetto(s),titolo,nome:s.name,elementi:s.items.length,cantiere:contesto?.cantiere?.nome||''})
  }
  async function invia(){
    clearTimeout(timer)
    const s=attesa
    if(!s||!attivo)return
    attesa=null
    try{
      await scrivi(s)
      if(s===leggi())aggiorna('Bozza locale')
      avvisato=false
    }catch{
      precedente=null
      aggiorna('Salva su file')
      if(!avvisato)toast(errore)
      avvisato=true
    }
  }
  function modifica(s,dirty){
    if(!attivo)return
    if(s===precedente){if(stato)aggiorna(stato);return}
    if(!dirty){if(attesa)void invia();precedente=s;stato='';return}
    precedente=s;attesa=s
    aggiorna('In salvataggio…')
    clearTimeout(timer);timer=setTimeout(invia,1100)
  }
  async function collega(c){
    await invia()
    contesto=c;attivo=true;precedente=null;stato=''
    try{
      const righe=await operazione(ambito(c))
      if(c.sincronizza)return righe[0]
      if(righe.length)toast('Bozza disponibile in Organizza → Archivio 3D · '+data(righe[0]))
    }catch{toast(errore)}
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)void invia()})
  window.addEventListener('pagehide',invia)
  async function apri(){
    const scope=ambito(contesto)
    await invia()
    const rows=await operazione(scope).catch(()=>null)
    if(ambito(contesto)!==scope)return
    const s=leggi()
    const testata=contesto?[contesto.cantiere?.nome,contesto.nome,contesto.sincronizza?s.name:''].filter(Boolean).join(' · '):'Questo browser'
    const el=modal('Archivio 3D', '<p><strong>'+esc(testata)+'</strong></p>'+
      (contesto?.sincronizza?'<p>Usa Disegni 3D per scegliere fra i disegni del sopralluogo. Qui trovi la cronologia locale del disegno aperto. Puoi usare una versione per creare un altro disegno.</p>':
      '<p>Le versioni restano in questo browser. Per trasferire il disegno usa Modello JSON. Se cancelli i dati del browser perderai le copie locali.</p>')+
      '<p>DXF e IFC includono tutti i piani e le fasi. Il JSON conserva le impostazioni del Quaderno.</p>'+
      '<p><button class="soft" data-file="json">Modello JSON</button> <button class="soft" data-file="dxf">Esporta DXF</button> <button class="soft" data-file="ifc">Esporta IFC</button></p>'+
      '<p role="status" id="archEsito"></p>'+
      (!rows?'<p>'+errore+'</p>':!attivo?'<p>La cronologia senza sopralluogo è condivisa da chi usa questo profilo del browser.</p><button class="primary" id="archAttiva">Attiva salvataggio locale</button>':
      '<p>Salvataggio automatico attivo · ultime 20 bozze e versioni con nome.'+(!contesto?' Archivio condiviso sul dispositivo. <button id="archStop" class="plain">Disattiva</button>':'')+'</p>'+
      '<label>Nome della versione<input id="archTitolo" maxlength="80" placeholder="Es. Stato di fatto"></label><button id="archSalva" class="primary">Salva versione</button>'+
      '<h3>Versioni del disegno</h3>'+(rows.map((r,j)=>'<p><strong>'+esc(r.titolo||'Bozza automatica')+' · '+esc(r.nome)+'</strong><br>'+esc(data(r))+' · '+r.elementi+' elementi<br><button class="soft" data-riprendi="'+j+'">Ripristina</button> '+(contesto?.sincronizza?'<button class="soft" data-nuovo="'+j+'">Apri come nuovo</button> ':'')+'<button class="plain" data-scarica="'+j+'">Scarica JSON</button></p>').join('')||'<p>Nessuna versione disponibile.</p>')))
    const esito=q('#archEsito',el)
    const azione=(button,fn)=>{if(button)button.onclick=async()=>{
      button.disabled=true
      try{await fn()}catch(e){esito.textContent=e.message||errore}finally{button.disabled=false}
    }}
    azione(q('#archAttiva',el),async()=>{localStorage.setItem(chiaveLocale,'si');attivo=true;await scrivi(s);await apri()})
    azione(q('#archStop',el),()=>{localStorage.removeItem(chiaveLocale);attivo=false;void apri()})
    azione(q('#archSalva',el),async()=>{
      const titolo=q('#archTitolo',el).value.trim()
      if(!titolo)throw Error('Dai un nome alla versione.')
      await scrivi(s,titolo);await apri()
    })
    for(const b of el.querySelectorAll('[data-file]'))azione(b,async()=>{
      const ext=b.dataset.file
      const file=await fileModello(s,ext)
      save(file,nomeFile(s)+'.'+ext)
      esito.textContent='File preparato. Verifica le geometrie nel programma di destinazione.'
    })
    for(const b of el.querySelectorAll('[data-scarica]'))azione(b,()=>{
      const row=rows[Number(b.dataset.scarica)]
      save(new Blob([row.json],{type:'application/json'}),nomeFile(row)+'.json')
    })
    for(const b of el.querySelectorAll('[data-nuovo]'))azione(b,async()=>{
      const next=apriVersione(rows[Number(b.dataset.nuovo)],scope)
      if(next.underlay){
        const {pageImage}=await import('./base-pdf.js')
        await pageImage(next.underlay.source)
      }
      if(ambito(contesto)!==scope||leggi()!==s||!el.open||!b.isConnected)throw Error('Riapri l’archivio.')
      comeNuovo(next)
    })
    for(const b of el.querySelectorAll('[data-riprendi]'))azione(b,async()=>{
      const row=rows[Number(b.dataset.riprendi)],next=apriVersione(row,scope)
      if(!confirm('Ripristinare la versione del '+data(row)+'? Il modello corrente sarà conservato come bozza.'+(contesto?.sincronizza?' Aggiornerai solo il disegno aperto nel sopralluogo.':'')))return
      if(leggi()!==s)throw Error('Il disegno è cambiato. Riapri l’archivio.')
      if(s.items.length||s.underlay||s.meta)await scrivi(s)
      if(next.underlay){
        const {pageImage}=await import('./base-pdf.js')
        await pageImage(next.underlay.source)
      }
      if(ambito(contesto)!==scope||leggi()!==s||!el.open||!b.isConnected)throw Error('Riapri l’archivio.')
      el.close();ripristina(next);toast(contesto?.sincronizza?'Versione ripristinata. Attendi la conferma di salvataggio.':'Versione ripristinata.')
    })
  }
  return {apri,modifica,collega,invia}
}
