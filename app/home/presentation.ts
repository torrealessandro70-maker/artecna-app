import { dataValida } from '../engines/contabilita-ditta/riepilogo';
export const record=(r:unknown):Record<string,unknown>=>r!==null&&typeof r==='object'&&!Array.isArray(r)?r as Record<string,unknown>:{};
export const text=(v:unknown)=>typeof v==='string'||typeof v==='number'?String(v):'';
export const date=(v:unknown)=>typeof v==='string'&&dataValida(v.slice(0,10))?v.slice(0,10):null;
export function recent(sets:readonly {source:string;label:string;rows:readonly unknown[]}[]){
 const rows=sets.flatMap(s=>s.rows.map((raw,index)=>{const r=record(raw);return{source:s.source,label:s.label,id:text(r.id),index,day:date(r.created_at)||date(r.data),site:text(r.cantiere),raw:r};}));
 return{dated:rows.filter(r=>r.day!==null).sort((a,b)=>b.day!.localeCompare(a.day!)),undated:rows.filter(r=>r.day===null)};
}
