// Lettore locale ARTECNA-QUADERNO v1. Solo manifest.json, nessuna estrazione degli allegati.
const MB = 1024 * 1024
const testo = new TextDecoder('utf-8', { fatal: true })
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n
})
async function manifesto(file) {
  const controlla = ok => { if (!ok) throw Error('Archivio non valido. Seleziona un file .artecna esportato dal Quaderno.') }
  controlla(file?.size >= 22 && file.size <= 150 * MB)
  const leggi = async (inizio, fine) => new DataView(await file.slice(inizio, fine).arrayBuffer())
  const offset = Math.max(0, file.size - 65557)
  const coda = await leggi(offset, file.size)
  let i = coda.byteLength - 22
  while (i >= 0 && (coda.getUint32(i,true) !== 0x06054b50 || i + 22 + coda.getUint16(i+20,true) !== coda.byteLength)) i--
  controlla(i >= 0 && coda.getUint32(i+4,true) === 0)
  const n = coda.getUint16(i+10,true), size = coda.getUint32(i+12,true), indice = coda.getUint32(i+16,true)
  controlla(n && n <= 512 && coda.getUint16(i+8,true) === n && size <= MB && indice + size === offset + i)
  const dir = await leggi(indice, indice+size)
  const nome = (v, p, l) => testo.decode(new Uint8Array(v.buffer, p, l))
  let p = 0, m
  for (let j = 0; j < n; j++) {
    controlla(p+46 <= size && dir.getUint32(p,true) === 0x02014b50)
    const len = dir.getUint16(p+28,true)
    const fine = p + 46 + len + dir.getUint16(p+30,true) + dir.getUint16(p+32,true)
    controlla(fine <= size)
    if (nome(dir, p+46, len) === 'manifest.json') {
      controlla(!m && !(dir.getUint16(p+8,true) & 1))
      m = { start:dir.getUint32(p+42,true), metodo:dir.getUint16(p+10,true), crc:dir.getUint32(p+16,true),
            z:dir.getUint32(p+20,true), dim:dir.getUint32(p+24,true) }
    }
    p = fine
  }
  controlla(p === size && m && m.start+43 <= indice && [0,8].includes(m.metodo) && m.dim > 0 && m.dim <= 32*MB)
  const local = await leggi(m.start, m.start+43)
  controlla(local.getUint32(0,true)===0x04034b50 && local.getUint16(8,true)===m.metodo && !(local.getUint16(6,true)&1)
    && local.getUint16(26,true)===13 && nome(local,30,13)==='manifest.json')
  const inizio = m.start + 43 + local.getUint16(28,true)
  controlla(inizio+m.z <= indice && m.z < 34*MB)
  let stream = file.slice(inizio,inizio+m.z).stream()
  if (m.metodo === 8) {
    try { stream = stream.pipeThrough(new DecompressionStream('deflate-raw')) }
    catch { throw Error('Per aprire il Quaderno usa un browser aggiornato che supporti la decompressione ZIP.') }
  }
  const bytes = new Uint8Array(m.dim), reader = stream.getReader()
  let scritto = 0, crc = -1
  try {
    for (;;) {
      const {value, done} = await reader.read()
      if (done) break
      if (scritto+value.length > m.dim) { await reader.cancel(); controlla(false) }
      bytes.set(value,scritto)
      scritto += value.length
      for (let k = 0; k < value.length; k++) crc = crcTable[(crc ^ value[k]) & 255] ^ (crc >>> 8)
    }
  } catch { throw Error('Manifesto ZIP danneggiato o oltre i limiti.') }
  controlla(scritto === m.dim && ((crc ^ -1) >>> 0) === m.crc)
  let raw
  try { raw = JSON.parse(testo.decode(bytes)) } catch { throw Error('Manifesto del Quaderno illeggibile.') }
  if (raw?.formato !== 'ARTECNA-QUADERNO' || raw.versione !== 1) throw Error('Serve un Quaderno ARTECNA in formato nativo, versione 1.')
  const fogli = raw.documento?.disegni
  controlla(Array.isArray(fogli) && fogli.length && fogli.length<=100 && fogli.every(f=>typeof f?.id==='string')
    && new Set(fogli.map(f=>f.id)).size === fogli.length)
  return fogli
}

