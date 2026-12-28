import {id} from './geometry.js'

// Le misure iniziali sono in cm. Le parti di ciascun arredo sono descritte
// in percentuale sul proprio ingombro, con fronte verso +Y e piano a Z=0.
const models=new Map()
export const modelliInterni=[]
function add(cat,key,name,w,d,h,draw,z=0,repeat){
  key='in-'+key
  const fields=[['w','Larghezza',w/100,Math.max(.05,Math.floor(w*.4)/100),w*.03],
    ['d','Profondità',d/100,Math.max(.02,Math.floor(d*.4)/100),d*.03],
    ['h','Altezza',h/100,Math.max(.02,Math.floor(h*.4)/100),h*.03]]
  if(repeat)fields.push(['n',...repeat])
  fields.push(['z','Quota di base',z/100,0,15])
  modelliInterni.push({key,name,cat,fields})
  models.set(key,{name,draw})
}
const oak='#d2a16e',nut='#886247',steel='#697b89',iron='#344654',white='#eff2f1',stone='#bbb5aa',
  glass='#98c8d6',chrome='#b2bec5',blue='#538098',linen='#e8dfd0',sea='#679a91',ink='#223343',
  clay='#c67d59',light='#f5cb79',slate='#455f74'
const marble='#e7e2da',crystal='#b9e2e4',graphite='#344044',brass='#bea273',sage='#8eaaa4',sand='#e2c6a9'
const mats={[oak]:'rovere',[nut]:'noce',[iron]:'metallo',[chrome]:'metallo',[steel]:'metallo',
  [stone]:'pietra',[glass]:'vetro',[marble]:'marmo',[crystal]:'vetro',[graphite]:'metallo',[brass]:'metallo'}
const seq=(n,fn)=>{for(let i=0;i<n;i++)fn(i)}
const both=fn=>{fn(0);fn(1)}
const oval=Array.from({length:16},(_,i)=>[50+50*Math.cos(Math.PI*i/8),50+50*Math.sin(Math.PI*i/8)])
const rect=[[0,0],[100,0],[100,100],[0,100]]
// Raggi separati per il fronte e il retro, ad esempio un sanitario a filo muro.
function rounded(rx,ry,fx=rx,fy=ry){
  return Array.from({length:16},(_,i)=>{
    const side=Math.floor(i/4),angle=(3*side+i%4)*Math.PI/6
    const a=side<2?fx:rx,c=side<2?fy:ry
    return [(side===0||side===3?100-a:a)+a*Math.cos(angle),(side<2?100-c:c)+c*Math.sin(angle)]
  })
}
function prism(a,b){
  const n=a.length,lower=a.map((_,i)=>i),upper=lower.map(i=>i+n)
  return {kind:'mesh',vertices:[...a,...b],faces:[upper,lower.reverse(),
    ...a.map((_,i)=>[i,(i+1)%n,n+(i+1)%n,n+i])]}
}

export function creaInterno(key,{w,d,h,z,n}){
  const {name,draw}=models.get(key)
  const items=[]
  const x=v=>(v/100-.5)*w,y=v=>(v/100-.5)*d,t=v=>z+v*h/100
  function part(shape,color){
    const material=mats[color]
    const item={id:id(),label:name,color,...shape,...(material?{material}:{})}
    if(color===crystal)item.display={mode:'transparent',opacity:32}
    items.push(item)
  }
  // Anche i ripiani sottili mantengono lo spessore esatto quando si riduce l'altezza.
  function b(l,r,u,L,R,U,color,profile=rect){
    const points=profile.map(([a,c])=>({x:x(l+(L-l)*a/100),y:y(r+(R-r)*c/100)}))
    const height=h*(U-u)/100
    const layer=k=>points.map(p=>({...p,z:t(k)}))
    part(height>=.02?{kind:'solid',points,h:height,z:t(u)}:prism(layer(u),layer(U)),color)
  }
  const o=(...args)=>b(...args,oval)
  // Sezioni omotetiche in sequenza dal fondo esterno al fondo interno.
  // La discesa dopo il bordo scava il catino. Un anello si richiude senza tappi.
  function loft(l,r,L,R,color,profile,layers,ring=false){
    const count=profile.length,vertices=[],faces=[]
    for(const [k,scale=1,dy=0] of layers){
      for(const [a,f] of profile)vertices.push({
        x:x((l+L)/2+(a-50)*(L-l)*scale/100),
        y:y((r+R)/2+((f-50)*scale+dy)*(R-r)/100),z:t(k)
      })
    }
    seq(layers.length-(ring?0:1),j=>{
      const a=j*count,b=(a+count)%vertices.length
      seq(count,i=>{
        const k=(i+1)%count
        faces.push([a+i,a+k,b+k,b+i])
      })
    })
    if(!ring)faces.push(profile.map((_,i)=>count-i-1),profile.map((_,i)=>vertices.length-count+i))
    part({kind:'mesh',vertices,faces},color)
  }
  // Disco verticale per oblò, quadranti e specchi.
  function disc(l,r,u,L,R,U,c){
    const layer=k=>oval.map(([a,f])=>({x:x(l+(L-l)*a/100),y:y(k),z:t(U-(U-u)*f/100)}))
    part(prism(layer(r),layer(R)),c)
  }
  function legs(top,col=iron,size=6){
    both(i=>both(j=>b(5+i*(90-size),5+j*(90-size),0,5+i*(90-size)+size,5+j*(90-size)+size,top,col)))
  }
  function tap(l,L,base){
    o(l,3,base,L,12,100,chrome)
    b(l,12,95,L,28,100,chrome)
    b(l,23,91,L,28,95,steel)
  }
  // Lavabo o lavello incassato, con bordi, fondo e piletta.
  function basin(l,L,base,top,col){
    const a=(L-l)*.08,m=(l+L)/2
    b(l,0,base,L,100,base+(top-base)*.2,col)
    const v=base+(top-base)*.2
    b(l,0,v,L,16,top,col)
    b(l,93,v,L,100,top,col)
    b(l,16,v,l+a,93,top,col)
    b(L-a,16,v,L,93,top,col)
    o(m-a*.5,42,v,m+a*.5,50,v+1,steel)
  }
  // Frontali indipendenti, con numero di ante e cassetti variabile.
  function fronts(l,L,base,top,cols,rows,col=white){
    const dx=(L-l)/cols,dz=(top-base)/rows
    seq(cols,i=>seq(rows,j=>{
      const a=l+i*dx,k=base+j*dz
      b(a+.4,91,k+.4,a+dx-.4,96,k+dz-.4,col)
      b(a+.33*dx,96,k+dz*.78,a+.67*dx,100,k+dz*.84,iron)
    }))
  }
  function cabinet(top,cols,rows,col=white){
    b(4,4,0,96,85,6,iron)
    b(0,0,6,100,91,top,oak)
    fronts(0,100,6,top,cols,rows,col)
  }
  draw({b,o,disc,legs,tap,basin,fronts,cabinet,loft},n)
  return {name,items}
}

