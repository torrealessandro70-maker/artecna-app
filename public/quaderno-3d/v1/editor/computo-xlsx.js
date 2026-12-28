// Foglio OOXML locale. Nessuna macro, risorsa remota o formula importata.
// ZIP senza compressione, adatto alle dimensioni limitate dei modelli.
function zip(files){
  const u=new TextEncoder(),blocks=[]
  const table=Array.from({length:256},(_,i)=>{
    let n=i
    for(let b=0;b<8;b++)n=(n>>>1)^((n&1)?0xedb88320:0)
    return n
  })
  let offset=0
  function write(bytes){blocks.push(bytes);offset+=bytes.length}
  function bits(n,v){
    const bytes=new Uint8Array(n),data=new DataView(bytes.buffer)
    if(n===4)data.setUint32(0,v,true)
    else data.setUint16(0,v,true)
    write(bytes)
  }
  const short=v=>bits(2,v),long=v=>bits(4,v)
  const entries=Object.entries(files).map(([key,text])=>{
    const name=u.encode(key),data=u.encode(text)
    let crc=0xffffffff
    for(const byte of data)crc=(crc>>>8)^table[(crc^byte)&255]
    return {name,data,crc:crc^0xffffffff}
  })
  function fields({name,data,crc}){
    short(20);short(0x800);short(0);short(0);short(33)
    long(crc);long(data.length);long(data.length);short(name.length);short(0)
  }
  for(const entry of entries){
    entry.at=offset
    long(0x04034b50);fields(entry);write(entry.name);write(entry.data)
  }
  const start=offset
  for(const entry of entries){
    long(0x02014b50);short(20);fields(entry);short(0);short(0);short(0);long(0);long(entry.at);write(entry.name)
  }
  const size=offset-start
  long(0x06054b50);short(0);short(0);short(entries.length);short(entries.length);long(size);long(start);short(0)
  const bytes=new Uint8Array(offset)
  let pos=0
  for(const block of blocks){bytes.set(block,pos);pos+=block.length}
  return bytes
}

const root='http://schemas.openxmlformats.org/'
const ns=root+'spreadsheetml/2006/main',rel=root+'officeDocument/2006/relationships'
const xml=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const styles='<styleSheet xmlns="'+ns+'">'+
 '<numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00##"/><numFmt numFmtId="165" formatCode="#,##0.00 &quot;€&quot;"/></numFmts>'+
 '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts>'+
 '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+
 '<fill><patternFill patternType="solid"><fgColor rgb="FF13375B"/><bgColor indexed="64"/></patternFill></fill>'+
 '<fill><patternFill patternType="solid"><fgColor rgb="FFEAF4FE"/><bgColor indexed="64"/></patternFill></fill></fills>'+
 '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'+
 '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6">'+
 [[0,0,0],[1,2,0],[0,0,164],[0,3,165],[0,0,165],[1,2,165]].map(([font,fill,format])=>
   '<xf fontId="'+font+'" fillId="'+fill+'" numFmtId="'+format+'" borderId="0" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center"/></xf>').join('')+
 '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'

export function excel(rows){
  const end=rows.length-1
  const descriptionWidth=rows.reduce((width,r)=>Math.max(width,Math.min(110,r[1].length+4)),64)
  const lines=rows.map((row,i)=>{
    const line=i+1
    return '<row r="'+line+'" ht="'+(!i||i===end?25:20)+'" customHeight="1">'+row.map((v,k)=>{
      const address='ABCDEF'[k]+line
      const style=i===0||i===end?(i===end&&k===5?5:1):[0,0,0,2,3,4][k]
      const open='<c r="'+address+'" s="'+style+'"'
      if(typeof v==='string')return open+' t="inlineStr"><is><t>'+xml(v)+'</t></is></c>'
      const value=v===null?'':'<v>'+v+'</v>'
      if(k===5&&end>1){
        const f=i===end?'IF(COUNT(E2:E'+end+')=0,"",SUM(F2:F'+end+'))':'IF(ISNUMBER(E'+line+'),ROUND(D'+line+'*E'+line+',2),"")'
        return open+'><f>'+f+'</f>'+value+'</c>'
      }
      return open+'>'+value+'</c>'
    }).join('')+'</row>'
  }).join('')
  const sheet='<worksheet xmlns="'+ns+'"><dimension ref="A1:F'+rows.length+'"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+
    [15,descriptionWidth,11,15,21,22].map((w,k)=>'<col min="'+(k+1)+'" max="'+(k+1)+'" width="'+w+'" customWidth="1"/>').join('')+
    '</cols><sheetData>'+lines+'</sheetData><pageSetup orientation="landscape" paperSize="9" fitToWidth="1"/></worksheet>'
  const refs=list=>'<Relationships xmlns="'+root+'package/2006/relationships">'+list.map(([type,target],k)=>'<Relationship Id="rId'+(k+1)+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>').join('')+'</Relationships>'
  const types='<Types xmlns="'+root+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
    [['workbook','sheet.main'],['worksheets/sheet1','worksheet'],['styles','styles']].map(([p,t])=>'<Override PartName="/xl/'+p+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.'+t+'+xml"/>').join('')+'</Types>'
  return zip({
    '[Content_Types].xml':types,
    '_rels/.rels':refs([['officeDocument','xl/workbook.xml']]),
    'xl/workbook.xml':'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="Computo" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>',
    'xl/_rels/workbook.xml.rels':refs([['worksheet','worksheets/sheet1.xml'],['styles','styles.xml']]),
    'xl/styles.xml':styles,
    'xl/worksheets/sheet1.xml':sheet
  })
}
