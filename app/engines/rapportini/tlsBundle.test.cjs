/* eslint-disable @typescript-eslint/no-require-imports -- Test eseguito da Node.js come modulo CommonJS. */
// Eseguire dopo npm run build: prova il PEM effettivo nei bundle server.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {X509Certificate}=require('node:crypto')
const root=path.resolve(__dirname,'../../..')
const expected='80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA'

// Next può estrarre il modulo PostgreSQL in un chunk server condiviso.
// Considera solo i chunk caricati dalla route e inclusi nel suo tracciato di build.
function moduliServer(route) {
  const dir = path.join(root, '.next/server/app/api/rapportino', route)
  const entry = fs.readFileSync(path.join(dir, 'route.js'), 'utf8')
  const { files } = JSON.parse(fs.readFileSync(path.join(dir, 'route.js.nft.json'), 'utf8'))
  const inclusi = new Set(files.map(file => path.resolve(dir, file)))
  const moduli = [entry]
  for (const [, ids] of entry.matchAll(/\.X\(\d+,\[([\d,]+)\],/g)) {
    for (const id of ids.split(',')) {
      const file = path.join(root, '.next/server/chunks', id + '.js')
      assert(inclusi.has(file), 'Chunk server mancante nel tracciato di ' + route + ': ' + id)
      moduli.push(fs.readFileSync(file, 'utf8'))
    }
  }
  return moduli
}

test('TLS: CA attesa nelle sei API rapportini, assente dai chunk browser',()=>{
  for (const route of ['accesso','stato','salva','varianti','strutturato','foto']) {
    const moduli = moduliServer(route)
    const certificati = moduli.flatMap(code =>
      code.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g) ?? [])
    assert(certificati.length, 'CA assente dal bundle server ' + route)
    for (const pem of certificati) {
      const normalized = pem.replace(/\\n/g,'\n').replace(/\\r/g,'\r')
      assert.equal(new X509Certificate(normalized).fingerprint256, expected, route)
    }
    const codice = moduli.join('\n')
    assert.match(codice, /ssl:\{ca:[^,}]+,rejectUnauthorized:!0\}/, route)
    assert.doesNotMatch(codice, /rejectUnauthorized:(?:!1|false)\b/, route)
  }
  function checkBrowser(dir) {
    for(const entry of fs.readdirSync(dir,{withFileTypes:true})) {
      const file=path.join(dir,entry.name)
      if(entry.isDirectory()) checkBrowser(file)
      else if(entry.name.endsWith('.js')) {
        assert(!fs.readFileSync(file,'utf8').includes('MIIDxDCCAqygAwIBAgIUbLxMod62P2ktCiAkxnKJwtE9VPY'), 'CA nei chunk browser')
      }
    }
  }
  checkBrowser(path.join(root,'.next/static'))
})
