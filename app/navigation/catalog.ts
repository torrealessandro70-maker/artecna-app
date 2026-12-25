export const sectionLabels:Readonly<Record<string,string>>={home:'Home',sopralluoghi:'Sopralluoghi',cantieri:'Cantieri',operai:'Operai',rapportini:'Rapportini',pagamenti:'Pagamenti',economia:'Economia generale',registro:'Registro',creaPreventivo:'Crea preventivo',quaderno:'Quaderno',prezzari:'Prezzari',agenda:'Agenda',attivita:'Attività'};
export function navigationLabel(section:string,detail?:string){
 const children:Readonly<Record<string,Readonly<Record<string,string>>>>={cantieri:{elenco:'Elenco',scheda:'Scheda cantiere',analisi:'Analisi documento',economia:'Fascicolo cantiere'},operai:{anagrafica:'Anagrafica',timbrature:'Timbrature',presenze:'Presenze / costi'},pagamenti:{operai:'Pagamenti operai',fornitori:'Pagamenti fornitori'}};
 return (sectionLabels[section]??section)+(detail&&children[section]?.[detail]?' · '+children[section][detail]:'');
}
