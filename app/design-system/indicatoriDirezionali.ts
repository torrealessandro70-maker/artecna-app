import { seleziona, type Modello, type Metrica } from './contratti'
import type { costruisciProspettoIva } from '../engines/contabilita-ditta/prospettoIva'
export const pagamentiPersonale:Metrica={id:'operai',categoria:'Pagamenti operai datati',titolo:'Pagamenti operai datati',natura:'Pagato',nota:'Data effettiva del pagamento registrato.'}
export const usciteAziendali:Metrica={id:'usciteSpese',categoria:'Spese autonome: uscite documentate datate',titolo:'Uscite spese documentate',natura:'Pagato',nota:'Quote documentate datate; non cumulativi dichiarati.'}
// Read-only labels and projections of existing canonical outputs, without new sums.
export function indicatoriDirezionali(d:Modello,spese:Modello,iva:ReturnType<typeof costruisciProspettoIva>){
 return [
 {id:'fatturato',nome:'Fatturato lordo',valore:d.quadratura.lordo,nota:'Documenti nel periodo · non incasso.',motivo:'Copertura documentale o importi incompleti.'},
 {id:'incassato',nome:'Incassato sulle fatture registrate',valore:d.quadratura.consolidato,nota:'Quote e dichiarazioni · anche senza data.',motivo:'Quote o dichiarazioni con copertura incompleta.'},
 {id:'residuo',nome:'Residuo gestionale clienti',valore:d.quadratura.residuoGestionale,nota:'Residuo documenti · non saldo banca.',motivo:'Copertura documentale o pagamenti incompleti.'},
 {id:'acquisti',nome:'Acquisti documentati',valore:d.quadratura.ricevuteConSegno,nota:'Lordo documentale · non pagamento.',motivo:'Copertura fatture, date o importi incompleta.'},
 {id:'fornitori',nome:'Pagamenti fornitori',valore:d.fornitoriCompleti?d.fornitori.pagato:null,nota:`Subtotale noto · ${d.fornitori.daVerificare} posizioni da verificare.`,motivo:'Letture fatture o pagamenti incomplete.'},
 {id:'personale',nome:'Pagamenti personale',valore:seleziona(d,pagamentiPersonale).centesimi,nota:'Pagato datato · distinto dal maturato.',motivo:'Fonte pagamenti o importi incompleti.'},
 {id:'spese',nome:'Uscite spese aziendali',valore:seleziona(spese,usciteAziendali).centesimi,nota:'Quote documentate · data versamento.',motivo:'Registro o quote documentate non disponibili.'},
 {id:'iva',nome:'Differenza IVA documentale',valore:iva.totale?.differenza??null,nota:iva.totale?.stato==='Limitato'?'Documenti verificabili · copertura limitata.':'Imposte esposte · non liquidazione fiscale.',motivo:iva.errore||'Fonti IVA assenti o documenti non verificabili.'},
 ] as const
}
