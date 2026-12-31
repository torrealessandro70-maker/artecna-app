import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appunti = fs.readFileSync(path.join(__dirname, 'SopralluogoAppunti.tsx'), 'utf8');
const dettaglio = fs.readFileSync(path.join(__dirname, 'SopralluogoDettaglio.tsx'), 'utf8');
const page = fs.readFileSync(path.join(__dirname, '../page.tsx'), 'utf8');
function expression(source, name) { const tree = ts.createSourceFile('source.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX); let found; function visit(n) { if (!found && ts.isVariableDeclaration(n) && n.name.getText(tree) === name)
    found = n.initializer.getText(tree); ts.forEachChild(n, visit); } visit(tree); assert.ok(found, name); return found; }
const flushSource = expression(appunti, 'salvaPrimaDiUscire');
function fixture(overrides = {}) { let text = 'Ultimo testo', saved = '', writes = 0; const env = { pronto: true, richiamoAperto: false, richiamoBusyRef: { current: false }, richiamoIncertoRef: { current: false }, salvataggioPromiseRef: { current: null }, quadernoDirty: true, contenutoCorrenteRef: { current: () => ({ testo: text }) }, firmaPersistitaRef: { current: null }, salvaNota: async () => { writes++; saved = text; env.firmaPersistitaRef.current = JSON.stringify({ testo: text }); return 'nota'; }, ...overrides }; const flush = Function(...Object.keys(env), 'return (' + flushSource + ')')(...Object.values(env)); return { env, flush, text: v => text = v, saved: () => saved, writes: () => writes }; }
test('typing and native paste use onChange and mark the notebook dirty', () => { assert.match(appunti, /onChange=\{\(event\) => \{ setTesto\(event.target.value\); setQuadernoDirty\(true\); \}\}/); });
test('immediate transition persists the complete pasted text before the reader', async () => { const f = fixture(); const text = 'Inizio\n' + ('testo incollato\n'.repeat(20000)) + 'FINE'; f.text(text); assert.equal(await f.flush(), true); assert.equal(f.saved(), text); assert.equal(f.writes(), 1); });
test('awaits an in-flight save and persists edits made during it', async () => { let release; const pending = new Promise(r => release = r); const f = fixture({ salvataggioPromiseRef: { current: pending } }); const promise = f.flush(); f.text('incollato durante il salvataggio'); assert.equal(f.writes(), 0); release('nota'); assert.equal(await promise, true); assert.equal(f.saved(), 'incollato durante il salvataggio'); });
test('save failure blocks leaving/generation; no retry', async () => { let calls = 0; const f = fixture({ salvaNota: async () => { calls++; return null; } }); assert.equal(await f.flush(), false); assert.equal(calls, 1); });
for (const override of [{ pronto: false }, { richiamoAperto: true }, { richiamoIncertoRef: { current: true } }])
    test('unready/conflicted notebook blocks generation ' + JSON.stringify(override), async () => assert.equal(await fixture(override).flush(), false));
