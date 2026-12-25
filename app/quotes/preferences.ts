export const QUOTES_KEY='artecna.quotes.v1';
export type QuotePreferences={version:1;view:'cards'|'list';origin:'all'|'ai'|'manual'|'unclassified';state:'all'|'approved'|'draft'|'integrative'|'unknown'};
export const defaults=():QuotePreferences=>({version:1,view:'cards',origin:'all',state:'all'});
export function decode(raw:string|null):QuotePreferences{try{if(!raw||raw.length>2048)return defaults();const p=JSON.parse(raw);if(!p||p.version!==1)return defaults();return {version:1,view:['cards','list'].includes(p.view)?p.view:'cards',origin:['all','ai','manual','unclassified'].includes(p.origin)?p.origin:'all',state:['all','approved','draft','integrative','unknown'].includes(p.state)?p.state:'all'};}catch{return defaults();}}
type Row=Record<string,unknown>;
const row=(r:unknown):Row=>r&&typeof r==='object'?r as Row:{};
export function daQuaderno(raw: unknown) {
  const r = row(raw)
  if (r.origine_ai !== false || r.natura === 'integrativo' || !Array.isArray(r.json_voci_ai)) return false
  const prima = row(r.json_voci_ai[0])
  return prima.origine_documento === 'manuale' && typeof prima.quaderno_preventivo_id === 'string' && !!prima.quaderno_preventivo_id
}
export function origin(raw: unknown) {
  const r = row(raw)
  if (r.origine_ai === true || (daQuaderno(r) && Array.isArray(r.json_voci_ai) &&
    r.json_voci_ai.some(v => row(v).daQuadernoAi === true))) return 'ai'
  const provenance = row(r.provenienza_generazione)
  if (r.origine_ai === false && (provenance.origine === 'manuale' ||
    Array.isArray(r.json_voci_ai) && r.json_voci_ai.some(v => row(v).origine_documento === 'manuale'))) return 'manual'
  return 'unclassified'
}
export function state(raw:unknown){const r=row(raw);if(r.natura==='integrativo')return 'integrative';if(r.approvato===true)return 'approved';if(r.approvato===false)return 'draft';return 'unknown';}
export const originLabels={ai:'Origine AI',manual:'Compilazione manuale',unclassified:'Origine non classificata'};
export const stateLabels={approved:'Approvazione registrata',draft:'Non approvato',integrative:'Integrativo della variante',unknown:'Approvazione non determinabile'};
