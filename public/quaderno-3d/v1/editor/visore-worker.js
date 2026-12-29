import { creaMotore } from './visore-ray.js'

let engine,foto=[]
self.onmessage=({data})=>{
  const {scene,config,id,width,height,first,last,samples,mode}=data
  try{
    if(data.foto)foto=data.foto
    if(scene)engine=creaMotore(scene,{...config,foto})
    const bytes=engine.rows(width,height,first,last,samples,mode)
    self.postMessage({id,first,last,bytes},[bytes.buffer])
  }catch(e){self.postMessage({id,error:e.message})}
}
