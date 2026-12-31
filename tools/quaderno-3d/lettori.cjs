/* eslint-disable @typescript-eslint/no-require-imports -- Script di preparazione per npm. */
const {copyFileSync,mkdirSync,writeFileSync,readFileSync}=require('node:fs')
const {join,resolve}=require('node:path')
const esbuild=require('esbuild')
const target=resolve(__dirname,'../../public/quaderno-3d/v1/vendor/lettori')
mkdirSync(target,{recursive:true})
const assets=[
  ['@node-projects/acad-ts','dist/index-min.js','acad.js'],
  ['@node-projects/acad-ts','LICENSE','LICENSE-acad.txt'],
  ['web-ifc','web-ifc-api.js'],['web-ifc','web-ifc.wasm'],['web-ifc','LICENSE.md','LICENSE-ifc.txt'],
  ['jszip','dist/jszip.min.js','jszip.js'],['jszip','LICENSE.markdown','LICENSE-zip.txt']
]
for(const [pkg,file,name] of assets){
  const source=resolve(__dirname,'../../node_modules',pkg)
  copyFileSync(join(source,file),join(target,name||file))
}
// Il lettore è caricato solo nel worker SKP. L'esportazione resta indipendente.
const licenze=['openskp','fflate','earcut','flatbuffers'].map(pkg=>
  pkg+'\n'+readFileSync(resolve(__dirname,'../../node_modules',pkg,'LICENSE'),'utf8')).join('\n\n')
writeFileSync(join(target,'LICENSE-skp.txt'),licenze)
// In OpenSKP 1.11.0 readThumbnail lascia i quattro byte della qualità JPEG
// davanti al conteggio delle entità. Correggiamo solo il bundle del lettore.
// Non modificare la libreria installata né il controllo di lettura parziale.
function anteprimaJPEG(source){
  const marker='  return { k: "thumbnail", dib };'
  const version=JSON.parse(readFileSync(resolve(__dirname,'../../node_modules/openskp/package.json'),'utf8')).version
  if(version!=='1.11.0'||source.split(marker).length!==2)
    throw Error('Verificare il lettore delle anteprime JPEG con la nuova versione di OpenSKP.')
  return source.replace(marker,`
  const jpeg = dib?.subtype === 1 && dib.data;
  const p = r.pos;
  if (jpeg && jpeg.length >= 4 && jpeg[0] === 255 && jpeg[1] === 216 &&
      jpeg.at(-2) === 255 && jpeg.at(-1) === 217 &&
      jpeg.byteOffset + jpeg.length === r.data.byteOffset + p &&
      p + 8 <= r.data.length && r.view.getUint32(p, true) <= 100) {
    const count = r.view.getUint32(p + 4, true);
    if (definitionStartsAt(ar, r.data, p + 4) || count === 0 ||
        (count * 2 <= r.data.length - p - 8 && strictNextTag(ar, r.data, p + 8, false))) r.u32();
  }
`+marker)
}
for(const [file,contents] of [
  ['skp.js',"export {create} from 'openskp'"],
  ['skp-reader.js',"export {parseSkp,looseEdgeRuns} from 'openskp';export {unzipSync} from 'fflate'"]
]){
  const reader=file==='skp-reader.js'
  const {outputFiles}=esbuild.buildSync({
    stdin:{contents,resolveDir:__dirname},
    platform:'browser',format:'esm',target:'es2022',bundle:true,minify:!reader,write:false,
    banner:{js:'/*! OpenSKP 1.11.0 · licenze incluse in LICENSE-skp.txt */'}
  })
  const source=outputFiles[0].text
  writeFileSync(join(target,file),reader?
    esbuild.transformSync(anteprimaJPEG(source),{format:'esm',target:'es2022',minify:true}).code:source)
}
writeFileSync(join(target,'FONTI.txt'),[
  'Strumenti locali DWG, BIM e SketchUp',
  'acad-ts 3.11.0 · MIT · LICENSE-acad.txt · https://github.com/node-projects/acad-ts/tree/v3.11.0',
  'web-ifc 0.0.81 · MPL 2.0 · LICENSE-ifc.txt · https://github.com/ThatOpen/engine_web-ifc/tree/43189a7d65cd6e471d3fb674939dd1844ee46ac6',
  'JSZip 3.10.1 · MIT · LICENSE-zip.txt · https://github.com/Stuk/jszip/tree/v3.10.1',
  'OpenSKP 1.11.0 · lettore e scrittore per browser · MIT · LICENSE-skp.txt · https://github.com/iamahsanmehmood/openskp',
  ''
].join('\n'))
