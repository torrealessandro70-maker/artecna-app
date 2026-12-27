import {id} from './geometry.js'

// Le misure sono gli ingombri esterni, in metri. I pezzi sono definiti
// in frazioni del volume, con l'origine al centro della base e fronte +Y.
export const modelliStrutture=[]
const builders=new Map()
function add(cat,code,name,w,d,h,build,repeat,z=0){
  const key='ed-'+code
  const size=(k,title,v)=>[k,title,v,Math.max(.01,Math.floor(v*30)/100),Math.min(20,Math.ceil(v*350)/100)]
  const fields=[size('w','Larghezza',w),size('d','Profondità',d),size('h','Altezza',h)]
  if(repeat)fields.push(['n',...repeat])
  fields.push(['z','Quota di base',z,0,15])
  modelliStrutture.push({key,name,cat,fields})
  builders.set(key,build)
}

const steel='metallo',oak='rovere',wood='noce',white='intonaco',glass='vetro',stone='pietra',concrete='cemento'
const swatches={
  metallo:'#536775',rovere:'#d6aa73',noce:'#975f39',intonaco:'#efece5',
  vetro:'#98cbd9',pietra:'#c8c0b4',cemento:'#adb5bc',marmo:'#dfded8',
  erba:'#749459',tegole:'#bf5c3c',mattone:'#bb785a',
  sole:'#f7bf4b',rosso:'#d7563f',blu:'#337cad',grafite:'#293842',acqua:'#5db8c8',foglie:'#4f8658'
}
const coating={sole:steel,rosso:steel,blu:steel,grafite:steel,acqua:glass,foglie:'erba'}
const each=(n,fn)=>{for(let i=0;i<n;i++)fn(i)}
const both=fn=>{fn(0);fn(1)}
const circle=(x,y,w,d,sides=16)=>Array.from({length:sides},(_,i)=>{
  const t=i*2*Math.PI/sides
  return [x+w*(1+Math.cos(t))/2,y+d*(1+Math.sin(t))/2]
})
export function creaStruttura(key,{w,d,h,z,n}){
  const name=modelliStrutture.find(m=>m.key===key).name
  const items=[]
  const part=(shape,mat)=>items.push({id:id(),label:name,color:swatches[mat],material:coating[mat]||mat,...shape})
  function shell(lower,upper,mat){
    const len=lower.length
    const vertices=[...lower,...upper].map(([a,b,c])=>({x:(a-.5)*w,y:(b-.5)*d,z:z+c*h}))
    const base=lower.map((_,i)=>i)
    const faces=[base.slice().reverse(),base.map(i=>i+len),...base.map(i=>{
      const j=(i+1)%len
      return [i,j,j+len,i+len]
    })]
    part({kind:'mesh',vertices,faces},mat)
  }
  function prism(poly,base,height,mat){
    // I pezzi sottili mantengono lo spessore anche sotto i 2 cm.
    if(height*h<.02){
      shell(poly.map(p=>[...p,base]),poly.map(p=>[...p,base+height]),mat)
    }else{
      const points=poly.map(([a,b])=>({x:(a-.5)*w,y:(b-.5)*d}))
      part({kind:'solid',points,h:height*h,z:z+base*h},mat)
    }
  }
  const box=(x,y,a,l,p,s,m)=>prism([[x,y],[x+l,y],[x+l,y+p],[x,y+p]],a,s,m)
  const cyl=(x,y,a,l,p,s,m,k)=>prism(circle(x,y,l,p,k),a,s,m)
  // Sezione frontale XZ o laterale YZ estrusa lungo il terzo asse.
  const front=(poly,y,p,m)=>shell(poly.map(([u,v])=>[u,y+p,v]),poly.map(([u,v])=>[u,y,v]),m)
  const side=(poly,x,l,m)=>shell(poly.map(([u,v])=>[x,u,v]),poly.map(([u,v])=>[x+l,u,v]),m)
  const disc=(x,y,a,l,p,s,m,k)=>front(circle(x,a,l,s,k),y,p,m)
  builders.get(key)({box,cyl,front,side,disc,shell,prism,n})
  return {name,items}
}

const infisso=(...args)=>add('Infissi',...args)
function frame(box,t,s,bottom,mat){
  both(i=>box(i*(1-t),0,0,t,.8,1,mat))
  box(t,0,1-s,1-2*t,.8,s,mat)
  if(bottom)box(t,0,0,1-2*t,.8,s,mat)
}
function handle(box,x,base,dir){
  box(x-.012,.8,base-.024,.024,.13,.048,steel)
  box(x-(dir<0?.102:.012),.93,base-.008,.114,.07,.016,'grafite')
}
for(const [code,name,leaves,panels,finish] of [
  ['liscia','Porta interna liscia',1,0,oak],
  ['pannelli','Porta a due bugne',1,2,wood],
  ['vetro','Porta con vetro satinato',1,1,white],
  ['inglese','Porta inglesina a riquadri',1,6,white],
  ['doppia','Porta doppia a battente',2,3,wood],
  ['balcone','Portafinestra a due ante',2,1,white],
  ['blindata','Porta blindata con spioncino',1,4,steel],
  ['tagliafuoco','Porta con maniglione antipanico',1,0,'rosso']
]){
  infisso('porta-'+code,name,.91*leaves,.16,2.15,({box,disc})=>{
    const jamb=.065/leaves
    frame(box,jamb,.033,false,finish)
    const span=(1-2*jamb)/leaves
    each(leaves,i=>{
      const x=jamb+i*span
      if(finish===white){
        both(j=>box(x+j*span*.88,.23,0,span*.12,.57,.967,white))
        box(x+.12*span,.23,0,.76*span,.57,.13,white)
        box(x+.12*span,.23,.9,.76*span,.57,.067,white)
        box(x+.12*span,.41,.13,.76*span,.08,.77,glass)
        if(panels===6){
          box(x+.48*span,.49,.13,.04*span,.24,.77,white)
          both(j=>box(x+.12*span,.49,.37+j*.26,.76*span,.24,.022,white))
        }
      }else{
        box(x,.21,0,span,.53,.967,finish)
        each(panels,j=>box(x+.14*span,.74,.08+j*.84/panels,.72*span,.06,.7/panels,finish===steel?'grafite':oak))
        if(finish===steel)disc(.48,.8,.68,.04,.16,.017,'sole')
      }
      if(code==='tagliafuoco')box(.16,.74,.44,.68,.26,.044,'grafite')
      else handle(box,x+span*(i?.067:.93),.48,i?1:-1)
    })
  })
}

