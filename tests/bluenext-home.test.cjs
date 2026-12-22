/* eslint-disable @typescript-eslint/no-require-imports -- Offline Node tests */
const {test}=require('node:test'), assert=require('node:assert/strict')
const ts=require('typescript'), fs=require('node:fs'), XLSX=require('xlsx')
require.extensions['.ts']=(m,p)=>m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,p)
const {vuoto,indicizza,prospetto,registro,aggiungi,abbina}=require('../app/home/registroBluenext.ts')
const {finanziario}=require('../app/home/prospettoIncassi.ts')
const {preparaFile}=require('../app/engines/fatture/bluenextIntegrato.ts')
const {costruisciQuadratura}=require('../app/engines/contabilita-ditta/quadratura.ts')
const periodo={da:'2026-01-01',a:'2026-12-31'}
const riga=(n,totale=50,esito='In attesa di esito')=>[String(n),'2026-12-01','Fattura','Cliente','12345678901',totale,esito,'','',String(n)]
function file(...righe){
 const wb=XLSX.utils.book_new()
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['Num. documento','Data doc.','Tipo','Cliente','Partita IVA','Importo','Esito invio','Data Importazione','Non Registrata','Id SDI'],...righe]),'Report')
 return new File([XLSX.write(wb,{type:'buffer',bookType:'xlsx'})],'test.xlsx')
}
const base=async(...righe)=>{
 const f=await preparaFile(file(...righe))
 return {...vuoto(),fonti:[f],storico:f.sha256}
}
const documento=n=>({numero_fattura:String(n),id:String(n),cliente:'Cliente',data_fattura:'2026-12-01',totale:50,importo_incassato:50,
 quote_finanziarie_impresa:{impronta:'a'.repeat(64),quote:[{importo:25,revocata:false}]}})
