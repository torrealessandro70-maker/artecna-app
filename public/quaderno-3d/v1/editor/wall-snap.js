import {dist} from './geometry.js'
import {wallAxis} from './wall-pull.js'

// Coordinate locali in metri: x dalla faccia fissa verso quella in movimento,
// y lungo la faccia. Il ritaglio evita agganci alle infinite rette dei muri.
const EPS = 1e-8
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))

function corners(w) {
  const scale = w.t / (2 * dist(w.a,w.b))
  const dx = (w.a.y-w.b.y)*scale, dy = (w.b.x-w.a.x)*scale
  const corner = (p,s) => ({x:p.x+s*dx, y:p.y+s*dy})
  return [corner(w.a,1), corner(w.b,1), corner(w.b,-1), corner(w.a,-1)]
}

function clip(polygon, distance) {
  const out = []
  let a = polygon.at(-1)
  for (const b of polygon) {
    const da = distance(a), db = distance(b)
    if ((da < 0) !== (db < 0)) {
      const t = da / (da-db)
      out.push({x:a.x+t*(b.x-a.x), y:a.y+t*(b.y-a.y)})
    }
    if (db >= 0) out.push(b)
    a = b
  }
  return out
}

export function wallSnap(wall, role, proposed, items, tolerance, rounded = proposed) {
  const L = dist(wall.a,wall.b), top = role === 'top'
  if (!(tolerance > 0) || !(L > EPS) || !Number.isFinite(proposed) ||
      !['a','b','side+','side-','top'].includes(role)) return null
  const axis = wallAxis(wall,role), current = axis.size
  const {size,x:nx,y:ny} = top ? wallAxis(wall,'b') : axis
  const half = (axis.key === 't' ? L : wall.t) / 2
  const ox = (wall.a.x+wall.b.x-size*nx)/2, oy = (wall.a.y+wall.b.y-size*ny)/2
  const local = p => ({x:(p.x-ox)*nx+(p.y-oy)*ny, y:(p.y-oy)*nx-(p.x-ox)*ny})
  const world = (x,y,z) => ({x:ox+x*nx-y*ny, y:oy+x*ny+y*nx, z})
  const gap = top ? .1 : 0
  // Un vano non può essere tagliato da un accorciamento o un abbassamento.
  const min = (wall.openings || []).reduce((limit,o)=>Math.max(limit,top ? o.sill+o.h :
    axis.key === 't' ? 0 : (role === 'a' ? L-o.at : o.at)+o.w/2),axis.min)
  const reference = top ? proposed : current
  let best = null, alignment = null
  if (Math.abs(proposed-current) <= EPS) return null
  for (const other of items) {
    if (other.kind !== 'wall' || other.id === wall.id || !(dist(other.a,other.b) > EPS)) continue
    const base=wall.z||0,low=Math.max(base,other.z||0),high=Math.min(base+wall.h,(other.z||0)+other.h)
    if(!top&&high<=low+EPS)continue
    const box = corners(other).map(local)
    if (!top && (box.every(p=>p.y >= half-EPS) || box.every(p=>p.y <= -half+EPS))) {
      // Due muri in prosecuzione hanno un bordo in comune, senza sovrapporsi.
      // Si può allineare il fianco al tratto adiacente con spessore diverso.
      if (axis.key === 't' && Math.abs(box[0].x-box[1].x) < EPS) {
        const edge = box.find(p=>Math.abs(Math.abs(p.y)-half) <= EPS)
        const value = Math.max(box[0].x,box[2].x), error = Math.abs(proposed-value)
        if (edge && Math.min(box[0].x,box[2].x) < current-EPS && value >= min && value <= axis.max &&
            (value-current)*(proposed-current) > 0 && error <= tolerance && (!alignment || error < Math.abs(proposed-alignment.value))) {
          alignment = {value,point:world(value,edge.y,(low+high)/2),id:other.id}
        }
      }
      continue
    }
    let points = clip(clip(box, p=>half+gap-p.y), p=>half+gap+p.y)
    if (top) points = clip(clip(points, p=>p.x+gap), p=>size+gap-p.x)
    if (!points.length) continue

    // La prima intersezione della fascia con l'ingombro reale può anche
    // essere uno spigolo obliquo. Un secondo muro oltre il primo è nascosto.
    const value = top ? (other.z||0)+other.h-base : Math.min(...points.map(p=>p.x))
    const flush = Math.abs(value-current) <= EPS
    if (flush ? (top || proposed < current) : (value-current)*(proposed-current) < 0) continue
    if (value < min-EPS || value > axis.max+EPS) continue
    if (best && Math.abs(value-reference) >= Math.abs(best.value-reference)) continue
    const contact = top ? points : points.filter(p=>Math.abs(p.x-value) <= EPS)
    const mean = key => contact.reduce((sum,p)=>sum+p[key],0)/contact.length
    const point = world(top ? clamp(mean('x'),0,size) : value, clamp(mean('y'),-half,half),
      top ? base+value : (low+high)/2)
    best = {value:flush?current:clamp(value,axis.min,axis.max), point, id:other.id}
  }
  // Né il trascinamento veloce né un passo di griglia ampio devono superare il primo muro.
  if (best && !top && proposed > current && Math.max(proposed,rounded) >= best.value) return best
  if (best && Math.abs(proposed-best.value) <= tolerance+EPS) return best
  return alignment
}