for(const [code,name,cols,rows,mat,wide,high] of [
  ['anta','Finestra a un battente',1,1,wood,.75,1.3],
  ['due','Finestra a due battenti',2,1,white,1.3,1.35],
  ['tre','Finestra a tre battenti',3,1,oak,1.8,1.4],
  ['inglese','Finestra inglesina',4,3,white,1.5,1.4],
  ['luce','Finestra con sopraluce',2,2,wood,1.3,1.7],
  ['nastro','Finestra a nastro',5,1,steel,4,.72],
  ['officina','Vetrata industriale',6,4,steel,5.4,3.8],
  ['facciata','Facciata continua a montanti',4,2,'grafite',5.6,5.8],
  ['vasistas','Vasistas con bracci laterali',1,1,white,.85,.58]
]){
  infisso('finestra-'+code,name,wide,code==='vasistas'?.36:.14,high,({box,side})=>{
    const t=.065/cols,s=.057/rows,span=(1-t)/cols
    frame(box,t,s,true,mat)
    each(cols,i=>{
      const x=t+span*i
      if(i)box(x-t,0,s,t,.8,1-2*s,mat)
      if(code==='vasistas'){
        side([[0,s],[.075,s],[.99,1-s],[.915,1-s]],x,span-t,glass)
        both(j=>box(.067+j*.84,0,.66,.026,.81,.04,steel))
        box(.39,.91,.89,.22,.09,.04,steel)
        return
      }
      const step=code==='luce'?.69:(1-s)/rows
      each(rows,j=>{
        if(j)box(x,.05,j*step,span-t,.75,s,mat)
        box(x,.22,j*step+s,span-t,.31,j===rows-1?1-2*s-j*step:step-s,glass)
      })
    })
    if(cols<=3)handle(box,cols===2?.5:1-Math.max(.013,t/2),.45,-1)
    else box(0,.8,0,1,.2,s,steel)
  },null,['officina','facciata'].includes(code)?0:.9)
}

infisso('oblo','Finestra a oblò',.8,.12,.8,({disc})=>{
  disc(0,0,0,1,.65,1,white,32)
  disc(.085,.65,.085,.83,.35,.83,glass,32)
},null,1.2)
infisso('finestra-arco','Finestra ad arco',1.25,.16,1.9,({front,box})=>{
  const arch=(x,r,b)=>[[x,b],[1-x,b],...Array.from({length:17},(_,i)=>[.5+r*Math.cos(i*Math.PI/16),.68+r*.64*Math.sin(i*Math.PI/16)])]
  front(arch(0,.5,0),0,.45,wood)
  front(arch(.064,.436,.05),.45,.28,glass)
  box(.48,.73,.05,.04,.27,.87,wood)
  box(.064,.73,.65,.872,.27,.03,wood)
},null,.75)
infisso('persiana','Persiana a lamelle',.65,.065,1.45,({box,side,n})=>{
  frame(box,.095,.055,true,wood)
  each(n,i=>{
    const b=.055+i*.89/n
    side([[0,b+.45/n],[.9,b],[1,b+.14/n],[.1,b+.59/n]],.095,.81,oak)
  })
},['Lamelle',16,4,36],.9)
infisso('scuro','Scuro a doghe con traversi',.67,.065,1.45,({box,front,n})=>{
  each(n,i=>box(i*.99/n+i*.01/(n-1),0,0,.99/n,.55,1,oak))
  both(i=>box(.025,.55,.08+i*.76,.95,.45,.08,wood))
  front([[.03,.16],[.14,.16],[.97,.84],[.86,.84]],.55,.45,wood)
},['Doghe',6,3,14],.9)
infisso('inferriata','Inferriata di sicurezza',1.35,.085,1.5,({box,n})=>{
  frame(box,.038,.034,true,steel)
  each(n,i=>box(.038+(i+.39)*.924/n,.17,.034,.22*.924/n,.55,.932,'grafite'))
  both(i=>box(.038,.72,.26+i*.46,.924,.28,.022,steel))
},['Barre',10,3,24],.8)
infisso('avvolgibile','Tapparella e cassonetto',1.4,.28,1.8,({box,n})=>{
  box(0,0,.86,1,1,.14,white)
  both(i=>box(i*.965,.1,0,.035,.28,.86,steel))
  each(n,i=>box(.035,.12,.86*i/n,.93,.12,.843/n,stone))
},['Stecche',22,4,42])
infisso('sezionale','Portone sezionale per garage',2.7,.18,2.35,({box,n})=>{
  frame(box,.035,.042,false,'grafite')
  each(n,i=>box(.035,.04,.958*i/n,.93,.68,.947/n,white))
  each(3,i=>box(.08+i*.29,.72,1-1.6/n,.26,.28,.35/n,glass))
},['Pannelli',5,3,10])
infisso('vetrina','Vetrina con ingresso laterale',3.6,.18,2.9,({box})=>{
  frame(box,.025,.035,true,steel)
  box(.025,.2,.035,.61,.29,.93,glass)
  box(.635,0,.035,.02,.8,.93,steel)
  box(.655,.2,.035,.32,.29,.93,glass)
  box(.655,0,.77,.32,.8,.025,steel)
  box(.685,.49,.31,.012,.51,.22,'grafite')
})
infisso('scorrevole','Porta vetrata scorrevole',2.7,.18,2.3,({box})=>{
  both(i=>{
    const x=i*.47,y=i*.5
    both(j=>{box(x+.5*j,y,0,.03,.5,1,steel);box(x+.03,y,.97*j,.47,.5,.03,steel)})
    box(x+.03,y+.19,.03,.47,.08,.94,glass)
  })
})
infisso('davanzale','Davanzale con gocciolatoio',1.45,.36,.055,({side})=>{
  side([[0,.18],[.79,.18],[.79,.35],[.85,.35],[.85,0],[1,0],[1,.77],[0,1]],0,1,'marmo')
},null,.85)
infisso('controtelaio','Controtelaio a scomparsa',1.83,.1,2.18,({box,n})=>{
  both(i=>box(.98*i,0,0,.02,1,.96,steel))
  box(0,0,.96,1,1,.04,steel)
  both(i=>{
    box(.48,.82*i,0,.02,.18,.96,steel)
    each(n,j=>box(.02,.82*i,.96*j/n,.46,.18,.29/n,steel))
  })
},['Traversi',7,3,15])

