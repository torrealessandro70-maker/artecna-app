/* eslint-disable @typescript-eslint/no-require-imports -- Offline navigation regression harness, no DB/provider. */
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path'),vm=require('vm'),ts=require('typescript')
const compile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText
const source=f=>fs.readFileSync(path.join(__dirname,f),'utf8').replace(/\r/g,''),helper={}
vm.runInNewContext(compile(source('../lib/navigazioneQuadernoCantiere.ts')),{exports:helper})
const A={id:'a',nome:'Omonimo',preventivo_contrattuale_id:'contratto'},B={id:'b',nome:'Omonimo'},s1={id:'s1',cliente:'Primo',data_sopralluogo:'2026-03-01'},s2={id:'s2',cliente:'Secondo',data_sopralluogo:'2026-03-10'},foreign={id:'s3',cliente:'Estraneo',data_sopralluogo:'2026-03-31'}
const p1={id:'p1',cantiere_id:'a',sopralluogo_id:'s1'},p2={id:'p2',cantiere_id:'a',sopralluogo_id:'s2'},p3={id:'p3',cantiere_id:'b',sopralluogo_id:'s3'}
const nodes=x=>x==null?[]:Array.isArray(x)?x.flatMap(nodes):typeof x==='object'?[x,...nodes(x.props?.children)]:[]
const text=x=>x==null?'':Array.isArray(x)?x.map(text).join(''):typeof x==='object'?text(x.props?.children):String(x)
const find=(tree,type,label='')=>nodes(tree).find(n=>n.type===type&&text(n).includes(label))
function mount(file,props,stored={}){const slots=[],effects=[];let cursor=0;const jsx=(type,props)=>({type,props});const react={useState(init){const i=cursor++;if(!(i in slots))slots[i]=typeof init==='function'?init():init;return[slots[i],v=>slots[i]=typeof v==='function'?v(slots[i]):v]},useRef(init){const i=cursor++;return slots[i]??(slots[i]={current:init})},useEffect(fn){cursor++;effects.push(fn)},useMemo(fn){cursor++;return fn()},useId(){cursor++;return 'id'}};const exp={};vm.runInNewContext(compile(source(file)),{exports:exp,require(id){if(id==='react')return react;if(id==='react/jsx-runtime')return{jsx,jsxs:jsx};if(id==='react-dom')return{flushSync:fn=>fn()};return{default:()=>null}},localStorage:{getItem:k=>stored[k]??null,setItem(){},removeItem(){}}});return{props,effects,render(){cursor=0;effects.length=0;return exp.default(props)}}}
function funzioni(file, nomi) {
  const ast = ts.createSourceFile(file, source(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const trovate = {}
  function visita(n) {
    if (ts.isVariableDeclaration(n) && nomi.includes(n.name.getText(ast))) {
      trovate[n.name.getText(ast)] = n.initializer.getText(ast)
    }
    ts.forEachChild(n, visita)
  }
  visita(ast)
  for (const nome of nomi) a.ok(trovate[nome], nome)
  return trovate
}
const pagina = funzioni('../page.tsx', ['apriQuadernoCantiere','tornaAlCantiereDaQuaderno','salvaSopralluogo'])
function controller(preventivi = [p1], attivi = ['s1']) {
  const state = { SopralluogoDaNotifica: { utente: 'u', id: foreign.id }, FotoSopralluoghi: ['foto-estranea'] }
  const reads = []
  const ctx = {
    exports: {}, ...helper, cantieri: [A,B], sopralluoghi: [s1,s2,foreign], preventivi,
    contestoQuadernoCantiere: null, localStorage: { getItem: () => JSON.stringify(attivi) },
    caricaFotoSopralluoghi(id) {
      a.equal(state.SopralluogoDaNotifica, null)
      a.equal(state.FotoSopralluoghi.length, 0)
      reads.push(id)
    },
  }
  for (const key of ['SopralluogoDaNotifica','FotoSopralluoghi','ContestoQuadernoCantiere','SopralluogoModificaId',
    'SopralluogoAperto','MostraElencoSopralluoghi','UltimoSopralluogo','FirmaCliente','MostraGestioneFotoSopralluogo',
    'MostraFotoPreventivoSopralluogo','SezioneAttiva','MenuAperto','CantiereIdScheda','CantiereScheda','SottoSezioneCantieri']) {
    ctx['set' + key] = v => {
      state[key] = v
      if (key === 'ContestoQuadernoCantiere') ctx.contestoQuadernoCantiere = v
    }
  }
  vm.runInNewContext(compile('exports.open=' + pagina.apriQuadernoCantiere + ';exports.back=' + pagina.tornaAlCantiereDaQuaderno), ctx)
  return { ...ctx.exports, state, reads }
}
test('0 sopralluoghi: apre l’archivio Quaderno del cantiere, senza creazioni né letture foto', () => {
  const c = controller([])
  c.open('a')
  a.equal(c.state.SopralluogoDaNotifica, null)
  a.equal(c.state.FotoSopralluoghi.length, 0)
  a.equal(c.state.SopralluogoAperto, null)
  a.equal(c.state.ContestoQuadernoCantiere.id, 'a')
  a.equal(c.state.ContestoQuadernoCantiere.archivio, true)
  a.equal(c.state.SezioneAttiva, 'quaderno')
  a.deepEqual(c.reads, [])
})
test('1 sopralluogo attivo: apre direttamente quello e riusa il reader foto',()=>{const c=controller([p1,p1,p3]);c.open('a');a.equal(c.state.SopralluogoAperto.id,'s1');a.deepEqual(c.reads,['s1']);a.equal(c.state.FirmaCliente,'')})
test('più sopralluoghi: precedenza all’attivo del cantiere, a parità al più recente', () => {
  for (const [attivi, atteso] of [[['s1','s3'], s1], [['s1','s2','s3'], s2], [['s3'], s2], [[], s2]]) {
    const c = controller([p1,p2,p3], attivi)
    c.open('a')
    a.equal(c.state.SopralluogoAperto, atteso)
    a.equal(c.state.MostraElencoSopralluoghi, true)
    a.deepEqual(c.reads, [atteso.id])
  }
})
test('unico sopralluogo non attivo: accesso diretto con elenco del cantiere consultabile', () => {
  const c = controller([p1], [])
  c.open('a')
  a.equal(c.state.SopralluogoAperto, s1)
  a.equal(c.state.ContestoQuadernoCantiere.archivio, false)
  a.equal(c.state.SezioneAttiva, 'sopralluoghi')
  a.equal(c.state.MostraElencoSopralluoghi, true)
  a.deepEqual(c.reads, ['s1'])
})
test('relazione solo via ID, nessun abbinamento per nome e conflitti esclusi',()=>{const r=helper.sopralluoghiDelCantiere(A,[s1,s2,foreign],[p1,p3,{id:'contratto',sopralluogo_id:'s2'}]);a.equal(r.map(s=>s.id).join(','),'s1,s2');a.equal(helper.sopralluoghiDelCantiere(A,[foreign],[{id:'contratto',cantiere_id:'b',sopralluogo_id:'s3'}]).length,0);a.equal(helper.sopralluoghiDelCantiere({},[s1],[p1]).length,0)})
test('attivi e archivio condividono lo stesso elenco isolato: nessun altro cantiere',()=>{const scoped=helper.sopralluoghiDelCantiere(A,[s1,s2,foreign],[p1,p2,p3]);const m=mount('SopralluoghiList.tsx',{sopralluoghi:scoped,mostraElencoSopralluoghi:true,buttonPrimary:{},buttonSecondary:{}},{'artecna:sopralluoghi:in-lavorazione':JSON.stringify(['s1','s3'])});m.render();m.effects.forEach(fn=>fn());const tree=m.render();a(!text(tree).includes('Estraneo'));a(text(tree).includes('Primo'));a(text(tree).includes('Secondo'));a(text(tree).includes('Sopralluoghi attivi'));a(text(tree).includes('Archivio sopralluoghi'))})
test('Nuovo sopralluogo: stesso banner cantiere, form e callback di salvataggio originali',()=>{const save=()=>{throw Error('Nessun salvataggio atteso')},props={contestoCantiere:A,sopralluoghi:[s1,s2],tornaAlCantiere(){},sopralluogoModificaId:null,salvaSopralluogo:save,buttonPrimary:{},buttonSecondary:{}};const m=mount('SopralluoghiPanel.tsx',props);let tree=m.render();const list=nodes(tree).find(n=>n.props?.azioneNuovo);find(list.props.azioneNuovo,'button','Nuovo sopralluogo').props.onClick();tree=m.render();a(nodes(tree).some(n=>n.props?.['data-cantiere-id']==='a'));a(nodes(tree).some(n=>n.props?.salvaSopralluogo===save));a(find(tree,'button','Torna al cantiere'));const dettaglio=nodes(tree).find(n=>n.props?.apriQuadernoDirettamente);a.equal(dettaglio.props.apriQuadernoDirettamente,true);a.equal(dettaglio.props.altriQuaderni,true)})
test('ritorno ripristina UUID e scheda cantiere senza browser.back',()=>{const c=controller();c.open('a');c.back();a.equal(c.state.CantiereIdScheda,'a');a.equal(c.state.SottoSezioneCantieri,'scheda');a.equal(c.state.SezioneAttiva,'cantieri');a.equal(c.state.ContestoQuadernoCantiere,null);a.equal(c.state.SopralluogoAperto,null)})
test('accesso contestuale apre sezione Quaderno esistente, conserva il ritorno',()=>{const back=()=>{},m=mount('SopralluogoDettaglio.tsx',{sopralluogoAperto:s1,fotoSopralluoghi:[],apriQuadernoDirettamente:true,tornaAlCantiere:back});m.render();m.effects[0]();const tree=m.render(),region=nodes(tree).find(n=>n.props?.['aria-label']==='Quaderno del sopralluogo');a.equal(region.props.style.display,'block');a.equal(find(tree,'button','Torna al cantiere').props.onClick,back)})
test('azione rapida riusa stile esistente e passa UUID corrente, senza scritture',()=>{let id;const m=mount('CantieriSchedaPanel.tsx',{cantiereSelezionatoDaId:A,fotoCantiere:[],fotoCantiereSelezionate:[],operaiAnagrafica:[],calcoloEconomiaCantiere:()=>({}),formatMoney:String,apriQuadernoCantiere:v=>id=v,buttonSecondary:{}});const button=nodes(m.render()).find(n=>n.type==='button'&&nodes(n).some(s=>s.type==='span'&&text(s).trim()==='Quaderno'));a(button);a.equal(button.props.className,'scheda-cantiere-azione-rapida');button.props.onClick();a.equal(id,'a')})
test('salvataggio sopralluogo: inserisce una sola volta e aggiorna solo l’ID selezionato', async () => {
  const scritture = []
  const ctx = {
    exports: {}, clienteSopralluogo: 'Primo', telefonoSopralluogo: '123', indirizzoSopralluogo: 'Via Uno',
    geolocalizzazioneSopralluogo: 'luogo', dataSopralluogo: '2026-03-01', oraSopralluogo: '09:00',
    tipoLavoroSopralluogo: 'Facciata', noteSopralluogo: 'Nota', promemoriaSopralluogo: 'Domani',
    sopralluogoModificaId: null, alert() {}, caricaSopralluoghi: () => scritture.push('ricarica'),
    supabase: { from(tabella) {
      a.equal(tabella, 'sopralluoghi')
      return {
        insert(righe) { scritture.push(['insert', ...righe.map(r => ({ ...r }))]); return { error: null } },
        update(riga) { return { eq(campo, id) { scritture.push(['update', { ...riga }, campo, id]); return { error: null } } } },
      }
    } },
  }
  for (const campo of ['Cliente','Telefono','Indirizzo','Geolocalizzazione','Data','Ora','TipoLavoro','Note','Promemoria']) {
    ctx['set' + campo + 'Sopralluogo'] = () => {}
  }
  ctx.setSopralluogoModificaId = v => { ctx.sopralluogoModificaId = v }
  vm.runInNewContext(compile('exports.salva=' + pagina.salvaSopralluogo), ctx)
  const dati = { cliente: 'Primo', telefono: '123', indirizzo: 'Via Uno', geolocalizzazione: 'luogo',
    data_sopralluogo: '2026-03-01', ora_appuntamento: '09:00', tipo_lavoro: 'Facciata', note: 'Nota', promemoria: 'Domani' }
  await ctx.exports.salva()
  ctx.sopralluogoModificaId = s1.id
  await ctx.exports.salva()
  a.equal(ctx.sopralluogoModificaId, null)
  ctx.clienteSopralluogo = '  '
  await ctx.exports.salva()
  a.deepEqual(scritture, [
    ['insert', { ...dati, stato: 'da_preventivare' }], 'ricarica',
    ['update', dati, 'id', 's1'], 'ricarica',
  ])
})
test('salvataggio Quaderno: attende la scrittura in corso e blocca la conferma durante il passaggio al preventivo', async () => {
  const { salvaNota } = funzioni('SopralluogoAppunti.tsx', ['salvaNota'])
  const chiamate = []
  const ctx = {
    exports: {}, soloFile: false, salvataggioPromiseRef: { current: null }, passaggioPreventivoRef: { current: false },
    eseguiSalvataggioNota(conferma) { chiamate.push(conferma); return Promise.resolve('nota-1') },
  }
  vm.runInNewContext(compile('exports.salva=' + salvaNota), ctx)
  const promessa = ctx.exports.salva()
  a.equal(ctx.exports.salva(false), promessa)
  a.equal(await promessa, 'nota-1')
  a.equal(ctx.salvataggioPromiseRef.current, null)
  ctx.passaggioPreventivoRef.current = true
  a.equal(await ctx.exports.salva(), null)
  a.equal(await ctx.exports.salva(false), 'nota-1')
  a.deepEqual(chiamate, [true, false])

  // Un documento aperto dal dispositivo scarica solo su comando esplicito.
  let download = 0
  Object.assign(ctx, { soloFile: true, pronto: true, allegatiInCorsoRef: { current: 0 },
    passaggioPreventivoRef: { current: false }, salvaSuFile: async () => { download++ } })
  a.equal(await ctx.exports.salva(false), null)
  a.equal(download, 0)
  a.equal(await ctx.exports.salva(), null)
  a.equal(download, 1)
  a.deepEqual(chiamate, [true, false])
})
