import { bytesFonte, esitoIntermediario, leggiReport, preparaFile, sha256, type FonteBluenext, type RigaEsito } from '../engines/fatture/bluenextIntegrato'
import { centesimi, dataValida, testo, type Periodo } from '../engines/contabilita-ditta/riepilogo'
import type { costruisciQuadratura } from '../engines/contabilita-ditta/quadratura'
import type { ClientRiconciliazione } from '../engines/contabilita-ditta/riconciliazioneUnificata'
import type { HomeSnapshot } from './data'
import { contanti } from './prospettoIncassi'

export type Cantiere = { id: string; nome: string }
type Extra = { data: string; importo: number; nome: string; descrizione: string; id: string }
export type Archivio = { versione: 'home-excel-1'; fonti: FonteBluenext[]; storico: string; extra: Extra[] }
export const vuoto = (): Archivio => ({ versione: 'home-excel-1', fonti: [], storico: '', extra: [] })
const norm = (v: unknown) => testo(v).trim().replace(/\s+/g,' ').toUpperCase()
const chiave = (data: string, numero: string) => data.slice(0,4)+'/'+norm(numero)
const somma = (a:number,b:number) => {
  if (!Number.isSafeInteger(a+b)) throw Error('Totale oltre il limite.')
  return a+b
}
type Documento = RigaEsito & { storico: boolean; importo: number }
export async function indicizza(a: Archivio) {
  if (a.versione !== 'home-excel-1' || !Array.isArray(a.fonti) || !Array.isArray(a.extra) ||
      typeof a.storico !== 'string' || (a.storico && a.fonti[0]?.sha256 !== a.storico) ||
      (!a.storico && a.extra.length) || JSON.stringify(a).length > 39000000) throw Error('Archivio privato non valido o troppo grande.')
  const documenti = new Map<string,Documento>(), sdi = new Map<string,string>()
  for (const f of a.fonti) {
    if (!['xlsx','xls'].includes(f.tipo) || await sha256(bytesFonte(f)) !== f.sha256) throw Error('Originale Excel non integro.')
    const righe = await leggiReport(f), viste = new Set<string>()
    if (!righe.length) throw Error('Report senza fatture.')
    for (const r of righe) {
      const k = chiave(r.data,r.numero), prima = documenti.get(k), importo = centesimi(r.totale)
      if (!r.idSdi || !r.identificativo || !importo || importo < 0 || !['FATTURA','TD01'].includes(norm(r.tipo)) ||
          !['inviata','consegnata','mancata_consegna'].includes(esitoIntermediario(r.esito)) && norm(r.esito)!=='IN ATTESA DI ESITO')
        throw Error('Riga '+r.riga+' da verificare. Controlla tipo, esito, identità e importo.')
      if (viste.has(k) || sdi.has(r.idSdi) && sdi.get(r.idSdi)!==k || prima && (
        prima.idSdi!==r.idSdi || prima.identificativo!==r.identificativo || prima.data!==r.data ||
        prima.importo!==importo || norm(prima.cliente)!==norm(r.cliente)))
        throw Error('Duplicato o conflitto nel report per '+k+'. Nessuna sostituzione.')
      const finale = (s:string) => ['mancata_consegna','consegnata'].includes(esitoIntermediario(s))
      if (prima && finale(prima.esito) && esitoIntermediario(prima.esito)!==esitoIntermediario(r.esito))
        throw Error('Esito precedente discordante per '+k+'.')
      viste.add(k)
      sdi.set(r.idSdi,k)
      documenti.set(k,{...r,importo,storico:prima?.storico ?? (a.storico===f.sha256)})
    }
  }
  return documenti
}

export function abbina(a: Archivio, snapshot: HomeSnapshot, cantieri: Cantiere[], iniziale=false) {
  const dati = snapshot.incassi?.dati
  const possibili = contanti(snapshot.fonti.acconti_cantiere,{da:'1900-01-01',a:'2999-12-31'},dati ? {...dati,righe:[]} : null)
  const ids = new Set<string>()
  return a.extra.map(e=>{
    const righe = possibili?.filter(r=>r.data===e.data && r.importo===e.importo && norm(r.descrizione)===norm(e.descrizione) &&
      cantieri.some(c=>c.id===r.cantiere && norm(c.nome)===norm(e.nome)) && (iniziale || r.id===e.id))
    if (!dataValida(e.data) || !e.nome || !e.descrizione || righe?.length!==1 || ids.has(righe[0].id))
      throw Error('Acconto cambiato, già collegato o non univoco. Riconciliare prima di sommare.')
    const movimenti = dati?.righe.filter(r=>r.acconto_id===righe[0].id) ?? []
    if (movimenti.length && (iniziale || movimenti.length!==1 || movimenti[0].totale!==e.importo ||
      movimenti[0].data!==e.data || norm(movimenti[0].metodo)!=='CONTANTI' ||
      movimenti[0].quote.some(q=>!q.revocata)))
      throw Error('Acconto già attribuito o modificato. Riconciliare prima di sommare.')
    ids.add(righe[0].id)
    return {nome:e.nome,descrizione:e.descrizione,data:e.data,importo:e.importo,id:righe[0].id}
  })
}