const scala=(...args)=>add('Scale',...args)
scala('giorno','Scala a giorno con cosciali',.98,3.8,2.85,({box,side,n})=>{
  both(i=>side([[0,1-1/n],[1,0],[1,.54/n],[0,1-.46/n]],i*.945,.055,steel))
  each(n,i=>box(.055,1-(i+1)/n,(i+.78)/n,.89,1/n,.22/n,oak))
},['Gradini',16,4,32])
scala('mensola','Scala a mensola',.92,4.1,2.8,({box,n})=>{
  each(n,i=>{
    box(0,1-(i+1)/n,(i+.68)/n,1,1/n,.32/n,wood)
    box(0,1-(i+1)/n,i/n,.11,1/n,.68/n,steel)
  })
},['Gradini',17,4,32])
scala('elle','Scala a L con pianerottolo',3,3,2.8,({box,n})=>{
  each(n,i=>{
    box(0,1-(i+1)*.65/n,0,.35,.65/n,(i+1)/(2*n+1),stone)
    box(.35+i*.65/n,0,0,.65/n,.35,(i+n+2)/(2*n+1),stone)
  })
  box(0,0,0,.35,.35,(n+1)/(2*n+1),concrete)
},['Gradini per rampa',8,2,16])
scala('ritorno','Scala a U con due rampe',2.2,3.45,3.05,({box,n})=>{
  each(n,i=>{
    box(0,1-(i+1)*.7/n,0,.48,.7/n,(i+1)/(2*n+1),stone)
    box(.52,.3+i*.7/n,(n+i+1)/(2*n+1),.48,.7/n,1/(2*n+1),stone)
  })
  box(0,0,0,1,.3,(n+1)/(2*n+1),concrete)
},['Gradini per rampa',9,2,18])
scala('chiocciola','Scala a chiocciola',1.65,1.65,2.85,({prism,cyl,n})=>{
  cyl(.45,.45,0,.1,.1,1,steel,24)
  const p=(a,r)=>[.5+r*Math.cos(a*2*Math.PI),.5+r*Math.sin(a*2*Math.PI)]
  each(n,i=>{
    const a=i/n,b=(i+1)/n
    const arc=Array.from({length:5},(_,k)=>p(a+k/(4*n),.5))
    prism([p(a,.05),...arc,p(b,.05)],(i+.74)/n,.26/n,oak)
  })
},['Gradini',16,8,32])
scala('pioli','Scala fissa a pioli',.51,.15,3.1,({box,n})=>{
  both(i=>box(i*.93,0,0,.07,1,1,steel))
  each(n,i=>box(.07,.58,(i+.34)/n,.86,.27,.12/n,steel))
},['Pioli',11,3,30])
scala('scala-libro','Scala doppia a libro',.59,1.1,1.9,({box,side,n})=>{
  both(j=>both(i=>{
    const a=j*.94,b=.46+j*.04
    side([[a,0],[a+.06,0],[b+.04,.95],[b,.95]],i*.925,.075,steel)
  }))
  box(0,.41,.95,1,.18,.05,'sole')
  each(n,i=>{
    const u=(i+.5)/n
    box(.075,.88-.45*u,.95*u,.85,.115,.1/n,'grafite')
  })
},['Gradini',6,2,14])
scala('pedana','Rampa con cordoli',1.25,4,.32,({box,side})=>{
  side([[0,0],[1,0],[1,.035],[0,.72]],.055,.89,concrete)
  both(i=>side([[0,0],[1,0],[1,.315],[0,1]],i*.945,.055,stone))
  box(.055,0,.72,.89,.032,.03,'sole')
})
scala('ingresso','Scalinata con tre fronti',2.3,1.35,.51,({box,n})=>{
  each(n,i=>box(.21*i/n,0,i/n,1-.42*i/n,1-.66*i/n,1/n,'marmo'))
},['Gradini',3,2,9])
scala('tribuna','Gradinata con sedute',4.2,2.8,1.5,({box,n})=>{
  each(n,i=>{
    const y=1-(i+1)/n
    box(0,y,0,1,1/n,(i+.83)/n,concrete)
    each(5,j=>box(.02+j*.2,y+.08/n,(i+.83)/n,.16,.45/n,.17/n,wood))
  })
},['File',4,2,10])

