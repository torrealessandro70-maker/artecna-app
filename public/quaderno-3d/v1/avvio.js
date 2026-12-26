import { q, icon, esc, modal, dirty } from './ui.js'
import { start, scegliStanza } from './room.js'
import { stanzeDaFogli } from './import-stanza.js'

const integrato = window.parent !== window
const avvisa = tipo => {
  if (integrato) window.parent.postMessage({ tipo }, location.origin)
}
const termina = () => {
  dirty.clear()
  avvisa('quaderno3d:chiuso')
}
function esci() {
  if (q('#modal').open) { q('#modal').close(); return }
  if (q('#lab').classList.contains('expanded')) { q('#expand').click(); return }
  if (!dirty.size) return termina()
  modal('Chiudere il 3D?', '<p>La stanza contiene modifiche. Per conservarle torna alla vista e scegli <strong>Salva modello</strong>. Il disegno 2D originale resterà invariato.</p>', 'Esci senza salvare', termina)
}

q('#esci').hidden = !integrato
q('#esci').innerHTML = icon('x', 17) + 'Chiudi 3D'
q('#esci').onclick = esci
q('#help').innerHTML = icon('circle-question-mark')
q('#help').onclick = () => modal('Quaderno 3D', '<h3>Dal foglio alla stanza</h3><p>Nel Quaderno calibra la scala e chiudi il perimetro rettangolare con lati paralleli ai bordi del foglio. Premi 3D e scegli una stanza. Verifica le misure proposte, lo spessore dei muri e le aperture.</p><h3>Esplora</h3><p>Ruota la vista trascinando e usa due dita o la rotella per lo zoom. In Pianta 2D trascina una porta o finestra lungo la parete. In Interno trascina per guardarti intorno.</p><h3>Conserva il lavoro</h3><p>La fotocamera scarica una vista PNG. Salva modello scarica la stanza in formato JSON. Apri Quaderno o modello legge un file .artecna o una stanza JSON. Le modifiche 3D restano separate dal Quaderno originale.</p>')

const pronto = start()
let ricevuto = false
if (integrato) window.addEventListener('message', async event => {
  if (event.origin !== location.origin || event.source !== window.parent) return
  const { tipo, fogli } = event.data || {}
  if (tipo === 'quaderno3d:esci') return esci()
  if (tipo !== 'quaderno3d:apri' || ricevuto) return
  ricevuto = true
  await pronto
  avvisa('quaderno3d:pronto')
  if (!Array.isArray(fogli)) return
  const mostra = () => {
    try { scegliStanza(stanzeDaFogli(fogli)) }
    catch (e) { modal('Verifica il disegno', '<p>' + esc(e.message) + '</p>') }
  }
  q('#pagina').hidden = false
  q('#pagina').onclick = mostra
  mostra()
})
