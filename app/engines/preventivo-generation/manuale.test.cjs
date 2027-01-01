/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguiti da Node */
require('./supporto-tsx.cjs')
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('fs'),path=require('path'),ts=require('typescript'),vm=require('vm'),crypto=require('crypto')
const {voceLibera,voceDaRiferimento,cercaRiferimenti,totaleManuale,validaManuale}=require('./manuale.ts')
const {impostaRicarico}=require('../price-resolution/scelta-prezzo.ts')
const sic={id:'sic',codice:'SIC24_1.1',descrizione:'Fornitura e posa piastrelle ceramiche',unita_misura:'m²',prezzo_unitario:20,fonte:'SIC24'}
const memoria={...sic,id:'mem',codice:null,prezzo_unitario:30,fonte:'Memoria ARTECNA'}
test('ricerca SIC24 per codice e testo, deterministica, nessun risultato implicito',()=>{
 a.deepEqual(cercaRiferimenti('sic24_1.1',[sic,memoria]),[sic]);a.equal(cercaRiferimenti('piastrelle ceramiche',[sic]).length,1);a.deepEqual(cercaRiferimenti('',[sic]),[])
 a.deepEqual(cercaRiferimenti('piastrelle',[memoria,sic]),cercaRiferimenti('piastrelle',[sic,memoria]))
})
test('ricerca memoria prezzi e fonti escluse senza query pertinente',()=>{a.equal(cercaRiferimenti('piastrelle',[memoria])[0].fonte,'Memoria ARTECNA');a.equal(cercaRiferimenti('impermeabilizzazione',[memoria]).length,0)})
test('il riferimento scelto conserva prezzo e provenienza anche con storico e memoria diversi',()=>{
 const storico={...memoria,id:'sto',prezzo_unitario:17,fonte:'Storico ARTECNA — preventivo approvato'}
 for(const riferimento of [sic,memoria,storico]){
  const r=voceDaRiferimento(riferimento,[sic],[memoria],[storico])
  a.equal(r.quantita,1)
  a.equal(r.prezzo_unitario,riferimento.prezzo_unitario)
  a.equal(r.priceResolution.ricaricoPercentuale,0)
  a.equal(r.fonte_prezzo,riferimento.fonte)
  a.equal(r.origine_documento,'manuale')
  a.deepEqual(r.riferimento_scelto,riferimento)
 }
})
test('voce libera indipendente, nessun prezzo inventato o scrittura memoria',()=>{const a1=voceLibera(),b=voceLibera();a.equal(a1.fonte_prezzo,'Inserito manualmente');a.equal(a1.prezzo_unitario,0);a1.descrizione='A';a.equal(b.descrizione,'')})
test('più voci, quantità/prezzo e totali, righe originali non modificate',()=>{
 const r=voceDaRiferimento(sic,[sic],[],[]),edited={...r,quantita:3,prezzo_unitario:12}
 a.equal(totaleManuale([edited]),36)
 a.equal(totaleManuale([edited,r]),56)
 const maggiorata=impostaRicarico(r,true)
 a.equal(maggiorata.prezzo_unitario,25)
 a.equal(maggiorata.priceResolution.ricaricoPercentuale,25)
 a.equal(totaleManuale([edited,maggiorata]),61)
 a.equal(totaleManuale([edited,impostaRicarico(maggiorata,true)]),61)
 a.equal(totaleManuale([edited,impostaRicarico(maggiorata,false)]),56)
 a.equal(r.prezzo_unitario,20)
 a.equal(r.priceResolution.ricaricoPercentuale,0)
 a.doesNotThrow(()=>validaManuale([edited,r]));for(const v of [{...r,quantita:0},{...r,quantita:-1},{...r,prezzo_unitario:NaN},voceLibera()])a.throws(()=>validaManuale([v]));a.throws(()=>validaManuale([]))
})
const jsx={jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props}),Fragment:'fragment'}
const nodes=x=>x==null?[]:Array.isArray(x)?x.flatMap(nodes):typeof x==='object'?[x,...nodes(x.props?.children)]:[]
const text=x=>x==null?'':Array.isArray(x)?x.map(text).join(''):typeof x==='object'?text(x.props?.children):String(x)
function hooks(){let slots=[],cursor=0,effects=[],seen=[];return{api:{useState:init=>{const i=cursor++;if(!(i in slots))slots[i]=typeof init==='function'?init():init;return[slots[i],v=>slots[i]=typeof v==='function'?v(slots[i]):v]},useRef:init=>{const i=cursor++;return slots[i]??(slots[i]={current:init})},useEffect:(f,deps)=>{const i=cursor++;if(!seen[i]||!deps||deps.some((v,j)=>v!==seen[i][j])){effects.push(f);seen[i]=deps}},useMemo:(f)=>f()},begin(){cursor=0},end(){for(const f of effects.splice(0))f()}}}
const contesti = require('../../components/contestiPannelliFixture.cjs')
function load(name,h,extra={}){const folder=path.resolve(__dirname,'../../components'),file=path.join(folder,name),code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,ex={};vm.runInNewContext(code,{exports:ex,require:n=>contesti[n]??(n==='react/jsx-runtime'?jsx:n==='react'?h.api:n.endsWith('/supabaseClient')?{supabase:{}}:n.startsWith('./')?{__esModule:true,default:n,chiaveAnalisiVoce:()=>''}:require(path.resolve(folder,n))),Error,crypto:crypto.webcrypto,console,window:{addEventListener(){},removeEventListener(){},confirm:()=>true},alert:()=>{},...extra});return ex.default}
const tick=()=>new Promise(r=>setImmediate(r))
const btn=(t,name)=>{const b=nodes(t).find(n=>n.type==='button'&&(n.props['aria-label']||text(n).trim())===name);a(b,'button '+name);return b}
test('voce libera: descrizione etichettata e origine informativa non editabile',()=>{
 const h=hooks(),C=load('RevisionePreventivoAiPanel.tsx',h);let rows=[{...voceLibera(),descrizione:'Fornitura e posa di elemento prova ARTECNA'}];h.begin();const t=C({...editorProps(),vociPreventivoAi:rows,setVociPreventivoAi:v=>rows=v});h.end();
 const label=nodes(t).find(n=>n.type==='label'&&text(n)==='Descrizione lavorazione');a(label);const field=nodes(t).find(n=>n.type==='textarea'&&n.props.id===label.props.htmlFor);a.equal(field.props.value,rows[0].descrizione);a(text(t).includes('Origine voce: inserita manualmente'));a(!nodes(t).some(n=>['input','select','textarea'].includes(n.type)&&n.props.value==='manuale'));field.props.onChange({target:{value:'Descrizione aggiornata'}});a.equal(rows[0].descrizione,'Descrizione aggiornata');a.equal(rows[0].origine_documento,'manuale');
})
// Il pannello salva e rilegge una revisione prima di esportarla. Le letture
// di listino e storico sono vuote, le copie del documento restano distinte.
function registroManuale(iniziale=null){
 let documento=structuredClone(iniziale)
 const scritture=[]
 const db={
  auth:{getSession:async()=>({data:{session:{user:{id:'prova'}}}})},
  rpc:async nome=>{
   if(nome==='versione_prezzi_artecna')return {data:null,error:null}
   a.equal(nome,'leggi_memoria_prezzi_preventivo')
   return {data:[],error:null}
  },
  from(tabella){
   a(['prezzi_lavorazioni','preventivi_cantiere'].includes(tabella))
   const filtri=new Map()
   let azione='select',valori
   const q={
    select:()=>q,order:()=>q,range:async()=>({data:[],error:null}),
    eq(k,v){filtri.set(k,v);return q},
    is(k,v){a.equal(v,null);return q.eq(k,v)},
    insert(v){azione='insert';valori=v;return q},
    update(v){azione='update';valori=v;return q},
    async single(){
     a.equal(tabella,'preventivi_cantiere')
     if(azione==='insert'){
      a.equal(documento,null)
      a.ok(valori.id)
     }else{
      a.equal(filtri.get('id'),documento.id)
      for(const [k,v] of filtri){
       const rev=documento.json_voci_ai[0]?.revisione_artecna
       const dato=k==='json_voci_ai->0->>revisione_artecna' ? (rev==null?null:String(rev)) : documento[k]??null
       a.equal(dato,v,k)
      }
     }
     if(azione!=='select'){
      documento=structuredClone({...documento,...valori})
      scritture.push(azione)
     }
     return {data:structuredClone(documento),error:null}
    }
   }
   return q
  }
 }
 return {db,scritture,leggi:()=>structuredClone(documento)}
}
test('Salva e genera Excel conserva indirizzo e dati correnti e non riscrive una revisione invariata',async()=>{
 const h=hooks(),exports=[],salvati=[]
 const iniziale={id:'doc-test',cliente_ai:'Cliente precedente',cantiere:'Cantiere Test',cantiere_id:'c',
  nome_file:'Offerta Test',data_preventivo:'2026-11-05',indirizzo_ai:'Via Test 10',descrizione_ai:'Oggetto',
  note:'Oggetto',origine_ai:false,approvato:false,stato_preventivo:'revisionato',importo_totale:25,
  json_voci_ai:[{...voceLibera(),descrizione:'Voce test',prezzo_unitario:25,revisione_artecna:1}]}
 const snapshot=structuredClone(iniziale)
 const {db,scritture,leggi}=registroManuale(iniziale)
 const C=load('PreventivoManualePanel.tsx',h)
 const props={db,cantieri:[{id:'c',nome:'Cantiere Test'}],iniziale,chiudi(){},salvato:d=>salvati.push(d),excel:d=>exports.push(d)}
 const render=()=>{h.begin();const t=C(props);h.end();return t}
 const esporta=()=>nodes(render()).find(n=>n.type==='./RevisionePreventivoAiPanel').props.generaExcelDefinitivoPreventivoAi()
 render();await tick()
 await esporta()
 a.deepEqual(scritture,[])
 a.deepEqual(exports,[snapshot])
 nodes(render()).find(n=>n.type==='input'&&n.props.value==='Cliente precedente').props.onChange({target:{value:'Cliente Test'}})
 await esporta()
 a.deepEqual(scritture,['update'])
 a.equal(exports.length,2)
 a.equal(exports[1].indirizzo_ai,'Via Test 10')
 a.equal(exports[1].cliente_ai,'Cliente Test')
 a.equal(exports[1].cantiere,'Cantiere Test')
 a.equal(exports[1].json_voci_ai[0].revisione_artecna,2)
 a.deepEqual(exports[1],leggi())
 a.deepEqual(salvati,exports)
 a.deepEqual(iniziale,snapshot)
})
function editorProps(){return{manuale:true,messaggioAi:'',descrizionePreventivoAi:'Test',setDescrizionePreventivoAi(){},vociPreventivoAiOriginali:[],prezziRiferimento:[],memoriaRiferimento:[],calcolaMediaPrezziSimili:()=>null,verificaPrezzoAnomalo:()=>'',formatMoney:String,miglioraVocePreventivoAi(){throw Error('AI vietata')},salvaInMemoriaPrezzi(){throw Error('memoria vietata')},generaExcelDefinitivoPreventivoAi(){},salvaRevisionePreventivoAi(){},preventivoRegistroCantiere:'Test',setMostraRevisionePreventivoAi(){},excelTable:{},excelTh:{},excelTd:{},buttonPrimary:{},buttonSecondary:{}}}
test('editor reale vuoto, aggiunta libera/ricerca, nessuna azione AI/Web; Excel senza memoria',async()=>{
 const h=hooks(),C=load('RevisionePreventivoAiPanel.tsx',h);let rows=[],excel=0;const props={...editorProps(),generaExcelDefinitivoPreventivoAi:()=>excel++}
 const render=()=>{h.begin();const t=C({...props,vociPreventivoAi:rows,setVociPreventivoAi:v=>rows=v});h.end();return t}
 let t=render();a(text(t).includes('Preventivo manuale'));a(nodes(t).some(n=>n.type==='./RicercaPrezziPreventivo'));btn(t,'Voce libera').props.onClick();a.equal(rows.length,1);a.equal(rows[0].origine_documento,'manuale');t=render();a.equal(btn(t,'Migliora testo').props.disabled,true);a(!nodes(t).some(n=>['./AnalisiPrezzoVoce','./PrezzoWebVoce'].includes(n.type)));await btn(t,'Salva e genera Excel definitivo').props.onClick();a.equal(excel,1)
})
test('editor manuale conserva riferimento dopo override prezzo, riordina e rimuove con logica comune',()=>{
 const h=hooks(),C=load('RevisionePreventivoAiPanel.tsx',h);let rows=[voceDaRiferimento(sic,[sic],[],[]),{...voceLibera(),descrizione:'Libera',prezzo_unitario:7}]
 const render=()=>{h.begin();const t=C({...editorProps(),vociPreventivoAi:rows,setVociPreventivoAi:v=>rows=v});h.end();return t};let t=render()
 const price=nodes(t).find(n=>n.type==='input'&&n.props.value===20);a(price);price.props.onChange({target:{value:'22'}});a.equal(rows[0].prezzo_unitario,22);a.equal(rows[0].riferimento_scelto.prezzo_unitario,20);a.equal(rows[0].fonte_prezzo,'Prezzo manuale')
 t=render();btn(t,'Sposta in basso la voce 1').props.onClick();a.equal(rows[0].descrizione,'Libera')
 t=render();btn(t,'Elimina').props.onClick()
 a.equal(rows.length,1);a.equal(rows[0].prezzo_unitario,22);a.equal(rows[0].riferimento_scelto.prezzo_unitario,20)
})
test('pannello contrattuale reale: metadati, salvataggio, rilettura, Excel, nessuna chiamata AI',async()=>{
 const h=hooks(),exports=[],salvati=[]
 const {db,scritture,leggi}=registroManuale()
 const C=load('PreventivoManualePanel.tsx',h,{fetch:()=>{throw Error('AI vietata')}})
 const props={db,cantieri:[{id:'c',nome:'Cantiere sintetico',cliente:'Cliente test'}],cantiereId:'c',
  chiudi(){},salvato:d=>salvati.push(d),excel:d=>exports.push(d)}
 const render=()=>{h.begin();const t=C(props);h.end();return t}
 const editor=()=>nodes(render()).find(n=>n.type==='./RevisionePreventivoAiPanel').props
 render();await tick()
 a.equal(editor().vociPreventivoAi.length,0)
 const riga={...voceLibera(),descrizione:'Voce test',prezzo_unitario:12,quantita:2}
 editor().setVociPreventivoAi([riga])
 await editor().salvaRevisionePreventivoAi()
 a.deepEqual(scritture,['insert'])
 const doc=leggi()
 a.deepEqual(salvati,[doc])
 a.equal(doc.importo_totale,24)
 a.equal(doc.cantiere_id,'c')
 a.equal(doc.cliente_ai,'Cliente test')
 a.equal(doc.origine_ai,false)
 a.equal(doc.approvato,false)
 a.equal(doc.json_voci_ai[0].revisione_artecna,1)
 await editor().generaExcelDefinitivoPreventivoAi()
 a.deepEqual(exports,[doc])
 a.equal(exports[0].json_voci_ai[0].quantita,2)
 a.deepEqual(scritture,['insert'])
 editor().setVociPreventivoAi([{...riga,quantita:3}])
 await editor().salvaRevisionePreventivoAi()
 a.deepEqual(scritture,['insert','update'])
 const aggiornato=leggi()
 a.equal(aggiornato.id,doc.id)
 a.equal(aggiornato.importo_totale,36)
 a.equal(aggiornato.json_voci_ai[0].revisione_artecna,2)
 const h2=hooks(),C2=load('PreventivoManualePanel.tsx',h2)
 const riapri=()=>{h2.begin();const t=C2({...props,iniziale:aggiornato});h2.end();return t}
 riapri();await tick()
 const ed2=nodes(riapri()).find(n=>n.type==='./RevisionePreventivoAiPanel')
 a.equal(ed2.props.vociPreventivoAi.length,1)
 a.equal(ed2.props.vociPreventivoAi[0].prezzo_unitario,12)
 a.equal(ed2.props.vociPreventivoAi[0].quantita,3)
 a.deepEqual(scritture,['insert','update'])
})
test('integrativo manuale usa contesto e writer Step5 senza route AI',async()=>{
 const {id,packet,digest}=require('../variante-fonti/fixture.cjs'),p=packet([]),h=hooks(),calls=[];let saved=0
 const snap={lettura:{fonti:p,analisi:null},contratto:{id:id(14),voci:[{id:'1',descrizione:'Contratto',quantita:10,prezzo_unitario:20,unita_misura:'m²',quantita_riducibile:8}]},firma:digest('s'),genealogia:{cantiere_id:p.cantiere_id,variante_id:p.variante.id,preventivo_contrattuale_id:id(14),sopralluogo_origine_id:null}}
 const db={auth:{getSession:async()=>({data:{session:{user:{id:id(1)}}}})},rpc:async(name,args)=>{if(name==='versione_prezzi_artecna')return {data:null,error:null};if(name==='leggi_memoria_prezzi_preventivo')return{data:[],error:null};calls.push(name);return{data:name==='leggi_contesto_preventivo_integrativo'?snap:{preventivo_id:args.p_richiesta_id,variante_id:args.p_variante_id},error:null}},from:()=>{const q={};for(const op of ['select','eq','order','range','in','gt'])q[op]=()=>q;q.then=f=>Promise.resolve({data:[],error:null}).then(f);return q}}
 const C=load('VariantePreventivoIntegrativoPanel.tsx',h,{fetch:()=>{throw Error('AI vietata')}}),render=()=>{h.begin();const t=C({supabase:db,metadatiManuali:{cliente:'Sintetico',titolo:'Integrativo test',data:'2026-10-26'},varianteId:p.variante.id,onSalvato:()=>saved++});h.end();return t};let t=render();btn(t,'Compila manualmente').props.onClick();await tick();t=render();let ed=nodes(t).find(n=>n.type==='./RevisionePreventivoAiPanel');a(ed);a.equal(ed.props.manuale,true);a.equal(ed.props.vociPreventivoAi.length,0);a.equal(ed.props.integrativo.id,id(14))
 ed.props.setVociPreventivoAi([{...voceLibera(),descrizione:'Voce umana',prezzo_unitario:15,revisione_confermata:true,da_verificare:false}]);t=render();ed=nodes(t).find(n=>n.type==='./RevisionePreventivoAiPanel');await ed.props.salvaRevisionePreventivoAi();a.equal(saved,1);a.deepEqual(calls,['leggi_contesto_preventivo_integrativo','salva_preventivo_integrativo_manuale'])
})