const struttura=(...args)=>add('Strutture',...args)
const profiles=[
  ['ipe','Trave in acciaio IPE',.1,.2,[[0,0,1,.055],[.475,.055,.05,.89],[0,.945,1,.055]]],
  ['hea','Trave in acciaio HEA',.2,.19,[[0,0,1,.07],[.48,.07,.04,.86],[0,.93,1,.07]]],
  ['upn','Profilato a U',.075,.2,[[0,0,1,.07],[0,.07,.095,.86],[0,.93,1,.07]]],
  ['elle','Angolare in acciaio',.08,.08,[[0,0,1,.1],[0,.1,.1,.9]]],
  ['t','Profilato a T',.1,.1,[[.46,0,.08,.91],[0,.91,1,.09]]],
  ['zeta','Arcareccio a Z',.14,.18,[[0,0,.52,.04],[.48,.04,.04,.92],[.48,.96,.52,.04]]],
  ['tubo','Tubolare rettangolare',.1,.15,[[0,0,1,.04],[0,.04,.06,.92],[.94,.04,.06,.92],[0,.96,1,.04]]],
  ['c','Canale a C con labbri',.08,.16,[[0,0,1,.036],[0,.036,.072,.928],[0,.964,1,.036],[.928,.036,.072,.1],[.928,.864,.072,.1]]]
]
for(const [id,title,depth,height,parts] of profiles){
  struttura('acciaio-'+id,title,4,depth,height,({box})=>{
    for(const [a,b,c,e] of parts)box(0,a,b,1,c,e,steel)
  })
}
struttura('portale','Portale in cemento armato',4.3,.32,3.3,({box})=>{
  both(i=>box(.92*i,0,0,.08,1,.86,concrete))
  box(0,0,.86,1,1,.14,concrete)
})
struttura('colonna-base','Piantone a H con piastra',.36,.34,3.1,({box,cyl})=>{
  box(0,0,0,1,1,.018,steel)
  both(i=>{
    box(.2,.2+.55*i,.018,.6,.05,.982,steel)
    both(j=>cyl(.06+.8*i,.06+.8*j,.018,.08,.08,.014,'grafite',6))
  })
  box(.48,.25,.018,.04,.5,.982,steel)
})
struttura('plinto','Plinto a gradoni',1.65,1.65,1.15,({box})=>{
  box(0,0,0,1,1,.29,concrete)
  box(.14,.14,.29,.72,.72,.29,concrete)
  box(.31,.31,.58,.38,.38,.42,concrete)
})
struttura('rovescia','Trave rovescia di fondazione',5,.9,.82,({box})=>{
  box(0,0,0,1,1,.32,concrete)
  box(0,.32,.32,1,.36,.68,concrete)
})
struttura('sostegno','Muro di sostegno con piede',4.5,1.65,2.45,({box,side})=>{
  box(0,0,0,1,1,.14,concrete)
  side([[.53,.14],[.75,.14],[.66,1],[.53,1]],0,1,concrete)
})
struttura('contrafforti','Parete con contrafforti',5,1.2,2.75,({box,side,n})=>{
  box(0,0,0,1,.2,1,concrete)
  each(n,i=>side([[.2,0],[1,0],[.2,.93]],(i+.36)/n,.28/n,concrete))
},['Contrafforti',3,2,8])
struttura('capriata','Capriata in legno',5.8,.22,1.5,({box,front})=>{
  box(0,0,0,1,1,.115,wood)
  front([[0,.115],[.083,.115],[.5,.87],[.5,1]],0,1,oak)
  front([[.5,.87],[.917,.115],[1,.115],[.5,1]],0,1,oak)
  box(.483,.12,.115,.034,.76,.73,wood)
  front([[.254,.4],[.282,.45],[.483,.2],[.483,.115]],.12,.76,wood)
  front([[.517,.115],[.517,.2],[.718,.45],[.746,.4]],.12,.76,wood)
})
struttura('traliccio','Trave reticolare Warren',6,.22,.85,({box,front,n})=>{
  both(i=>box(0,0,i*.91,1,1,.09,steel))
  each(n,i=>{
    const a=i/n,b=(i+1)/n,c=.13/n,u=i%2?.91:.09,v=1-u
    front(i%2?[[b-c,v],[b,v],[a+c,u],[a,u]]:[[a,u],[a+c,u],[b,v],[b-c,v]],.15,.7,steel)
  })
},['Diagonali',8,3,20])
struttura('monofalda','Tetto a una falda',5.4,3.7,1.35,({side,box,n})=>{
  side([[0,.88],[1,0],[1,.12],[0,1]],0,1,'tegole')
  each(n,i=>box(i*.94/(n-1),0,0,.06,.045,.84,wood))
},['Montanti',4,2,10])
struttura('padiglione','Tetto a padiglione',7.4,5,1.6,({shell})=>{
  shell([[0,0,0],[1,0,0],[1,1,0],[0,1,0]],[[.32,.48,1],[.68,.48,1],[.68,.52,1],[.32,.52,1]],'tegole')
})
struttura('botte','Copertura a botte',5,7,1.7,({front})=>{
  const arc=(r,i)=>[.5+r*Math.cos(i*Math.PI/16),2*r*Math.sin(i*Math.PI/16)]
  each(16,i=>front([arc(.455,i),arc(.5,i),arc(.5,i+1),arc(.455,i+1)],0,1,steel))
})
struttura('solaio','Solaio in laterocemento',3.6,4,.26,({box,n})=>{
  box(0,0,.81,1,1,.19,concrete)
  each(n,i=>{
    box(i/n,0,0,.23/n,1,.81,concrete)
    box((i+.23)/n,0,.04,.77/n,1,.77,'mattone')
  })
},['Travetti',7,2,18])
struttura('legno','Solaio in legno a vista',3.7,4.4,.28,({box,n})=>{
  box(0,0,.81,1,1,.19,oak)
  each(n,i=>box((i+.38)/n,0,0,.24/n,1,.81,wood))
},['Travi',7,2,16])
struttura('arco','Arco a tutto sesto',2.4,.38,1.2,({front,n})=>{
  const top=Math.sin(Math.floor(n/2)*Math.PI/n)
  const p=(i,r)=>[.5+r*Math.cos(i*Math.PI/n),2*r*Math.sin(i*Math.PI/n)/top]
  each(n,i=>front([p(i,.383),p(i,.5),p(i+1,.5),p(i+1,.383)],0,1,i%2?stone:'mattone'))
},['Conci',12,4,24],2.1)
struttura('coppi','Falda con coppi',2.5,3.4,.93,({side,n})=>{
  side([[0,.8],[1,0],[1,.11],[0,.91]],0,1,'tegole')
  each(n,i=>side([[0,.91],[1,.11],[1,.2],[0,1]],(i+.31)/n,.38/n,'mattone'))
},['File',12,3,28])
struttura('comignolo','Comignolo a cappello',.6,.6,1,({box})=>{
  box(.12,.12,0,.76,.76,.65,'mattone')
  box(.065,.065,.65,.87,.87,.065,concrete)
  both(i=>both(j=>box(.14+.58*i,.14+.58*j,.715,.14,.14,.19,'mattone')))
  box(0,0,.905,1,1,.095,concrete)
})

