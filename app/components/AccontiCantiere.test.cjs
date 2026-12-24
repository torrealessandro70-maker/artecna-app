const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const root=path.resolve(__dirname,'../..');
const compile=file=>ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const jsx=(type,props)=>({type,props});
function load(file,react={},extra={}){const module={exports:{}};vm.runInNewContext(compile(file),{module,exports:module.exports,require:n=>n==='react'?react:n==='react/jsx-runtime'?{jsx,jsxs:jsx}:extra[n]||{default:n},console,Promise,Set,Number,Error});return module.exports;}
const engine=load('app/engines/economia/accontiCantiere.ts');
const contratti=load('app/engines/economia/contrattiAggiornati.ts');
const dependencies={'../engines/economia/contrattiAggiornati':contratti,'../engines/economia/accontiCantiere':engine,'./IncassiLordiPanel':{default:'IncassiLordiPanel'}};
const Card=load('app/components/AccontiSalPanel.tsx',{},dependencies).default;
const Table=load('app/components/AccontiTable.tsx',{},dependencies).default;
const Panel=load('app/components/AccontiEconomiaPanel.tsx',{}, {...dependencies,'./AccontiSalPanel':{default:Card},'./AccontiTable':{default:Table}}).default;
const C='e09c9f85-8cbb-4f65-9ed0-d72126fd7273',nome='TESTA ANTONINO';
const rows=[{id:'4c68e874-4e9a-4331-af71-be491be1efb4',cantiere_id:C,cantiere:nome,data_incasso:'2026-06-26',importo:8574.11},{id:'6f78458f-14aa-4472-adce-56e230cecb6a',cantiere_id:C,cantiere:nome,data_incasso:'2026-10-05',importo:9090.91}];
const nodes=(x,out=[])=>{if(Array.isArray(x))x.forEach(v=>nodes(v,out));else if(x?.props){out.push(x);nodes(x.props.children,out);}return out;};
const text=x=>Array.isArray(x)?x.map(text).join(''):x?.props?text(x.props.children):typeof x==='string'||typeof x==='number'?String(x):'';
const props=()=>({totaleAccontiCantiere:17665.02,residuoDaIncassare:null,statoAcconti:'caricato',authAccontiDisponibile:true,mostraAcconti:false,setMostraAcconti(){},caricaAcconti:async()=>true,accontiCantiere:rows,cantiereScheda:nome,cantiereId:C,economiaDataDa:'',economiaDataA:'',buttonSecondary:{},formatMoney:n=>n.toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2})});
const card=p=>nodes(Panel(p)).find(n=>n.type===Card);
const button=p=>nodes(Card(card(p).props)).find(n=>n.type==='button');

