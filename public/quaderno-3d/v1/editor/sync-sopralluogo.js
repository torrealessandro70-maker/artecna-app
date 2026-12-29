// Le scene dell'editor sono immutabili. Confermiamo solo la scena ricevuta
// dal server, anche se durante l'invio si è già disegnato o annullato altro.
export function sincronizza({iniziale,invia,stato,conferma,ritardo=1600}){
  let attuale=iniziale, salvata=iniziale, timer, attesa, incerto=false
  const pendente=()=>incerto||attuale!==salvata||!!attesa
  function modifica(scene){
    if(scene===attuale)return
    attuale=scene
    clearTimeout(timer)
    if(attesa)return
    if(!pendente()){stato('Salvato');return}
    stato('Salva')
    timer=setTimeout(salva,ritardo)
  }
  async function esegui(){
    try{
      while(incerto||attuale!==salvata){
        const copia=attuale
        stato('Invio…')
        await invia(copia)
        incerto=false
        salvata=copia
        conferma(copia)
      }
      stato('Salvato')
      return true
    }catch(e){
      // Una risposta persa potrebbe corrispondere a una scrittura completata.
      incerto=true
      const msg=e?.message||'Invio non riuscito.'
      stato(msg.startsWith('Conflitto')?'Conflitto':'Riprova',msg)
      return false
    }finally{attesa=null}
  }
  function salva(){
    clearTimeout(timer)
    if(!attesa&&pendente())attesa=Promise.resolve().then(esegui)
    return attesa||Promise.resolve(true)
  }
  return {modifica,salva,pendente}
}