const fuori=(...args)=>add('Esterni',...args)
function posts(box,t,p,base,height,m){
  both(i=>both(j=>box(i*(1-t),j*(1-p),base,t,p,height,m)))
}
fuori('pergola','Pergola frangisole',3.6,3,2.7,({box,n})=>{
  posts(box,.04,.05,0,.85,wood)
  both(i=>box(i*.96,0,.85,.04,1,.08,wood))
  each(n,i=>box(0,i*.96/(n-1),.93,1,.04,.07,oak))
},['Listelli',9,3,22])
fuori('gazebo','Gazebo con tetto a piramide',3,3,3.2,({box,shell})=>{
  posts(box,.043,.043,0,.72,wood)
  box(0,0,.72,1,1,.04,oak)
  shell([[0,0,.76],[1,0,.76],[1,1,.76],[0,1,.76]],[[.48,.48,1],[.52,.48,1],[.52,.52,1],[.48,.52,1]],'tegole')
})
fuori('carport','Posto auto coperto',3,5.4,2.8,({box,front})=>{
  both(i=>each(3,j=>box(.94*i,.47*j,0,.06,.06,i?.925:.814,steel)))
  front([[0,.814],[1,.93],[1,1],[0,.884]],0,1,'grafite')
})
fuori('pensilina','Pensilina su mensole',1.8,1,.48,({side,box})=>{
  both(i=>{
    const a=.06+i*.85
    box(a,0,0,.07,.07,.91,steel)
    side([[.07,.03],[.82,.645],[.82,.733],[.07,.135]],a,.07,steel)
  })
  side([[0,.926],[1,.69],[1,.764],[0,1]],0,1,glass)
},null,2.2)
fuori('tenda','Tenda da sole a righe',3.4,2.25,.84,({side,box,n})=>{
  each(n,i=>{
    const m=i%2?white:'rosso'
    side([[0,.95],[1,.22],[1,.27],[0,1]],i/n,1/n,m)
    box(i/n,.99,0,1/n,.01,.22,m)
  })
},['Teli',11,3,24],2.2)
fuori('recinzione','Recinzione a barre verticali',2,.095,1.35,({box,n})=>{
  both(i=>box(i*.965,0,0,.035,1,1,steel))
  both(i=>box(.035,0,.095+.77*i,.93,.43,.04,steel))
  each(n,i=>box(.035+(i+.39)*.93/n,.43,.035,.22*.93/n,.37,.93,'grafite'))
},['Barre',14,4,30])
fuori('cancello','Cancello a due battenti',3.6,.18,1.8,({box,n})=>{
  both(i=>{
    const x=i*.51
    both(j=>box(x+.46*j,0,0,.03,1,1,steel))
    both(j=>box(x+.03,0,.105+j*.75,.43,.39,.045,steel))
    each(n,j=>box(x+.03+(j+.1)*.43/n,.39,.035,.8*.43/n,.47,.93,wood))
  })
},['Doghe per anta',9,3,16])
fuori('palizzata','Staccionata in legno',2.4,.12,1.05,({box,front,n})=>{
  both(i=>box(0,0,.16+.52*i,1,.49,.11,wood))
  each(n,i=>{
    const x=(i+.085)/n
    front([[x,0],[x+.83/n,0],[x+.83/n,.89],[x+.415/n,1],[x,.89]],.49,.51,oak)
  })
},['Pali',10,3,25])
fuori('balaustra','Balaustra in vetro',2.8,.14,1.1,({box,n})=>{
  box(0,0,0,1,1,.12,steel)
  each(n,i=>box((i+.011)/n,.43,.12,.978/n,.14,.83,glass))
  box(0,.27,.95,1,.46,.05,'grafite')
},['Lastre',3,1,8])
fuori('frangivista','Frangivista a listelli',1.8,.1,1.8,({box,n})=>{
  both(i=>box(.95*i,0,0,.05,1,1,steel))
  each(n,i=>box(.05,.3,i/n,.9,.45,.83/n,oak))
},['Listelli',15,3,28])
fuori('vasca','Piscina interrata con bordo',7,3.5,1.45,({box})=>{
  box(0,0,0,1,1,.09,concrete)
  both(i=>{
    box(i*.959,0,.09,.041,1,.91,'marmo')
    box(.041,i*.918,.09,.918,.082,.91,'marmo')
  })
  box(.041,.082,.09,.918,.836,.81,'acqua')
})
fuori('fontana','Fontana circolare',1.9,1.9,1.1,({cyl})=>{
  cyl(0,0,0,1,1,.29,stone,24)
  cyl(.06,.06,.29,.88,.88,.045,'acqua',24)
  cyl(.42,.42,.335,.16,.16,.37,stone)
  cyl(.27,.27,.705,.46,.46,.1,'marmo')
  cyl(.453,.453,.805,.094,.094,.195,stone)
})
fuori('panca','Panchina da giardino',1.7,.58,.84,({box})=>{
  both(i=>box(.12+.68*i,0,0,.08,1,.46,steel))
  each(4,i=>box(0,.253*i,.46,1,.241,.07,oak))
  both(i=>box(.12+.68*i,0,.53,.08,.08,.47,steel))
  both(i=>box(0,.08,.655+i*.185,1,.081,.16,oak))
})
fuori('fioriera','Fioriera con siepe',1.45,.42,1.1,({box,cyl,n})=>{
  box(0,0,0,1,1,.42,'mattone')
  box(.02,.07,.42,.96,.86,.032,wood)
  each(n,i=>cyl((i+.035)/n,.1,.452,.93/n,.8,i%2?.46:.548,'foglie',8))
},['Piante',4,2,9])
fuori('olivo','Albero a chioma larga',3.6,3.35,4.2,({cyl})=>{
  cyl(.45,.45,0,.1,.1,.55,wood)
  cyl(.09,.1,.46,.82,.8,.17,'foglie',12)
  cyl(0,0,.63,1,1,.19,'erba',12)
  cyl(.17,.18,.82,.66,.64,.18,'foglie',12)
})
fuori('cipresso','Albero conico',1.35,1.35,4.8,({cyl,shell})=>{
  cyl(.44,.44,0,.12,.12,.19,wood)
  each(3,i=>{
    const start=i*.11,b=.19+i*.27
    shell(circle(start,start,1-2*start,1-2*start,12).map(p=>[...p,b]),
      circle(.47,.47,.06,.06,12).map(p=>[...p,b+.27]),i%2?'erba':'foglie')
  })
})
fuori('lampione','Lampione a braccio',1.25,.45,4.8,({cyl,box})=>{
  cyl(0,.1,0,.25,.8,.11,'grafite')
  cyl(.065,.345,.11,.12,.31,.89,steel)
  box(.185,.395,.956,.815,.21,.03,steel)
  box(.5,0,.922,.5,1,.034,'grafite')
  box(.55,.1,.909,.4,.8,.013,'sole')
})
fuori('dissuasore','Dissuasore con fascia',.18,.18,.75,({cyl})=>{
  cyl(0,0,0,1,1,.075,'grafite')
  cyl(.12,.12,.075,.76,.76,.675,steel)
  cyl(.12,.12,.75,.76,.76,.115,'sole')
  cyl(.12,.12,.865,.76,.76,.135,steel)
})
fuori('ombrellone','Ombrellone con basamento',2.6,2.6,2.45,({cyl,shell})=>{
  cyl(.37,.37,0,.26,.26,.05,stone)
  cyl(.488,.488,.05,.024,.024,.75,oak)
  shell(circle(0,0,1,1,8).map(p=>[...p,.8]),circle(.47,.47,.06,.06,8).map(p=>[...p,1]),white)
})
fuori('griglia','Griglia carrabile',.6,.6,.055,({box,n})=>{
  both(i=>box(i*.94,0,0,.06,1,1,steel))
  both(i=>box(.06,i*.94,0,.88,.06,1,steel))
  each(n,i=>box(.06+(i+.21)*.88/n,.06,.2,.58*.88/n,.88,.8,'grafite'))
},['Barre',10,3,24])
fuori('marciapiede','Marciapiede con cordolo',3,1.2,.19,({box,n})=>{
  box(0,0,0,1,1,.6,concrete)
  box(0,0,.6,1,.855,.35,stone)
  each(n,i=>box(i/n,.86,.6,.995/n,.14,.4,'marmo'))
},['Cordoli',3,1,10])

