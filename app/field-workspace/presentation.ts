export const KEY='artecna.field-workspace.v1';
export type Scope='surveys'|'notebooks';
export type Preferences={version:1;surveys:'cards'|'list';notebooks:'cards'|'list'};
export const defaults=():Preferences=>({version:1,surveys:'cards',notebooks:'cards'});
export function decode(raw:string|null):Preferences{try{if(!raw||raw.length>2048)return defaults();const p=JSON.parse(raw);if(!p||p.version!==1)return defaults();const out=defaults();for(const k of['surveys','notebooks']as const)if(p[k]==='cards'||p[k]==='list')out[k]=p[k];return out;}catch{return defaults();}}
export type Project={id:string;titolo:string;updated_at:string;gestione_id?:string|null};
export function archiveProjects(rows:readonly Project[],query:string,order:string,pending:boolean){const q=query.trim().toLocaleLowerCase('it-IT');return rows.filter(r=>(!q||r.titolo.toLocaleLowerCase('it-IT').includes(q))&&(!pending||!!r.gestione_id)).slice().sort((a,b)=>{if(order==='title')return a.titolo.localeCompare(b.titolo,'it',{sensitivity:'base'});const x=Date.parse(a.updated_at),y=Date.parse(b.updated_at);if(!Number.isFinite(x))return Number.isFinite(y)?1:0;if(!Number.isFinite(y))return-1;return y-x;});}
export function latestSurvey<T extends{data_sopralluogo?:string}>(rows:readonly T[]):T|undefined{return rows.filter(r=>{const s=r.data_sopralluogo;if(!s||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const n=Date.parse(s+'T12:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s;}).slice().sort((a,b)=>b.data_sopralluogo!.localeCompare(a.data_sopralluogo!))[0];}
