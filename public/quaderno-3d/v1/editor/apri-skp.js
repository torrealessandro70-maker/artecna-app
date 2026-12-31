// Il lettore binario lavora fuori dal thread dell'editor e solo per un file SKP.
export function apriSKP(file,signal){
  if(!file.size)throw Error('Il file SketchUp è vuoto.')
  if(file.size>32*1024*1024)throw Error('Il file SketchUp supera 32 MB. Esporta una parte del modello.')
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./lettore-skp-worker.js',import.meta.url),{type:'module'})
    const annulla=()=>fine('Apertura annullata.')
    const timer=setTimeout(()=>fine('La lettura di SketchUp richiede troppo tempo. Prova con un modello più leggero.'),30000)
    function fine(errore,risultato){
      clearTimeout(timer)
      signal?.removeEventListener('abort',annulla)
      worker.terminate()
      if(errore)reject(Error(errore))
      else resolve(risultato)
    }
    if(signal?.aborted)return annulla()
    signal?.addEventListener('abort',annulla,{once:true})
    worker.onerror=()=>fine('Lettore SketchUp non disponibile. Ricarica la pagina e riprova.')
    worker.onmessageerror=()=>fine('Impossibile trasferire il modello al Quaderno.')
    worker.onmessage=({data})=>fine(data.errore,data)
    try{worker.postMessage(file)}catch{fine('Impossibile leggere il file SketchUp dal dispositivo.')}
  })
}