test('totale cumulativo TESTA = 17.665,02; due righe con date vuote',()=>{const selected=engine.selezionaAcconti(rows,nome,C);assert.equal(selected.reduce((n,r)=>n+Number(r.importo),0),17665.02);assert.equal(selected.length,2);assert(text(Card(card(props()).props)).includes('17.665,02'));});
test('UUID primario: testo diverso incluso, UUID diverso escluso, fallback solo senza UUID',()=>{const fixture=[{...rows[0],cantiere:''},{...rows[1],cantiere_id:'altro'},{...rows[1],cantiere_id:null},{...rows[1],cantiere_id:undefined,cantiere:'altro'}];assert.equal(engine.selezionaAcconti(fixture,nome,C).length,2);});
test('date inclusive e indipendenti dal totale cumulativo; data nulla esclusa con limite inferiore',()=>{assert.equal(engine.selezionaAcconti(rows,nome,C,'2026-10-05','2026-10-05').length,1);assert.equal(engine.selezionaAcconti(rows,nome,C,'','2026-06-26').length,1);assert.equal(engine.selezionaAcconti([{...rows[0],data_incasso:null}],nome,C,'2026-01-01').length,0);assert.equal(engine.selezionaAcconti(rows,nome,C).length,2);});
test('non caricato: click attende il loader, poi apre',async()=>{let finish,open=false,calls=0;const p={...props(),statoAcconti:'non_caricato',caricaAcconti:()=>{calls++;return new Promise(r=>finish=r)},setMostraAcconti:v=>open=v};const pending=button(p).props.onClick();assert.equal(calls,1);assert.equal(open,false);finish(true);await pending;assert.equal(open,true);});
test('già caricato: apertura e chiusura senza nuova lettura',async()=>{let calls=0,open=false;const p={...props(),caricaAcconti:async()=>{calls++;return true},setMostraAcconti:v=>open=v};await button(p).props.onClick();assert.equal(open,true);p.mostraAcconti=true;await button(p).props.onClick();assert.equal(open,false);assert.equal(calls,0);});
test('errore: messaggio, richiamo esplicito, nessun falso zero né tabella vuota',async()=>{let open=false,calls=0;const p={...props(),statoAcconti:'errore',totaleAccontiCantiere:0,mostraAcconti:true,caricaAcconti:async()=>{calls++;return false},setMostraAcconti:v=>open=v};const rendered=Card(card(p).props);assert(text(rendered).includes('Ricarica acconti'));assert(!text(rendered).includes('0,00'));assert.equal(nodes(Panel(p)).filter(n=>n.type===Table).length,0);await button(p).props.onClick();assert.equal(calls,1);assert.equal(open,false);p.caricaAcconti=async()=>true;await button(p).props.onClick();assert.equal(open,true);});
test('stati non caricato e caricamento non mostrano zero; caricamento disabilita il comando',()=>{for(const stato of ['non_caricato','caricamento']){const p={...props(),statoAcconti:stato,totaleAccontiCantiere:0};assert(!text(Card(card(p).props)).includes('0,00'));assert.equal(button(p).props.disabled,stato==='caricamento');}});
test('caricato vuoto: zero reale ed elenco vuoto; periodo senza risultati ha messaggio distinto',()=>{const p={...props(),statoAcconti:'vuoto',totaleAccontiCantiere:0,mostraAcconti:true,accontiCantiere:[]};assert(text(Card(card(p).props)).includes('0,00'));assert(text(Table({...p,acconti:p.accontiCantiere})).includes('Nessun acconto registrato'));assert(text(Table({...p,acconti:p.accontiCantiere,economiaDataDa:'2027-01-01'})).includes('periodo selezionato'));});

