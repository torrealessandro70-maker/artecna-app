export const NAVIGATION_KEY = 'artecna.navigation.v1';
export const GROUPS = ['cantieri','operai','pagamenti','strumenti','impostazioni'] as const;
export type MenuGroup = typeof GROUPS[number] | null;
export type NavigationPreferences = {version:1; expanded:boolean; group:MenuGroup};
export const defaults = ():NavigationPreferences => ({version:1,expanded:true,group:null});
export function decodeNavigation(raw:string|null):NavigationPreferences {
  try {
    if(raw===null||raw.length>2048)return defaults();
    const v:unknown=JSON.parse(raw);
    if(!v||typeof v!=='object'||Array.isArray(v))return defaults();
    const p=v as Record<string,unknown>;
    if(p.version!==1)return defaults();
    return {version:1,expanded:typeof p.expanded==='boolean'?p.expanded:true,group:GROUPS.includes(p.group as typeof GROUPS[number])?p.group as MenuGroup:null};
  } catch {return defaults();}
}
