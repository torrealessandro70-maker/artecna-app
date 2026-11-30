import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import cp from 'node:child_process'
import { createRequire } from 'node:module'
import { openFixture } from './fixture.mjs'
import { verifyEvidence } from './verify-evidence.mjs'
const require = createRequire(import.meta.url), { Client } = require('pg')

test('final generated precheck/apply/postcheck over local verified TLS, evidence and rollback', async t => {
  const db = await openFixture(); let tls, key, cert
  try {
    const openssl = 'C:/Program Files/Git/usr/bin/openssl.exe'
    key = path.join(db.dir, 'local-test.key'); cert = path.join(db.dir, 'local-test.crt')
    assert(fs.existsSync(openssl), 'Local OpenSSL unavailable')
    const create = cp.spawnSync(openssl, ['req', '-new', '-x509', '-nodes', '-newkey', 'rsa:2048', '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=IP:127.0.0.1,DNS:localhost', '-keyout', key, '-out', cert], { windowsHide: true, encoding: 'utf8' })
    assert.equal(create.status, 0, 'Local test certificate generation failed')
    for (const [k, v] of [['ssl_cert_file', cert], ['ssl_key_file', key], ['ssl', 'on']]) await db.admin.query(`ALTER SYSTEM SET ${k}='${v.replaceAll('\\', '/').replaceAll("'", "''")}'`)
    await db.admin.query('SELECT pg_reload_conf()'); await new Promise(r => setTimeout(r, 500))
    tls = new Client({ host: '127.0.0.1', port: db.port, user: 'postgres', database: 'postgres', ssl: { rejectUnauthorized: true, ca: fs.readFileSync(cert, 'utf8') } }); await tls.connect()
    assert.equal((await tls.query('SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()')).rows[0].ssl, true)
    const dir = 'supabase/diagnostics/m1-personale', apply = fs.readFileSync(`${dir}/02-apply-atomic.sql`, 'utf8')
    const tables = [...apply.matchAll(/SELECT '([^']+)' relazione/g)].map(m => m[1])
    for (const name of new Set(tables)) { const schema = name.split('.')[0]; await tls.query(`CREATE SCHEMA IF NOT EXISTS ${schema}`); if (!(await tls.query('SELECT to_regclass($1) r', [name])).rows[0].r) await tls.query(`CREATE TABLE ${name}(id uuid)`) }
    const pre = await tls.query(fs.readFileSync(`${dir}/01-precheck-readonly.sql`, 'utf8'))
    assert.equal(pre.flatMap(r => r.rows).find(r => r?.evidence)?.evidence.identity.readonly, 'on')
    await t.test('LF, CRLF and mixed final wrappers: atomic rollback before COMMIT', async () => {
      for (const ending of ['lf', 'crlf', 'mixed']) {
        let line = 0
        const variant = apply.replace(/\r?\n/g, () => ending === 'lf' ? '\n' : ending === 'crlf' || line++ % 2 ? '\r\n' : '\n')
        await assert.rejects(tls.query(variant.replace(/^COMMIT;$/m, () => "DO $$BEGIN RAISE EXCEPTION 'synthetic wrapper failure';END$$; COMMIT;")), /synthetic wrapper failure/)
        await tls.query('ROLLBACK')
        assert.equal((await tls.query("SELECT to_regprocedure('public.leggi_maturato_personale_impresa(uuid,uuid,text,integer)') r")).rows[0].r, null)
      }
    })
    const result = await tls.query(apply), evidence = result.flatMap(r => r.rows).find(r => r?.evidence)?.evidence
    assert.equal(result.filter(r => r.command === 'COMMIT').length, 1)
    const post = (await tls.query(fs.readFileSync(`${dir}/03-postcheck-readonly.sql`, 'utf8'))).flatMap(r => r.rows).find(r => r?.evidence)?.evidence
    const verified = verifyEvidence(evidence, post); assert.equal(verified.tables, 23)
    const changed = structuredClone(post); changed.state.baseline[0].sha256 = 'a'.repeat(64)
    assert.throws(() => verifyEvidence(evidence, changed))
    await assert.rejects(tls.query(apply), /STOP_M1_READER_ALREADY_EXISTS/); await tls.query('ROLLBACK')
    fs.mkdirSync('.run/m1-protected-reader', { recursive: true })
    fs.writeFileSync('.run/m1-protected-reader/installation-evidence.json', JSON.stringify({ scope: 'Local native database, synthetic data and self-signed local CA; not Production', green: true, backendSsl: true, verifyFull: true, result: verified, exactGeneratedFiles: true, explicitCommitCount: 1, rollback: true, duplicateApplyRejected: true }, null, 2))
  } finally {
    if (tls) await tls.end(); await db.close()
    for (const file of [key, cert]) if (file && path.dirname(file) === path.resolve(db.dir) && fs.existsSync(file)) fs.unlinkSync(file)
  }
})
