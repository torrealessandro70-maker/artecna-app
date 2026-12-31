import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'

const token = 'sessione.test.locale.prova'
const sorgente = buildSync({
  entryPoints: ['app/api/analizza-rapportino/route.ts'], bundle: true, write: false,
  platform: 'node', format: 'cjs', packages: 'external', external: ['../../../lib/misuraAI.server'],
}).outputFiles[0].text

function prova(stato) {
  const chiamate = []
  const modulo = { exports: {} }
  const client = {
    auth: { async getUser(t) {
      assert.equal(t, token)
      chiamate.push('verifica')
      return {data:{user:stato === 'revocata' ? null : { id: 'utente', is_anonymous: stato === 'anonima' }}}
    } },
    async rpc(nome) {
      assert.equal(nome, 'accesso_aziendale_artecna')
      chiamate.push('impresa')
      if (stato === 'estranea') return { error:{code:'42501'} }
      if (stato === 'offline') return { error:{code:'PGRST202'} }
      return {data:true}
    },
    from(tabella) {
      assert.equal(tabella, 'utilizzo_ai')
      return { async insert([riga]) {
        assert.equal(riga.tipo, 'rapportino')
        assert.equal(riga.token_input, 20)
        chiamate.push('salva')
        return {error:null}
      } }
    },
  }
  const pacchetti = {
    'server-only': {}, 'next/server': {NextResponse: Response},
    '../../../lib/misuraAI.server': { misuraAI: id => () => {
      assert.equal(id,'utente')
      chiamate.push('contatore')
    } },
    '@supabase/supabase-js': { createClient(url, key, opzioni) {
      assert.equal(key,'pubblica')
      assert.equal(opzioni.global.headers.Authorization, 'Bearer ' + token)
      assert.equal(opzioni.auth.persistSession,false)
      return client
    } },
    openai: class {
      chat = { completions:{ async create() {
        chiamate.push('provider')
        return {usage:{prompt_tokens:20},choices:[{message:{content:'{"note":"locale"}'}}]}
      } } }
    },
  }
  new Function('module','require','process',sorgente)(modulo, nome => {
    assert.ok(Object.hasOwn(pacchetti,nome),nome)
    return pacchetti[nome]
  }, {env:{NEXT_PUBLIC_SUPABASE_URL:'https://esempio.invalid',NEXT_PUBLIC_SUPABASE_ANON_KEY:'pubblica'}})
  const req = new Request('https://esempio.invalid/api/analizza-rapportino', {
    method:'POST', headers:stato==='assente'?{}:{Authorization:'Bearer '+token},
    body:JSON.stringify({testo:'Esempio',cantieri:[],operai:[]}),
  })
  return {chiamate,esegui:()=>modulo.exports.POST(req)}
}

test('Senza una sessione aziendale valida nessun provider o registro viene utilizzato',async()=>{
  for (const [stato,status] of [['assente',401],['revocata',401],['anonima',401],['estranea',403],['offline',503]]) {
    const {chiamate,esegui}=prova(stato)
    const risultato=await esegui()
    assert.equal(risultato.status,status,stato)
    assert.equal(chiamate.some(x=>['provider','contatore','salva'].includes(x)),false)
    assert.equal((await risultato.text()).includes(token),false)
  }
})
test('Il contatore usa lo stesso utente verificato, con un solo inserimento',async()=>{
  const {chiamate,esegui}=prova('titolare')
  const risultato=await esegui()
  assert.equal(risultato.status,200)
  assert.deepEqual(await risultato.json(),{note:'locale'})
  assert.deepEqual(chiamate,['verifica','impresa','provider','contatore','salva'])
})