const bath=(...args)=>add('Bagno',...args)
bath('bidet','Bidet a pavimento',36,55,47,({o,basin,tap})=>{
  o(14,3,0,86,86,48,white)
  basin(0,100,48,82,white);tap(44,56,82)
})
bath('bidet-s','Bidet sospeso',36,53,35,({b,basin,tap})=>{
  b(8,0,0,92,55,22,white);basin(0,100,22,76,white);tap(44,56,76)
},13)
bath('wc-s','WC sospeso',36,54,30,({b,o})=>{
  b(5,0,0,95,40,78,white)
  o(10,15,12,90,94,58,white);o(0,0,58,100,100,85,white)
  o(3,3,85,97,99,90,steel);o(3,3,90,97,99,100,white)
},14)
bath('orinatoio','Orinatoio a parete',34,35,58,({b,o})=>{
  b(4,0,0,96,22,100,white);o(0,22,6,100,100,47,white)
  o(10,29,47,90,95,49,stone);b(44,22,82,56,32,89,chrome)
},38)
bath('catino','Lavabo su colonna',62,49,97,({o,basin,tap})=>{
  o(32,14,0,68,72,67,white);basin(0,100,67,86,white);tap(46,54,86)
})
bath('catino-doppio','Lavabo doppio sospeso',140,52,66,({b,basin,fronts,tap})=>{
  b(1,0,0,99,91,49,nut);fronts(1,99,0,49,2,2,oak)
  both(i=>{basin(i*50,i*50+50,49,76,white);tap(23+i*50,27+i*50,76)})
},35)
bath('lavabo-ovale','Lavabo ovale da appoggio',54,39,15,({o})=>{
  o(10,10,0,90,90,24,white);o(0,0,24,100,100,96,white)
  o(5,6,96,95,94,99,'#d7e5e9');o(45,34,99,55,46,100,chrome)
},72)
bath('vasca','Vasca da incasso',170,75,58,({basin})=>basin(0,100,0,100,white))
bath('vasca-piedi','Vasca freestanding con piedini',175,80,66,({o})=>{
  both(i=>both(j=>o(15+i*62,22+j*48,0,23+i*62,30+j*48,18,chrome)))
  o(6,7,18,94,93,48,white);o(0,0,48,100,100,96,white)
  o(4,7,96,96,93,100,glass)
})
bath('vasca-angolo','Vasca angolare',140,140,60,({b,o})=>{
  b(0,0,0,100,100,98,white,[[0,0],[100,0],[100,48],[86,79],[53,100],[0,100]])
  o(6,6,98,86,86,100,glass)
})
bath('piatto','Piatto doccia con canalina',120,80,4,({b})=>{
  b(0,0,0,100,100,96,stone);b(6,3,96,94,10,100,iron)
})
bath('walk-in','Doccia walk-in',145,90,210,({b})=>{
  b(0,0,0,100,100,2,white);b(0,98,2,61,100,100,glass)
  b(60,0,97,61,98,98,chrome);b(19,0,43,21,4,93,steel)
  b(19,4,92,21,28,93,chrome);b(12,18,90,28,39,92,chrome)
})
bath('doccia-curva','Doccia angolare smussata',90,90,205,({b})=>{
  b(0,0,0,100,100,5,white,[[0,0],[100,0],[100,58],[58,100],[0,100]])
  b(98,0,5,100,58,100,glass);b(0,98,5,58,100,100,glass)
  b(58,58,5,100,100,100,glass,[[0,95],[95,0],[100,0],[0,100]])
})
bath('specchio','Specchio con luce',85,7,80,({b})=>{
  b(0,0,0,100,29,95,iron);b(2,29,2,98,34,93,glass);b(15,0,95,85,100,100,light)
},105)
bath('specchio-tondo','Specchio circolare',75,4,75,({disc})=>{
  disc(0,0,0,100,65,100,iron);disc(3,65,3,97,100,97,glass)
},116)
bath('pensile-specchio','Specchiera contenitore',105,16,75,({b})=>{
  b(0,0,0,100,88,100,white);seq(3,i=>b(i*33+1,88,1,i*33+33,100,99,glass))
},107)
bath('scaldasalviette','Scaldasalviette a parete',50,10,120,({b,o},n)=>{
  both(i=>o(i*94,0,0,i*94+6,44,100,chrome))
  seq(n,i=>b(0,44,i*96/(n-1),100,100,4+i*96/(n-1),white))
},30,['Barre',12,4,22])
bath('maniglione','Maniglione di sostegno',75,9,7,({b,o})=>{
  both(i=>o(i*90,0,0,i*90+10,60,100,steel));b(0,60,18,100,100,82,white)
},77)
bath('porta-asciugamani','Porta asciugamani doppio',64,16,9,({b})=>{
  both(i=>{b(i*95,0,0,i*95+5,100,100,chrome);b(5,32+i*55,68-i*56,95,45+i*55,84-i*56,steel)})
},92)
bath('colonna-bagno','Colonna bagno a giorno',38,35,185,({b,fronts})=>{
  b(0,0,0,100,91,36,nut);fronts(0,100,0,36,1,1,white)
  both(i=>b(i*94,0,36,i*94+6,91,100,oak));seq(4,i=>b(6,0,49+i*16,94,91,52+i*16,oak))
})

function sanitario({loft,o,b},sospeso,bidet){
  const shape=sospeso?rounded(10,7,43,33):rounded(6,4,49,35)
  const top=bidet?78:92
  const base=sospeso?[[0,.54,-23],[13,.79,-10.5],[39,.97,-1.5]]:[[0,.82,-9],[45,.88,-6]]
  loft(0,0,100,100,white,shape,[...base,[top-9],[top],[top,.69,9],[top-22,.56,8],[top-36,.32,4]])
  if(bidet){
    o(44,50,top-36,56,58,top-35,chrome)
    o(43,4,top,57,14,top+2,steel);o(45,5,top+2,55,13,96,chrome)
    b(46,12,91,54,34,94,chrome);o(46,27,90,54,33,91,graphite)
    b(46,5,96,54,21,100,chrome,rounded(14,9))
    return
  }
  both(i=>o(22+i*46,15,top,32+i*46,22,94,steel))
  loft(3,14,97,99,linen,rounded(29,23,48,42),[[94],[97],[97,.75],[94,.75]],true)
  if(sospeso)loft(2,13,98,100,white,rounded(29,23,48,42),[[97],[99],[100,.97]])
  else loft(3,14,97,99,white,rounded(29,23,48,42),[[97],[100,.98],[100,.76],[97,.75]],true)
}
bath('wc-filo','WC a terra filo muro con sedile ad anello',37,54,43,p=>sanitario(p,false,false))
bath('wc-compatto','WC sospeso compatto con coperchio sottile',35,48,29,p=>sanitario(p,true,false),14)
bath('bidet-filo','Bidet a terra filo muro con miscelatore',37,54,52,p=>sanitario(p,false,true))
bath('bidet-compatto','Bidet sospeso compatto con miscelatore',35,48,35,p=>sanitario(p,true,true),14)

function catino({loft,o},l,r,u,L,R,U,profile,color){
  const z=v=>u+(U-u)*v
  loft(l,r,L,R,color,profile,[[u,.56],[z(.24),.83],[z(.7),.98],[U],[U,.92],[z(.55),.85],[z(.18),.48]])
  const dx=(L-l)*.055,dy=(R-r)*.063,x=(l+L)/2,y=(r+R)/2
  o(x-dx,y-dy,z(.18),x+dx,y+dy,z(.24),steel);o(x-dx*.8,y-dy*.8,z(.24),x+dx*.8,y+dy*.8,z(.27),chrome)
}
bath('lavabo-tondo','Lavabo tondo da appoggio a ciotola',42,42,15,p=>catino(p,0,0,0,100,100,100,oval,white),72)
bath('lavabo-rettangolare','Lavabo rettangolare da appoggio in marmo',62,38,13,p=>
  catino(p,0,0,0,100,100,100,rounded(9,15),marble),74)
