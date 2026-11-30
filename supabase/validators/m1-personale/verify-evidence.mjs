import fs from 'node:fs'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { migration } from './fixture.mjs'
const unwrap = file => {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  return Array.isArray(raw) ? raw[0]?.evidence : raw.evidence ?? raw
}
const canon = s => s.replaceAll('\r\n', '\n').replaceAll('\r', '\n')
export function verifyEvidence(apply, post) {
  const source = fs.readFileSync(migration, 'utf8'), body = source.split('AS $reader$')[1].split('$reader$;')[0]
  const sha = crypto.createHash('sha256').update(canon(body)).digest('hex')
  assert.equal(apply.marker, 'ARTECNA_M1_PERSONALE_COMMIT_RETURNED'); assert.equal(apply.precommit_checks, true); assert.equal(apply.sql_explicit_commit_count, 1)
  assert.equal(apply.migration_sha256, crypto.createHash('sha256').update(source).digest('hex'))
  assert.equal(post.marker, 'ARTECNA_M1_PERSONALE_POSTCHECK_READONLY'); assert.equal(post.identity.readonly, 'on'); assert.equal(post.identity.backend_ssl, true)
  assert.equal(post.identity.database, 'postgres'); assert.equal(post.identity.role, 'postgres')
  assert.deepEqual(apply.before, apply.after); assert.deepEqual(apply.after, post.state)
  assert.equal(post.state.baseline.length, 23); assert.equal(new Set(post.state.baseline.map(b => b.relazione)).size, 23)
  assert(post.state.baseline.every(b => Number.isSafeInteger(b.righe) && b.righe >= 0 && /^[a-f0-9]{64}$/.test(b.sha256)))
  assert.equal(post.state.security.length, 23); assert(post.state.guards.length >= 5)
  for (const r of [apply.reader, post.reader]) {
    assert.equal(r.signature, 'public.leggi_maturato_personale_impresa(uuid,uuid,text,integer)')
    assert.equal(r.canonical_sha256, sha); assert.equal(r.owner, 'postgres'); assert.equal(r.definer, true); assert.equal(r.volatility, 's')
    assert.deepEqual(r.config, ['search_path=pg_catalog, pg_temp']); assert.equal(r.authenticated_execute, true); assert.equal(r.anon_execute, false); assert.equal(r.service_role_execute, false)
    assert.deepEqual(r.acl.replace(/[{}"]/g, '').split(',').sort(), ['authenticated=X/postgres', 'postgres=X/postgres'])
  }
  assert.deepEqual(apply.reader, post.reader); assert.equal(post.direct_authenticated_select, false)
  return { marker: 'ARTECNA_M1_PERSONALE_POSTCHECK_PRESERVATION_GREEN', tables: 23, canonicalReaderSha256: sha }
}
if (process.argv[2] && process.argv[3]) console.log(JSON.stringify(verifyEvidence(unwrap(process.argv[2]), unwrap(process.argv[3]))))
