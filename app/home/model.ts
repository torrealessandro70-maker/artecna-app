import { contabilitaGenerale } from '../engines/contabilita-ditta/contabilitaGenerale';
import { preparaArchivioIva, costruisciProspettoIva } from '../engines/contabilita-ditta/prospettoIva';
import { indicatoriDirezionali } from '../design-system/indicatoriDirezionali';
import type { HomeViewProps } from './data';
export function homeModel(snapshot:HomeViewProps['snapshot'],periodo:HomeViewProps['periodo']){
 const model=contabilitaGenerale(snapshot.fonti,snapshot.extra,periodo,snapshot.incassi),archivio=preparaArchivioIva(snapshot.fonti),iva=costruisciProspettoIva(archivio,periodo);
 return{model,archivio,iva,kpis:indicatoriDirezionali(model,model,iva)};
}
