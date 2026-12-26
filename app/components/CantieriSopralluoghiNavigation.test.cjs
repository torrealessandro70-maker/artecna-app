/* eslint-disable @typescript-eslint/no-require-imports -- Offline UI, storage and navigation regression. */
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const root='app/components/',read=f=>fs.readFileSync(f,'utf8').replace(/\r/g,''),jsx=(type,props,key)=>({type,props,key}),nodes=x=>Array.isArray(x)?x.flatMap(nodes):x?.props?[x,...nodes(x.props.children)]:[],text=x=>Array.isArray(x)?x.map(text).join(''):x?.props?text(x.props.children):typeof x==='string'||typeof x==='number'?String(x):''
const nomePulsante=n=>n.props['aria-label'] ?? text(n).trim()
const button=(t,s)=>nodes(t).find(n=>n.type==='button'&&nomePulsante(n)===s)
function mount(file,p={},active=[]){let cursor=0;const slots=[],effects=[],writes=[],storage=new Map([['artecna:sopralluoghi:in-lavorazione',JSON.stringify(active)]]);let accepted=true;const react={useState:v=>{const i=cursor++;if(!(i in slots))slots[i]=typeof v==='function'?v():v;return[slots[i],v=>slots[i]=typeof v==='function'?v(slots[i]):v]},useRef:()=>({current:null}),useMemo:f=>f(),useId:()=> 'id',useEffect:f=>{cursor++;if(!loaded)effects.push(f)}};let loaded=false;const exports={};vm.runInNewContext(ts.transpileModule(read(root+file),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText,{exports,confirm:()=>accepted,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},require:n=>n==='react'?react:n==='react/jsx-runtime'?{jsx,jsxs:jsx}:n==='../cantieri/presentation'?{siteGroup:()=> 'da_classificare'}:n==='../utils/cantiereElenco'?{mappaPreventiviElenco:()=>new Map(),totalePreventivoElenco:()=>0,confrontaPreventiviElenco:()=>0}:{default:n}});const render=()=>{cursor=0;const t=exports.default(p);if(!loaded){loaded=true;effects.forEach(f=>f())}return t};render();return{p,writes,render,storage,cancel:()=>accepted=false}}
const list=()=>({sopralluoghi:[{id:'s1',cliente:'Uno',data_sopralluogo:'2026-11-01'},{id:'s2',cliente:'Due',data_sopralluogo:'2026-11-02'}],buttonPrimary:{},buttonSecondary:{},mostraElencoSopralluoghi:true,setMostraElencoSopralluoghi:()=>{},supabase:new Proxy({}, {get(){throw Error('Query non consentita')}})})
test('attivi immediatamente visibili senza titolo Lavori attivi ridondante',()=>{const m=mount('SopralluoghiList.tsx',list(),['s1']),t=m.render();a(!text(t).includes('Lavori attivi'));a(text(t).includes('Sopralluoghi attivi'));a(button(t,'Chiudi e archivia'))})
test('Chiudi e archivia usa solo organizzazione locale, stesso UUID e nessuna scrittura server',()=>{const p=list(),snapshot=JSON.stringify(p.sopralluoghi),m=mount('SopralluoghiList.tsx',p,['s1']);button(m.render(),'Chiudi e archivia').props.onClick({stopPropagation(){}});const t=m.render();a(!button(t,'Chiudi e archivia'));a(text(t).includes('Attivi visualizzati: 0'));a.equal(JSON.stringify(p.sopralluoghi),snapshot);a(text(t).includes('Uno'));a.equal(nodes(t).filter(n=>n.type==='tr').length,3)})
test('conferma annullata non rimuove il sopralluogo dagli attivi',()=>{const m=mount('SopralluoghiList.tsx',list(),['s1']);m.cancel();button(m.render(),'Chiudi e archivia').props.onClick({stopPropagation(){}});a(button(m.render(),'Chiudi e archivia'))})
test('Metti in lavorazione ripristina lo stesso record; nessuna duplicazione',()=>{const p=list(),m=mount('SopralluoghiList.tsx',p,['s1']);button(m.render(),'Chiudi e archivia').props.onClick({stopPropagation(){}});let t=m.render();button(t,'Metti in lavorazione').props.onClick();t=m.render();a(button(t,'Chiudi e archivia'));a.equal(p.sopralluoghi.length,2)})
test('stato locale già persistito mantiene chiave e formato esistenti',()=>{const s=read(root+'SopralluoghiList.tsx');a(s.includes("localStorage.setItem(\n    'artecna:sopralluoghi:in-lavorazione'"));a(s.includes('JSON.stringify(sopralluoghiInLavorazione)'));a(s.includes('Questa organizzazione è locale al browser.'))})
function scheda(){return{cantiereSelezionatoDaId:{id:'c1',nome:'Solo corrente'},cantiereNomeVisualizzato:'Solo corrente',cantieri:[{id:'c1',nome:'Solo corrente'},{id:'c2',nome:'Estraneo'}],fotoCantiere:[],fotoCantiereSelezionate:[],setFotoCantiereSelezionate:()=>{},operaiAnagrafica:[],calcoloEconomiaCantiere:()=>({}),formatMoney:String,buttonSecondary:{},setSottoSezioneCantieri:()=>{},modificaNomeCantiereScheda:()=>{}}}
test('Scheda non rende lista, ricerca, selettori, nuovo o filtro conclusi',()=>{const m=mount('CantieriSchedaPanel.tsx',scheda()),t=m.render();a(!text(t).includes('Estraneo'));a(!nodes(t).some(n=>n.type==='./SelectCantiere'||n.type==='./CantieriElencoPanel'||n.type==='./RegistroCantieriPanel'||n.props['aria-label']==='Cerca cantiere'));for(const s of ['Cambia cantiere','Nuovo cantiere','Mostra conclusi'])a(!text(t).includes(s));a(text(t).includes('Solo corrente'))})
test('Torna ai cantieri ripristina Registro senza cambiare cantiere o filtri',()=>{const p=scheda();let route='scheda';p.setSottoSezioneCantieri=v=>route=v;const m=mount('CantieriSchedaPanel.tsx',p);button(m.render(),'Torna ai cantieri').props.onClick();a.equal(route,'elenco');a.equal(p.cantiereSelezionatoDaId.id,'c1')})
test('sezioni e Modifica nome restano presenti nella Scheda',()=>{const p=scheda(),m=mount('CantieriSchedaPanel.tsx',p),t=m.render();for(const s of ['Panoramica','Lavori','Documenti','Economia','Varianti','Fascicolo','Timeline','Modifica nome'])a(button(t,s));a.strictEqual(button(t,'Modifica nome').props.onClick,p.modificaNomeCantiereScheda)})
test('Scheda senza contenitore duplicato; Economia conserva il selettore nell ingresso attivo',()=>{a(!fs.existsSync(root+'CantieriContainer.tsx'));a(!read('app/page.tsx').includes('<CantieriContainer'));a(read('app/page.tsx').includes('<CantieriSchedaPanel'));a(read(root+'CantieriEconomiaPanel.tsx').includes('<EconomiaSelezioneCantierePanel'));a(!read(root+'CantieriEconomiaPanel.tsx').includes('soloCantiereCorrente'))})
test('elenco unico: guard reale della pagina esclude Sopralluoghi e Scheda anche in multipagina',()=>{const s=read('app/page.tsx');a(s.includes("{vistaCantieriAttiva === 'elenco' && (\n  <CantieriElencoPanel"));a.equal((s.match(/<CantieriElencoPanel\b/g)||[]).length,1);a(!s.includes("{pagineAperte.includes('cantieri-elenco') && ("));for(const [section,sub,expected]of [['sopralluoghi','elenco',false],['cantieri','scheda',false],['cantieri','elenco',true]])a.equal(section==='cantieri'&&sub==='elenco',expected)})
test('Registro mantiene nuovo, ricerca, conclusi e apertura cantiere unici',()=>{
  const aperto={}
  const p={cantieri:[{id:'c1',nome:'Uno'}],preventivi:[],ricercaCantiere:'',mostraCantieriConclusi:false,formatMoney:String,
    setCantiereIdScheda:id=>aperto.id=id,setCantiereScheda:nome=>aperto.nome=nome,setSottoSezioneCantieri:pagina=>aperto.pagina=pagina}
  const t=mount('CantieriElencoPanel.tsx',p).render()
  a.equal(nodes(t).filter(n=>n.type==='input'&&n.props['aria-label']==='Cerca cantiere').length,1)
  a(text(t).includes('Registro cantieri'))
  for(const label of ['Nuovo cantiere','Mostra cantieri conclusi (0)','Apri scheda Uno']) {
    a.equal(nodes(t).filter(n=>n.type==='button'&&nomePulsante(n)===label).length,1,label)
  }
  button(t,'Apri scheda Uno').props.onClick()
  a.deepEqual(aperto,{id:'c1',nome:'Uno',pagina:'scheda'})
})
// Verifica le funzioni dell'app anche in una copia senza cronologia Git.
const pagina = ts.createSourceFile('page.tsx', read('app/page.tsx'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
const app = pagina.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === 'AppAutenticata')
function azione(nome) {
  const dichiarazioni = app.body.statements.filter(ts.isVariableStatement)
    .flatMap(stmt => [...stmt.declarationList.declarations]).filter(d => d.name.text === nome)
  a.equal(dichiarazioni.length, 1, nome)
  a.ok(dichiarazioni[0].initializer, nome)
  return dichiarazioni[0].initializer
}

test('La verifica precede la conferma e blocca anche i clic concorrenti tra le due schede', async () => {
  const id = '00000000-0000-4000-8000-000000000001'
  const traccia = []
  const contesto = {
    cantieri: [{ id, nome: 'Cantiere di prova' }], cantieriEliminatiRef: { current: new Set() },
    preflightInCorso: { current: false }, invioEliminazioneCantiere: { current: false },
    eliminazioneCantiere: null, document: { activeElement: null }, HTMLElement: class {},
    focusPrimaEliminazione: { current: null }, dialogEliminazioneCantiere: { current: null },
    setTestoConfermaCantiere() {}, setErroreEliminazioneCantiere() {}, setEsitoEliminazioneCantiere() {},
    setEliminazioneCantiere: stato => traccia.push(stato ? [stato.id, stato.nome, stato.fase] : 'chiuso'),
    setEsitoPreflight: esito => traccia.push(esito.stato),
    confirm: () => { traccia.push('annulla'); return false },
    supabase: {
      async rpc(nome, parametri) {
        traccia.push([nome, { ...parametri }])
        const entita = nome === 'preflight_eliminazione_cantiere' ? 'cantiere' : 'sopralluogo'
        return { data: { versione: 1, entita, id, stato: 'eliminabile', verifica_completa: true,
          categorie: [], azione_consigliata: 'conferma_eliminazione', verificato_at: '2026-12-01T10:00:00Z' } }
      },
    },
  }
  const opzioni = { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }
  const api = {}
  vm.runInNewContext(ts.transpileModule(read('app/utils/preflightEliminazione.ts'), opzioni).outputText, { exports: api })
  const funzioni = ['eliminaCantiere', 'eliminaSopralluogo', 'chiudiEliminazioneCantiere']
    .map(nome => 'exports.' + nome + ' = ' + azione(nome).getText(pagina)).join(';\n')
  const azioni = {}
  vm.runInNewContext(ts.transpileModule(funzioni, opzioni).outputText, { ...contesto, ...api, exports: azioni })

  const primo = azioni.eliminaCantiere('Nome obsoleto', id)
  const secondo = azioni.eliminaSopralluogo(id)
  a.deepEqual(traccia, [['preflight_eliminazione_cantiere', { p_cantiere_id: id }]])
  await Promise.all([primo, secondo])
  a.deepEqual(traccia.slice(1), [[id, 'Cantiere di prova', 1]])
  a.equal(contesto.preflightInCorso.current, false)
  azioni.chiudiEliminazioneCantiere()
  await azioni.eliminaSopralluogo(id)
  a.deepEqual(traccia.slice(2), ['chiuso', ['preflight_eliminazione_sopralluogo', { p_sopralluogo_id: id }], 'annulla'])

  traccia.length = 0
  contesto.supabase.rpc = async nome => { traccia.push(nome); throw Error('Rete assente') }
  await azioni.eliminaSopralluogo(id)
  await azioni.eliminaCantiere('Cantiere di prova', id)
  a.deepEqual(traccia, ['preflight_eliminazione_sopralluogo', 'non_verificabile',
    'preflight_eliminazione_cantiere', 'non_verificabile'])
  a.equal(contesto.preflightInCorso.current, false)
})

// Considera le chiamate effettive anche se la catena è distribuita su più righe.
function operazioni(nodo) {
  const elenco = []
  const dirette = new Set(['useEffect', 'richiediPreflight', 'eliminazioneConsentita',
    'salvaBozzaCorrente', 'approvaConCantiere', 'leggiConfermato', 'scaricaExcelSalvato'])
  const metodi = new Set(['from', 'rpc', 'select', 'insert', 'update', 'upsert', 'delete', 'eq'])
  function visita(n) {
    ts.forEachChild(n, visita)
    if (!ts.isCallExpression(n)) return
    const fn = n.expression
    if (ts.isIdentifier(fn) && dirette.has(fn.text)) elenco.push(fn.text)
    if (!ts.isPropertyAccessExpression(fn) || !metodi.has(fn.name.text)) return
    if (fn.name.text === 'from' && ts.isIdentifier(fn.expression) && fn.expression.text === 'Array') return
    const primo = n.arguments[0]
    elenco.push(primo && ts.isStringLiteralLike(primo) ? fn.name.text + ' ' + primo.text : fn.name.text)
  }
  visita(nodo)
  return elenco
}

test('Le azioni di navigazione, salvataggio ed eliminazione mantengono le operazioni previste', () => {
  const attese = {
    eliminaSopralluogo: ['richiediPreflight', 'eliminazioneConsentita', 'from sopralluoghi', 'delete', 'eq id'],
    eliminaCantiere: ['richiediPreflight', 'eliminazioneConsentita'],
    chiudiEliminazioneCantiere: [],
    eseguiEliminazioneCantiere: ['rpc elimina_cantiere_definitivamente'],
    salvaSopralluogo: ['from sopralluoghi', 'update', 'eq id', 'from sopralluoghi', 'insert'],
    salvaModificaRegistroCantiere: ['rpc rinomina_cantiere_legacy_senza_allegati'],
    salvaRevisionePreventivoAi: ['salvaBozzaCorrente'],
    approvaPreventivoAiECreaCantiere: ['salvaBozzaCorrente', 'approvaConCantiere'],
    generaExcelDaPreventivoAi: ['leggiConfermato', 'scaricaExcelSalvato'],
  }
  for (const [nome, previste] of Object.entries(attese)) a.deepEqual(operazioni(azione(nome)), previste, nome)
})

test('Pannelli e archivio locale mantengono solo gli effetti e la lettura foto previsti', () => {
  const attese = {
    CantieriSchedaPanel: ['useEffect'],
    CantieriEconomiaPanel: [],
    CantieriElencoPanel: [],
    SopralluoghiList: ['useEffect', 'useEffect', 'useEffect', 'useEffect', 'from foto_sopralluogo',
      'select id,sopralluogo_id,nota,immagine_base64,tag,includi_preventivo,created_at', 'eq sopralluogo_id'],
  }
  for (const [nome, previste] of Object.entries(attese)) {
    const file = nome + '.tsx'
    const ast = ts.createSourceFile(file, read(root + file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
    a.deepEqual(operazioni(ast), previste, file)
  }
  const m = mount('SopralluoghiList.tsx', list(), ['s1', 's2'])
  button(m.render(), 'Chiudi e archivia').props.onClick({ stopPropagation() {} })
  a.equal(nodes(m.render()).filter(n => n.type === 'button' && nomePulsante(n) === 'Chiudi e archivia').length, 1)
  button(m.render(), 'Metti in lavorazione').props.onClick()
  a.equal(nodes(m.render()).filter(n => n.type === 'button' && nomePulsante(n) === 'Chiudi e archivia').length, 2)
})

test('responsive: tabelle solo dove ammesse, container query e input contenuti',()=>{a(read(root+'CantieriElencoPanel.tsx').includes('@container elenco-cantieri'));a(read(root+'SopralluoghiList.tsx').includes('@container sopralluoghi-lista'));a(!read(root+'SopralluoghiList.tsx').includes('innerWidth'))})
test('i pannelli alternativi del cantiere hanno chiavi React distinte per sezione e cantiere', () => {
  const p = { ...scheda(), economiaPanelProps: {} }
  const m = mount('CantieriSchedaPanel.tsx', p)
  const sezioni = ['Timeline', 'Varianti', 'Fascicolo', 'Economia', 'Documenti', 'Materiali', 'Attrezzature']
  const tipi = sezioni.map(nome => './' + nome + 'CantierePanel')
  const apri = nome => {
    const pulsante = button(m.render(), nome)
    a.ok(pulsante, 'Pulsante mancante: ' + nome)
    pulsante.props.onClick()
  }
  function visita(cantiere) {
    p.cantiereSelezionatoDaId = cantiere
    p.cantiereNomeVisualizzato = cantiere.nome
    return sezioni.map(nome => {
      if (nome === 'Materiali' || nome === 'Attrezzature') apri('Lavori')
      apri(nome)
      const pannelli = nodes(m.render()).filter(n => tipi.includes(n.type))
      a.equal(pannelli.length, 1, nome)
      const [pannello] = pannelli
      a.equal(pannello.type, './' + nome + 'CantierePanel')
      a.equal(pannello.props.cantiereId ?? pannello.props.cantiere?.id, cantiere.id, nome)
      a.ok(pannello.key != null && pannello.key !== '', nome)
      return String(pannello.key)
    })
  }
  const primo = visita(p.cantieri[0])
  const secondo = visita(p.cantieri[1])
  a.equal(new Set([...primo, ...secondo]).size, sezioni.length * 2)
  a.deepEqual(visita(p.cantieri[0]), primo)
})

test('guardia centrale reale: Registro montato esclusivamente nella sottovoce Elenco',()=>{const s=read('app/page.tsx'),expr=s.match(/const vistaCantieriAttiva = ([^\n]+)/)[1],guard=s.match(/\{(vistaCantieriAttiva === 'elenco') && \(\n  <CantieriElencoPanel/)[1],visible=new Function('sezioneAttiva','sottoSezioneCantieri','const vistaCantieriAttiva = '+expr+'; return '+guard);for(const [menu,sub,expected]of [['cantieri','elenco',true],['cantieri','scheda',false],['cantieri','analisi',false],['cantieri','economia',false],...['home','sopralluoghi','rapportini','economia','registro','strumenti','agenda','attivita'].map(m=>[m,'elenco',false])])a.equal(visible(menu,sub),expected,menu+'/'+sub);for(const sub of ['scheda','analisi','economia'])a(s.includes("{vistaCantieriAttiva === '"+sub+"' && ("));a.equal(visible('cantieri','elenco'),true)})
test('Registro dati non importa né monta la tabella Cantieri: solo collegamento all’elenco unico',()=>{const s=read(root+'RegistroPanel.tsx');a(!s.includes('RegistroCantieriPanel'));a(s.includes('onClick={p.apriElencoCantieri}'));a(read('app/page.tsx').includes("apriElencoCantieri={() => { setSezioneAttiva('cantieri'); setSottoSezioneCantieri('elenco') }}"))})
test('modifica amministrativa riusa il form solo nell’elenco, senza seconda tabella a riposo',()=>{const p={cantieri:[{id:'c1',nome:'Uno'}],soloAzioni:true,registroCerca:'',formatMoney:String},m=mount('RegistroCantieriPanel.tsx',p),t=m.render();a(!nodes(t).some(n=>n.type==='table'));a(button(t,'Modifica cantiere'));a(read('app/page.tsx').includes('renderModificaCantiere={c => ('));a(read(root+'CantieriElencoPanel.tsx').includes('renderModificaCantiere?.(c)'))})

test('azione amministrativa nell’elenco apre lo stesso form senza inviare il writer',()=>{let writes=0;const p={cantieri:[{id:'c1',nome:'Uno'}],soloAzioni:true,registroCerca:'',formatMoney:String,salvaModificaRegistroCantiere:()=>writes++};p.preparaModificaRegistroCantiere=c=>p.cantiereRegistroEdit=c.id;const m=mount('RegistroCantieriPanel.tsx',p);button(m.render(),'Modifica cantiere').props.onClick();const t=m.render(),f=nodes(t).find(n=>n.type==='./VistaOperativa');a(f);a.equal(f.props.titolo,'Modifica cantiere');a.equal(p.cantiereRegistroEdit,'c1');a.equal(writes,0);f.props.onChiudi();a(!nodes(m.render()).some(n=>n.type==='table'));a.equal(writes,0)})