test('unchanged notebook does not write', async () => { const f = fixture({ quadernoDirty: false }); assert.equal(await f.flush(), true); assert.equal(f.writes(), 0); });
test('payload includes only selected photos of this target, with image and note', async () => {
    const s = { id: 'target', note: 'tutto il quaderno' }
    const fotoSopralluoghi = [
        { sopralluogo_id: 'target', includi_preventivo: true, immagine_base64: 'data:image/png;base64,AAAA', nota: 'Nota completa' },
        { sopralluogo_id: 'target', includi_preventivo: false, immagine_base64: 'esclusa' },
        { sopralluogo_id: 'altro', includi_preventivo: true, immagine_base64: 'altro' },
    ]
    const source = fs.readFileSync(path.join(__dirname, 'fotoSopralluogoSuRichiesta.ts'), 'utf8')
    const api = {}
    Function('exports', ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText)(api)
    const db = { from(tabella) {
        assert.equal(tabella,'foto_sopralluogo')
        let data = fotoSopralluoghi
        return {
            select(campi) { assert.match(campi,/immagine_base64/); return this },
            eq(campo,v) { data = data.filter(f => f[campo] === v); return this },
            order() { return { data, count:data.length } },
        }
    }}
    assert.match(page, /fotoDelSopralluogo = await fotoDocumentoSopralluogo\(supabase, s.id, 'preventivo'\)/)
    const foto = await api.fotoDocumentoSopralluogo(db,s.id,'preventivo')
    const payload = expression(page, 'payloadPreventivoAi')
    const result = Function('fotoDelSopralluogo', 'sopralluogoConMemoria', 'prezziRiferimento', 'return ' + payload)(foto, s, [])
    assert.deepEqual(result.foto, [{ immagine_base64: 'data:image/png;base64,AAAA', nota: 'Nota completa' }])
    assert.equal(JSON.parse(JSON.stringify(result)).sopralluogo.note, s.note)
    assert.equal((await api.fotoDocumentoSopralluogo(db,s.id,'pdf')).length,2)
})
test('generation waits for notebook persistence before its database read', () => { assert.match(dettaglio, /primaDiUscireRef=\{primaDiUscireRef\}/); assert.match(dettaglio, /if \(!await dopoSalvataggioQuaderno\(\(\) => \{\}\)\) return false\s+return props.generaPreventivoAiDaSopralluogo\(s\)/); assert.ok(page.indexOf(".from('note_sopralluogo')", page.indexOf('const generaPreventivoAiDaSopralluogo')) < page.indexOf('const payloadPreventivoAi')); });
test('memory and AI request retain the full notebook and selected photo content', () => { function load(file) { const source = fs.readFileSync(path.join(__dirname, file), 'utf8'); const mod = { exports: {} }; Function('exports', 'require', 'module', ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(mod.exports, require, mod); return mod.exports; } const { buildSopralluogoMemory } = load('../engines/sopralluogo-memory/builder.ts'); const { creaRichiestaPreventivoAi } = load('../engines/preventivo-generation/richiesta.ts'); const text = 'INIZIO\n' + ('testo\n'.repeat(30000)) + 'FINE'; const memory = buildSopralluogoMemory({ sopralluogoId: 'target', descrizioneIniziale: 'Descrizione', quaderno: { titolo: 'Quaderno', testo: text } }); assert.ok(memory.testoUnificato.includes(text)); const request = JSON.stringify(creaRichiestaPreventivoAi({ sopralluogo: { note: memory.testoUnificato }, foto: [{ immagine_base64: 'data:image/png;base64,AAAA', nota: 'Nota foto' }] })); assert.ok(request.includes('FINE')); assert.ok(request.includes('data:image/png;base64,AAAA')); assert.ok(request.includes('Nota foto')); });

test('concurrent callers share one writer promise', async () => {
  const salvataggioPromiseRef = { current: null };
  let release, calls = 0;
  const pending = new Promise(resolve => { release = resolve; });
  const writer = () => { calls++; return pending; };
  const js = ts.transpileModule('const salvaNota=' + expression(appunti,'salvaNota'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 }
  }).outputText
  const save = Function('salvataggioPromiseRef','eseguiSalvataggioNota','soloFile','passaggioPreventivoRef',js+';return salvaNota')(
    salvataggioPromiseRef, writer, false, {current:false})
  const first = save(false), second = save(false);
  assert.equal(first, second);
  assert.equal(calls, 1);
  release('nota');
  assert.equal(await first, 'nota');
  await Promise.resolve();
  assert.equal(salvataggioPromiseRef.current, null);
});
test('failed in-flight save blocks AI without retry', async () => {
  const f = fixture({ salvataggioPromiseRef: { current: Promise.resolve(null) } });
  assert.equal(await f.flush(), false);
  assert.equal(f.writes(), 0);
});

test('Gli originali restano associati a foto e sopralluogo, anche con risposte fuori ordine', async () => {
    const source = fs.readFileSync(path.join(__dirname, 'fotoSopralluogoSuRichiesta.ts'), 'utf8')
    const api = {}
    Function('exports', ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText)(api)
    const {signal} = new AbortController()
    const foto = ['a','b','c'].map(id=>({id,sopralluogo_id:'S',immagine_base64:id==='b'?'locale':''}))
    const query = []
    let risposta = [{...foto[2],immagine_base64:'C'},{...foto[0],immagine_base64:'A'}]
    const db = { from(tabella) {
        assert.equal(tabella,'foto_sopralluogo')
        return {
            select(campi) { assert.equal(campi,'id,sopralluogo_id,immagine_base64'); return this },
            eq(k,v) { query.push([k,v]); return this },
            in(k,v) { query.push([k,v]); return this },
            abortSignal(s) { assert.equal(signal,s); return { data:risposta, single:async()=>({data:risposta[0]}) } },
        }
    }}
    assert.equal(await api.leggiOriginaleSopralluogo(db,foto[1],signal),'locale')
    assert.deepEqual(query,[])
    assert.deepEqual((await api.originaliQuaderno(db,'S',foto,signal)).map(f=>f.immagine_base64),['A','locale','C'])
    assert.deepEqual(query.splice(0),[['sopralluogo_id','S'],['id',['a','c']]])
    assert.equal(await api.leggiOriginaleSopralluogo(db,foto[2],signal),'C')
    assert.deepEqual(query.splice(0),[['sopralluogo_id','S'],['id','c']])
    await assert.rejects(api.leggiOriginaleSopralluogo(db,foto[0],signal))
    risposta = [{...foto[2],immagine_base64:'C',sopralluogo_id:'altro'}]
    await assert.rejects(api.leggiOriginaleSopralluogo(db,foto[2],signal))
    await assert.rejects(api.originaliQuaderno(db,'S',foto,signal))
    await assert.rejects(api.originaliQuaderno(db,'altro',foto,signal))
    assert.deepEqual(foto.map(f=>f.immagine_base64),['','locale',''])
})
