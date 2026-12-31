/* eslint-disable @typescript-eslint/no-require-imports -- Script di preparazione per npm. */
const {copyFileSync,mkdirSync,writeFileSync,readFileSync}=require('node:fs')
const {join,resolve}=require('node:path')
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
for(const [file,contents] of [
  ['skp.js',"export {create} from 'openskp'"],
  ['skp-reader.js',"export {parseSkp,looseEdgeRuns} from 'openskp';export {unzipSync} from 'fflate'"]
])require('esbuild').buildSync({
  stdin:{contents,resolveDir:__dirname},
  platform:'browser',format:'esm',target:'es2022',bundle:true,minify:true,
  banner:{js:'/*! OpenSKP 1.11.0 · licenze incluse in LICENSE-skp.txt */'},
  outfile:join(target,file)
})
writeFileSync(join(target,'FONTI.txt'),[
  'Strumenti locali DWG, BIM e SketchUp',
  'acad-ts 3.11.0 · MIT · LICENSE-acad.txt · https://github.com/node-projects/acad-ts/tree/v3.11.0',
  'web-ifc 0.0.81 · MPL 2.0 · LICENSE-ifc.txt · https://github.com/ThatOpen/engine_web-ifc/tree/43189a7d65cd6e471d3fb674939dd1844ee46ac6',
  'JSZip 3.10.1 · MIT · LICENSE-zip.txt · https://github.com/Stuk/jszip/tree/v3.10.1',
  'OpenSKP 1.11.0 · lettore e scrittore per browser · MIT · LICENSE-skp.txt · https://github.com/iamahsanmehmood/openskp',
  ''
].join('\n'))
