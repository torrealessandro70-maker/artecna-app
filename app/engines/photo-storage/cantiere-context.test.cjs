/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS */
const {test}=require('node:test'),a=require('node:assert/strict')
const {uploadHarness,contestoUploadFotoCantiere,fotoNelCantiere,selezione}=require('./galleria.fixture.cjs')
/* eslint-enable @typescript-eslint/no-require-imports */
const A={id:'00000003-1111-4111-8111-111111111111',nome:'SMOKE comune'},B={id:'00000004-1111-4111-8111-111111111111',nome:'SMOKE comune'}

test('Galleria reale, originale prima sul PC e soltanto la miniatura in Storage',async()=>{
 const h=uploadHarness({...A})
 a.equal(await h.run(),true)
 a.deepEqual(h.azioni,['copia','mini'])
 a.equal(h.uploads.length,1)
 a.equal(h.rows.length,1)
 const f=h.rows[0]
 a.equal(f.cantiere_id,A.id)
 a.equal(f.cantiere,A.nome)
 a.deepEqual([f.file_path,f.file_url,f.immagine_base64],[null,null,''])
 a.equal(h.uploads[0].bucket,'foto-cantieri-private')
 a.ok(f.thumbnail_url.endsWith('/storage/v1/object/authenticated/foto-cantieri-private/'+h.uploads[0].path))
 a.ok(h.uploads[0].path.endsWith('/'+f.id+'.mini.jpg'))
 a.deepEqual(h.uploads[0].bytes,Buffer.from(await h.jpeg.arrayBuffer()))
 a.deepEqual(Buffer.from(await h.copie.get(f.id).dato.arrayBuffer()),h.png)
 a.deepEqual(h.removed,[])
 a.equal(fotoNelCantiere(f,A,[A,B]),true)
 a.equal(fotoNelCantiere(f,B,[A,B]),false)
})
test('Galleria senza cartella, con permesso negato o scrittura fallita, nessun invio o reset',async()=>{
 for(const opzioni of [{senzaPc:true},{negata:true},{discoPieno:true},{cambiata:true}]){
   const h=uploadHarness(A,opzioni)
   a.equal(await h.run(),false)
   a.deepEqual([h.uploads.length,h.rows.length,h.clears.length,h.copie.size],[0,0,0,0])
   a.equal(h.alerts.length,1)
 }
})
test('upload rifiutato prima di Storage se manca ID stabile, anche con nome uguale valido',async()=>{
 for(const c of [null,{nome:A.nome},{id:'invalid',nome:A.nome}]){const h=uploadHarness(c);a.equal(await h.run(),false);a.equal(h.uploads.length,0);a.equal(h.rows.length,0)}
})
test('cambio scheda durante upload: identità iniziale conservata, nessun lookup per nome',async()=>{
 const selected={...A};const h=uploadHarness(selected,{duringAuth:()=>Object.assign(selected,B)});a.equal(await h.run(),true);a.equal(h.rows[0].cantiere_id,A.id);a.equal(h.rows[0].cantiere,A.nome)
})
test('Errore metadati, rimuove solo la miniatura e conserva l’originale sul PC',async()=>{
 const h=uploadHarness(A,{insertError:true})
 a.equal(await h.run(),false)
 a.equal(h.rows.length,0)
 a.equal(h.copie.size,1)
 a.equal(h.uploads.length,1)
 a.deepEqual(h.removed,h.uploads.map(x=>x.path))
 a.equal(h.clears.length,0)
})
test('legacy: visibile con nome univoco, esclusa su omonimia; nessuna associazione persistita',()=>{
 const old={cantiere:A.nome,cantiere_id:null};a.equal(fotoNelCantiere(old,A,[A]),true);a.equal(fotoNelCantiere(old,A,[A,B]),false);a.equal(fotoNelCantiere(old,B,[A,B]),false);a.equal(old.cantiere_id,null)
})
test('ID autorevole dopo rinomina e nome omonimo su ID estraneo',()=>{
 const f={cantiere:'Nome precedente',cantiere_id:A.id};a.equal(fotoNelCantiere(f,A,[A,B]),true);a.equal(fotoNelCantiere({...f,cantiere:A.nome},B,[A,B]),false)
 const snap=contestoUploadFotoCantiere(A);a.deepEqual(snap,{cantiere_id:A.id,cantiere:A.nome})
})

test('Galleria: confermare due copie identiche produce un solo originale, una miniatura e una voce',async()=>{
 const {png}=uploadHarness(A)
 const h=uploadHarness(A,{foto:[png,Buffer.from(png)]})
 a.equal(await h.run(),true)
 a.deepEqual(h.azioni,['copia','mini'])
 a.equal(h.rows.length,1)
 a.equal(h.copie.size,1)
 a.match(h.alerts[0],/Doppioni scartati: 1/)
})
test('Galleria: se manca l’indice al controllo finale la selezione resta disponibile e non ci sono scritture',async()=>{
 const h=uploadHarness(A,{erroreIndice:true})
 a.equal(await h.run(),false)
 a.deepEqual([h.azioni,h.clears,h.rows],[[],[],[]])
 a.match(h.alerts[0],/Elenco foto non disponibile/)
})

test('Selezione da clic o trascinamento: copie rinominate, stessi nomi con byte diversi, file non validi',async()=>{
 const {png,jpeg}=uploadHarness(A)
 const foto=new File([png],'prima.png',{type:'image/png'})
 const copia=new File([png],'rinominata.png',{type:'image/png'})
 const omonima=new File([jpeg],'prima.png',{type:'image/jpeg'})
 const falso=new File(['testo'],'vuota.jpg',{type:'image/jpeg'})
 const {nuove,nonValide}=await selezione.preparaSelezioneFoto([foto,copia,falso,omonima],async()=>new Set())
 a.equal(nonValide,1)
 a.equal(nuove.length,2)
 a.match(nuove[0],/^data:image\/png/)
 a.match(nuove[1],/^data:image\/jpeg/)
 const precedenti=[nuove[0]]
 a.deepEqual(selezione.unisciFoto(precedenti,nuove),nuove)
 a.equal(selezione.unisciFoto(nuove,nuove),nuove)
 a.deepEqual(precedenti,[nuove[0]])
})
test('Selezione: esclude i riscontri verificati e conserva le foto se la cartella è scollegata',async()=>{
 const {png}=uploadHarness(A)
 const foto=new File([png],'cantiere.png',{type:'image/png'})
 const presenti=await selezione.preparaSelezioneFoto([foto],async impronte=>impronte)
 a.deepEqual(presenti,{nuove:[],nonValide:0,daVerificare:false})
 const attesa=await selezione.preparaSelezioneFoto([foto,foto],async()=>{throw Error('Permesso non concesso')})
 a.equal(attesa.daVerificare,true)
 a.equal(attesa.nuove.length,1)
})
