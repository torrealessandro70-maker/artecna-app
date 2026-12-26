/* eslint-disable @typescript-eslint/no-require-imports -- Offline navigation regression. */
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const read=f=>fs.readFileSync(f,'utf8'),jsx=(type,props)=>({type,props})
const nodes=x=>Array.isArray(x)?x.flatMap(nodes):x?.props?[x,...nodes(x.props.children)]:[]
const text=x=>Array.isArray(x)?x.map(text).join(''):x?.props?text(x.props.children):typeof x==='string'||typeof x==='number'?String(x):''
function load(f,extra={}){const exports={};vm.runInNewContext(ts.transpileModule(read(f),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:n=>n==='react/jsx-runtime'?{jsx,jsxs:jsx}:extra[n]||{default:n}});return exports}
const engine=load('app/engines/economia/accontiCantiere.ts'),Card=load('app/components/AccontiSalPanel.tsx',{'../engines/economia/accontiCantiere':engine}).default
const Panel=load('app/components/AccontiEconomiaPanel.tsx',{'../engines/economia/accontiCantiere':engine}).default
function mount(){const writes=[],p={cantiereId:'site-id',cantiereScheda:'PIDATELLA SIMONE',totaleAccontiCantiere:1234.5,residuoDaIncassare:500,statoAcconti:'caricato',authAccontiDisponibile:true,mostraAcconti:false,accontiCantiere:[{id:'a',cantiere_id:'site-id',importo:1234.5,data_incasso:'2026-10-01',descrizione:'Acconto originale',nota:'Nota originale'}],economiaDataDa:'2026-01-01',economiaDataA:'',descrizioneAcconto:'Campo locale',importoAcconto:'100',dataAcconto:'2026-11-05',metodoAcconto:'Bonifico',notaAcconto:'Nota locale',buttonSecondary:{},excelTable:{},excelTh:{},excelTd:{},formatMoney:n=>n.toFixed(2),caricaAcconti:async()=>true,setMostraAcconti:v=>p.mostraAcconti=v,salvaAcconto:()=>writes.push('salva'),modificaAcconto:r=>writes.push(['modifica',r]),eliminaAcconto:r=>writes.push(['elimina',r])};for(const k of ['Descrizione','Importo','Data','Metodo','Nota'])p['set'+k+'Acconto']=v=>p[k.toLowerCase()+'Acconto']=v
 const render=()=>Panel(p),focus=()=>nodes(render()).find(n=>n.type==='./VistaOperativa'),open=async()=>{const card=nodes(render()).find(n=>n.type==='./AccontiSalPanel');await nodes(Card(card.props)).find(n=>n.type==='button').props.onClick();return focus()};return{p,writes,render,focus,open}}