const lista=righe=>({stato:'pronta',righe})
function scenario(righe){
 return {fonti:{fatture_emesse:lista(righe),fatture_fornitori:lista([]),acconti_cantiere:lista([{id:'a',importo:20,metodo:'Contanti',data_incasso:'2026-12-10',cantiere_id:'c',descrizione:'Extra'}])},
 incassi:{...periodo,dati:{totale:0,righe:[]}}}
}
const extra={nome:'Demo',data:'2026-12-10',importo:2000,descrizione:'Extra',id:'a'}
const cantieri=[{nome:'Demo',id:'c'}]
const prova=async(a,s)=>prospetto(await indicizza(a),a,s,periodo,costruisciQuadratura(s.fonti,periodo,s.incassi),cantieri)
test('storico, pagamento parziale e contanti separati senza duplicare gli incassi',async()=>{
 const a=await base(riga(1),riga(2));a.extra=[extra]
 const d=await prova(a,scenario([documento(1)]))
 assert.deepEqual([d.totale,d.lordo,d.nuove.length],[12000,10000,1])
 const r=await prova(a,scenario([documento(1),documento(2)]))
 assert.deepEqual([r.totale,r.nuove.length],[12000,0])
})
test('un nuovo report conserva le righe omesse e non incassa il futuro',async()=>{
 const a=await base(riga(1)),x=file(riga(2)),b=await aggiungi(x,a)
 assert.equal(await aggiungi(x,b),b)
 const d=await prova(b,scenario([]))
 assert.deepEqual([d.lordo,d.incassato],[10000,5000])
})
test('aggiornamento esito senza raddoppiare',async()=>{
 const a=await base(riga(1)),b=await aggiungi(file(riga(1,50,'Consegnata')),a)
 const d=await prova(b,scenario([]))
 assert.equal(d.righe[0].esito,'Consegnata');assert.equal(d.totale,5000)
})
test('doppioni, scarti, note di credito e report alterati fermano il lotto',async()=>{
 const nota=riga(1);nota[2]='Nota di credito'
 for(const righe of [[riga(1),riga(1)],[riga(1,50,'Scartata')],[nota],[riga(1,-5)]])
   await assert.rejects(indicizza(await base(...righe)))
 const a=await base(riga(1));a.fonti[0].base64='AA==';await assert.rejects(indicizza(a))
})
test('importi discordanti, id SdI riutilizzato e archivio incompleto',async()=>{
 const a=await base(riga(1,60))
 await assert.rejects(prova(a,scenario([documento(1)])))
 const d=riga(2);d[9]='1'
 await assert.rejects(indicizza(await aggiungi(file(d),a)))
 const s=scenario([]);s.fonti.fatture_emesse.stato='parziale';await assert.rejects(prova(a,s))
})
test('contante aggiuntivo richiede una sola corrispondenza e nessun incasso collegato',()=>{
 const s=scenario([]),a={...vuoto(),extra:[extra]}
 assert.equal(abbina(a,s,cantieri).length,1)
 assert.throws(()=>abbina(a,s,[]))
 s.incassi.dati.righe=[{acconto_id:'a'}];assert.throws(()=>abbina(a,s,cantieri))
})
test('quote revocate escluse e SdI pendente distinto dalla copertura',()=>{
 const q={id:'a',importo:70,valida:false,revocata:false}
 const r={totale:10000,fatturato:0,senzaFattura:0,quote:[q,{...q,id:'b',revocata:true}]}
 const d=finanziario({...r,righe:[r]})
 assert.deepEqual([d.collegato,d.residuo,d.verifica],[7000,3000,7000])
 assert.equal(finanziario({...r,righe:[{...r,quote:[q,q]}]}),null)
})
test('salvataggio isolato per autore e impresa, senza sovrascritture concorrenti',async()=>{
 const mem=new Map()
 const client={rpc:async(n,p)=>{
 const b=mem.get(p.p_id)
 if(n==='leggi_bozze_contabili')return {data:b?[b]:[]}
 assert.equal(n,'salva_bozza_contabile')
 if((b?.revisione??0)!==p.p_revisione)return {error:{}}
 const row={id:p.p_id,revisione:p.p_revisione+1,tipo:p.p_tipo,dati:p.p_dati}
 mem.set(p.p_id,row);return {data:row}
 }}
 const r=await registro(client,'a','i')
 await r.salva(vuoto());await assert.rejects(r.salva(vuoto()))
 assert.equal((await registro(client,'a','i')).revisione,1)
 assert.equal((await registro(client,'b','i')).revisione,0)
 assert.equal((await registro(client,'a','j')).revisione,0)
})
test('bonifico e contante senza giorno, settimana intera e selezione parziale',async()=>{
 const a=await base(riga(1)),s=scenario([])
 s.fonti.acconti_cantiere.righe[0].metodo='Bonifico'
 s.fonti.acconti_cantiere.righe.push({id:'b',importo:12,metodo:'contanti',data_incasso:null,cantiere_id:'c',descrizione:'Secondo'})
 a.extra=[{...extra,metodo:'bonifico'},{...extra,id:'b',importo:1200,descrizione:'Secondo',data:null,dal:'2026-11-23',al:'2026-11-29'}]
 const v=await prova(a,s)
 assert.deepEqual([v.bonifici,v.contante,v.totale],[2000,1200,8200])
 const docs=await indicizza(a)
 const vista=(da,aFine)=>{const pp={da,a:aFine};return prospetto(docs,a,s,pp,costruisciQuadratura(s.fonti,pp,s.incassi),cantieri)}
 assert.equal(vista('2026-11-01','2026-11-30').totale,1200)
 assert.equal(vista('2026-11-25','2026-11-25').totale,null)
 assert.equal(vista('2026-11-01','2026-11-22').totale,0)
 a.extra[1].al='2026-11-21';await assert.rejects(prova(a,s))
 a.extra[1].al='2026-11-29';a.extra[0].metodo='contanti';await assert.rejects(prova(a,s))
})
test('integrazione dello stesso storico senza perdite né duplicati',async()=>{
 const a=await base(riga(1)),s=scenario([])
 const pacchetto=x=>new File([JSON.stringify(x)],'storico.json')
 const v=await aggiungi(pacchetto({...a,extra:[extra]}),a,s,cantieri)
 assert.equal(v.extra.length,1)
 assert.equal(await aggiungi(pacchetto(v),v,s,cantieri),v)
 await assert.rejects(aggiungi(pacchetto(a),v,s,cantieri))
 await assert.rejects(aggiungi(pacchetto({...v,extra:[extra,extra]}),v,s,cantieri))
})
