import {leggiSKP} from './leggi-skp.js'

self.onmessage=async({data:file})=>{
  try{
    self.postMessage(leggiSKP(await file.arrayBuffer(),file.name))
  }catch(e){
    self.postMessage({errore:e.message||'Il file SketchUp non è leggibile.'})
  }
}