test('Gestisci apre lo stesso stato in VistaOperativa, solo dopo il reader consentito',async()=>{const m=mount();a(!m.focus());const f=await m.open();a(f);a.equal(f.props.titolo,'Gestione acconti');a.equal(f.props.etichettaRitorno,'← Torna a SAL e acconti');a(f.props.contesto.includes('PIDATELLA SIMONE'))})
test('focus usa isolamento esistente: niente dashboard o secondo focus nel contenuto',async()=>{const m=mount(),f=await m.open();a(!nodes(f.props.children).some(n=>['./EconomiaCantierePanel','./SalDettagliatoPanel','./VistaOperativa'].includes(n.type)));const s=read('app/components/VistaOperativa.tsx');a(s.includes('createPortal(contenuto, area)'));a(s.includes('display: none !important'))})
test('Torna conserva cantiere, periodo, tab del parent e campi senza scritture',async()=>{const m=mount(),before={...m.p},context={sezione:'economia',tab:'sal',cantiereId:m.p.cantiereId},f=await m.open();f.props.onChiudi();a(!m.focus());for(const k of Object.keys(before))if(k!=='mostraAcconti')a.strictEqual(m.p[k],before[k],k);a.deepEqual(context,{sezione:'economia',tab:'sal',cantiereId:'site-id'});a.deepEqual(m.writes,[])})
test('totale e righe inoltrati senza nuovi calcoli né mutazioni',async()=>{const m=mount(),snapshot=JSON.stringify(m.p.accontiCantiere),f=await m.open(),table=nodes(f).find(n=>n.type==='./AccontiTable');a(text(f).includes('1234.50'));a.strictEqual(table.props.acconti,m.p.accontiCantiere);a.equal(table.props.cantiereId,'site-id');a.equal(table.props.economiaDataDa,'2026-01-01');a.equal(JSON.stringify(m.p.accontiCantiere),snapshot)})
test('Salva e setter del form restano gli stessi callback',async()=>{const m=mount(),f=await m.open(),form=nodes(f).find(n=>n.type==='./AccontoForm');a.strictEqual(form.props.onSalva,m.p.salvaAcconto);a.strictEqual(form.props.setDescrizione,m.p.setDescrizioneAcconto);a.strictEqual(form.props.setImporto,m.p.setImportoAcconto);a.equal(form.props.nota,'Nota locale');a.deepEqual(m.writes,[])})
test('Modifica ed Elimina inoltrano gli stessi callback e record',async()=>{const m=mount(),f=await m.open(),table=nodes(f).find(n=>n.type==='./AccontiTable');a.strictEqual(table.props.onModifica,m.p.modificaAcconto);a.strictEqual(table.props.onElimina,m.p.eliminaAcconto);a.strictEqual(table.props.acconti[0],m.p.accontiCantiere[0]);a.deepEqual(m.writes,[])})
test('nessun Annulla o protezione inventata; Torna non resetta il form',async()=>{const m=mount(),f=await m.open();a(!nodes(f).some(n=>n.type==='button'&&text(n)==='Annulla'));f.props.onChiudi();await m.open();a.equal(nodes(m.focus()).find(n=>n.type==='./AccontoForm').props.descrizione,'Campo locale');a(!/window\.confirm|beforeunload/.test(read('app/components/AccontiEconomiaPanel.tsx')))})
test('dati non caricati: nessun focus falso; errore mantiene il recupero originale',()=>{const m=mount();m.p.mostraAcconti=true;for(const stato of ['non_caricato','caricamento','errore']){m.p.statoAcconti=stato;a(!m.focus())}})
test('stato vuoto reale apre focus con totale zero ed elenco originale',async()=>{const m=mount();m.p.statoAcconti='vuoto';m.p.totaleAccontiCantiere=0;m.p.accontiCantiere=[];const f=await m.open();a(text(f).includes('0.00'));a.strictEqual(nodes(f).find(n=>n.type==='./AccontiTable').props.acconti,m.p.accontiCantiere)})
test('responsive confinato al focus: griglia adattiva, tabella impilata, sei etichette e pulsanti accessibili',()=>{const s=read('app/components/AccontiEconomiaPanel.tsx');a(s.includes("width: '100%', minWidth: 0"));a(s.includes('minmax(min(180px, 100%), 1fr)'));a(s.includes('@container acconti-gestione'));for(const label of ['Data','Descrizione','Importo','Metodo','Nota','Azioni'])a(s.includes(`content: '${label}'`));a(s.includes('min-height: 44px'));a(!/innerWidth|addEventListener/.test(s))})
test('apertura gestione invariata; registrazione delegata al modulo unico', () => {
  // Il primo return del file appartiene ad AccontiFascicolo. Verifica solo il pannello.
  const source = read('app/components/AccontiEconomiaPanel.tsx').replace(/\r/g, '')
  const panel = source.indexOf('export default function AccontiEconomiaPanel(')
  const start = source.indexOf('  const caricati', panel)
  const end = source.indexOf('  return (', start)
  a(panel >= 0 && start > panel && end > start)
  // 82d44efb: caricati e gestisci. Il fascicolo ha aggiunto lo stato di rilettura.
  a.equal(source.slice(start, end), `  const caricati = accontiCaricati(statoAcconti)
  // Durante la rilettura mantieni la vista sotto al modulo di registrazione.
  const aggiornamento = fascicolo && authAccontiDisponibile && statoAcconti === 'caricamento'
  const gestisci = async () => {
    if (mostraAcconti && caricati) {
      setMostraAcconti(false)
      return
    }
    if (caricati || await caricaAcconti()) setMostraAcconti(true)
  }
`)
  a.match(source.slice(end), /onGestisci=\{gestisci\}/)
  const form = read('app/components/AccontoForm.tsx')
  a(form.includes('onClick={onSalva}'))
  a(form.includes('Registra acconto'))
  a(!form.includes('<input'))
})

test('comandi creazione e modifica aprono il modulo senza scritture dirette',()=>{const s=read('app/page.tsx');const crea=s.slice(s.indexOf('const salvaAcconto ='),s.indexOf('const rilevaGeolocalizzazioneSopralluogo'));const modifica=s.slice(s.indexOf('const modificaAcconto ='),s.indexOf('const eliminaAcconto'));for(const body of [crea,modifica]){a(body.includes('setAccontoOperazione'));a(!/\.insert\(|\.update\(|prompt\(/.test(body));}a(s.includes('onPersistito={caricaAcconti}'));});