bath('lavabo-centrostanza','Lavabo monoblocco da centro stanza',46,46,87,({loft,o})=>{
  loft(0,0,100,100,marble,oval,[[0,.71],[5,.71],[64,.82],[92],[100],[100,.88],[90,.76],[84,.42]])
  o(44,44,84,56,56,85,brass)
})
bath('mobile-catino','Mobile bagno sospeso con catino e cassetti',110,52,75,(p,n)=>{
  const {b,o}=p
  b(0,0,0,100,93,57,nut)
  seq(n,i=>{
    const z=57*i/n,dz=57/n
    b(.4,93,z+.5,99.6,98,z+dz-1,oak)
    b(33,98,z+dz-3.5,67,100,z+dz-2,graphite)
  })
  b(0,0,57,100,100,61,marble)
  catino(p,10,19,61,60,93,82,rounded(14,19),white)
  o(33,4,61,37,13,100,graphite);b(33.5,12,95,36.5,38,99,graphite);b(33.5,33,92,36.5,38,95,brass)
  both(i=>b(69,32,61+i*7,92,73,68+i*7,i?linen:sage,rounded(7,8)))
},26,['Cassetti',2,1,4])
bath('vasca-isola','Vasca ovale a isola con bordo sottile',176,81,59,({loft,o})=>{
  loft(0,0,100,100,white,rounded(39,46),[[0,.74],[12,.8],[82,.99],[100],[100,.94],[60,.86],[15,.69]])
  o(48,46,15,52,54,16,steel)
})

function soffione({b,o,disc},x,color){
  b(x-.8,0,42,x+.8,4,100,color);b(x-.8,4,98,x+.8,33,100,color)
  o(x-9,21,97,x+9,45,98,color)
  b(x-8,4,43,x+8,9,47,color)
  both(i=>disc(x-7+10*i,9,44,x-4+10*i,12,46,chrome))
}
bath('doccia-scorrevole','Doccia in vetro con porta scorrevole e soffione',125,85,215,p=>{
  const {b}=p
  b(0,0,0,100,100,1.5,marble);b(5,6,1.5,12,78,1.7,steel)
  soffione(p,28,chrome)
  b(98,0,1.5,99,91,100,crystal)
  both(i=>{
    b(98*i,91,1.5,98*i+2,95,100,steel)
    b(2,91,1.5+97*i,98,95,3+97*i,steel)
    b(2+46*i,91+2*i,3,52+46*i,92+2*i,98.5,crystal)
    b(51,94,41+15*i,53,98,42+15*i,chrome)
  })
  b(51,98,41,53,100,57,steel)
})
bath('doccia-telaio','Doccia walk-in con vetro a riquadri',156,88,215,(p,n)=>{
  const {b}=p
  b(0,0,0,100,100,1.5,stone);b(4,5,1.5,10,90,1.7,graphite)
  soffione(p,26,graphite)
  b(1,97,1.5,68,98,100,crystal)
  both(i=>b(i*68,96,1.5,i*68+1,100,100,graphite))
  b(68,0,97,69,96,98,graphite);b(34,98,1.5,35,100,100,graphite)
  seq(n+1,i=>{
    const z=1.5+97.5*i/n
    both(j=>b(1+34*j,98,z,34+34*j,100,z+1,graphite))
  })
},0,['File di riquadri',3,2,5])
bath('vasca-doccia','Vasca con parete doccia in vetro',170,76,210,p=>{
  const {b,loft,o}=p
  loft(0,0,100,100,white,rounded(3,6),[[0],[27],[27,.83],[6,.71]])
  o(18,46,6,22,54,6.6,chrome)
  soffione(p,22,chrome)
  b(1,96,27,50,98,94,crystal)
  b(0,95,27,1,100,94,steel);b(50,96,27,51,98,94,chrome)
  both(i=>b(1,98,40+i*40,4,100,43+i*40,steel))
})