// Geometria in metri, x verso est, y verso sud. Un micrometro per la sola tolleranza numerica.
const num = Number.isFinite
const arrotonda = n => Math.round(n*1e6)/1e6
const punto = p => num(p?.x) && num(p?.y)
function segmento(a,b,sp=0) {
  if (!a || !b || !num(sp) || sp<0) return
  const orizz = a.y===b.y
  if (!orizz && a.x!==b.x) return
  const u = orizz ? a.x : a.y, v = orizz ? b.x : b.y
  if (u===v) return
  return {orizz, f:orizz?a.y:a.x, da:Math.min(u,v), a:Math.max(u,v), verso:Math.sign(v-u), sp}
}
const firma = s => [s.orizz,s.f,s.da,s.a,s.sp].join('|')

// Ripartisce ciascun segmento alle intersezioni e percorre i bordi delle sole facce chiuse.
function celle(segmenti) {
  if (segmenti.length>1700) throw Error('Troppi segmenti. Esporta una pagina con il solo perimetro da importare.')
  const tagli = segmenti.map(s=>new Set([s.da,s.a]))
  let nodi = 0
  for (let i=0;i<segmenti.length;i++) for (let j=i+1;j<segmenti.length;j++) {
    const s=segmenti[i], t=segmenti[j]
    if (s.orizz!==t.orizz) {
      if (s.da<=t.f && t.f<=s.a && t.da<=s.f && s.f<=t.a) {
        tagli[i].add(t.f);tagli[j].add(s.f);nodi++
      }
    } else if (s.f===t.f && s.da<=t.a && t.da<=s.a) {
      for (const x of [Math.max(s.da,t.da), Math.min(s.a,t.a)]) {tagli[i].add(x);tagli[j].add(x)}
      nodi++
    }
    if (nodi>20000) throw Error('Pianta troppo complessa. Isola una sola stanza.')
  }
  const uscite = new Map(), archi = []
  function inserisci(da,a,d,sp) {
    if (!uscite.has(da)) uscite.set(da,[])
    const u=uscite.get(da)
    if (u[d]) { if (u[d].sp!==sp) u[d].sp=NaN; return }
    const arco={da,a,d,sp}
    archi.push(arco);u[d]=arco
  }
  segmenti.forEach((s,i)=>{
    const v=[...tagli[i]].sort((a,b)=>a-b)
    const id=q=>s.orizz?q+','+s.f:s.f+','+q
    for (let j=1;j<v.length;j++) {
      inserisci(id(v[j-1]),id(v[j]),s.orizz?0:1,s.sp)
      inserisci(id(v[j]),id(v[j-1]),s.orizz?2:3,s.sp)
    }
  })
  const rett=[]
  for (const primo of archi) {
    if (primo.visto) continue
    let e=primo
    const giro=[]
    while (!e.visto) {
      e.visto=true;giro.push(e)
      const u=uscite.get(e.a),d=e.d
      e=u[(d+1)%4] || u[d] || u[(d+3)%4] || u[(d+2)%4]
    }
    if (e!==primo || giro.length<4) continue
    const lati=Array(4),sp=Array(4)
    let svolte=0, valido=true
    for(let i=0;i<giro.length;i++) {
      const h=giro[i],d=h.d
      const diff=(d-giro[(i+giro.length-1)%giro.length].d+4)%4
      if (diff===1) svolte++
      if (diff>1 || !num(h.sp) || (sp[d]!==undefined && sp[d]!==h.sp)) {valido=false;break}
      const [x,y]=h.da.split(',').map(Number)
      lati[d]=d%2?x:y
      sp[d]=h.sp
    }
    if (valido && svolte===4) {
      const y=lati[0]+sp[0]/2,x=lati[3]+sp[3]/2
      const L=arrotonda(lati[1]-sp[1]/2-x),P=arrotonda(lati[2]-sp[2]/2-y)
      if (L>0 && P>0) rett.push({lati,x,y,L,P})
    }
  }
  return rett
}