const impianto=(...args)=>add('Impianti',...args)
impianto('radiatore','Radiatore a elementi',.96,.14,.73,({box,n})=>{
  both(i=>box(0,0,.095+.74*i,1,.36,.07,steel))
  each(n,i=>box((i+.08)/n,.36,0,.84/n,.64,1,white))
},['Elementi',12,3,30],.1)
impianto('scaldasalviette','Scaldasalviette',.55,.085,1.15,({box,n})=>{
  both(i=>box(.925*i,0,0,.075,1,1,white))
  both(i=>each(n,j=>box(.075,.35,.04+.54*i+.4*j/n,.85,.41,.19/n,white)))
},['Tubi per gruppo',8,3,17],.25)
impianto('split','Climatizzatore a parete',.91,.225,.32,({box})=>{
  box(0,0,0,1,.94,1,white)
  box(.065,.94,.06,.87,.06,.16,'grafite')
  box(.815,.94,.34,.094,.06,.069,'blu')
},null,2.2)
impianto('motore','Unità esterna per climatizzatore',.9,.37,.68,({box,disc})=>{
  both(i=>box(.09+.71*i,0,0,.11,.92,.075,steel))
  box(0,0,.075,1,.88,.925,white)
  disc(.045,.88,.13,.61,.05,.8,'grafite',24)
  disc(.28,.93,.46,.139,.07,.156,steel)
  each(5,i=>box(.75,.88,.2+i*.13,.19,.04,.05,steel))
})
impianto('boiler','Scaldacqua verticale',.48,.5,.92,({cyl,box})=>{
  cyl(0,0,.09,1,.93,.91,white,24)
  both(i=>cyl(.32+.28*i,.43,0,.075,.075,.09,i?'rosso':'blu'))
  box(.409,.919,.24,.182,.081,.094,steel)
},null,1.45)
impianto('caldaia','Caldaia murale',.46,.35,.9,({box,cyl})=>{
  box(0,0,.09,1,.96,.815,white)
  cyl(.37,.25,.905,.26,.34,.095,steel)
  each(5,i=>cyl(.15+.16*i,.26,0,.055,.075,.09,steel))
  box(.14,.96,.18,.72,.04,.115,'grafite')
},null,1.3)
impianto('accumulo','Serbatoio con coibentazione',.91,.96,2,({cyl,box})=>{
  cyl(0,0,0,1,.91,1,'blu',24)
  each(3,i=>box(.46,.901,.15+i*.307,.08,.099,.042,i===2?'rosso':steel))
})
impianto('fotovoltaico','Modulo fotovoltaico',1.13,1.72,.04,({box,n})=>{
  box(0,0,0,1,1,.85,steel)
  each(6,i=>each(n,j=>box(.022+.16*i,.015+.97*j/n,.85,.154,.94/n,.15,'blu')))
},['File di celle',10,3,16])
impianto('solare','Collettore solare inclinato',1.4,2.05,1.15,({box,side})=>{
  both(i=>box(i*.96,0,0,.04,.035,.91,steel))
  side([[0,.915],[1,0],[1,.085],[0,1]],0,1,'grafite')
  each(8,i=>side([[.04,.9634],[.97,.11245],[.97,.12745],[.04,.9784]],.02+.12*i,.11,'blu'))
})
impianto('quadretto','Quadro elettrico da parete',.48,.15,.65,({box,n})=>{
  box(0,0,0,1,.82,1,white)
  each(n,i=>{
    const z=(i+.18)/n
    box(.08,.82,z,.84,.065,.66/n,steel)
    each(8,j=>box(.125+j*.095,.885,z+.09/n,.072,.115,.47/n,'grafite'))
  })
},['File',3,1,5],1.2)
impianto('presa','Presa elettrica bipasso',.115,.027,.08,({box,disc})=>{
  box(0,0,0,1,.65,1,white)
  box(.26,.65,.14,.48,.26,.72,steel)
  each(3,i=>disc(.458,.91,.23+i*.215,.084,.09,.116,'grafite',8))
},null,.3)
impianto('interruttori','Placca con interruttori',.118,.029,.082,({box,n})=>{
  box(0,0,0,1,.66,1,white)
  each(n,i=>box(.1+.8*i/n,.66,.14,.74/n,.34,.72,'grafite'))
},['Tasti',3,1,4],1.1)
impianto('videocitofono','Videocitofono',.25,.065,.17,({box,disc})=>{
  box(0,0,0,1,.74,1,white)
  box(.12,.74,.28,.76,.19,.62,'grafite')
  each(4,i=>disc(.17+.195*i,.74,.082,.074,.26,.11,steel))
},null,1.4)
impianto('puntoluce','Plafoniera rotonda',.37,.37,.105,({cyl})=>{
  cyl(0,0,0,1,1,.79,white,24)
  cyl(.08,.08,.79,.84,.84,.21,steel,24)
},null,2.65)
impianto('sospensione','Lampada a sospensione',.46,.46,.76,({cyl,shell})=>{
  cyl(.4,.4,.95,.2,.2,.05,steel)
  cyl(.49,.49,.35,.02,.02,.6,'grafite')
  shell(circle(0,0,1,1).map(p=>[...p,0]),circle(.4,.4,.2,.2).map(p=>[...p,.35]),'sole')
},null,1.99)
impianto('bocchetta','Bocchetta di aerazione',.61,.12,.24,({box,n})=>{
  frame(box,.05,.1,true,white)
  each(n,i=>box(.05,.17,.1+.8*i/n,.9,.83,.33/n,steel))
},['Alette',6,2,18],2.1)
impianto('pozzetto','Pozzetto di ispezione',.51,.51,.6,({box})=>{
  box(0,0,0,1,1,.1,concrete)
  both(i=>{
    box(.92*i,0,.1,.08,1,.79,concrete)
    box(.08,.92*i,.1,.84,.08,.79,concrete)
  })
  box(0,0,.89,1,1,.09,steel)
  each(4,i=>box(.12,.18+.18*i,.98,.76,.075,.02,'grafite'))
})
impianto('idrante','Cassetta antincendio',.68,.22,.69,({box,disc})=>{
  box(0,0,0,1,.73,1,'rosso')
  disc(.1,.73,.11,.8,.18,.78,white,24)
  disc(.4,.91,.4,.2,.09,.2,'rosso')
},null,.8)

