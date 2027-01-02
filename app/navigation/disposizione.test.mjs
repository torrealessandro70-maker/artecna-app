import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { createElement as h } from 'react'
import { renderToStaticMarkup as render } from 'react-dom/server'

const js=buildSync({stdin:{resolveDir:fileURLToPath(new URL('.',import.meta.url)),contents:`
  export * from './disposizione'
  export * from './vociRegistro'
  export {default as Menu, vociMenu} from './VociMenu'
  export {default as Personalizza} from './PersonalizzaVoci'
`},write:false,bundle:true,platform:'node',format:'cjs',packages:'external',jsx:'automatic',outfile:'voci.js'})
const modulo={exports:{}}
new Function('module','require',js.outputFiles[0].text)(modulo,createRequire(import.meta.url))
const {leggiDisposizione,chiaveDisposizione,ordina,visibili,sposta,vociMenu,vociRegistro,Menu,Personalizza}=modulo.exports
const normale=leggiDisposizione(null)
const menu=vociMenu(()=>true,true)
const ids=v=>v.map(x=>x.id)
const gruppo=(v,id)=>v.find(x=>x.id===id)?.figli

test('Menu e Registro hanno archivi separati e tollerano preferenze malformate',()=>{
  assert.notEqual(chiaveDisposizione('menu'),chiaveDisposizione('registro'))
  for (const raw of ['{','null','[1]','{"ordine":1}', 'x'.repeat(16500)])
    assert.deepEqual(leggiDisposizione(raw),{ordine:[],nascoste:[]})
  const p=leggiDisposizione('{"ordine":["agenda","agenda","inesistente",4],"nascoste":[null,"home","home"]}')
  assert.deepEqual(p.nascoste,['home'])
  const v=visibili(menu,p)
  assert.equal(v[0].id,'agenda')
  assert.equal(v.length,menu.length-1)
  assert(!ids(v).includes('inesistente'))
})

test('Tutte le voci e sottovoci operative del menu sono personalizzabili',()=>{
  const pagina=readFileSync(new URL('../page.tsx',import.meta.url),'utf8')
  const pulsanti=[...pagina.matchAll(/data-nav-item="([^"]+)"/g)].map(m=>m[1]).filter(x=>x!=='settings')
  pulsanti.push('creaPos','creaPimus')
  const disponibili=menu.flatMap(v=>[v.id,...ids(v.figli??[])])
  assert.deepEqual(disponibili.sort(),pulsanti.sort())
  assert.equal(new Set(disponibili).size,disponibili.length)
  assert.equal(vociRegistro(true).length,10)
  assert.equal(vociRegistro(false).length,8)
})

test('Le preferenze non attivano voci escluse dal piano o dal ruolo',()=>{
  const prefs={ordine:['creaPos','economia','interventi','manutenzioni'],nascoste:[]}
  const ridotto=visibili(vociMenu(id=>!['economia','creaPos','operai'].includes(id),false),prefs)
  assert(!ids(ridotto).some(id=>['economia','operai','interventi'].includes(id)))
  assert(!ids(gruppo(ridotto,'strumenti')).includes('creaPos'))
  assert(!ids(visibili(vociRegistro(false),prefs)).some(id=>['manutenzioni','interventi'].includes(id)))
})

test('Ordine indipendente fra il gruppo e le sottovoci. Nessun gruppo vuoto',()=>{
  const figli=gruppo(menu,'operai')
  let prefs=sposta(figli,normale,'timbrature',-1)
  prefs=sposta(menu,prefs,'operai',-1)
  const ordinate=visibili(menu,prefs)
  assert(ids(ordinate).indexOf('operai')<ids(ordinate).indexOf('cantieri'))
  assert.deepEqual(ids(gruppo(ordinate,'operai')),['timbrature','anagrafica','presenze'])
  assert.deepEqual(ids(ordina(figli,normale)),['anagrafica','timbrature','presenze'])
  for(const nascoste of [['operai'],ids(figli)]) assert(!ids(visibili(menu,{...prefs,nascoste})).includes('operai'))
  assert.deepEqual(visibili(menu,{...prefs,nascoste:ids(menu)}),[])
  const schede=vociRegistro(true)
  const p=sposta(schede,normale,'manutenzioni',-1)
  assert.deepEqual(ids(visibili(schede,p)).slice(-2),['manutenzioni','interventi'])
})

test('Il menu riordina i pulsanti effettivi e toglie le intestazioni orfane',()=>{
  const voci=visibili(menu,{ordine:['agenda','cantieri'],nascoste:['home']})
  const vista=render(h(Menu,{voci,principale:true},
    h('button',{'data-nav-item':'home'},'Home'),
    h('div',{'data-menu-id':'cantieri'},'Cantieri'),
    false,h('button',{'data-nav-item':'agenda'},'Agenda')))
  assert.match(vista,/Agenda.*Cantieri/)
  assert.doesNotMatch(vista,/Home|Panoramica|Amministrazione/)
  for(const area of ['menu','registro']){
    const html=render(h(Personalizza,{area,voci:area==='menu'?menu:vociRegistro(true)}))
    assert.match(html,/aria-haspopup="dialog"/)
    assert.match(html,/Ripristina disposizione originale/)
    assert.doesNotMatch(html,/data-nav-leaf/)
  }
})
