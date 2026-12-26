// Handler reale della galleria con Supabase, Web Locks e cartella locale simulati.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- Fixture CommonJS per i test Node
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const root=path.resolve(__dirname,'../../..')
const source=ts.createSourceFile('page.tsx',fs.readFileSync(path.join(root,'app/page.tsx'),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
let handler
function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(source)==='salvaFotoCantiere')handler=n.initializer.getText(source);ts.forEachChild(n,visit)}visit(source)
if(!handler)throw Error('Upload handler not found')
function compila(nome) {
 const codice = ts.transpileModule(fs.readFileSync(path.join(__dirname, nome + '.ts'), 'utf8'),
   {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText
 const factory = new Function('exports', 'require', 'navigator', 'FileReader', codice)
 return (dipendenze = {}, navigator = {}, lettore) => {
   const modulo = {}
   factory(modulo, chiave => dipendenze[chiave], navigator, lettore)
   return modulo
 }
}
const contextModule = compila('cantiere-context')()
const disco = compila('copiaLocale')()
const caricaPrivato = compila('privato')
const caricaSelezione = compila('selezione')
const lettura = compila('lettura')()
const jpeg = new Blob([Buffer.from('/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAj/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQj/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCewFIh3//Z', 'base64')], { type: 'image/jpeg' })
// Directory, lock e copie in memoria. La validazione del contenitore resta quella dell'app.
function archivioDiProva(utente, opzioni = {}) {
 const copie = new Map(), azioni = []
 let bloccata = false
 const root = { async *keys() { yield* [] }, isSameEntry: async altra => !opzioni.cambiata && altra === root }
 const cartella = {
   queryPermission: async () => opzioni.negata ? 'denied' : 'granted',
   async getDirectoryHandle(nome) {
     if (nome !== 'ARTECNA-Foto-' + utente.replaceAll('-', '')) throw Error('Cartella utente errata')
     return root
   },
 }
 const locks = { async request(nome, esegui) {
   if (nome !== 'artecna-backup-foto-' + utente || bloccata) throw Error('Lock errato')
   bloccata = true
   try { return await esegui() } finally { bloccata = false }
 } }
 const funzioni = caricaPrivato({
   './destinazione': {
     supportaCartelle: () => !opzioni.senzaPc,
     destinazione: async id => id === utente ? { cartella } : null,
   },
   './anteprima': { async creaAnteprima(blob) {
     if (opzioni.erroreMiniatura || blob.type !== 'image/png') throw Error('Miniatura non creabile')
     return opzioni.anteprima ?? jpeg
   } },
   './copiaLocale': {
     ...disco,
     async copiaLocale(dir, voce, leggi, signal, verifica) {
       signal.throwIfAborted()
       if (dir !== root || !bloccata || !verifica || opzioni.discoPieno) throw Error('Copia non confermata')
       const dato = await leggi()
       copie.set(voce.id, { voce, dato })
       azioni.push('copia')
       return 'copiata'
     },
     async leggiCopiaLocale(dir, voce, signal) {
       signal.throwIfAborted()
       const copia = copie.get(voce.id)
       if (dir !== root || !copia || copia.voce.cantiere_id !== voce.cantiere_id)
         throw new DOMException('Originale assente', 'NotFoundError')
       azioni.push('lettura locale')
       return copia.dato
     },
   },
 }, { locks })
 return { ...funzioni, copie, azioni, jpeg }
}
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWNgYPgPAAEDAQBdlO9aAAAAAElFTkSuQmCC','base64')
function uploadHarness(cantiere,options={}){
 const uploads=[],rows=[],removed=[],alerts=[],clears=[]
 const user={id:'00000001-1111-4111-8111-111111111111'}
 const privato = archivioDiProva(user.id,options)
 const {copie,azioni}=privato
 const {salvaFotoGalleria} = caricaSelezione({
   './privato': privato, './lettura': lettura, './copiaLocale': disco,
 }, { locks: { request: async (nome, avvia) => {
   if (nome !== 'artecna-galleria-' + user.id + '-' + cantiere.id) throw Error('Lock galleria errato')
   return avvia()
 } } })
 const supabase={auth:{getUser:async()=>{options.duringAuth?.();return{data:{user},error:null}},getSession:async()=>({data:{session:{user}}})},
 storage:{from:bucket=>({upload:async(p,b)=>{azioni.push('mini');uploads.push({bucket,path:p,bytes:Buffer.from(await b.arrayBuffer())});return{error:null}},
 remove:async p=>{removed.push(...p);return{data:p,error:null}}})},
 from:table=>({
   select() {
     if (table !== 'foto_cantiere') throw Error('Lettura inattesa')
     return this
   },
   eq(){ return this }, is(){ return this }, order(){ return this }, range(){ return this },
   abortSignal(){ return { data: [], error: options.erroreIndice ? Error('Elenco non disponibile') : null } },
   insert:async values=>{if(table!=='foto_cantiere')throw Error('Unexpected write');if(options.insertError)return{status:403,error:{message:'fixture failure'}};rows.push(...values);return{error:null}}})}
 const env={contestoUploadFotoCantiere:contextModule.contestoUploadFotoCantiere,cantiereSelezionatoDaId:cantiere,
 fotoDaCaricare:options.foto ?? [png],creaBlobFotoCantiere:bytes=>new Blob([bytes],{type:'image/png'}),supabase,alert:x=>alerts.push(x),
 salvaFotoGalleria,nomeUnivocoFoto:cantiere?.nome,window:new EventTarget(),notaFotoCantiere:'SMOKE synthetic',categoriaFotoDaSalvare:'durante',categoriaFoto:'prima',geolocalizzazioneFoto:'',
 setFotoDaCaricare:x=>clears.push(x),setNotaFotoCantiere:()=>{},setGeolocalizzazioneFoto:()=>{},setCategoriaFoto:()=>{},setPopupCategoriaFotoCantiere:()=>{},caricaFotoCantiere:async()=>{}}
 const js=ts.transpileModule('return '+handler,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 return{png,jpeg,copie,azioni,run:new Function(...Object.keys(env),js)(...Object.values(env)),uploads,rows,removed,alerts,clears}
}
class Lettore {
 async readAsDataURL(blob) {
   this.result = 'data:' + blob.type + ';base64,' + Buffer.from(await blob.arrayBuffer()).toString('base64')
   this.onload()
 }
}
const selezione = caricaSelezione({ './copiaLocale': disco }, {}, Lettore)
module.exports={uploadHarness,archivioDiProva,...contextModule,selezione}