const cantiere=(...args)=>add('Cantiere',...args)
cantiere('ponteggio','Ponteggio a telai',1.8,1.05,4.2,({box,front,n})=>{
  posts(box,.026,.046,0,1,steel)
  each(n,i=>{
    const b=i/n
    box(0,.046,b+.52/n,1,.908,.05/n,wood)
    both(j=>box(.026,.954,b+(.73+j*.23)/n,.948,.046,.026/n,steel))
    front([[.026,b+.04/n],[.073,b+.04/n],[.974,b+.48/n],[.927,b+.48/n]],.954,.046,steel)
  })
},['Impalcati',2,1,6])
cantiere('trabattello','Trabattello su ruote',1.72,.88,2.7,({box,disc,n})=>{
  both(i=>both(j=>{
    disc(.89*i,.9*j,0,.11,.1,.07,'grafite')
    box(.036+.89*i,.036+.89*j,.07,.038,.038,.93,steel)
  }))
  both(i=>each(n,j=>box(.036+.89*i,.074,.1+.85*j/n,.038,.852,.012,steel)))
  box(.074,0,.62,.852,1,.02,oak)
  both(i=>both(j=>box(.074,.036+.89*i,.81+.162*j,.852,.038,.025,steel)))
},['Pioli',10,3,18])
cantiere('cavalletto','Cavalletto da muratore',1.12,.59,.98,({box,side})=>{
  both(i=>{
    side([[0,0],[.09,0],[.5,.9],[.41,.9]],.08+.76*i,.08,steel)
    side([[.91,0],[1,0],[.59,.9],[.5,.9]],.08+.76*i,.08,steel)
    box(.08+.76*i,.19,.28,.08,.62,.055,steel)
  })
  box(0,.38,.9,1,.24,.1,oak)
})
cantiere('puntello','Puntello telescopico',.19,.19,2.7,({box,cyl})=>{
  both(i=>box(0,0,.99*i,1,1,.01,steel))
  cyl(.29,.29,.01,.42,.42,.52,'rosso')
  cyl(.23,.23,.53,.54,.54,.038,'grafite')
  cyl(.35,.35,.568,.3,.3,.422,steel)
})
cantiere('paletta','Bancale in legno',1.2,.8,.144,({box})=>{
  each(3,i=>{
    box(0,i*.41,0,1,.18,.16,wood)
    each(3,j=>box(.42*j,.41*i,.16,.16,.18,.52,wood))
    box(.42*i,0,.68,.16,1,.16,oak)
  })
  each(5,j=>box(0,.21*j,.84,1,.16,.16,oak))
})
cantiere('laterizi','Pacco di laterizi',1.2,.84,1.16,({box,n})=>{
  each(3,i=>box(0,i*.4,0,1,.2,.11,wood))
  each(n,j=>each(3,i=>both(k=>box(.335*i,.505*k,.11+.89*j/n,.33,.495,.89/n,'mattone'))))
},['Strati',5,1,12])
cantiere('cassone','Cassone per macerie',4.8,2.2,1.35,({box,front,n})=>{
  box(.09,0,0,.82,1,.085,steel)
  both(i=>{
    front([[.09,.085],[.91,.085],[1,1],[0,1]],i*.945,.055,'blu')
    each(n,j=>box(.09+.79*j/(n-1),.055+i*.86,.085,.03,.03,.915,steel))
    box(.09+.78*i,.085,.085,.04,.83,.915,'blu')
  })
},['Rinforzi',5,2,9])
cantiere('carriola','Carriola',1.39,.63,.61,({box,disc,shell,front})=>{
  disc(0,.41,0,.235,.18,.52,'grafite')
  disc(.078,.39,.17,.079,.22,.18,'sole')
  both(i=>{
    front([[.098,.214],[1,.59],[1,.65],[.098,.274]],.29+.37*i,.05,steel)
    box(.655,.29+.37*i,0,.033,.05,.472,steel)
  })
  shell([[.29,.17,.55],[.66,.17,.55],[.66,.83,.55],[.29,.83,.55]],[[.08,0,1],[.73,0,1],[.73,1,1],[.08,1,1]],'sole')
})
cantiere('cono','Cono segnaletico',.39,.39,.55,({box,shell})=>{
  box(0,0,0,1,1,.07,'grafite')
  const ring=i=>circle(.08+.091*i,.08+.091*i,.84-.182*i,.84-.182*i,12).map(p=>[...p,.07+i*.2325])
  each(4,i=>shell(ring(i),ring(i+1),i===2?white:'rosso'))
})
cantiere('transenna','Transenna mobile',2.45,.56,1.1,({box,n})=>{
  both(i=>{
    box(.07+.78*i,0,0,.08,1,.064,'grafite')
    box(.087+.78*i,.43,.064,.046,.14,.936,steel)
  })
  each(n,i=>box(i/n,.57,.7,1/n,.1,.26,i%2?white:'rosso'))
  box(0,.57,.19,1,.1,.108,'rosso')
},['Fasce',9,4,16])
cantiere('barriera','Barriera stradale',2,.52,.79,({side,box})=>{
  side([[0,0],[1,0],[1,.22],[.66,.54],[.6,.98],[.4,.98],[.34,.54],[0,.22]],0,1,'rosso')
  both(i=>box(.19+i*.55,.406,.98,.07,.188,.02,white))
})
cantiere('rete','Recinzione di cantiere',3.5,.55,2,({box,n})=>{
  both(i=>{
    box(i*.9,0,0,.1,1,.08,concrete)
    box(.04+.9*i,.445,.08,.02,.11,.92,steel)
  })
  each(n,i=>box(.06+.88*i/n,.44,.12,.15/n,.04,.87,'rosso'))
  each(7,j=>box(0,.556,.12+j*.14,1,.02,.024,'rosso'))
},['Maglie',20,8,36])
cantiere('container','Container da cantiere',6.06,2.44,2.59,({box,n})=>{
  box(0,0,0,1,.945,1,'blu')
  each(n,i=>box(i/n,.945,.047,.36/n,.055,.906,'blu'))
  both(i=>box(0,.945,.952*i,1,.055,.048,'grafite'))
},['Nervature',22,4,35])
cantiere('baracca','Ufficio prefabbricato',5.5,2.4,2.55,({box})=>{
  box(.015,.025,0,.97,.899,.91,white)
  box(0,0,.91,1,1,.09,'blu')
  box(.09,.924,0,.19,.047,.819,steel)
  box(.237,.971,.401,.016,.029,.048,'sole')
  both(i=>box(.435+i*.22,.924,.36,.21,.076,.409,glass))
})
cantiere('sega','Banco sega con lama',1.26,.78,1.09,({box,disc})=>{
  posts(box,.07,.112,0,.74,'blu')
  box(0,0,.74,1,1,.054,steel)
  disc(.32,.43,.59,.36,.019,.41,'grafite',24)
  box(0,.17,.794,1,.064,.055,'sole')
})
