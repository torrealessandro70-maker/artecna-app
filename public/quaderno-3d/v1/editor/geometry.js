// Pianta in metri, x verso est e y verso sud. I muri sono definiti sui loro assi.
import {porte} from './porte.js'
import {finestre,vasistas} from './finestre.js'

const EPS = 1e-8
const sides = ['nord', 'est', 'sud', 'ovest']
const finishes = ['#f2ede4', '#ffffff', '#e0c3a7', '#a3b8a2', '#a1bbd3', '#d18b70']
const floors = { rovere: '#dec299', pietra: '#c9c8c3', noce: '#956844' }
const point = (x, y) => ({ x, y })
const copy = p => point(p.x, p.y)
let serial = 0

export function id() {
  return globalThis.crypto?.randomUUID?.() ?? 'q' + Date.now().toString(36) + '_' + (++serial).toString(36)
}

export function dist(p, q) {
  return Math.hypot(q.x - p.x, q.y - p.y)
}

function cross(a, b, p) {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
}

export function area(points) {
  let twice = 0
  for (let i = 2; i < points.length; i++) twice += cross(points[0], points[i - 1], points[i])
  return Math.abs(twice) / 2
}

export function along({ a, b }, at) {
  const length = dist(a, b)
  if (!length) return copy(a)
  return point(a.x + (b.x - a.x) * (at / length), a.y + (b.y - a.y) * (at / length))
}

export function projectWall(wall, p) {
  const { a, b } = wall
  const length = dist(a, b)
  const dot = (p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)
  const at = length ? Math.max(0, Math.min(length, dot / length)) : 0
  return { ...along(wall, at), at }
}

export function makeWall(a, b, h = 2.8, t = .15) {
  return { id: id(), kind: 'wall', a: copy(a), b: copy(b), h, t, color: '#efede4', openings: [] }
}

// Le due estremità sono misurate in asse. Il taglio, in metri, è positivo
// lungo A → B sul fianco +n e ha segno opposto sull'altro fianco.
export function wallCorners(w) {
  const {a,b,t}=w, L=dist(a,b)
  const u=(b.x-a.x)/L, v=(b.y-a.y)/L
  const end=(p,cut,s)=>point(p.x+s*(u*cut-v*t/2),p.y+s*(v*cut+u*t/2))
  const {cutA=0,cutB=0}=w
  return [end(a,cutA,1),end(b,cutB,1),end(b,cutB,-1),end(a,cutA,-1)]
}

// Un'apertura deve rientrare fra i due spigoli più interni delle testate.
export function openingRange(w) {
  return {start:Math.abs(w.cutA??0),end:dist(w.a,w.b)-Math.abs(w.cutB??0)}
}
export function openingCenter(w,at,width) {
  const {start,end}=openingRange(w)
  return end-start<width?(start+end)/2:Math.min(Math.max(at,start+width/2),end-width/2)
}

function rectangle(a, b, margin = 0) {
  const x = Math.min(a.x, b.x) - margin, y = Math.min(a.y, b.y) - margin
  const X = Math.max(a.x, b.x) + margin, Y = Math.max(a.y, b.y) + margin
  return [point(x, y), point(X, y), point(X, Y), point(x, Y)]
}

function axes(a, b, t) {
  const [nw, ne, se, sw] = rectangle(a, b, t / 2)
  return [[nw, ne], [ne, se], [sw, se], [nw, sw]]
}

export function makeRoom(a, b, h = 2.8, t = .15) {
  const floor = { id: id(), kind: 'floor', points: rectangle(a, b), h: .08, color: floors.rovere }
  return [floor, ...axes(a, b, t).map(([start, end]) => makeWall(start, end, h, t))]
}

const between = (v, min, max) => Number.isFinite(v) && min <= v && v <= max
const shape = (obj, keys) => obj !== null && typeof obj === 'object' && !Array.isArray(obj)
  && Object.keys(obj).length === keys.length && keys.every(key => Object.hasOwn(obj, key))
const position = p => shape(p, ['x', 'y']) && between(p.x, -200, 200) && between(p.y, -200, 200)
const orientation = n => Math.abs(n) < EPS ? 0 : Math.sign(n)

function intersects(a, b, c, d) {
  // Considera anche contatti in un vertice non consecutivo e tratti collineari.
  for (const k of ['x', 'y']) {
    if (Math.max(a[k], b[k]) < Math.min(c[k], d[k]) - EPS ||
        Math.max(c[k], d[k]) < Math.min(a[k], b[k]) - EPS) return false
  }
  return orientation(cross(a, b, c)) * orientation(cross(a, b, d)) <= 0
    && orientation(cross(c, d, a)) * orientation(cross(c, d, b)) <= 0
}

function simple(points) {
  const n = points.length
  if (area(points) <= EPS) return false
  for (let i = 0; i < n; i++) {
    const a = points[i], b = points[(i + 1) % n], c = points[(i + 2) % n]
    if (dist(a, b) <= EPS) return false
    // Due lati consecutivi possono proseguire in linea retta, ma non tornare indietro.
    if (!orientation(cross(a, b, c)) && (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) < 0) return false
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      if (intersects(a, b, points[j], points[(j + 1) % n])) return false
    }
  }
  return true
}