const kitchen=(...args)=>add('Cucina',...args)
kitchen('base','Base cucina ad ante',90,62,90,({cabinet,b},n)=>{
  cabinet(95,n,1,linen);b(0,0,95,100,100,100,stone)
},0,['Ante',2,1,5])
kitchen('base-cassetti','Cassettiera cucina',60,62,90,({cabinet,b},n)=>{
  cabinet(95,1,n,oak);b(0,0,95,100,100,100,white)
},0,['Cassetti',3,2,6])
kitchen('base-angolo','Base cucina ad angolo',105,105,90,({b})=>{
  const shape=[[0,0],[100,0],[100,58],[58,58],[58,100],[0,100]]
  b(0,0,0,99,99,95,linen,shape);b(0,0,95,100,100,100,stone,shape)
  b(57.42,61,78,59,80,81,iron);b(61,57.42,78,80,59,81,iron)
})
kitchen('base-spezie','Base estraibile portaspezie',20,60,90,({b,fronts})=>{
  b(0,0,0,100,91,95,oak);fronts(0,100,0,95,1,1,linen);b(0,0,95,100,100,100,stone)
})
kitchen('lavello','Base lavello con gocciolatoio',90,62,113,({b,cabinet,basin,tap})=>{
  cabinet(64,2,1,sea);basin(0,55,64,79,chrome)
  b(55,0,64,100,100,78,chrome)
  seq(6,i=>b(58+i*7,16,78,60+i*7,88,79,steel));tap(24,30,79)
})
kitchen('lavello-doppio','Lavello a due vasche',86,50,43,({basin,tap})=>{
  both(i=>basin(50*i,50*i+50,0,44,chrome));tap(47,53,44)
},70)
kitchen('pensile','Pensile a ribalta',90,35,38,({b})=>{
  b(0,0,0,100,92,100,oak);b(0,92,0,100,97,100,linen);b(29,97,8,71,100,14,iron)
},145)
kitchen('pensile-vetro','Pensile a vetrina',80,35,72,({b})=>{
  b(0,0,0,100,5,100,oak)
  seq(3,i=>b(i*48,5,0,i*48+4,100,100,nut))
  both(i=>{
    const a=4+i*48
    b(a,5,0,a+44,100,4,nut);b(a,5,96,a+44,100,100,nut)
    b(a,5,48,a+44,94,52,oak);b(a,94,4,a+44,100,96,glass)
  })
},145)
kitchen('pensile-giorno','Pensile a giorno',65,32,90,({b},n)=>{
  both(i=>b(i*96,0,0,i*96+4,100,100,oak))
  seq(n+1,i=>b(4,0,i*97/n,96,100,i*97/n+3,oak))
},140,['Vani',3,1,6])
kitchen('scolapiatti','Scolapiatti a parete',80,31,42,({b},n)=>{
  both(i=>{
    b(i*96,0,0,i*96+4,100,100,chrome);b(4,0,i*57,96,100,i*57+5,steel)
  })
  seq(n,i=>b(7+83*i/(n-1),8,62,9+83*i/(n-1),94,95,chrome))
},140,['Divisori',12,4,20])
kitchen('dispensa','Colonna dispensa',60,62,220,({b,fronts})=>{
  b(0,0,0,100,91,100,nut);fronts(0,100,0,70,1,1,linen);fronts(0,100,70,100,1,1,oak)
})
function oven(b,l,L,u,U){
  const w=(L-l)/100,h=(U-u)/100
  b(l,0,u,L,94,U,steel);b(l+4*w,94,u+6*h,L-4*w,98,U-21*h,ink)
  b(l+12*w,98,U-29*h,L-12*w,100,U-25*h,chrome)
  both(i=>b(l+(10+i*70)*w,94,U-16*h,l+(20+i*70)*w,98,U-6*h,iron))
}
kitchen('forno','Forno da incasso',60,56,60,({b})=>oven(b,0,100,0,100),12)
kitchen('forno-colonna','Colonna forno con cassettoni',60,61,213,({b,fronts})=>{
  b(0,0,0,100,91,35,nut);fronts(0,100,0,35,1,2,oak)
  oven(b,0,100,35,64);b(0,0,64,100,91,100,nut);fronts(0,100,64,100,1,1,oak)
})
kitchen('microonde','Forno a microonde',53,42,32,({b,disc})=>{
  b(0,0,0,100,93,100,chrome);b(2,93,5,78,97,95,ink);b(68,97,12,73,100,88,iron)
  disc(82,93,18,96,100,41,steel);b(82,93,70,96,99,92,ink)
},92)
kitchen('frigo','Frigorifero combinato',65,67,201,({b})=>{
  b(0,0,0,100,88,100,steel)
  both(i=>{
    b(0,88,i*35,100,96,34+i*66,chrome)
    b(5,96,20+i*18,10,100,31+i*25,iron)
  })
})
kitchen('frigo-americano','Frigorifero a doppia porta',91,73,178,({b})=>{
  b(0,0,0,100,88,100,steel)
  both(i=>{b(i*51,88,0,i*51+49,96,100,chrome);b(i*10+43,96,31,i*10+47,100,72,ink)})
  b(8,96,38,35,100,67,iron);b(12,96,70,31,99,75,blue)
})
kitchen('cantinetta','Cantinetta refrigerata',50,58,87,({b},n)=>{
  b(0,0,0,100,88,100,iron);b(5,88,10,95,95,97,glass)
  seq(n,i=>b(8,95,14+i*78/n,92,96,16+i*78/n,nut))
  b(17,95,90,83,100,94,chrome)
},0,['Ripiani',6,2,12])
kitchen('lavastoviglie','Lavastoviglie',60,60,85,({b})=>{
  b(5,0,0,95,85,9,iron);b(0,0,9,100,96,100,chrome)
  b(0,96,86,100,99,100,iron);b(24,96,79,76,100,83,steel);b(69,99,89,87,100,96,glass)
})
function burners(o,top){
  both(i=>both(j=>{
    const u=i*48+6,v=j*44+8,r=32+6*(i===j)
    o(u,v,top,u+r,v+r,100,iron)
  }))
}
kitchen('induzione','Piano cottura a induzione',60,52,6,({b,o})=>{
  b(0,0,0,100,100,94,ink);burners(o,94);b(40,93,94,60,96,100,chrome)
},86)
kitchen('gas','Piano cottura a gas',75,51,9,({b,o})=>{
  b(0,0,0,100,100,50,chrome)
  both(i=>{b(5,22+i*40,50,84,26+i*40,80,iron);b(22+i*40,4,50,26+i*40,86,80,ink)})
  both(i=>both(j=>o(16+i*40,16+j*40,80,32+i*40,32+j*40,100,iron)))
  seq(4,i=>o(89,8+23*i,50,98,19+23*i,86,steel))
},85)
kitchen('cucina-gas','Cucina con forno e fuochi',90,65,91,({b,o})=>{
  oven(b,0,72,0,91);b(72,0,0,100,94,91,chrome);b(75,94,78,96,100,81,iron)
  b(0,0,91,100,100,96,chrome);burners(o,96)
})
kitchen('cappa','Cappa aspirante a camino',90,52,85,({b})=>{
  b(0,0,0,100,100,9,steel);b(8,0,9,92,79,18,chrome);b(30,0,18,70,52,100,chrome)
  b(47,97,9,53,100,11,ink)
},155)
kitchen('isola','Isola cucina con piano snack',205,105,92,({b,fronts})=>{
  b(5,32,0,95,87,8,iron);b(3,28,8,97,91,94,nut)
  fronts(3,97,8,94,3,2,linen);b(0,0,94,100,100,100,stone)
})
kitchen('penisola','Penisola a cascata',180,70,96,({b,o})=>{
  b(0,0,0,4,100,94,stone);b(0,0,94,100,100,100,stone)
  o(83,41,0,88,59,94,steel)
})
kitchen('modulo-lineare','Cucina lineare attrezzata',300,62,216,({b,o,fronts,basin,tap})=>{
  b(0,0,0,100,91,32,oak);fronts(0,100,0,32,5,1,linen)
  basin(0,21,32,42,chrome);tap(9,11,42);b(21,0,32,100,100,42,stone)
  b(59,7,42,81,93,43,ink);both(i=>o(61+10*i,26,43,69+10*i,71,44,steel))
  for(const [a,end,n] of [[0,60,3],[80,100,1]]){
    b(a,0,68,end,54,100,nut)
    seq(n,i=>b(a+i*20+.3,54,68,a+i*20+19.7,60,100,linen))
  }
  b(60,0,73,80,78,78,steel);b(66,0,78,74,45,100,chrome)
})

kitchen('isola-induzione','Isola con induzione e fianchi in marmo',224,101,93,({b,o},n)=>{
  b(6,11,0,94,88,9,graphite);b(2,5,9,98,93,95,nut)
  both(i=>b(i*98,0,0,i*98+2,100,95,marble))
  seq(n,i=>{
    const x=2+i*96/n,dx=96/n
    for(const [z,Z] of [[10,56],[59,93]])b(x+.25,93,z,x+dx-.25,97,Z,sage)
  })
  b(0,0,95,100,100,98,marble)
  b(34,22,98,66,79,99,ink,rounded(3,4))
  both(i=>both(j=>{
    const x=37+16*i,y=26+23*j
    o(x,y,99,x+10,y+21,100,graphite)
  }))
  b(46,74,99,54,76,100,chrome)
},0,['Moduli a cassettoni',3,2,5])
kitchen('colonna-caffe','Colonna con nicchia per il caffè',90,62,220,({b,o,fronts})=>{
  b(5,3,0,95,83,4,iron);b(0,0,4,100,91,40,nut);fronts(0,100,4,40,2,2,sage)
  b(0,0,40,100,100,42,marble)
  both(i=>b(97*i,0,42,97*i+3,91,73,oak));b(3,0,42,97,5,73,oak)
  b(0,0,73,100,91,100,nut);fronts(0,100,73,100,2,1,sage)
  b(6,68,72,94,71,73,light)
  b(14,22,42,49,82,44,steel);b(14,22,44,49,51,54,ink,rounded(9,12))
  b(14,22,54,49,51,58,ink);b(14,51,54,49,82,58,chrome)
  b(22,82,55,41,84,57,graphite);o(28,66,52,35,76,54,iron)
  o(26,62,44,37,78,49,white)
  both(i=>o(61+15*i,33,42,74+15*i,52,55-4*i,i?linen:stone))
})
kitchen('panca-angolare','Panca angolare con contenitori',185,142,88,({b})=>{
  const corner=[[0,0],[100,0],[100,39],[30,39],[30,100],[0,100]]
  b(0,0,0,98,97,6,nut,corner);b(0,0,6,100,100,43,oak,corner)
  b(0,0,43,100,8,100,sage,rounded(2,28));b(0,8,43,6,100,100,sage,rounded(28,3))
  b(6,8,43,30,100,54,sand,rounded(8,3))
  both(i=>{
    b(30.5+i*35,8,43,65+i*35,39,54,sand,rounded(6,9))
    b(43+i*35,39,34,52+i*35,40,37,iron)
  })
  b(30,62,34,31,76,37,iron)
})

