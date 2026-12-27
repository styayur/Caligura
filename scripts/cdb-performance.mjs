import m from 'mupdf'
import {performance} from 'node:perf_hooks'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {convert,version,templates} from '../src/core.mjs'
import {asian} from './cjk.mjs'
import {specimen} from './specimen.mjs'

const path='evidence/'+version+'/performance'
mkdirSync(path,{recursive:true})
const [font,japanese,korean,serif]=['MaShanZheng-Regular.ttf','KleeOne-Regular.ttf','NanumPenScript-Regular.ttf','SourceSerif4-Regular.otf'].map(n=>readFileSync('assets/'+n))
function booklet(pages){
  const doc=new m.PDFDocument()
  const F=doc.addSimpleFont(new m.Font('Helvetica'))
  for(let i=0;i<pages;i++)doc.insertPage(-1,doc.addPage([0,0,160,180],0,{Font:{F}},'BT /F 9 Tf 12 128 Td (Spring census '+i+') Tj ET'))
  const b=doc.saveToBuffer('compress').asUint8Array().slice()
  doc.destroy()
  return b
}
const runs=[]
for(const [name,input,settings,reject] of [
  ['mixed-horizontal',asian(),{fonts:{japanese,korean,serif},rules:templates.mixed,optical:true}],
  ['mixed-vertical',asian(true),{fonts:{japanese,korean,serif},rules:templates.mixed,optical:true}],
  ['baseline',specimen(),{}],['optical',specimen(),{optical:true}],
  ['over-limit',booklet(501),{},true],['truncated',specimen().slice(0,50),{},true],
  ['page-limit',booklet(500),{}]
]){
  writeFileSync(path+'/'+name+'.pdf',input)
  const start=performance.now()
  const row={name,expected:reject?'reject':'convert',accepted:false}
  try{
    const {report:r}=convert(input,{font,...settings})
    const maxShift=Math.max(...r.fidelity.map(p=>p.maxShift))
    Object.assign(row,{pages:r.pages,maxShift,changed:r.changed,missing:r.missing,protected:r.protected,
      overlaps:r.fidelity.reduce((n,p)=>n+p.collisions,0),typography:r.typography,
      accepted:!reject&&!r.missing.length&&maxShift<=0.05&&!r.fidelity.some(p=>p.overflow||p.nonTextChanged)})
  }catch(e){row.reason=e.message;row.accepted=!!reject}
  row.elapsedMs=performance.now()-start
  row.peakRssKiB=process.resourceUsage().maxRSS
  row.pagesPerSecond=(row.pages??0)*1000/row.elapsedMs
  runs.push(row)
  console.log(name,row.accepted,row.reason??row.overlaps,row.elapsedMs)
  writeFileSync(path+'/v3.json',JSON.stringify({version,host:process.platform,node:process.version,runs},null,2)+'\n')
}
if(runs.some(r=>!r.accepted))process.exitCode=1