function reactHarness(){const values=[],effects=[];let index=0;const react={useState(v){const i=index++;if(!(i in values))values[i]=v;return[values[i],v=>values[i]=typeof v==='function'?v(values[i]):v]},useRef(v){const i=index++;if(!(i in values))values[i]={current:v};return values[i]},useMemo(fn,deps){const i=index++;if(!values[i]||deps.some((v,j)=>v!==values[i].deps[j]))values[i]={deps,value:fn()};return values[i].value},useCallback(fn,deps){const i=index++;if(!values[i]||deps.some((v,j)=>v!==values[i].deps[j]))values[i]={deps,fn};return values[i].fn},useEffect(fn,deps){const i=index++,old=values[i];if(!old||deps.some((v,j)=>v!==old.deps[j]))effects.push(()=>{old?.cleanup?.();values[i]={deps,cleanup:fn()};});}};return{react,render(fn){index=0;return fn()},effects(){effects.splice(0).forEach(fn=>fn())}};}
const tick=()=>new Promise(r=>setImmediate(r));
function hookHarness(read){const h=reactHarness();let calls=0,loaded=[];const client={from(name){assert.equal(name,'acconti_cantiere');return{select(){return this},order(){return this},range(a,b){calls++;return read(a,b)}}}};const Hook=load('app/hooks/useAccontiCantiere.ts',h.react,{'../../lib/supabaseClient':{supabase:client}}).useAccontiCantiere;const onLoaded=r=>loaded=r;let ready=false,user=null;return{render:()=>h.render(()=>Hook(ready,user,onLoaded)),auth(r,u){ready=r;user=u;},effects:()=>h.effects(),calls:()=>calls,loaded:()=>loaded};}
test('auth non pronta o assente: nessuna lettura; login determina un solo caricamento',async()=>{const h=hookHarness(async()=>({data:rows,error:null}));h.render();h.effects();assert.equal(await h.render().caricaAcconti(),false);assert.equal(h.calls(),0);h.auth(true,null);h.render();h.effects();assert.equal(h.calls(),0);h.auth(true,'u');h.render();h.effects();await tick();assert.equal(h.calls(),1);assert.equal(h.render().statoAcconti,'caricato');h.render();h.effects();assert.equal(h.calls(),1);});
test('errore loader: nessun retry automatico, richiamo esplicito recupera',async()=>{let fail=true;const h=hookHarness(async()=>fail?{data:null,error:{code:'42501'}}:{data:rows,error:null});h.auth(true,'u');h.render();h.effects();await tick();assert.equal(h.render().statoAcconti,'errore');h.render();h.effects();assert.equal(h.calls(),1);fail=false;assert.equal(await h.render().caricaAcconti(),true);assert.equal(h.calls(),2);assert.equal(h.loaded().length,2);});
test('richieste concorrenti deduplicate; risposta dopo logout non applicata',async()=>{let finish;const h=hookHarness(()=>new Promise(r=>finish=r));h.auth(true,'u');h.render();h.effects();const a=h.render().caricaAcconti(),b=h.render().caricaAcconti();assert.equal(h.calls(),1);h.auth(true,null);h.render();h.effects();finish({data:rows,error:null});assert.equal(await a,false);assert.equal(await b,false);assert.equal(h.loaded().length,0);assert.equal(h.render().statoAcconti,'non_caricato');});
test('paginazione completa e stato caricato senza record',async()=>{const h=hookHarness(async offset=>({data:offset===0?Array.from({length:200},(_,id)=>({...rows[0],id})):rows,error:null}));h.auth(true,'u');h.render();h.effects();await tick();assert.equal(h.loaded().length,202);assert.equal(h.calls(),2);const empty=hookHarness(async()=>({data:[],error:null}));empty.auth(true,'u');empty.render();empty.effects();await tick();assert.equal(empty.render().statoAcconti,'vuoto');});
test('Economia monta il pannello anche senza contratto e con errore Varianti',async()=>{const h=reactHarness();const Economia=load('app/components/EconomiaCantierePanel.tsx',h.react,{...dependencies,'./AccontiEconomiaPanel':{default:Panel},'./CostiFornitoriRettificati':{useCostiFornitori:()=>({dati:null,errore:''}),CostiFornitoriVista:'CostiFornitoriVista'},'../engines/fatture/note-credito':{deltaRettifiche:()=>0,rettificheCompatibiliConBase:()=>true},'../engines/economia/riepilogoEconomico':{leggiCostoQuoteFattura:async()=>{throw Error('non disponibile')},ErroreLetturaVarianti:Error,leggiScomposizioneVarianti:async()=>{throw Error('Validazione contratto e snapshot · dati incompleti o incoerenti')},aggiungiCostoQuote:()=>null}}).default;const p={contrattoBase:{preventivoId:'p',importo:31438.4},sal:{supabase:{},salLavorazioni:[],accontiCantiere:rows,caricaSalLavorazioni:async()=>{}},acconti:props(),periodo:{economiaDataDa:'',economiaDataA:''},riepilogo:{formatMoney:String},costi:{}};const render=()=>h.render(()=>Economia({cantiere:{id:C,nome},panelProps:p}));render();h.effects();await tick();let tree=render();assert.equal(nodes(tree).filter(n=>n.type==='CostiFornitoriVista').length,1);assert.equal(nodes(tree).filter(n=>n.type===Panel).length,0);assert(text(tree).includes('17665.02'));const sal=nodes(tree).find(n=>n.type==='button'&&text(n)==='SAL e acconti');sal.props.onClick();tree=render();assert(text(tree).includes('Validazione contratto e snapshot'));assert.equal(nodes(tree).filter(n=>n.type===Panel).length,1);assert.equal(nodes(tree).find(n=>n.type===Panel).props.totaleAccontiCantiere,17665.02);p.contrattoBase=null;assert.equal(nodes(render()).filter(n=>n.type===Panel).length,1);});