const wash=(...args)=>add('Lavanderia',...args)
function machine({b,disc},u,U,dryer){
  const t=k=>u+k*(U-u)/100
  b(0,0,u,100,93,U,white);b(0,93,t(84),100,95,U,dryer?slate:chrome)
  disc(14,93,t(10),86,98,t(69),dryer?steel:chrome)
  disc(21,98,t(16),79,100,t(63),dryer?ink:glass)
  disc(44,95,t(86),56,99,t(97),white);b(65,95,t(88),91,98,t(96),ink)
  if(dryer)b(12,93,t(2),87,96,t(8),steel)
  else b(5,95,t(87),31,98,t(97),linen)
}
wash('lavatrice','Lavatrice',60,60,85,p=>machine(p,0,100,false))
wash('asciugatrice','Asciugatrice',60,65,85,p=>machine(p,0,100,true))
wash('torre-bucato','Colonna lavatrice e asciugatrice',60,65,174,p=>{
  machine(p,0,49,false);p.b(0,0,49,100,100,51,steel);machine(p,51,100,true)
})
wash('carica-alto','Lavatrice a carica dall’alto',41,60,89,({b,disc})=>{
  b(0,0,0,100,100,89,white);b(0,0,89,100,17,100,chrome)
  b(6,23,89,94,95,92,linen);b(33,81,92,67,91,94,steel)
  disc(55,17,92,71,19,99,iron)
})
wash('lavatoio','Lavatoio con asse',65,58,111,({b,basin,cabinet,tap})=>{
  cabinet(51,2,1,white);basin(0,100,51,79,white);tap(45,55,79);b(5,42,79,95,92,82,oak)
})
wash('armadio-scope','Armadio portascope',75,47,190,({b,fronts})=>{
  b(0,0,0,100,91,100,sea);fronts(0,66,0,100,1,1,white);fronts(66,100,0,100,1,3,sea)
})
wash('cesto-bucato','Cesto bucato con coperchio',44,44,62,({o})=>{
  o(2,2,0,98,98,88,oak);o(0,0,88,100,100,94,nut);o(42,42,94,58,58,100,linen)
})
wash('stendibiancheria','Stendibiancheria a torre',78,68,155,({b},n)=>{
  both(i=>both(j=>b(i*97,j*97,0,i*97+3,j*97+3,100,steel)))
  seq(n,i=>{
    const z=24+i*74/(n-1)
    both(j=>b(j*97,3,z,j*97+3,97,z+2,steel))
    seq(5,j=>b(3,8+20*j,z,97,10+20*j,z+1,chrome))
  })
},0,['Piani',3,2,5])
wash('asse-stiro','Asse da stiro',134,40,90,({b})=>{
  b(0,0,94,100,100,100,sea,[[0,0],[82,0],[100,33],[100,67],[82,100],[0,100]])
  both(i=>{b(15+i*58,0,0,20+i*58,100,5,steel);b(16+i*58,44,5,19+i*58,56,94,steel)})
})
wash('scaffale-lavatrice','Scaffale sopra lavatrice',72,35,170,({b})=>{
  both(i=>b(95*i,0,0,95*i+5,100,100,white));seq(3,i=>b(5,0,56+20*i,95,100,60+20*i,oak))
})

const living=(...args)=>add('Soggiorno',...args)
function seating({b,legs},side,m=2){
  legs(13,oak,4)
  b(0,0,13,100,100,35,slate);b(0,0,35,100,24,100,blue)
  const l=side==='right'||side==='single'?8:0,L=side==='left'||side==='single'?92:100
  if(l)b(0,24,35,l,100,69,blue)
  if(L<100)b(L,24,35,100,100,69,blue)
  seq(m,i=>{
    const a=l+(L-l)*i/m,c=l+(L-l)*(i+1)/m
    b(a+1,24,35,c-1,39,92,sea);b(a+1,39,35,c-1,99,53,sea)
  })
}
living('poltrona','Poltrona imbottita',86,84,86,p=>seating(p,'single',1))
living('divano-aperto','Divano senza braccioli',194,89,85,(p,n)=>seating(p,'open',n),0,['Sedute',3,2,6])
living('divano-terminale','Divano con bracciolo destro',164,90,81,(p,n)=>seating(p,'left',n),0,['Sedute',2,1,5])
living('divano-angolo','Divano angolare con penisola',285,170,86,({b})=>{
  b(0,0,0,100,53,36,slate);b(68,53,0,100,100,36,slate);b(0,0,36,100,13,100,blue)
  both(i=>b(i*94,13,36,6+i*94,53,69,blue))
  seq(3,i=>{
    b(7+i*29,13,36,35+i*29,24,93,sea)
    b(7+i*29,24,36,35+i*29,53,54,sea)
  })
  b(68,53,36,100,100,54,sea)
})
living('chaise-longue','Chaise longue',78,172,78,({b,legs})=>{
  legs(18,nut);b(0,0,18,100,100,35,nut);b(0,0,35,100,20,100,clay)
  b(0,20,35,100,100,53,clay);b(12,20,53,88,36,78,linen)
})
living('pouf','Pouf cilindrico',45,45,43,({o})=>{
  o(6,6,0,94,94,12,nut);o(0,0,12,100,100,76,sea);o(1,1,76,99,99,100,blue)
})
living('pouf-baule','Pouf contenitore',85,53,42,({b,legs})=>{
  legs(12,oak);b(1,1,12,99,99,76,clay);b(0,0,76,100,100,100,linen);b(41,99,57,59,100,72,nut)
})
living('tavolino','Tavolino con ripiano',110,65,41,({b})=>{
  both(i=>b(i*94,0,0,i*94+6,100,92,nut))
  b(6,0,17,94,100,25,oak);b(0,0,92,100,100,100,glass)
})
living('tavolino-tondo','Tavolino a calice',73,73,43,({o})=>{
  o(14,14,0,86,86,7,iron);o(42,42,7,58,58,91,steel);o(0,0,91,100,100,100,stone)
})
living('tavolini-nido','Tavolini a nido',116,50,48,({b})=>{
  both(i=>{
    const a=53*i,h=93-23*i
    b(a,0,h,a+47,100,h+7,oak)
    both(j=>b(a+43*j,0,0,a+43*j+4,100,h,iron))
  })
})
living('mobile-tv','Mobile TV con vani aperti',185,45,49,({b,fronts})=>{
  b(3,3,0,97,84,9,nut);b(0,0,9,100,96,15,oak);b(0,0,94,100,96,100,oak)
  both(i=>{b(i*69,0,15,i*69+31,91,94,nut);fronts(i*69,i*69+31,15,94,1,1,linen)})
  b(31,0,51,69,96,57,oak)
})
function screen(b,u,U){
  b(0,0,u,100,76,U,ink);b(1,76,u+1,99,100,U-1,slate)
}
living('tv-parete','Televisore a parete',124,6,71,({b})=>screen(b,0,100),85)
living('parete-tv','Parete attrezzata con TV',295,49,201,({b,fronts})=>{
  b(0,0,0,100,91,22,nut);fronts(0,100,0,22,4,1,linen)
  b(0,0,22,23,81,100,oak);seq(4,i=>b(2,81,25+i*19,21,82,41+i*19,nut))
  b(35,0,36,86,14,79,ink);b(36,14,37,85,16,78,slate)
  b(28,0,91,100,64,94,oak)
})
living('madia','Madia su piedini',160,48,84,({b,fronts,legs},n)=>{
  legs(21,iron,4);b(0,0,21,100,91,100,oak);fronts(0,100,21,100,n,1,sea)
},0,['Ante',3,2,6])
living('vetrina','Vetrina con basamento',100,44,190,({b,cabinet},n)=>{
  cabinet(25,2,1,nut)
  both(i=>b(i*96,0,25,i*96+4,97,100,nut))
  b(4,0,98,96,97,100,nut);b(4,0,25,96,5,98,oak)
  seq(n,i=>b(4,5,30+i*65/n,96,88,31+i*65/n,glass))
  both(i=>b(4+i*46,88,25,49+i*46,94,98,glass))
},0,['Ripiani',4,2,7])
living('camino','Camino con cornice',135,49,124,({b})=>{
  b(0,0,0,100,100,10,stone);b(0,0,90,100,100,100,stone)
  both(i=>b(4+77*i,0,10,19+77*i,92,90,white))
  b(19,0,10,81,15,90,ink);seq(3,i=>b(25+i*18,16,10,39+i*18,74,20,nut))
})
living('stufa','Stufa a pellet',49,56,108,({b})=>{
  b(0,0,0,100,88,100,iron);b(7,88,29,93,95,84,steel);b(12,95,33,88,100,81,ink)
  seq(4,i=>b(10,88,6+i*5,90,95,8+i*5,slate));b(34,88,90,66,100,96,chrome)
})
living('tappeto','Tappeto con bordo',230,160,2,({b})=>{
  b(0,0,0,100,100,95,clay);b(6,7,95,94,93,100,linen)
})
living('piantana','Lampada da terra',43,43,168,({o})=>{
  o(15,15,0,85,85,3,steel);o(47,47,3,53,53,81,iron);o(0,0,81,100,100,100,light)
})

