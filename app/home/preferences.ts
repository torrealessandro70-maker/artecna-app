export const HOME_KEY='artecna.home.v1';
export const WIDGETS=[['economia','Economia e andamento'],['cantieri','Situazione cantieri'],['personale','Personale e presenze'],['sal','Avanzamento lavori'],['preventivi','Preventivi'],['agenda','Agenda e scadenze'],['notifiche','Notifiche e verifiche'],['attivita','Ultime registrazioni'],['legacy','Riepilogo gestionale precedente'],['assistente','Assistente vocale']] as const;
export type WidgetId=typeof WIDGETS[number][0];
export const ACTIONS=[['cantieri','Cantieri'],['rapportini','Rapportini'],['sopralluoghi','Sopralluoghi'],['preventivi','Preventivi'],['economia','Economia generale'],['pagamenti-operai','Pagamenti operai'],['pagamenti-fornitori','Pagamenti fornitori'],['quaderno','Quaderno'],['agenda','Agenda'],['registro','Registro'],['attivita','Attività']] as const;
export type Destination=typeof ACTIONS[number][0]|'notifiche';
export type HomePreferences={version:1;order:WidgetId[];hidden:WidgetId[];open:Record<WidgetId,boolean>;actions:Destination[]};
export function defaults():HomePreferences{return{version:1,order:WIDGETS.map(w=>w[0]),hidden:[],open:{economia:true,cantieri:true,personale:true,sal:false,preventivi:false,agenda:true,notifiche:true,attivita:false,legacy:false,assistente:false},actions:['cantieri','rapportini','sopralluoghi','economia']};}
export function normalize(raw:unknown):HomePreferences{
 const d=defaults();if(!raw||typeof raw!=='object'||Array.isArray(raw)||(raw as {version?:unknown}).version!==1)return d;
 const p=raw as Record<string,unknown>,ids=d.order,unique=(v:unknown,allowed:readonly string[])=>Array.isArray(v)?[...new Set(v.filter((x):x is string=>typeof x==='string'&&allowed.includes(x)))]:[];
 const order=unique(p.order,ids) as WidgetId[],hidden=unique(p.hidden,ids) as WidgetId[];
 const opened=p.open&&typeof p.open==='object'&&!Array.isArray(p.open)?p.open as Record<string,unknown>:{};
 return{version:1,order:[...order,...ids.filter(x=>!order.includes(x))],hidden,open:Object.fromEntries(ids.map(id=>[id,typeof opened[id]==='boolean'?opened[id]:d.open[id]])) as HomePreferences['open'],actions:Array.isArray(p.actions)?unique(p.actions,ACTIONS.map(a=>a[0])) as Destination[]:d.actions};
}
export function decode(raw:string|null){try{return raw!==null&&raw.length<=16384?normalize(JSON.parse(raw)):defaults();}catch{return defaults();}}
export function move(p:HomePreferences,id:WidgetId,direction:-1|1){const next=normalize(p),i=next.order.indexOf(id),j=i+direction;if(i>=0&&j>=0&&j<next.order.length)[next.order[i],next.order[j]]=[next.order[j],next.order[i]];return next;}
export function moveAction(p:HomePreferences,id:Destination,direction:-1|1){const next=normalize(p),i=next.actions.indexOf(id),j=i+direction;if(i>=0&&j>=0&&j<next.actions.length)[next.actions[i],next.actions[j]]=[next.actions[j],next.actions[i]];return next;}
