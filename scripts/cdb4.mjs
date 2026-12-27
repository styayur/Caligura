// Offline CDB v4. Use the same generators, source bytes and settings on both checkouts.
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import m from 'mupdf'
import {paper} from './complex.mjs'
import {specimen} from './specimen.mjs'
import {asian} from './cjk.mjs'
import {scanFixture,words} from './scan-fixture.mjs'

const base=resolve(process.argv[2]||'.')
const {convert,version,inspect,native,recognize,redraw,templates}=await import(pathToFileURL(base+'/sdk.mjs'))
const dir='out/metamorphosis', corpus='.work/cdb4/'+version
for(const path of [dir,corpus])mkdirSync(path,{recursive:true})
const sha=b=>createHash('sha256').update(b).digest('hex')
const [font,serif,japanese,korean]=['MaShanZheng-Regular.ttf','SourceSerif4-Regular.otf','KleeOne-Regular.ttf','NanumPenScript-Regular.ttf'].map(s=>readFileSync('assets/'+s))
const rows=[]
function study(seed,kind){
  const doc=new m.PDFDocument(),ops=[]
  const F=doc.addSimpleFont(new m.Font(['Helvetica','Times-Roman','Times-Italic','Helvetica-Bold'][seed%4]))
  const C=doc.addSimpleFont(new m.Font('Courier'))
  const line=(x,y,text,size=11,key='F')=>ops.push('BT /'+key+' '+size+' Tf '+x+' '+y+' Td ('+text+') Tj ET')
  const topics=['River discharge','Field methods','Precipitation','Coastal drift','Stream profile','Watershed study',
    'Sediment loads','Aquifer depth','Runoff','Station altitude','Irrigation','Valley survey']
  const height=720+seed*12
  line(36,height-55,topics[seed],22)
  const limit=height-100
  if(kind==='table'){
    const n=5+seed*2,columns=3+seed%4
    const h=Math.floor((limit-100)/n)
    ops.push('0.45 w 36 100 '+(columns*86)+' '+(n*h)+' re S')
    for(let j=0;j<columns;j++){
      ops.push((36+j*86)+' 100 m '+(36+j*86)+' '+(100+n*h)+' l S')
      for(let i=0;i<n;i++){
        if(j===0)ops.push('36 '+(100+i*h)+' m '+(36+columns*86)+' '+(100+i*h)+' l S')
        line(42+j*86,100+i*h+6,i===n-1?'Station '+(j+1):j===0?'Day '+(n-i-1):String((i+seed)*(j+17)),10)
      }
    }
  }else if(kind==='equations'){
    for(let i=0;i<5+seed;i++){
      line(44,limit-i*34,'Observation '+(i+1)+'   '+topics[seed])
      line(280,limit-i*34,['F = m a','A = pi r^2','P = V I','rho = m / V'][i%4],12,i%2?'F':'C')
    }
    line(47,80,'sum_mm = samples.reduce',10,'C')
  }else if(kind==='columns'){
    for(let col=0;col<2+seed%2;col++){
      const x=36+col*(seed%2?180:262)
      const notes=['A dry channel at dawn.','Water in the lower field.','Depth in centimetres.','Survey of the east bank.']
      for(let j=0;j<8+seed*2;j++)line(x,limit-j*17,notes[(j+col+seed)%4],10+seed%3)
      line(x,71,'1. Field note '+(col+1),8)
    }
  }else{
    ops.push('q 0.4 0.55 0.32 rg 25 105 535 '+(limit-120)+' re W n')
    for(let i=0;i<12+seed;i++)ops.push('32 '+(120+i*18)+' m 90 300 280 120 '+(260+i*4)+' '+(limit-i*15)+' c S')
    ops.push('Q')
    line(44,94,'Figure '+(seed+1)+'   '+topics[seed],12)
    ops.push('BT /F 10 Tf 0 1 -1 0 560 300 Tm (Distance in metres) Tj ET')
  }
  line(38,36,'Station '+(seed+1)+' / '+kind,9)
  doc.insertPage(-1,doc.addPage([0,0,600,height],kind==='graphics'?90*(seed%4):0,{Font:{F,C}},ops.join('\n')))
  const bytes=doc.saveToBuffer('compress').asUint8Array().slice()
  doc.destroy()
  return bytes
}
const metadata={source:'Caligura original fixture',license:'GPL-3.0-or-later'}
async function record(group,id,bytes,fn,expected='convert',source=metadata){
  const row={group,id,...source,inputSha256:sha(bytes),bytes:bytes.length,expected}
  const start=performance.now()
  try{
    const value=await fn()
    Object.assign(row,value,{outcome:'converted'})
  }catch(e){
    row.outcome='rejected'
    row.reason=e.message
  }
  row.ms=+(performance.now()-start).toFixed(2)
  row.peakRssKiB=process.resourceUsage().maxRSS
  rows.push(row)
  if(row.gateFailure||expected==='reject'&&row.outcome==='converted'||
    expected==='convert'&&row.outcome==='rejected'&&!(id==='cff-print'&&/type 3 fonts/i.test(row.reason)))process.exitCode=1
}
function digital(group,id,input,config={font},expected){
  return record(group,id,input,()=>{
    const start=performance.now()
    const {report:r,pdf}=convert(input,config)
    const conversionMs=+(performance.now()-start).toFixed(2)
    const source=inspect(input),target=inspect(pdf)
    const unicode=source.pages.every((p,i)=>p.value===target.pages[i]?.value)
    const geometry=source.pages.every((p,i)=>JSON.stringify(p.box)===JSON.stringify(target.pages[i]?.box))
    const glyphOrder=source.pages.every((p,i)=>p.glyphs.every((g,j)=>g.code===target.pages[i]?.glyphs[j]?.code))
    const maxShift=Math.max(...r.fidelity.map(p=>p.maxShift))
    const sum=k=>r.fidelity.reduce((a,p)=>a+p[k],0)
    const details={unicode,geometry,glyphOrder,conversionMs,pagesPerSecond:r.pages*1000/conversionMs,
      layers:source.pages.every((p,i)=>p.layers&&JSON.stringify(p.layers)===JSON.stringify(target.pages[i].layers))?true:null,
      searchable:target.pages.every(p=>!!p.value.trim()),pages:r.pages,maxShift,collisions:sum('collisions'),overflow:sum('overflow'),
      graphics:sum('nonTextChanged'),missing:r.missing.length,changed:r.changed,engine:r.engine??'replay',review:r.review}
    if(!unicode||!geometry||!glyphOrder||maxShift>.05||details.graphics||details.overflow||
       r.fidelity.some(p=>p.collisions>5))details.gateFailure=true
    writeFileSync(corpus+'/'+id+'.in.pdf',input)
    writeFileSync(corpus+'/'+id+'.out.pdf',pdf)
    return details
  },expected)
}
for(const group of ['table','columns','equations','graphics']){
  for(let i=0;i<12;i++)await digital(group,group+i,study(i,group),{font:serif,optical:true})
  console.log(group,rows.length)
}
for(const angle of [0,90,180,270]){
  await digital('research','paper'+angle,paper(angle))
  await digital('multilingual','bamboo'+angle,specimen(1,angle))
}
for(const vertical of [true,false])await digital('multilingual','mixed'+vertical,asian(vertical),
  {font,fonts:{japanese,korean,serif},rules:templates.mixed,optical:true})