living('divano-curvo','Divano modulare con schienale curvo',235,104,80,({b,loft},n)=>{
  b(7,10,0,93,88,10,nut,rounded(5,14))
  b(0,0,10,100,99,31,sage,rounded(12,26))
  both(i=>loft(i*89,12,11+i*89,94,sage,rounded(45,16),[[31,.87],[42],[72],[76,.87]]))
  seq(n,i=>{
    const x=11+i*78/n,dx=78/n
    loft(x+.2,0,x+dx-.2,32,sage,rounded(17,30),[[31,.88,6],[82],[100,.85,-4]])
    loft(x+.2,32,x+dx-.2,100,linen,rounded(12,15),[[31,.91],[35],[51],[56,.9]])
  })
},0,['Sedute',3,2,5])
living('poltrona-girevole','Poltrona girevole a pozzetto',84,79,79,({o,b,loft})=>{
  o(14,12,0,86,88,5,graphite);o(42,40,5,58,56,28,steel)
  loft(0,0,100,100,clay,rounded(29,31),[[28,.76],[41]])
  const shell=[[0,69],[0,28],[4,14],[15,4],[32,0],[68,0],[85,4],[96,14],[100,28],[100,69],
    [97,74],[89,74],[86,69],[86,32],[81,22],[69,18],[31,18],[19,22],[14,32],[14,69],[11,74],[3,74]]
  b(0,0,41,100,100,76,clay,shell)
  loft(1,0,99,23,clay,rounded(29,37),[[76],[94,.96],[100,.78,-8]])
  loft(14,19,86,100,sand,rounded(26,22),[[41,.89],[47],[55],[58,.88]])
})
living('libreria-bifacciale','Libreria bifacciale con vani sfalsati',174,38,195,({b},n)=>{
  const gap=98/n
  seq(n+1,i=>b(0,0,gap*i,100,100,gap*i+2,oak))
  seq(n,i=>{
    const z=gap*i+2,Z=gap*(i+1),x=i%2?54:15
    b(x,0,z,x+2,100,Z,nut);b(x+29,0,z,x+31,100,Z,nut)
    b(x+2,42,z,x+29,48,Z,i%2?sage:linen)
    both(j=>b(94-x,j*82+5,z,96-x,j*82+13,Z,graphite))
  })
},0,['File di vani',5,3,7])
living('mobile-bar','Mobile bar con portabottiglie',117,49,126,({b,o,legs,fronts})=>{
  legs(13,graphite,4)
  b(0,0,13,100,91,47,nut);fronts(0,100,13,47,2,1,sage)
  b(0,0,47,100,100,50,marble);b(0,0,50,100,6,97,nut)
  both(i=>b(i*97,6,50,i*97+3,96,97,nut))
  b(0,0,97,100,100,100,nut);b(60,6,50,63,96,97,oak)
  both(i=>{
    b(63,6,64+i*16,97,96,67+i*16,oak)
    b(73+i*12,6,50,75+i*12,96,64,oak)
    b(73+i*12,6,67,75+i*12,96,80,oak)
  })
  b(3,6,82,60,90,84,crystal)
  seq(3,i=>{
    const x=10+i*13
    o(x,27,50,x+8,46,68,i===1?brass:sea)
    o(x+2.5,33,68,x+5.5,40,75,graphite)
  })
})