test('integrazione main: rettifiche TD04, protezione costi e percorso Raccolta preservati',()=>{const source=fs.readFileSync(path.join(root,'app/components/EconomiaCantierePanel.tsx'),'utf8');for(const token of ['useCostiFornitori(supabase, cantiere.id, da, a)','rettificheCompatibiliConBase(rettifiche.dati','deltaRettifiche(rettifiche.dati)','costoFattura + deltaCredito','costoMateriali !== null && costoMateriali >= 0','<CostiFornitoriVista','<VariantiCantierePanel','economiaRapportini','scomposizioneEconomiaApprovata'])assert(source.includes(token),token);});

for (const [tab, origine, contenuto, ritorno] of [
  ['economia', 'Economia', 'Costi del cantiere', '← Torna a Economia'],
  ['sal', 'SAL', 'Lavorazioni e SAL', '← Torna al SAL'],
]) {
  test(`Fascicolo · ${origine}: accesso unico agli acconti in alto e ritorno alla stessa sezione`, async () => {
    const h = reactHarness()
    const mod = load('app/components/AccontiEconomiaPanel.tsx', h.react, {
      ...dependencies, './AccontiSalPanel': { default: Card }, './AccontiTable': { default: Table },
    })
    const Fascicolo = load('app/components/CantieriEconomiaPanel.tsx', h.react, { './AccontiEconomiaPanel': mod }).default
    const sito = { id: C, nome }
    const p = { ...props(), cantiereSelezionatoDaId: sito, cantiereSelezionatoUnico: sito,
      accontiGestionali: 17665.02, residuoGestionale: null, totaleAccontiCantiere: 0,
      economiaDataDa: '2026-10-01', mostraAcconti: true, setMostraAcconti: () => assert.fail('stato condiviso') }
    const render = () => h.render(() => nodes(Fascicolo(p)))
    const home = render()
    assert.ok(!home.some(n => n.type === mod.AccontiFascicolo))
    home.find(n => n.props.onTabChange).props.onTabChange(tab)
    const sezione = render()
    const accessi = sezione.filter(n => n.type === mod.AccontiFascicolo || n.type === mod.default)
    assert.equal(accessi.length, 1)
    const [accesso] = accessi
    assert.ok(sezione.indexOf(accesso) < sezione.findIndex(n => n.props['aria-label'] === contenuto))
    assert.equal(accesso.props.origine, origine)
    assert.equal(accesso.props.cantiereId, sito.id)
    assert.equal(accesso.props.totaleAccontiCantiere, p.accontiGestionali)
    const locale = reactHarness()
    const pannelli = load('app/components/AccontiEconomiaPanel.tsx', locale.react, dependencies)
    const elenco = (extra = {}) => locale.render(() => nodes(pannelli.AccontiFascicolo({ ...accesso.props, ...extra })))
    const corrente = () => elenco().find(n => n.type === pannelli.default).props
    const avviso = n => n.props.role === 'alert'
    assert.ok(!elenco().some(avviso))
    for (const anomalia of [{ cantiere: 'Vecchio nome' }, { cantiere_id: 'altro-id' }]) {
      assert.equal(elenco({ accontiCantiere: [{ ...rows[0], ...anomalia }] }).some(avviso), tab === 'sal')
    }
    assert.ok(!elenco({ accontiCantiere: [{ ...rows[0], cantiere_id: null }] }).some(avviso))
    assert.equal(text(button(corrente())), 'Gestione acconti')
    await button(corrente()).props.onClick()
    const vista = nodes(Panel(corrente())).find(n => n.type === './VistaOperativa')
    const aggiornamento = nodes(Panel({ ...corrente(), statoAcconti: 'caricamento' }))
    assert.ok(aggiornamento.some(n => n.type === './VistaOperativa'))
    assert.ok(!aggiornamento.some(n => n.type === Table))
    assert.equal(vista.props.etichettaRitorno, ritorno)
    assert.equal(vista.props.ritornoFocusRef, button(corrente()).props.ref)
    vista.props.onChiudi()
    assert.equal(corrente().mostraAcconti, false)
    p.cantiereSelezionatoUnico = null
    assert.ok(!render().some(n => n.type === mod.AccontiFascicolo))
  })
}