test('Registro reale: scelta manuale vuota e scelta AI rimanda al percorso precedente senza generare',()=>{
 const h=hooks(),C=load('RegistroPanel.tsx',h),props={sezioneAttiva:'registro',registroTab:'preventivi',cantieri:[],setSezioneAttiva:v=>dest=v};let dest=''
 const render=()=>{h.begin();const t=C(props);h.end();return t};let t=render();btn(t,'Nuovo preventivo').props.onClick();t=render();btn(t,'Compila manualmente').props.onClick();t=render();const m=nodes(t).find(n=>n.type==='./PreventivoManualePanel');a(m);a.equal(m.props.iniziale,undefined);m.props.chiudi();t=render();btn(t,'Nuovo preventivo').props.onClick();t=render();btn(t,'Genera con AI').props.onClick();a.equal(dest,'sopralluoghi')
})
test('ricerca UI reale: fonte, codice, UM e prezzo dell’azione Aggiungi',()=>{
 const h=hooks(),C=load('RicercaPrezziPreventivo.tsx',h);let added
 const props={prezzi:[sic],memoria:[memoria],storico:[],aggiungi:v=>added=v},render=()=>{h.begin();const t=C(props);h.end();return t};let t=render();nodes(t).find(n=>n.type==='input').props.onChange({target:{value:'SIC24_1.1'}});t=render()
 const righe=nodes(t).filter(n=>n.type==='li')
 a.equal(righe.length,1)
 a(text(righe[0]).includes('Prezzario regionale · SIC24'))
 a(text(righe[0]).includes('SIC24_1.1'))
 a(text(righe[0]).replace(/\s/g,' ').includes('20,00 € / m²'))
 const add=nodes(righe[0]).find(n=>n.type==='button'&&text(n).trim()==='Aggiungi')
 a.equal(add.props['aria-label'].replace(/\s/g,' '),'Aggiungi SIC24_1.1 a 20,00 € / m²')
 add.props.onClick()
 a.equal(added.origine_documento,'manuale')
 a.equal(added.prezzo_unitario,20)
 a.equal(added.priceResolution.ricaricoPercentuale,0)
 a.deepEqual(added.riferimento_scelto,sic)
})
