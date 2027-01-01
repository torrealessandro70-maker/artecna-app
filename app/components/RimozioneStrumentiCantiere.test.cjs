/* eslint-disable @typescript-eslint/no-require-imports -- Regressioni offline; nessun DB. */
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto'),ts=require('typescript')
const read=f=>fs.readFileSync(f,'utf8').replace(/\r/g,'')
const committed=f=>cp.execFileSync('git',['show','HEAD:'+f],{encoding:'utf8'}).replace(/\r/g,'')
const parse=s=>ts.createSourceFile('p.tsx',s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
function elements(s,name){const f=parse(s),out=[];function visit(n){if((ts.isJsxSelfClosingElement(n)||ts.isJsxOpeningElement(n))&&n.tagName.getText(f)===name)out.push(n);ts.forEachChild(n,visit)}visit(f);return {f,nodes:out}}
function sources(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(x=>x.isDirectory()?sources(path.join(dir,x.name)):/\.(tsx?|jsx?)$/.test(x.name)?[path.join(dir,x.name)]:[])}
test('app attiva: nessuna etichetta, import o mount del contenitore legacy',()=>{
 assert(!fs.existsSync('app/components/CantieriContainer.tsx'))
 for(const file of sources('app').concat(sources('lib'))){const s=read(file);assert(!s.includes('Altri strumenti del cantiere'),file);assert(!s.includes('CantieriContainer'),file);assert(!s.includes('soloCantiereCorrente'),file)}
})
function singlePanel(source, tag) {
  const { f, nodes } = elements(source, tag)
  assert.equal(nodes.length, 1, tag)
  const props = {}
  for (const attr of nodes[0].attributes.properties) {
    assert(ts.isJsxAttribute(attr), 'Verificare il passaggio delle proprietà di ' + tag)
    const name = attr.name.getText(f)
    assert(!Object.hasOwn(props, name), name)
    props[name] = attr.initializer?.getText(f)
  }
  return props
}

test('la Scheda conserva dati, UUID, pannelli e callback senza passaggi duplicati', () => {
  const props = singlePanel(read('app/page.tsx'), 'CantieriSchedaPanel')
  // fd812d09 → 5a1dee60 ha rimosso CantieriContainer senza cambiare le sue
  // proprietà. Tre delle 97 oggi hanno anche i vincoli sui costi aziendali.
  const revised = ['economiaPanelProps', 'documentiPanelProps', 'generaPdfRapportinoFotografico',
    'rapportinoFormProps', 'classificazioneCantiere', 'controlloRapportini', 'quadernoInCaricamento',
    'statoCantiere', 'onCambioStatoVariante', 'comandoSpostaFoto', 'statoFoto']
  for (const name of revised) assert(props[name], name)
  // Verifica le nuove guardie prima di ricostruire la firma originale.
  assert.equal(props.richiediStoricoFatture, '{richiediStoricoFatture}')
  const confronto = { ...props }
  delete confronto.richiediStoricoFatture
  for (const nome of ['righeMaterialiFatture', 'righeAttrezzatureFatture']) {
    assert.equal(props[nome], "{quote.indice ? soloAziendali(" + nome + ", quote.indice, 'id') : []}")
    confronto[nome] = '{' + nome + '}'
  }
  const verifica = '    costiVerificabili: !!proiezione,\n'
  assert(props.materialiPanelProps.startsWith('{{\n' + verifica))
  confronto.materialiPanelProps = props.materialiPanelProps.replace(verifica, '')
  const original = Object.entries(confronto).filter(([key]) => !revised.includes(key))
  assert.equal(original.length, 97)
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(original)).digest('hex'),
    '0ce130f392506e7323e268d58e57fbea0c3b4245dde7dcdf378b4a46102a5367')
  for (const name of ['cantiereSelezionatoDaId', 'setCantiereIdScheda', 'setCantiereScheda', 'apriQuadernoCantiere']) {
    assert.equal(props[name], '{' + name + '}')
  }
  assert.equal(props.generaPdfRapportinoFotografico, '{stampaRapportinoConFoto}')
  assert.equal(props.rapportinoFormProps, '{moduloRapportinoCantiere}')
  assert.equal(props.onCambioStatoVariante, '{invalidaContrattoEconomia}')
  assert.match(props.economiaPanelProps, /contrattoBase: contrattoBaseEconomia/)
  assert.match(props.documentiPanelProps, /selezionaPreventivoContrattuale/)
})

test('la pagina collega direttamente la Scheda mantenendo il preflight e la navigazione', () => {
  const page = read('app/page.tsx')
  assert.equal(page, committed('app/page.tsx'))
  assert.match(page, /import CantieriSchedaPanel from '\.\/components\/CantieriSchedaPanel'/)
  assert.match(page, /vistaCantieriAttiva === 'scheda' && \(\s*<>\s*<CantieriSchedaPanel\b/)
  assert.equal(elements(page, 'CantieriContainer').nodes.length, 0)
  assert.equal(elements(read('app/components/CantieriSchedaPanel.tsx'), 'CantieriEconomiaPanel').nodes.length, 0)
})

test('Economia ha una vista separata e il selettore del cantiere rimane disponibile', () => {
  const file = 'app/components/CantieriEconomiaPanel.tsx', source = read(file)
  assert.equal(source, committed(file))
  const selector = singlePanel(source, 'EconomiaSelezioneCantierePanel')
  for (const name of ['setCantiereIdScheda', 'cantieri', 'cantiereScheda', 'setCantiereScheda', 'inputStyle', 'buttonSecondary']) {
    assert.equal(selector[name], '{p.' + name + '}')
  }
  const page = read('app/page.tsx')
  assert.equal(elements(page, 'CantieriEconomiaPanel').nodes.length, 1)
  assert.match(page, /vistaCantieriAttiva === 'economia' && \(\s*<CantieriEconomiaPanel\b/)
})
test('nessuna rimozione di componenti condivisi: tutti i flussi attuali conservati byte per byte',()=>{
 for(const name of ['CantieriSchedaPanel','CantieriElencoPanel','CantieriAnalisiDocumentoPanel','RapportiniCantierePanel','RapportiniPanel','AttrezzatureCantierePanel','MaterialiCantierePanel','EconomiaCantierePanel','VariantiCantierePanel','DocumentiCantierePanel','FascicoloCantiereContainer','TimelineCantierePanel','SopralluoghiList','QuadernoProgettiPanel','DashboardEconomiaPanel','SalDettagliatoPanel','AccontiEconomiaPanel']){
  const f='app/components/'+name+'.tsx';assert.equal(read(f),committed(f),name)
 }
})
test('nessuna modifica Supabase, schema, RPC, ENV, Login/Auth o repository condivisi',()=>{
  const scope = ['supabase', 'lib', 'app/engines', 'app/hooks', '.env*', 'app/components/LoginForm.tsx', 'package.json', 'package-lock.json']
  for (const args of [['diff', '--name-only', 'HEAD'], ['ls-files', '--others', '--exclude-standard']]) {
    const changed = cp.execFileSync('git', [...args, '--', ...scope], { encoding: 'utf8' })
    assert.equal(changed, '')
  }
})
