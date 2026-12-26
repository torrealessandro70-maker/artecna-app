import type { PaginaQuadernoNota } from '../note/types'
import type { CadEntity, CadPoint } from '../../engines/cad/entities'
import type { Muro, Vano } from './vani'

const gruppi = new Set(['Tramezzi', 'Porte', 'Finestre'])
const vani = new Set(['Battente', 'Doppia', 'Scorrevole', 'Finestra', 'Portafinestra'])
const numero = (n: number) => Number.isFinite(n) ? n : NaN
const punto = (p: CadPoint) => ({ x: numero(p?.x), y: numero(p?.y) })

// L'editor 3D riceve una copia geometrica. Riassegna gli identificativi in
// memoria mantenendo le relazioni muro/vano e le precedenze tra entità.
export function geometria3d(pagine: PaginaQuadernoNota[], indice: number) {
  const pagina = pagine[indice]
  if (!pagina?.id || pagine.some((p, i) => i !== indice && p.id === pagina.id)) return []

  const ids = new Map<string, string>()
  function chiave(id: string) {
    if (!ids.has(id)) ids.set(id, String(ids.size + 1))
    return ids.get(id)!
  }
  const id = chiave(pagina.id)
  const layers = (pagina.layers ?? []).map(l => ({ id: chiave(l.id), visible: l.visible !== false }))
  const nascosti = new Set(layers.filter(l => !l.visible).map(l => l.id))
  const workspace = (pagine[0].workspaceCadEntities ?? []).filter(e => e.metadata?.workspacePageId === pagina.id)
  const locali = (pagina.cadEntities ?? []).filter(e => !e.metadata?.workspacePageId || e.metadata.workspacePageId === pagina.id)

  // Il CAD ha la precedenza sul segno storico con lo stesso ID, anche se
  // l'elemento che lo sostituisce è ora nascosto.
  const sovrascritti = new Set(workspace.map(e => e.id))
  const localiAttivi = locali.filter(e => !sovrascritti.has(e.id))
  for (const e of localiAttivi) sovrascritti.add(e.id)
  const disegni = (pagina.disegni ?? []).flatMap(s => {
    const layerId = chiave(s.layerId ?? 'drawing')
    if (nascosti.has(layerId) || sovrascritti.has(s.id) || !Array.isArray(s.punti) || s.punti.length < 2 ||
        !['rettangolo', 'linea', 'perpendicolare'].includes(s.strumento)) return []
    return [{ id: chiave(s.id), strumento: s.strumento, layerId,
      punti: [punto(s.punti[0]), punto(s.punti[s.punti.length - 1])] }]
  })

  function forma(e: CadEntity, globale: boolean) {
    const layerId = chiave(e.layerId ?? 'drawing')
    const m = e.metadata ?? {}
    if (e.visible === false || nascosti.has(layerId) || m.legacyStrumento === 'freccia') return
    if (m.pianta && (typeof m.pianta !== 'string' || !gruppi.has(m.pianta))) return
    const supporto = m.supporto as Muro | undefined
    const apertura = m.apertura as Vano | undefined
    const metadata = {
      workspacePageId: globale ? id : undefined,
      pianta: typeof m.pianta === 'string' ? m.pianta : undefined,
      facciaMuro: m.facciaMuro === true,
      coppia: typeof m.coppia === 'string' && m.coppia ? chiave(m.coppia) : undefined,
      blocco: typeof m.blocco === 'string' && m.blocco ? chiave(m.blocco) : undefined,
      supporto: supporto ? { start: punto(supporto.start), end: punto(supporto.end), sp: numero(supporto.sp) } : undefined,
      apertura: apertura ? { nome: vani.has(apertura.nome) ? apertura.nome : '', t: numero(apertura.t), w: numero(apertura.w) } : undefined,
    }
    const base = { id: chiave(e.id), layerId, metadata }
    if (e.type === 'line') return { ...base, type: e.type, start: punto(e.start), end: punto(e.end) }
    if (e.type === 'rectangle' && e.transform) {
      const t = e.transform
      return { ...base, type: e.type, transform: { ...punto(t), width: numero(t.width), height: numero(t.height),
        rotation: numero(t.rotation ?? 0), scaleX: numero(t.scaleX ?? 1), scaleY: numero(t.scaleY ?? 1) } }
    }
    if ((e.type === 'area' || (e.type === 'polyline' && e.closed)) && Array.isArray(e.points))
      return { ...base, type: e.type, closed: true, points: e.points.map(punto) }
  }
  const estrai = (entita: CadEntity[], globale: boolean) => entita.map(e => forma(e, globale)).filter(e => e !== undefined)
  const scala = pagina.scaleCalibration
  return [{
    id, titolo: typeof pagina.titolo === 'string' && pagina.titolo.trim() ? pagina.titolo.trim().slice(0, 90) : 'Pagina ' + (indice + 1),
    scaleCalibration: scala && ['m', 'cm', 'mm'].includes(scala.unit)
      ? { unit: scala.unit, realDistance: numero(scala.realDistance), pixelDistance: numero(scala.pixelDistance) } : null,
    // Il lettore sottrae queste origini soltanto agli elementi globali.
    workspaceX: numero(pagina.workspaceX ?? 0), workspaceY: numero(pagina.workspaceY ?? 0),
    layers, disegni, cadEntities: estrai(localiAttivi, false), workspaceCadEntities: estrai(workspace, true),
  }]
}