const bed=(...args)=>add('Camera',...args)
function mattress(b,u,U,count=1){
  const k=U-u
  b(0,0,u,100,100,u+k*.55,white);b(0,30,u+k*.55,100,100,u+k*.83,blue)
  seq(count,i=>b(4+i*100/count,3,u+k*.55,(i+1)*100/count-4,25,U,linen))
}
bed('letto-singolo','Letto singolo con cassettoni',96,206,64,({b,legs})=>{
  legs(8,nut);b(0,0,8,96,100,51,oak)
  both(i=>{b(96,1+i*50,10,99,49+i*50,49,white);b(99,18+i*50,35,100,32+i*50,40,steel)})
  mattress(b,51,100)
})
bed('letto-castello','Letto a castello',106,208,180,({b})=>{
  both(i=>both(j=>b(i*94,j*96,0,i*94+6,j*96+4,100,oak)))
  both(i=>{
    b(6,0,10+i*58,94,100,14+i*58,nut);b(6,2,14+i*58,94,98,22+i*58,white)
    b(0,4,84+i*11,6,96,88+i*11,oak);b(94,4,84+i*11,100,71,88+i*11,oak)
  })
  b(94,71,0,100,74,100,nut);seq(6,i=>b(94,74,10+i*12,100,96,12+i*12,nut))
})
bed('letto-baldacchino','Letto a baldacchino',184,218,222,({b})=>{
  both(i=>both(j=>b(i*97,j*97,0,i*97+3,j*97+3,100,nut)))
  both(i=>{b(3,i*97,97,97,3+i*97,100,nut);b(i*97,3,97,i*97+3,97,100,nut)})
  b(3,0,11,97,100,15,oak);b(3,3,15,97,97,23,linen)
  both(i=>b(8+47*i,8,23,45+47*i,25,29,white));b(3,30,23,97,97,25,sea)
})
bed('letto-futon','Letto a piattaforma',162,203,32,({b})=>{
  b(6,6,0,94,94,23,nut);b(0,0,23,100,100,36,oak);mattress(b,36,100,2)
})
bed('materasso','Materasso con cuscini',157,197,35,({b})=>mattress(b,0,100,2),28)
bed('lettino','Lettino con sponde',74,136,92,({b},n)=>{
  both(i=>b(0,94*i,0,100,6+94*i,100,white))
  b(0,6,24,100,94,30,oak);b(6,6,30,94,94,45,linen)
  both(i=>{
    b(i*94,6,94,i*94+6,94,100,oak)
    seq(n,j=>b(i*94,9+80*j/(n-1),30,i*94+6,11+80*j/(n-1),94,white))
  })
},0,['Listelli per lato',14,6,20])
bed('comodino','Comodino con vano',50,41,51,({b,cabinet})=>{
  cabinet(52,1,1,linen);both(i=>b(i*94,0,52,i*94+6,94,93,nut));b(0,0,93,100,96,100,oak)
})
bed('comodino-muro','Comodino sospeso',46,35,19,({b,fronts})=>{
  b(0,0,0,100,91,100,nut);fronts(0,100,0,100,1,1,oak)
},37)
bed('como','Comò a cassetti',123,52,84,({b,cabinet},n)=>{
  cabinet(95,2,n,linen);b(0,0,95,100,100,100,oak)
},0,['File di cassetti',3,2,5])
bed('settimanale','Settimanale',55,46,132,({b,fronts,legs})=>{
  legs(8,iron);b(0,0,8,100,91,100,nut);fronts(0,100,8,100,1,7,oak)
})
bed('armadio-scorrevole','Armadio scorrevole a specchio',248,67,252,({b},n)=>{
  b(0,0,0,100,87,100,nut)
  seq(n,i=>{
    const a=i*100/n,c=(i+1)*100/n,r=i%2?95:92
    b(a,87,1,c,r,99,i%2?glass:oak);b(c-2,r,12,c-1,100,90,chrome)
  })
},0,['Pannelli',3,2,6])
bed('cabina','Cabina armadio aperta',176,61,239,({b},n)=>{
  b(0,0,0,100,4,100,linen);seq(3,i=>b(i*49,4,0,2+i*49,100,100,oak))
  b(2,4,78,49,100,80,oak);b(2,48,70,49,53,72,steel)
  seq(n+1,i=>b(51,4,i*98/n,98,100,i*98/n+2,oak));b(2,4,5,49,100,7,oak)
},0,['Vani laterali',5,3,8])
bed('toeletta','Toeletta con specchio',107,48,149,({b,disc,fronts})=>{
  both(i=>b(i*96,0,0,4+i*96,88,40,nut));b(0,0,40,100,91,52,oak);fronts(0,100,40,52,2,1,linen)
  disc(17,0,52,83,9,100,iron);disc(19,9,54,81,11,98,glass)
})
bed('panca-letto','Panca imbottita da fondo letto',132,42,46,({b,legs})=>{
  legs(65,oak,5);b(0,0,65,100,100,78,nut);both(i=>b(50*i,0,78,49+i*51,100,100,sea))
})
bed('testiera','Testiera a pannelli',192,10,117,({b},n)=>{
  b(0,0,0,100,29,100,nut)
  seq(n,i=>b(1+i*100/n,29,3,(i+1)*100/n-1,100,98,clay))
},0,['Pannelli',6,2,12])

bed('letto-imbottito','Letto matrimoniale con testiera imbottita',190,220,112,({b,loft},n)=>{
  b(7,9,0,93,92,12,nut,rounded(4,4))
  b(1,6,12,99,100,32,clay,rounded(5,4))
  b(0,0,0,100,2,96,nut)
  seq(n,i=>b(i*100/n+.2,2,6,(i+1)*100/n-.2,6,100,sand,rounded(13,30)))
  loft(4,7,96,97,white,rounded(5,4),[[32],[50],[51,.98]])
  b(3,33,51,97,99,57,sage,rounded(6,7))
  b(3,33,57,97,43,59,linen,rounded(4,28))
  both(i=>loft(8+i*44,10,48+i*44,30,linen,rounded(17,21),[[51,.86],[57],[63,.73]]))
},0,['Pannelli testiera',7,3,12])
bed('letto-soppalco','Letto a soppalco con scrivania',116,214,199,({b})=>{
  both(i=>both(j=>b(i*80,j*96,0,6+i*80,4+j*96,100,oak)))
  b(0,4,36,86,38,38,nut)
  b(0,4,56,86,17,58,oak)
  b(6,0,76,80,100,79,nut);b(6,2,79,80,98,87,white,rounded(4,3))
  b(8,27,87,78,97,89,sage);b(13,5,87,73,23,93,linen,rounded(12,20))
  both(i=>{
    b(6,96*i,94,80,96*i+4,98,oak);b(0,4,91+i*6,6,96,94+i*6,oak)
    b(80,4,91+i*6,86,72,94+i*6,oak)
    b(86,71+i*25,0,100,74+i*25,100,nut)
  })
  seq(6,i=>b(86,74,12+13*i,100,96,14+13*i,oak))
})
bed('armadio-ponte','Armadio a ponte con vano letto',316,62,254,({b,fronts},n)=>{
  both(i=>{
    const x=80*i
    b(x,0,0,x+20,91,70,nut);fronts(x,x+20,0,70,1,1,sage)
  })
  b(0,0,70,100,91,100,oak);fronts(0,100,70,100,n,1,linen)
  b(20,0,0,80,5,70,oak);b(20,5,49,80,47,51,nut);b(23,32,48,77,39,49,light)
},0,['Ante superiori',5,3,7])

