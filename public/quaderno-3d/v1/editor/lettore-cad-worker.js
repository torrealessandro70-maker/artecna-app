import {leggiBIM,maxCAD,assembleParts} from './formati-cad.js'
import {leggiIFC} from './leggi-ifc.js'
import {leggiDWG} from './leggi-dwg.js'

async function openZip(buffer){
  await import('../vendor/lettori/jszip.js')
  let zip
  try{zip=await self.JSZip.loadAsync(buffer)}catch{throw Error('Archivio IFCZIP non leggibile.')}
  const files=zip.filter((_,e)=>!e.dir&&/\.ifc$/i.test(e.name))
  if(files.length!==1)throw Error('Scegli un IFCZIP che contenga un solo file IFC.')
  // Limita i byte effettivamente decompressi, senza estrarre file su disco.
  return new Promise((resolve,reject)=>{
    const chunks=[]
    let size=0
    const stream=files[0].internalStream('uint8array')
    stream.on('data',chunk=>{
      size+=chunk.length
      if(size>maxCAD){
        stream.pause()
        reject(Error('Il file IFC decompresso supera 32 MB.'))
      }else chunks.push(chunk)
    }).on('end',()=>{
      if(size>maxCAD)return
      const result=new Uint8Array(size)
      let offset=0
      for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length}
      resolve(result.buffer)
    }).on('error',()=>reject(Error('Impossibile estrarre il modello IFC.'))).resume()
  })
}
async function read(ext,buffer){
  if(ext==='bim')return leggiBIM(buffer)
  if(ext==='dwg')return leggiDWG(buffer,await import('../vendor/lettori/acad.js'))
  if(ext==='ifczip')buffer=await openZip(buffer)
  return leggiIFC(buffer,await import('../vendor/lettori/web-ifc-api.js'),new URL('../vendor/lettori/',import.meta.url).href)
}
let parts
self.onmessage=async({data})=>{
  const {ext,buffer,ids,seq}=data
  try{
    if(buffer){
      parts=await read(ext,buffer)
      if(!parts.length)throw Error('Il file non contiene elementi importabili.')
      self.postMessage({index:parts.map(({name,category},id)=>({name,category,id})),unit:parts[0].unit,up:parts[0].up})
    }else{
      self.postMessage({seq,raw:assembleParts(ids.map(id=>parts[id]))})
    }
  }catch(e){self.postMessage({seq,error:e.message||'Il file non è leggibile.'})}
}
