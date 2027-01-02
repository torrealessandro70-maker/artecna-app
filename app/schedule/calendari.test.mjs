import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { createElement as h } from 'react'
import { renderToStaticMarkup as render } from 'react-dom/server'
import { buildSync } from 'esbuild'

const { outputFiles } = buildSync({
  stdin: { resolveDir: fileURLToPath(new URL('.', import.meta.url)), contents: `
    export * from './Festivi'
    export {default as Presenze} from '../personale/StaffTimeline'
    export {default as Agenda} from '../components/agenda/AgendaAttivitaCard'
    export {default as Scelta} from './SceltaData'
  ` },
  format:'cjs', packages:'external', platform:'node', jsx:'automatic',
  loader:{ '.css':'empty', '.module.css':'empty' }, bundle:true, write:false,
})
const modulo = { exports: {} }
new Function('module','require',outputFiles[0].text)(modulo, createRequire(import.meta.url))
const { Festivi, Presenze, Agenda, Scelta, useFestivi } = modulo.exports
const siti = [{id:'a',nome:'Alfa',indirizzo:'Via Test 1, Catania'}, {id:'b',nome:'Beta',indirizzo:'Mascalucia'}]
const dati = { sede:{ comune:'Mascalucia',regione:'Sicilia' }, cantieri:{ b:{comune:'Roma',regione:'Lazio'} }, extra:[] }
const mostra = (children, cantieri = siti) => render(h(Festivi,{dati,cantieri},children))
function Giorni({ id, nome }) {
  const {festa} = useFestivi(id, nome)
  return ['02-05','06-15','06-29'].map(d => festa('2027-'+d)).join(' ')
}

test('Precedenza al Comune assegnato, poi indirizzo e sede. Nessuna scelta arbitraria per cantieri omonimi', () => {
  assert.match(mostra(h(Giorni,{nome:'Alfa'})),/Sant’Agata/)
  assert.match(mostra(h(Giorni,{id:'b'})),/Pietro e Paolo/)
  assert.doesNotMatch(mostra(h(Giorni,{id:'b'})),/San Vito|Sant’Agata/)
  assert.match(mostra(h(Giorni,{nome:'Alfa'}),[...siti,{id:'c',nome:'Alfa'}]),/San Vito/)
})

test('Un festivo locale appare in rosso sia in Agenda sia nel calendario Presenze', () => {
  const giorno = '2027-02-05'
  const attivita = { id:'1', titolo:'Prova', data:giorno, ora:'11:00', tipo:'altro',
    stato:'da_fare', collegamento:{ tipo:'cantiere', id:'a', etichetta:'Alfa' } }
  assert.match(mostra(h(Agenda,{attivita})),/class="ao-festivo" title="Sant’Agata · Catania"/)
  const rows = [{id:'1',data:giorno,operaio_nome:'Operaio',cantiere:'Alfa',cantiere_id:'a',ora_uscita:'12:00'}]
  const props = { rows, from:'', to:'', hours:()=>4, cost:()=>100, formatMoney:String }
  for(const site of ['Alfa','']) assert.match(mostra(h(Presenze,{...props,site})),/class="ao-festivo" title="Sant’Agata · Catania"/)
})

test('Il calendario del campo mantiene i festivi selezionabili e distingue il giorno corrente', () => {
  const campo = { type:'date', value:'2027-02-05', min:'', max:'', dataset:{},
    closest:()=>({dataset:{festiviCantiere:'a'}}), cloneNode:()=>({validity:{valid:true}}) }
  const html = mostra(h(Scelta,{campo}))
  assert.equal((html.match(/data-festivo="Domenica"/g) || []).length,4)
  assert.match(html,/aria-pressed="true"[^>]+aria-disabled="false"[^>]+data-festivo="Sant’Agata · Catania"/)
  assert.match(html,/5 febbraio · Sant’Agata · Catania/)
})

test('Le date dei promemoria ereditano il Comune dalla scheda di intervento o manutenzione', () => {
  const campo = { type:'date', value:'2027-02-05', min:'', max:'', dataset:{},
    closest:sel=>sel==='[data-festivi-comune]' ? {dataset:{festiviComune:'Catania'}} : null,
    cloneNode:()=>({validity:{valid:true}}) }
  const html = mostra(h(Scelta,{campo}))
  assert.match(html,/5 febbraio · Sant’Agata · Catania/)
  assert.doesNotMatch(html,/Mascalucia/)
})
