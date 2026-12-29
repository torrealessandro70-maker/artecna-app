/* eslint-disable @typescript-eslint/no-require-imports -- Test del modulo browser senza processi esterni. */
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {resolve} = require('node:path')

const file = resolve(__dirname, '../../../public/quaderno-3d/v1/editor/sync-sopralluogo.js')
const modulo = import('data:text/javascript;base64,' + readFileSync(file).toString('base64'))
const scena = name => ({name,items:[]})
function segnale() {
  let emetti
  const ricevuto = new Promise(resolve => { emetti = resolve })
  return {emetti,ricevuto}
}

async function prepara(invia, conferma = () => {}) {
  const {sincronizza} = await modulo
  const iniziale = scena('A')
  const coda = sincronizza({iniziale,invia,conferma,stato:() => {},ritardo:5})
  return {iniziale,coda}
}

test('Sincronizzazione 3D · la sola apertura non effettua scritture',async () => {
  const invii = []
  const {coda,iniziale} = await prepara(async s => invii.push(s))
  assert.equal(coda.pendente(),false)
  coda.modifica(iniziale)
  assert.equal(await coda.salva(),true)
  assert.deepEqual(invii,[])
})

test('Sincronizzazione 3D · le modifiche ravvicinate producono un solo salvataggio automatico', {timeout:2000}, async () => {
  const invii = [], fatto = segnale(), ultima = scena('C')
  const {coda} = await prepara(async s => invii.push(s),fatto.emetti)
  coda.modifica(scena('B'))
  coda.modifica(ultima)
  assert.equal(coda.pendente(),true)
  assert.deepEqual(await fatto.ricevuto,ultima)
  assert.equal(await coda.salva(),true)
  assert.deepEqual(invii,[ultima])
  assert.equal(coda.pendente(),false)
})

for (const annulla of [false,true]) {
  const caso = annulla ? 'Ctrl+Z durante l’invio ripristina anche la versione remota' : 'due richieste di salvataggio attendono anche l’ultima modifica'
  test('Sincronizzazione 3D · '+caso, {timeout:2000}, async () => {
    const avviato = segnale(), sblocca = segnale(), invii = [], conferme = []
    let attivi = 0, massimo = 0
    const {coda,iniziale} = await prepara(async s => {
      invii.push(s)
      massimo = Math.max(massimo,++attivi)
      if (invii.length===1) {
        avviato.emetti()
        await sblocca.ricevuto
      }
      attivi--
    },s => conferme.push(s))
    const prima = scena('B'), ultima = annulla ? iniziale : scena('D')
    coda.modifica(prima)
    const primoInvio = coda.salva()
    await avviato.ricevuto
    if (!annulla) coda.modifica(scena('C'))
    coda.modifica(ultima)
    const secondoInvio = annulla ? null : coda.salva()
    sblocca.emetti()
    assert.equal(await primoInvio,true)
    if (secondoInvio) assert.equal(await secondoInvio,true)
    assert.equal(massimo,1)
    assert.deepEqual(invii,[prima,ultima])
    assert.deepEqual(conferme,[prima,ultima])
    assert.equal(coda.pendente(),false)
  })
}

test('Sincronizzazione 3D · errore di rete, bozza pendente e nuovo tentativo senza duplicati',async () => {
  const invii = [], conferme = [], bozza = scena('B')
  const {coda} = await prepara(async s => {
    invii.push(s)
    if (invii.length===1) throw Error('Connessione assente')
  },s => conferme.push(s))
  coda.modifica(bozza)
  assert.equal(await coda.salva(),false)
  assert.equal(coda.pendente(),true)
  assert.deepEqual(conferme,[])
  assert.equal(await coda.salva(),true)
  assert.equal(coda.pendente(),false)
  assert.equal(await coda.salva(),true)
  assert.deepEqual(invii,[bozza,bozza])
  assert.deepEqual(conferme,[bozza])
})