function checkWall(wall, unique) {
  if (!position(wall.a) || !position(wall.b)) return 'Coordinate del muro non valide. Resta entro ±200 m.'
  const length = dist(wall.a, wall.b)
  if (length < .1 - EPS) return 'Il muro deve essere lungo almeno 10 cm.'
  if (!between(wall.t, .04, .8)) return 'Lo spessore del muro deve essere compreso tra 4 e 80 cm.'
  if ('cutA' in wall || 'cutB' in wall) {
    const max=1.5*wall.t+EPS
    if (![wall.cutA,wall.cutB].every(c=>between(c,-max,max)) ||
        Math.abs(wall.cutA)+Math.abs(wall.cutB)>length-.001+EPS)
      return 'I tagli obliqui non sono compatibili con le misure del muro.'
    if (!wallCorners(wall).every(p=>between(p.x,-200-EPS,200+EPS)&&between(p.y,-200-EPS,200+EPS)))
      return 'Le estremità del muro superano i limiti del disegno.'
  }
  if (!Array.isArray(wall.openings) || wall.openings.length > 30) return 'Massimo 30 aperture per muro.'
  for (let i = 0; i < wall.openings.length; i++) {
    const o = wall.openings[i]
    const keys = ['id', 'kind', 'at', 'w', 'h', 'sill']
    const fixture = o?.kind === 'door' || o?.kind === 'window'
    if (fixture && (o.swing === 1 || o.swing === -1)) keys.push('swing')
    if (fixture && o.hinge === 'end' && !vasistas(o)) keys.push('hinge')
    if (o?.kind === 'door' && ['clear','frosted'].includes(o.glazing)) keys.push('glazing')
    if (o?.kind === 'window' && finestre.has(o.windowType) && between(o.depth, .001, 20))
      keys.push('windowType', 'depth')
    if(o?.kind==='door'&&porte.has(o.doorType)&&between(o.depth,.001,20)){
      keys.push('doorType','depth')
      if(o.doorType==='ed-sezionale'&&Number.isInteger(o.panels)&&between(o.panels,3,10))keys.push('panels')
    }
    if(fixture&&(o.windowType||o.doorType)){
      if(typeof o.frameColor==='string'&&/^#[a-f0-9]{6}$/i.test(o.frameColor))keys.push('frameColor')
      if(['rovere','noce','intonaco','metallo','pietra','marmo'].includes(o.frameFinish))keys.push('frameFinish')
      if(o.windowType&&o.paneTone==='frosted')keys.push('paneTone')
    }
    if (!shape(o, keys) || !unique(o.id) ||
        (!fixture && o.kind !== 'void')) return 'Apertura non valida o identificativo ripetuto.'
    if (!between(o.h, .1, 20) || !between(o.w, .1, length + EPS)) return 'Controlla altezza e larghezza del vano.'
    if (!between(o.sill, 0, 20) || (o.kind === 'door' && o.sill !== 0) ||
        o.sill + o.h > wall.h + EPS) return 'Controlla la quota da terra e l’altezza del vano.'
    if (!between(o.at, o.w / 2 - EPS, length - o.w / 2 + EPS)) return 'L’apertura esce dal muro.'
    const {start,end}=openingRange(wall)
    if (!between(o.at, start+o.w/2-EPS, end-o.w/2+EPS))
      return 'L’apertura incontra un taglio obliquo. Spostala verso il centro o riduci la larghezza.'
    for (let j = 0; j < i; j++) {
      const other = wall.openings[j]
      if (Math.abs(o.at - other.at) < (o.w + other.w) / 2 - EPS) return 'Due aperture si sovrappongono sul muro.'
    }
  }
  return ''
}

export function validate(scene) {
  if (!shape(scene, ['name', 'items']) || typeof scene.name !== 'string' || scene.name.length > 90 ||
      !scene.name.trim() || /[\u0000-\u001f]/.test(scene.name)) return 'Indica un nome valido di massimo 90 caratteri.'
  if (!Array.isArray(scene.items) || scene.items.length > 160) return 'Il progetto può contenere al massimo 160 elementi.'
  const ids = new Set()
  function unique(key) {
    if (typeof key !== 'string' || key.length > 96 || !/^[a-zA-Z0-9_-]+$/.test(key) ||
        Object.hasOwn(Object.prototype, key) || ids.has(key)) return false
    ids.add(key)
    return true
  }
  for (const item of scene.items) {
    const wall = item?.kind === 'wall'
    if (!wall && !['floor', 'solid'].includes(item?.kind)) return 'Tipo di elemento non riconosciuto.'
    const keys=wall ? ['id', 'kind', 'a', 'b', 'h', 't', 'color', 'openings'] : ['id', 'kind', 'points', 'h', 'color']
    if (wall && ('cutA' in item || 'cutB' in item)) keys.push('cutA','cutB')
    if (!shape(item, keys) ||
        !unique(item.id)) return 'Elemento non valido o identificativo ripetuto.'
    if (typeof item.color !== 'string' || !/^#[a-fA-F0-9]{6}$/.test(item.color)) return 'Colore non valido.'
    if (!between(item.h, wall ? .1 : .02, 20)) return wall
      ? 'L’altezza del muro deve essere compresa tra 10 cm e 20 m.'
      : 'L’altezza deve essere compresa tra 2 cm e 20 m.'
    if (wall) {
      const issue = checkWall(item, unique)
      if (issue) return issue
    } else {
      const p = item.points
      if (!Array.isArray(p) || p.length < 3 || p.length > 60) return 'Il contorno deve avere da 3 a 60 vertici.'
      for (const v of p) if (!position(v)) return 'Coordinate non valide. Resta entro ±200 m.'
      if (!simple(p)) return 'Chiudi un contorno con area positiva, senza incroci o lati sovrapposti.'
    }
  }
  return ''
}

export function fromRoom(r) {
  if (!r || !between(r.L, 1, 18) || !between(r.P, 1, 18) || !between(r.H, 1.5, 6) ||
      !between(r.S, .04, .8) || !Array.isArray(r.aperture) || r.aperture.length > 30 ||
      !finishes.includes(r.colore) || !Object.hasOwn(floors, r.pavimento)) throw TypeError('Stanza non valida.')
  const items = makeRoom(point(0, 0), point(r.L, r.P), r.H, r.S)
  items[0].color = floors[r.pavimento]
  for (const wall of items.slice(1)) wall.color = r.colore
  for (const o of r.aperture) {
    const side = sides.indexOf(o?.lato)
    const length = side % 2 ? r.P : r.L
    if (side < 0 || !['porta', 'finestra'].includes(o.tipo) || !between(o.larghezza, .25, 18) ||
        !between(o.altezza, .25, 6) || !between(o.centro, o.larghezza / 2 - EPS, length - o.larghezza / 2 + EPS)) {
      throw TypeError('Apertura della stanza non valida.')
    }
    // Nel formato classico le misure partono dallo spigolo interno.
    items[side + 1].openings.push({ id: id(), kind: o.tipo === 'porta' ? 'door' : 'window',
      at: o.centro + r.S / 2, w: o.larghezza, h: o.altezza, sill: o.davanzale })
  }
  const scene = { name: r.nome, items }
  const issue = validate(scene)
  if (issue) throw TypeError(issue)
  return scene
}

function closest(color, palette) {
  const channels = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
  const target = channels(color)
  const score = c => channels(c).reduce((sum, value, i) => sum + (value - target[i]) ** 2, 0)
  return palette.reduce((best, c) => score(c) < score(best) ? c : best)
}

export function toRoom(scene) {
  if (validate(scene) || scene.items.length !== 5) return null
  const floor = scene.items.find(i => i.kind === 'floor')
  const walls = scene.items.filter(i => i.kind === 'wall')
  // La vista arredata classica rappresenta solo aperture con infisso.
  if (floor?.points.length !== 4 || walls.length !== 4 ||
      walls.some(w=>'cutA' in w || w.openings.some(o=>o.kind==='void'))) return null
  const { t: S, h: H } = walls[0], color = walls[0].color.toLowerCase()
  if (!between(H, 1.5, 6) || walls.some(w => w.t !== S || w.h !== H || w.color.toLowerCase() !== color)) return null
  const xs = floor.points.map(p => p.x), ys = floor.points.map(p => p.y)
  const a = point(Math.min(...xs), Math.min(...ys)), b = point(Math.max(...xs), Math.max(...ys))
  const L = b.x - a.x, P = b.y - a.y
  if (!between(L, 1, 18) || !between(P, 1, 18) ||
      !rectangle(a, b).every(c => floor.points.some(p => dist(p, c) < EPS))) return null
  const aperture = []
  for (const [i, [start, end]] of axes(a, b, S).entries()) {
    // L’ordine degli elementi e il verso di disegno di ciascun muro sono liberi.
    const wall = walls.find(w => dist(w.a, start) < EPS && dist(w.b, end) < EPS ||
                                dist(w.b, start) < EPS && dist(w.a, end) < EPS)
    if (!wall) return null
    const reversed = dist(wall.b, start) < EPS, length = i % 2 ? P : L
    for (const o of wall.openings) {
      const centro = (reversed ? length + S - o.at : o.at) - S / 2
      if (aperture.length >= 30 || o.w < .25 || o.h < .25 ||
          !between(centro, o.w / 2 - EPS, length - o.w / 2 + EPS)) return null
      aperture.push({ tipo: o.kind === 'door' ? 'porta' : 'finestra', lato: sides[i],
        centro, larghezza: o.w, altezza: o.h, davanzale: o.sill })
    }
  }
  const finish = closest(floor.color, Object.values(floors))
  return { nome: scene.name, L, P, H, S, aperture, colore: closest(color, finishes),
    pavimento: Object.keys(floors).find(k => floors[k] === finish), arredi: true, taglio: true }
}