for(const n of [2,5,12,32])await digital('long','book'+n,specimen(n))
for(const name of ['manual','cff-print'])await digital('browser-print',name,readFileSync('evidence/0.7.0/print/'+name+'.pdf'),{font:name==='manual'?serif:font,optical:true})
for(const fmt of ['png','jpeg','tiff','pdf']){
  const bytes=scanFixture(fmt)
  await record('reviewed-scan',fmt,bytes,async()=>{
    const review=await recognize(bytes,fmt,words)
    const page=review.pages[0]
    page.words.forEach(w=>{
      w.box=w.box.map((n,i)=>Math.round(n*(i%2?page.height/200:page.width/640)))
      w.reviewed=true
    })
    const {report}=await redraw(bytes,review,font)
    return {outsideChanged:report.outsideChanged,words:report.words,cer:null}
  })
}
for(const name of ['paper.docx','paper.odt','data.xlsx','data.ods','deck.pptx','deck.odp','field.epub']){
  const path=name==='field.epub'?'.work/'+name:'.work/office/'+name
  if(!existsSync(path))throw Error('Generate '+path+' with the Office and book fixtures first')
  const bytes=readFileSync(path)
  await record('native-package',name,bytes,()=>native(bytes,name.split('.')[1],'Liberation Serif').report)
}
const strings=['Bamboo grove 竹林小记','a\u0301 fi ﬃ e\u0308','مرحبا بالعالم','हिन्दी पाठ','雨と山。韓國','Σ = 1 / 2','1️⃣ 🇯🇵 👨‍👩‍👧','春の川\n水と山']
for(const [i,s] of strings.entries())for(const fmt of ['md','txt','html','svg']){
  const bytes=Buffer.from(({md:'# '+s+'\n\n* Field',txt:s,html:'<body><p>'+s+'</p></body>',svg:'<svg><text>'+s+'</text></svg>'})[fmt])
  await record('semantic-'+fmt,fmt+i,bytes,()=>native(bytes,fmt,'Source Serif 4').report)
}
for(const [i,s] of ['<svg onload="x"/>','<svg><script>x</script></svg>','<svg><image href="file:local"/></svg>','<!DOCTYPE svg><svg/>'].entries()){
  const bytes=Buffer.from(s)
  await record('active','xml'+i,bytes,()=>native(bytes,'svg','Source Serif 4'),'reject')
}
for(const [i,tag] of ['AcroForm','AA','OpenAction','EmbeddedFiles','JS','XFA'].entries()){
  const doc=new m.PDFDocument(specimen())
  doc.getTrailer().get('Root').put(tag,doc.newDictionary())
  await digital('active','pdf'+i,doc.saveToBuffer('').asUint8Array().slice(),{font},'reject')
  doc.destroy()
}
for(const n of [6,80,320])await digital('damaged','cut'+n,paper().slice(0,n),{font},'reject')
const summary={}
for(const row of rows){
  const group=summary[row.group]??={count:0,converted:0,rejected:0,review:0,gateFailures:0}
  group.count++
  group[row.outcome]++
  if(row.review)group.review++
  if(row.gateFailure)group.gateFailures++
}
console.table(summary)
const unique=new Set(rows.map(r=>r.inputSha256)).size
writeFileSync(dir+'/cdb4-'+version+'.json',JSON.stringify({version,node:process.version,platform:process.platform,unique,summary,rows},null,2))
console.log(version,unique)
if(unique<100)process.exitCode=1
