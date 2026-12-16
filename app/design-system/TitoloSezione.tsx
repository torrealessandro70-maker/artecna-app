import { ChevronDown, type LucideIcon } from 'lucide-react'
export default function TitoloSezione({icona:Icon,titolo,sottotitolo}:{icona:LucideIcon;titolo:string;sottotitolo:string}){
 return <><span className="ds-sezione-titolo"><span className="ds-sezione-icona"><Icon size={18} aria-hidden="true"/></span><span><b>{titolo}</b><small>{sottotitolo}</small></span></span><ChevronDown className="ds-chevron" size={17} aria-hidden="true"/></>
}