function pagina(foglio, ws, k, avvisa) {
  const segnalaVano=()=>avvisa('Aperture libere, sovrapposte o incerte escluse. Verifica le aperture in pianta.')
  const segnalaForma=()=>avvisa('Alcuni elementi non sono rettangolari o non hanno misure certe e sono stati esclusi.')
  const nascosti=new Set((foglio.layers||[]).filter(l=>l.visible===false).map(l=>l.id))
  const elementi=new Map()
  for (const segno of foglio.disegni||[]) {
    const a=segno.punti?.[0], b=segno.punti?.at(-1)
    if (!punto(a)||!punto(b)) continue
    if (segno.strumento==='rettangolo') elementi.set(segno.id,{...segno,type:'rectangle',transform:{...a,width:b.x-a.x,height:b.y-a.y}})
    if (['linea','perpendicolare'].includes(segno.strumento)) elementi.set(segno.id,{...segno,type:'line',start:a,end:b})
  }
  for(const e of foglio.cadEntities||[]) elementi.set(e.id,e)
  for(const e of ws) elementi.set(e.id,e)
  const griglia=new Map(), muri=new Map(), vani=new Map(), esclusi=new Set()
  const aggiungi=s=>{ if(s) griglia.set(firma(s),s); else segnalaForma() }
  const punti=ps=>{
    if(!Array.isArray(ps) || !ps.every(Boolean) || ps.length<4) return segnalaForma()
    if (ps.length>1700) throw Error('Contorno troppo complesso.')
    const segs=ps.map((a,i)=>segmento(a,ps[(i+1)%ps.length]))
    if (segs.some(s=>!s)) return segnalaForma()
    segs.forEach(aggiungi)
  }
  for (const e of elementi.values()) {
    if (!e || e.visible===false || nascosti.has(e.layerId)) continue
    const m=e.metadata||{}, globale=ws.has(e)
    const pt=p=>{
      if(!punto(p)) return
      const x=arrotonda((p.x-(globale?foglio.workspaceX??0:0))*k),y=arrotonda((p.y-(globale?foglio.workspaceY??0:0))*k)
      if (num(x) && num(y) && Math.abs(x)<1e7 && Math.abs(y)<1e7) return {x,y}
    }
    if (m.legacyStrumento==='freccia') continue
    if (m.apertura || m.pianta==='Porte' || m.pianta==='Finestre') {
      const b=m.blocco, a=m.apertura, sup=m.supporto
      const tipo=a?.nome==='Finestra' ? 'finestra' : ['Battente','Doppia','Scorrevole','Portafinestra'].includes(a?.nome)?'porta':null
      const s=segmento(pt(sup?.start),pt(sup?.end),(sup?.sp??0)*k)
      if (!tipo || !s || !num(a.t) || !num(a.w) || a.w<=0 || !b || a.t<a.w/2 || a.t+a.w/2>(s.a-s.da+1e-6)/k) {
        esclusi.add(b);segnalaVano();continue
      }
      const c=arrotonda((s.verso>0?s.da:s.a)+s.verso*a.t*k)
      const larghezza=arrotonda(a.w*k)
      const key=[firma(s),tipo,c,larghezza].join('|')
      if (vani.has(b)&&vani.get(b).key!==key) {esclusi.add(b);segnalaVano();continue}
      vani.set(b,{tipo,s,c,larghezza,key})
      if (a.nome==='Portafinestra') avvisa('Portafinestra rappresentata come porta. Controlla altezza e finitura.')
      continue
    }
    if(m.pianta && m.pianta!=='Tramezzi') continue
    if (e.type==='rectangle') {
      const t=e.transform, o=pt(t)
      if(!o || !num(t.width) || !num(t.height) || !num(t.rotation??0) || (t.rotation??0)%90!==0) {segnalaForma();continue}
      const ang=(t.rotation??0)*Math.PI/180
      const w=t.width*(t.scaleX??1),h=t.height*(t.scaleY??1)
      punti([[0,0],[w,0],[w,h],[0,h]].map(([x,y])=>pt({x:t.x+x*Math.cos(ang)-y*Math.sin(ang),y:t.y+x*Math.sin(ang)+y*Math.cos(ang)})))
    } else if(e.type==='area' || (e.type==='polyline' && e.closed)) {
      const ps=e.points?.map(pt)
      if(ps?.length && ps[0]?.x===ps.at(-1)?.x && ps[0]?.y===ps.at(-1)?.y) ps.pop()
      punti(ps)
    } else if(e.type==='line') {
      if (m.supporto) {
        // Il supporto è il muro intero prima dei tagli dei vani. Evita vecchi supporti non più allineati.
        const s=segmento(pt(m.supporto.start),pt(m.supporto.end),arrotonda((m.supporto.sp??0)*k))
        const f=segmento(pt(e.start),pt(e.end))
        if(s && f && s.orizz===f.orizz && Math.abs(Math.abs(f.f-s.f)-s.sp/2)<2e-6 && f.da>=s.da-1e-6 && f.a<=s.a+1e-6) aggiungi(s)
        else segnalaForma()
      } else if(m.pianta==='Tramezzi' || m.facciaMuro) {
        if(!m.facciaMuro || !m.coppia) continue
        if(!muri.has(m.coppia)) muri.set(m.coppia,[])
        muri.get(m.coppia).push(segmento(pt(e.start),pt(e.end)))
      } else aggiungi(segmento(pt(e.start),pt(e.end)))
    }
  }
  for (const facce of muri.values()) {
    const [a,b]=facce
    if(facce.length===2 && a && b && a.orizz===b.orizz && a.da===b.da && a.a===b.a && a.f!==b.f)
      aggiungi({...a,f:arrotonda((a.f+b.f)/2),sp:arrotonda(Math.abs(a.f-b.f))})
    else segnalaForma()
  }
  const rett=celle([...griglia.values()])
  if (rett.length>300 || vani.size>1200) throw Error('Isola una pianta più piccola da importare.')
  const riconosciute=new Set()
  const stanze=rett.map(({lati,L,P,x,y})=>{
    const aperture=[]
    for(const [b,v] of vani) {
      if(esclusi.has(b)) continue
      const {tipo,s,c,larghezza}=v
      const i=(s.orizz?[0,2]:[1,3]).find(j=>Math.abs(s.f-lati[j])<=1e-6)
      if(i===undefined) continue
      const centro=arrotonda(c-(s.orizz?x:y))
      if (larghezza<=0 || centro<larghezza/2-1e-6 || centro+larghezza/2>(s.orizz?L:P)+1e-6) continue
      aperture.push({tipo,lato:['nord','est','sud','ovest'][i],centro,larghezza})
      riconosciute.add(b)
    }
    const valide=aperture.filter(a=>!aperture.some(b=>a!==b && a.lato===b.lato && Math.abs(a.centro-b.centro)<(a.larghezza+b.larghezza)/2-1e-6))
    if (valide.length!==aperture.length) segnalaVano()
    return {L,P,aperture:valide}
  })
  if(riconosciute.size!==vani.size) segnalaVano()
  if(stanze.length && [...griglia.values()].some(s=>s.sp>0)) avvisa('Per i muri a doppia linea le misure sono calcolate tra le facce interne. Verifica le dimensioni.')
  return stanze
}