export function prospetto(docs: Map<string,Documento>, a: Archivio, snapshot: HomeSnapshot, periodo: Periodo,
  q: ReturnType<typeof costruisciQuadratura>, cantieri: Cantiere[]) {
  const f = snapshot.fonti.fatture_emesse
  if (f.stato!=='pronta' || f.limite || q.lordo===null) throw Error('Fatture incomplete. Aggiorna le fonti.')
  const presenti = new Map<string,string>()
  for (const r of f.righe) {
    if (!dataValida(r.data_fattura) || !norm(r.numero_fattura)) throw Error('Identità documento incompleta.')
    const k=chiave(r.data_fattura,testo(r.numero_fattura)), d=docs.get(k)
    if (presenti.has(k) || d && (norm(d.cliente)!==norm(r.cliente) || d.data!==r.data_fattura || d.importo!==centesimi(r.totale) ||
      /TD04|TD08|CREDITO/.test(norm(r.bluenext_tipo || r.tipo_documento)) ||
      r.bluenext_id_sdi && testo(r.bluenext_id_sdi)!==d.idSdi))
      throw Error('Conflitto con il registro per '+k+'. Controlla il documento.')
    presenti.set(k,testo(r.id))
  }
  const nel = (data:string) => data>=periodo.da && data<=periodo.a
  const righe = [...docs.entries()].filter(([,d])=>nel(d.data)).map(([k,d])=>({...d, id:presenti.get(k)}))
  const extra = abbina(a,snapshot,cantieri).filter(e=>nel(e.data))
  const contante = extra.reduce((s,e)=>somma(s,e.importo),0)
  const nuove = righe.filter(d=>!d.id)
  const lordo = nuove.reduce((s,r)=>somma(s,r.importo),q.lordo)
  let incassato = q.consolidato
  for (const d of righe.filter(d=>d.storico)) {
    const r = q.righe.find(r=>r.id===d.id)
    if (d.id && (!r || r.utilizzato===null || r.dichiaratoNonSovrapposto===null || r.totale!==d.importo))
      throw Error('Copertura storica incompleta. Aggiorna le fonti.')
    if (incassato!==null) incassato=somma(incassato,d.importo-(r?.utilizzato??0)-(r?.dichiaratoNonSovrapposto??0))
  }
  return { righe, nuove, lordo, incassato, contante, extra, totale:incassato===null?null:somma(incassato,contante) }
}

export async function aggiungi(file: File, corrente: Archivio, snapshot: HomeSnapshot, cantieri: Cantiere[]) {
  if (/\.json$/i.test(file.name)) {
    if (file.size>15000000) throw Error('Pacchetto troppo grande.')
    const p = JSON.parse(await file.text()) as Archivio
    if (p.versione!=='home-excel-1' || !Array.isArray(p.extra) || !p.storico || p.fonti?.length!==1) throw Error('Pacchetto storico non valido.')
    if (corrente.storico === p.storico) return corrente
    if (corrente.storico) throw Error('Storico già impostato.')
    const a: Archivio = {versione:'home-excel-1',storico:p.storico,extra:abbina(p,snapshot,cantieri,true),
      fonti:[p.fonti[0],...corrente.fonti.filter(f=>f.sha256!==p.storico)]}
    return a
  }
  const fonte = await preparaFile(file)
  if (corrente.fonti.some(f=>f.sha256===fonte.sha256)) return corrente
  return {...corrente,fonti:[...corrente.fonti,fonte]}
}

// Solo prospetto privato. Non conferma fatture, pagamenti, IVA o esiti fiscali.
export async function registro(client:ClientRiconciliazione, autore:string, impresa:string) {
  const hash = await sha256(new TextEncoder().encode('home-excel-1/'+autore+'/'+impresa))
  const id = 'b1eece10-'+hash.slice(0,4)+'-8'+hash.slice(4,7)+'-a'+hash.slice(7,10)+'-'+hash.slice(10,22)
  const args = {p_impresa:impresa,p_id:id}
  const r = await client.rpc('leggi_bozze_contabili',args)
  if (r.error || !Array.isArray(r.data) || r.data.length>1) throw Error('Archivio privato non disponibile.')
  const b = r.data[0]
  if (r.data.length && (!b || b.id!==id || b.tipo!=='bluenext' || b.dati?.versione!=='home-excel-1' ||
    !Number.isSafeInteger(b.revisione) || b.revisione<1)) throw Error('Bozza non compatibile.')
  const revisione = b?.revisione ?? 0
  return { archivio:(b?.dati ?? vuoto()) as Archivio, revisione, async salva(a:Archivio) {
    const w=await client.rpc('salva_bozza_contabile',{...args,p_revisione:revisione,p_tipo:'bluenext',p_dati:a})
    const ricevuta=w.data as {id:string;revisione:number}
    if (w.error || ricevuta?.id!==id || ricevuta.revisione!==revisione+1) throw Error('Salvataggio non confermato. Aggiorna le fonti prima di riprovare.')
  }}
}
