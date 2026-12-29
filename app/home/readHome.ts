import {leggiFontiDitta} from '../engines/contabilita-ditta/lettura';
import{leggiExtraM1}from'../engines/contabilita-ditta/contabilitaGeneraleLettura';
import{leggiIncassiFatturazione,calcolaIncassi}from'../engines/contabilita-ditta/incassiFatturazione';
import type{HomeClient,HomeSnapshot}from'./data';
export async function readHome(client:HomeClient,periodo:{da:string;a:string}):Promise<HomeSnapshot>{
 const [fonti,extra,incassi]=await Promise.all([leggiFontiDitta(client,'home'),leggiExtraM1(client),leggiIncassiFatturazione(client,periodo.da,periodo.a).then(snapshot=>({dati:calcolaIncassi(snapshot),storici:snapshot.storici_da_riconciliare,...periodo,errore:'',autore:snapshot.autore,origine:client})).catch(()=>({dati:null,...periodo,errore:'Lettura incassi non disponibile o non autorizzata.',origine:client}))]);
 return{fonti,extra,incassi,fotografia:new Date().toLocaleString('it-IT')};
}