export async function leggiStanze(file) {
  return stanzeDaFogli(await manifesto(file))
}

export function stanzeDaFogli(fogli) {
  if (!Array.isArray(fogli) || !fogli.length || fogli.length>100) throw Error('Seleziona un foglio da aprire.')
  const stanze=[], avvisi=new Set(), avvisa=msg=>avvisi.add(msg)
  const perPagina=new Map(fogli.map(f=>[f.id,new Set()]))
  for(const e of fogli[0].workspaceCadEntities||[]) {
    const lista=perPagina.get(e?.metadata?.workspacePageId)
    if(lista) lista.add(e)
    else avvisa('Elementi dello spazio di lavoro senza pagina assegnata esclusi.')
  }
  for(const [i,foglio] of fogli.entries()) {
    const scala=foglio.scaleCalibration
    const fattore=new Map([['m',1],['cm',.01],['mm',.001]]).get(scala?.unit)
    const k=scala?.realDistance/scala?.pixelDistance*fattore
    if (!num(scala?.realDistance) || !num(scala?.pixelDistance) || scala.realDistance<=0 || scala.pixelDistance<=0 || !num(k) || k<=0) {
      avvisa('Pagina '+(i+1)+' senza scala valida. Calibrala nel Quaderno e riapri la vista 3D.')
      continue
    }
    const nome=typeof foglio.titolo==='string' && foglio.titolo.trim()?foglio.titolo.trim().replace(/[<>&"'\u0000-\u001f]/g,' ').slice(0,90):'Pagina '+(i+1)
    const elenco=pagina(foglio,perPagina.get(foglio.id),k,avvisa)
    elenco.forEach((s,j)=>{
      const suffisso=elenco.length>1?' · '+(j+1):''
      stanze.push({nome:nome.slice(0,90-suffisso.length)+suffisso,...s})
    })
  }
  if(!stanze.length) avvisa('Nessuna stanza rettangolare chiusa. Controlla il perimetro e usa pareti parallele ai bordi del foglio.')
  return {stanze,avvisi:[...avvisi]}
}