const work=(...args)=>add('Ufficio',...args)
work('scrivania','Scrivania con cassettiera',152,75,76,({b,fronts})=>{
  b(1,3,0,4,94,94,steel);b(4,4,35,69,8,90,linen)
  b(69,0,0,99,91,94,nut);fronts(69,99,3,92,1,3,linen);b(0,0,94,100,100,100,oak)
})
work('scrivania-l','Scrivania a L',178,147,75,({b})=>{
  b(0,0,94,100,100,100,oak,[[0,0],[100,0],[100,46],[41,46],[41,100],[0,100]])
  b(0,95,0,41,98,94,iron);b(95,0,0,98,46,94,iron);b(2,2,0,6,6,94,iron)
})
work('scrivania-regolabile','Scrivania regolabile',146,78,110,({b})=>{
  both(i=>{
    const a=10+i*72
    b(a,5,0,a+8,95,5,iron);b(a,43,5,a+8,57,51,iron);b(a+1,44,51,a+7,56,96,steel)
  })
  b(0,0,96,100,100,100,linen)
})
work('riunioni','Tavolo riunioni ovale',269,119,76,({o})=>{
  both(i=>{o(12+i*54,25,0,34+i*54,75,6,steel);o(19+i*54,40,6,27+i*54,60,93,steel)})
  o(0,0,93,100,100,100,nut)
})
work('reception','Banco reception',212,88,112,({b})=>{
  b(0,0,0,100,11,94,nut);b(0,0,94,100,33,100,stone)
  both(i=>b(i*97,11,0,3+i*97,100,66,oak));b(0,11,66,100,100,70,oak)
})
work('girevole','Sedia girevole con braccioli',68,67,113,({b,o})=>{
  b(0,46,3,100,54,8,iron);b(46,0,3,54,100,8,iron)
  both(i=>{o(i*90,44,0,10+i*90,56,3,ink);o(44,i*90,0,56,10+i*90,3,ink)})
  o(45,45,8,55,55,39,steel);b(10,11,39,90,93,48,slate);b(10,5,48,90,19,100,blue)
  both(i=>{b(11+i*73,43,48,16+i*73,54,60,iron);b(7+i*75,22,60,18+i*75,79,64,ink)})
})
work('panca-attesa','Sedute sala d’attesa',198,62,82,({b},n)=>{
  both(i=>b(7+i*82,12,0,11+i*82,93,42,steel))
  b(0,23,42,100,65,47,iron)
  seq(n,i=>{
    const a=i*100/n,c=(i+1)*100/n
    b(a+1,0,47,c-1,100,55,blue);b(a+1,0,55,c-1,16,100,blue)
  })
},0,['Posti',3,2,7])
work('classificatore','Classificatore a cassetti',48,62,141,({b,fronts},n)=>{
  b(0,0,0,100,91,100,steel);fronts(0,100,0,100,1,n,chrome)
  seq(n,i=>b(31,96,(i+.33)*100/n,69,99,(i+.55)*100/n,linen))
},0,['Cassetti',4,2,6])
work('archivio','Archivio a serranda',123,48,192,({b})=>{
  b(0,0,0,100,93,100,iron)
  seq(12,i=>b(2+8*i,93,5,9.5+8*i,96,98,chrome))
  both(i=>b(45+i*7,96,45,48+i*7,100,58,ink))
})
work('divisorio','Pannello divisorio su piedi',153,39,164,({b})=>{
  both(i=>{b(5+i*83,0,0,12+i*83,100,3,iron);b(i*97,40,3,3+i*97,60,100,steel)})
  b(3,43,10,97,57,99,sea)
})
work('monitor','Monitor con supporto',61,21,49,({b})=>{
  b(24,7,0,76,100,5,steel);b(46,19,5,54,41,30,iron)
  b(0,0,30,100,34,100,ink);b(2,34,33,98,36,98,blue)
},76)
work('stampante','Stampante multifunzione',48,48,37,({b})=>{
  b(0,0,0,100,80,74,linen);b(12,80,33,88,84,66,ink)
  b(15,80,29,85,100,33,steel);b(0,0,74,100,87,83,iron);b(8,3,83,92,77,100,white)
},76)
work('lavagna','Lavagna magnetica',160,10,90,({b})=>{
  b(0,0,2,100,28,100,steel);b(1,28,4,99,39,98,white);b(7,28,0,93,100,3,chrome)
},92)
work('armadietti','Armadietti spogliatoio',129,55,184,({b},n)=>{
  b(0,0,0,100,91,100,iron)
  seq(n,i=>{
    const a=i*100/n,dx=100/n
    b(a+.5,91,4,a+dx-.5,96,99,blue);b(a+dx*.7,96,46,a+dx*.85,100,56,chrome)
    seq(3,j=>b(a+dx*.25,96,87+3*j,a+dx*.75,98,88+3*j,ink))
  })
},0,['Sportelli',3,1,6])

const misc=(...args)=>add('Arredi',...args)
misc('tavolo-ellisse','Tavolo a doppio piedistallo con piano in marmo',198,96,76,({loft,o,b})=>{
  both(i=>{
    const x=18+46*i
    o(x,30,0,x+18,70,4,brass)
    loft(x,30,x+18,70,nut,oval,[[4],[64,.72],[94,.81]])
  })
  b(0,0,94,100,100,100,marble,rounded(24,49))
})
misc('sedia-stecche','Sedia con seduta imbottita e schienale a stecche',48,54,84,({b,o,loft},n)=>{
  both(i=>both(j=>o(6+i*79,8+j*74,0,15+i*79,16+j*74,48,nut)))
  b(0,0,48,100,100,52,oak,rounded(20,16))
  loft(3,20,97,100,sage,rounded(18,18),[[52],[56],[59,.91]])
  seq(n,i=>{
    const x=10+i*80/(n-1)
    o(x-3,6,52,x+3,13,90,oak)
  })
  b(0,0,90,100,18,100,nut,rounded(7,32))
},0,['Stecche',6,3,9])
misc('tavolo-rotondo','Tavolo da pranzo rotondo',118,118,76,({o})=>{
  o(20,20,0,80,80,7,steel);o(37,37,7,63,63,93,nut);o(0,0,93,100,100,100,oak)
})
misc('sgabello','Sgabello da bar',43,43,75,({o,b})=>{
  o(0,0,0,100,100,5,iron);o(42,42,5,58,58,90,steel)
  b(30,58,30,70,89,34,steel);o(2,2,90,98,98,100,oak)
})
misc('panca','Panca con schienale',165,54,85,({b,legs})=>{
  legs(45,nut);seq(4,i=>b(0,i*26,45,100,i*26+22,51,oak))
  both(i=>{b(6+i*83,0,51,11+i*83,7,100,nut);b(0,7,62+i*20,100,14,79+i*20,oak)})
})
misc('consolle','Consolle da ingresso',119,35,84,({b,legs,fronts})=>{
  legs(74,iron,4);b(0,0,74,100,91,95,nut);fronts(0,100,74,95,2,1,oak)
  b(0,0,95,100,100,100,stone)
})
misc('scarpiera','Scarpiera a ribalta',84,25,128,({b},n)=>{
  b(0,0,0,100,86,100,oak)
  seq(n,i=>{
    const k=100/n
    b(1,86,i*k+1,99,96,(i+1)*k-1,white);b(35,96,(i+.8)*k,65,100,(i+.87)*k,steel)
  })
},0,['Ribalte',3,2,5])
misc('appendiabiti','Appendiabiti a colonna',48,48,175,({o,b})=>{
  o(0,0,0,100,100,5,iron);o(44,44,5,56,56,100,oak)
  both(i=>{
    b(i*56,46,81,i*56+44,54,84,nut);b(i*92,46,84,i*92+8,54,90,nut)
    b(46,i*56,90,54,i*56+44,93,oak);b(46,i*92,93,54,i*92+8,99,oak)
  })
})
misc('ingresso','Mobile ingresso con attaccapanni',105,42,191,({b,cabinet})=>{
  cabinet(23,2,1,white);b(0,0,23,100,9,97,oak);b(0,0,97,100,77,100,nut)
  b(4,9,33,42,14,90,glass);seq(3,i=>b(50+i*18,9,80,56+i*18,30,84,steel))
})
misc('mensole','Mensole sfalsate',119,29,108,({b},n)=>{
  seq(n,i=>{
    const x=i%2*27,z=i*96/(n-1)
    b(x,0,z,x+73,100,z+4,oak)
  })
},95,['Mensole',4,2,7])
misc('orologio','Orologio da parete',40,5,40,({b,disc})=>{
  disc(0,0,0,100,64,100,iron);disc(4,64,4,96,84,96,linen)
  b(47,84,48,52,93,86,steel);b(45,93,48,78,100,52,ink)
},152)
misc('sospensione','Lampada a sospensione',50,50,68,({o})=>{
  o(0,0,0,100,100,24,light);o(16,16,24,84,84,41,clay)
  o(49,49,41,51,51,96,iron);o(33,33,96,67,67,100,steel)
},205)
misc('plafoniera','Plafoniera a binario',122,17,21,({b,o},n)=>{
  b(0,34,85,100,66,100,iron)
  seq(n,i=>{
    const x=6+i*88/(n-1)
    o(x-2,35,61,x+2,65,85,steel);o(x-5,0,9,x+5,100,61,iron);o(x-4,9,0,x+4,91,9,light)
  })
},242,['Faretti',4,2,8])
misc('acquario','Acquario con mobile',103,46,132,({b,cabinet})=>{
  cabinet(53,2,1,slate);b(0,0,53,100,100,56,iron);b(2,2,56,98,98,97,glass);b(0,0,97,100,100,100,iron)
})
